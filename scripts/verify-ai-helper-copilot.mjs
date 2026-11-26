#!/usr/bin/env node
/**
 * D-3 提案卡片的真浏览器验收：导入 → 逐条勾选 → 高危二次确认 → 落地 → 撤销 → 审计。
 *
 * 为什么必须在浏览器里验：这一层只有这几件事是真的服务在运行期才成立的——
 *   · 文件导入走真实的 `File` + `DataTransfer` + `change`（单测里没有 input）；
 *   · 落地改的是真实 Blockly 画布（块数由状态栏读，不是假计数器）；
 *   · 审计写的是真实 IndexedDB（库名 `blockly-crypto-editor-ai-helper`）；
 *   · 模型生成走**真实的 `window.fetch`**（这里把它替换成固定回复，从而只验接线与计数）。
 * 落地语义本身（三态、整份回滚、字节级撤销）已由单测钉住，这里只验接线与界面。
 *
 * 用法：
 *   npm run dev -- --port 5240
 *   BASE_URL=http://127.0.0.1:5240 node scripts/verify-ai-helper-copilot.mjs
 *
 * 退出码：0 = 全部通过；1 = 有断言失败；2 = 环境不满足。
 */
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5240';
const CDP_PORT = Number(process.env.CDP_PORT || 9365);
const CHROME =
  process.env.CHROME_BIN || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`;
const APP = `${BASE_URL}/#/editor/1`;
const OUT = process.env.OUT_DIR || 'experiments/ai-helper-2026-11-14/out/copilot';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  const response = await globalThis.fetch(BASE_URL, { signal: globalThis.AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(String(response.status));
} catch (error) {
  console.error(`verify-copilot ENV: ${BASE_URL} 不可达（${String(error)}）`);
  process.exit(2);
}

// 配置目录放项目里：/tmp 是 tmpfs，几个 harness 连跑就会把它占满。
const PROFILE_ROOT = join(process.cwd(), '.tmp-build');
mkdirSync(PROFILE_ROOT, { recursive: true });
const profile = mkdtempSync(join(PROFILE_ROOT, 'chrome-copilot-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,900', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, APP,
  ],
  { stdio: 'ignore' },
);

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `   <<< ${String(JSON.stringify(detail ?? null)).slice(0, 400)}`}`);
};

async function pageTarget() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const list = await (await globalThis.fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const page = list.find((entry) => entry.type === 'page' && entry.url.startsWith('http'));
      if (page) return page;
    } catch {
      /* chrome 还没起来，继续等 */
    }
    await sleep(250);
  }
  throw new Error('no page target');
}

let ws;
try {
  const page = await pageTarget();
  ws = new globalThis.WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
} catch (error) {
  console.error(`verify-copilot ENV: 连不上 Chrome CDP（${String(error)}）`);
  chrome.kill();
  process.exit(2);
}

let seq = 0;
const pending = new Map();
const pageErrors = [];
const consoleErrors = [];
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') {
    pageErrors.push(message.params.exceptionDetails?.exception?.description ?? 'exception');
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ').slice(0, 300));
  }
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Runtime.enable');
await send('Page.enable');

async function js(expression) {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (reply.result?.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails).slice(0, 400));
  return reply.result?.result?.value;
}

async function shoot(name) {
  const reply = await send('Page.captureScreenshot', { format: 'png' });
  const data = reply.result?.data;
  if (!data) throw new Error(`screenshot failed: ${name}`);
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}

async function waitFor(expression, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (await js(expression)) return true;
    } catch {
      /* 页面正在渲染，重试 */
    }
    await sleep(200);
  }
  return false;
}

/** 新建一个项目：提案的作用范围是「项目 + 当前文件」，没有文件时卡片会拒绝导入。 */
const createProject = () => js(`(() => {
  const bar = [...document.querySelectorAll('.activity-btn')].find((el) => (el.title ?? '').includes('项目'));
  if (!bar) return false;
  bar.click();
  return true;
})()`);

const clickNewProject = () => js(`(() => {
  const plus = [...document.querySelectorAll('.ghost-btn')].find((el) => (el.title ?? '').includes('新建项目'));
  if (!plus) return false;
  plus.click();
  return true;
})()`);

const openAssistant = () => js(`(() => {
  const button = [...document.querySelectorAll('.activity-btn')].find((el) => (el.title ?? '').includes('问答助手'));
  if (!button) return false;
  button.click();
  return true;
})()`);

const openProposalTab = () => js(`(() => {
  const tab = [...document.querySelectorAll('.aip-tab')].find((el) => (el.textContent ?? '').trim() === '提案');
  if (!tab) return false;
  tab.click();
  return true;
})()`);

/** 把一份提案 JSON 作为真实 File 塞进导入框并触发 change。 */
const feedProposal = (proposal, name = 'proposal.json') => js(`(() => {
  const input = document.querySelector('[data-testid="proposal-file"]');
  if (!input) return false;
  const file = new File([${JSON.stringify(JSON.stringify(proposal))}], ${JSON.stringify(name)}, { type: 'application/json' });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

const CARD = "document.querySelector('[data-testid=\"proposal-panel\"]')";

const readCard = () => js(`(() => {
  const card = ${CARD};
  if (!card) return null;
  const text = (selector) => card.querySelector(selector)?.textContent?.trim() ?? '';
  return {
    summary: text('[data-testid="proposal-summary"]'),
    result: text('[data-testid="proposal-result"]'),
    problems: text('[data-testid="proposal-problems"]'),
    unsupported: [...card.querySelectorAll('[data-testid="proposal-unsupported"]')].map((el) => el.textContent.trim()),
    rows: [...card.querySelectorAll('[data-testid="proposal-checkbox"]')].map((el) => ({
      index: Number(el.dataset.index),
      disabled: el.disabled,
      checked: el.checked,
    })),
    undo: Boolean(card.querySelector('[data-testid="proposal-undo"]')),
    applyDisabled: Boolean(card.querySelector('[data-testid="proposal-apply"]')?.disabled),
    wholeText: card.textContent ?? '',
  };
})()`);

/** 勾选指定下标的动作（已勾的不重复点，禁用的跳过）。 */
const selectRows = (indices) => js(`(() => {
  const inputs = [...document.querySelectorAll('[data-testid="proposal-checkbox"]')];
  let clicked = 0;
  for (const index of ${JSON.stringify(indices)}) {
    const input = inputs.find((el) => Number(el.dataset.index) === index);
    if (!input || input.disabled) continue;
    if (!input.checked) {
      input.click();
      clicked += 1;
    }
  }
  return clicked;
})()`);

const clickApply = () => js(`(() => {
  const button = document.querySelector('[data-testid="proposal-apply"]');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()`);

const clickUndo = () => js(`(() => {
  const button = document.querySelector('[data-testid="proposal-undo"]');
  if (!button) return false;
  button.click();
  return true;
})()`);

/** 生成条：填需求（v-model 要 input 事件，改 value 不够）与点生成。 */
const setQuestion = (text) => js(`(() => {
  const input = document.querySelector('[data-testid="proposal-generate-question"]');
  if (!input) return false;
  input.value = ${JSON.stringify(text)};
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);

const clickGenerate = () => js(`(() => {
  const button = document.querySelector('[data-testid="proposal-generate"]');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()`);

/** 卡片的「清除」：应用过之后 `appliedOnce` 会锁住生成与导入，换一份提案前要先清。 */
const clickClear = () => js(`(() => {
  const card = ${CARD};
  if (!card) return false;
  const button = [...card.querySelectorAll('button')].find((el) => (el.textContent ?? '').trim() === '清除');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()`);

const CONFIRM = "Boolean(document.querySelector('[data-testid=\"proposal-confirm\"]'))";

/** 二次确认层：确认按钮有固定钩子；取消按文案找（它的位置由面板自己排）。 */
const clickConfirm = (ok) => js(`(() => {
  const root = document.querySelector('[data-testid="proposal-confirm"]');
  if (!root) return false;
  if (${ok ? 'true' : 'false'}) {
    const button = root.querySelector('[data-testid="proposal-confirm-ok"]')
      ?? document.querySelector('[data-testid="proposal-confirm-ok"]');
    if (!button) return false;
    button.click();
    return true;
  }
  const cancel = [...root.querySelectorAll('button')].find((el) => (el.textContent ?? '').trim() === '取消');
  if (!cancel) return false;
  cancel.click();
  return true;
})()`);

/** 状态栏块数：落地是否真的改了画布，读这里而不是读卡片自己的文案。 */
const blockCount = () => js(`(() => {
  const value = document.querySelector('.editor-status .status-item .status-value');
  const count = Number((value?.textContent ?? '').trim());
  return Number.isFinite(count) ? count : -1;
})()`);

/** 面包屑里的当前文件名：提案的 scope.file 必须与它逐字一致。 */
const currentFile = () => js("document.querySelector('.crumb-file')?.textContent?.trim() ?? ''");

const projectId = () => js("(location.hash.match(/editor\\/(\\d+)/) ?? [])[1] ?? ''");

const readAudit = () => js(`(async () => {
  const rows = await new Promise((resolve) => {
    const request = indexedDB.open('blockly-crypto-editor-ai-helper');
    request.onerror = () => resolve([]);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('audit')) { resolve([]); return; }
      const tx = db.transaction('audit', 'readonly');
      const all = tx.objectStore('audit').getAll();
      all.onsuccess = () => resolve(all.result ?? []);
      all.onerror = () => resolve([]);
    };
  });
  return rows.map((row) => ({
    outcome: row.outcome,
    digest: row.proposalDigest,
    at: row.at,
    actions: Array.isArray(row.actions) ? row.actions.length : -1,
    text: JSON.stringify(row),
  }));
})()`);

try {
  check('编辑器就绪', await waitFor("document.querySelector('.editor-view') !== null", 90000));

  // 0. 先建一个项目：提案只对「当前文件」生效，没有文件时卡片会拒绝导入。
  check('打开项目面板', await createProject() && (await waitFor("document.querySelector('.ghost-btn[title*=\"新建项目\"]') !== null", 10000)));
  check('新建项目', await clickNewProject() && (await waitFor("(document.querySelector('.crumb-file')?.textContent ?? '').trim().length > 0", 20000)));
  check('当前文件有名字', (await currentFile()).length > 0, await currentFile());

  // 1. 打开助手面板 → 提案 tab
  check('打开问答助手', await openAssistant() && (await waitFor("document.querySelector('.aip') !== null", 10000)));
  check('有「提案」tab', await openProposalTab());
  check('提案面板挂载', await waitFor(`${CARD} !== null`, 15000));

  const file = await currentFile();
  const pid = await projectId();
  check('拿到当前文件与项目号（提案 scope 的来源）', Boolean(file) && Boolean(pid), { file, pid });
  const scope = { projectId: pid, file };
  const before = await blockCount();
  check('读到状态栏块数', before >= 0, before);

  // 1. 越权动作：整份拒绝，画布零变化
  await feedProposal({
    version: 1,
    scope,
    actions: [{ kind: 'workspace.exec', code: 'document.body.innerHTML = ""' }],
  });
  check('越权提案被拒', await waitFor(`${CARD} && ${CARD}.textContent.includes('提案被拒绝')`, 8000));
  let card = await readCard();
  check('拒绝理由列出问题条数', (card?.problems ?? '').length > 0, card?.problems);
  check('拒绝后画布块数不变', (await blockCount()) === before, { before, now: await blockCount() });
  await shoot('copilot-01-refused');

  // 2. 已删除的 file.write：整份拒绝为未知动作（阴性对照：白名单等于能力表）
  await feedProposal({
    version: 1,
    scope,
    actions: [
      { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_shift_rows' },
      {
        kind: 'file.write',
        path: 'main.block.json',
        content: '{}',
        evidence: [{ kind: 'code-ref', locator: 'docs/guides/AI-HELPER.md:1' }],
      },
    ],
  });
  check(
    'file.write 已不在白名单：整份被拒为未知动作',
    await waitFor(`${CARD} && (${CARD}.querySelector('[data-testid="proposal-problems"]')?.textContent ?? '').includes('action-kind-unknown')`, 8000),
  );
  card = await readCard();
  check('未知动作不当成「不支持」的禁用行', (card?.unsupported ?? []).length === 0 && (card?.rows ?? []).length === 0, {
    unsupported: card?.unsupported,
    rows: card?.rows,
  });
  check('被拒后画布块数不变', (await blockCount()) === before, { before, now: await blockCount() });
  await shoot('copilot-02-file-write-rejected');

  // 3. 合法提案：默认全不勾，未勾选时点应用不产生副作用
  const proposal = {
    version: 1,
    scope,
    actions: [
      { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_shift_rows' },
      { kind: 'workspace.insertBlock', id: 'b', blockType: 'aes_sub_bytes' },
      { kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: '$b', port: 'STATE' } },
    ],
  };
  await feedProposal(proposal);
  check('合法提案出摘要', await waitFor(`${CARD} && (${CARD}.querySelector('[data-testid="proposal-summary"]')?.textContent ?? '').includes('3')`, 8000));
  card = await readCard();
  check('三个动作各一行', (card?.rows ?? []).length === 3, card?.rows);
  check('默认全不勾', (card?.rows ?? []).every((row) => !row.checked), card?.rows);
  check('点应用', await clickApply());
  check('未勾选时给出「先勾选」提示', await waitFor(`${CARD} && ${CARD}.textContent.includes('先勾选')`, 5000));
  check('未勾选时画布不变', (await blockCount()) === before, { before, now: await blockCount() });
  await shoot('copilot-03-card');

  // 4. 全选 → 应用：块数 +2，出现撤销
  check('勾选三条', (await selectRows([0, 1, 2])) === 3);
  check('点应用', await clickApply());
  check('出现应用结果', await waitFor(`${CARD} && (${CARD}.querySelector('[data-testid="proposal-result"]')?.textContent ?? '').includes('已应用')`, 15000));
  const appliedCount = await blockCount();
  check('画布多了两个块', appliedCount === before + 2, { before, appliedCount });
  card = await readCard();
  check('结果写清应用与跳过条数', (card?.result ?? '').includes('3'), card?.result);
  check('出现撤销按钮', card?.undo === true, card);
  await shoot('copilot-04-applied');

  // 5. 撤销：块数回到应用前
  check('点撤销', await clickUndo());
  check('撤销后提示已撤销', await waitFor(`${CARD} && (${CARD}.textContent ?? '').includes('已撤销')`, 10000));
  check('撤销后块数回到应用前', (await blockCount()) === before, { before, now: await blockCount() });
  await shoot('copilot-05-undone');

  // 6. 高危动作：二次确认；取消则不执行，确认才执行
  await feedProposal({
    version: 1,
    scope,
    actions: [
      {
        kind: 'workspace.replace',
        state: { blocks: { blocks: [{ type: 'aes_shift_rows', id: 'only' }] } },
        evidence: [{ kind: 'doc-anchor', locator: 'FIPS 197 §5.1.2' }],
      },
    ],
  });
  check('高危提案出摘要', await waitFor(`${CARD} && ${CARD}.querySelectorAll('[data-testid="proposal-checkbox"]').length === 1`, 8000));
  await selectRows([0]);
  check('点应用弹出二次确认', (await clickApply()) && (await waitFor(CONFIRM, 8000)));
  await shoot('copilot-06-confirm');
  check('取消确认', await clickConfirm(false));
  check('取消后确认层关闭', await waitFor(`!(${CONFIRM})`, 5000));
  check('取消后画布不变', (await blockCount()) === before, { before, now: await blockCount() });

  check('再点应用并确认', (await clickApply()) && (await waitFor(CONFIRM, 8000)) && (await clickConfirm(true)));
  check('确认后整份替换生效', await waitFor(`(${CARD}?.querySelector('[data-testid="proposal-result"]')?.textContent ?? '').includes('已应用')`, 15000));
  check('确认后块数等于提案里的 1 块', (await blockCount()) === 1, await blockCount());
  await shoot('copilot-07-replaced');
  check('撤销这次替换', (await clickUndo()) && (await waitFor(`${CARD} && ${CARD}.textContent.includes('已撤销')`, 10000)));
  check('撤销后回到替换前块数', (await blockCount()) === before, { before, now: await blockCount() });

  // 7. 审计：真实 IndexedDB 里有记录，且不含提案正文
  const audit = await readAudit();
  check('审计库有记录', (audit?.length ?? 0) >= 2, audit?.length);
  const last = audit?.[0];
  check('审计摘要为 64 位十六进制', /^[0-9a-f]{64}$/.test(last?.digest ?? ''), last?.digest);
  check('审计不含提案正文（块类型）', !(last?.text ?? '').includes('aes_'), last?.text?.slice(0, 200));
  check('审计带 outcome 与时间', Boolean(last?.outcome) && Boolean(last?.at), last);
  await shoot('copilot-08-audit');

  // 8. 模型生成：未配置 → 明确提示；配好之后 → 一次调用产出一份提案
  check('清掉上一份提案', await clickClear());
  check('生成条挂载', await waitFor("document.querySelector('[data-testid=\"proposal-generate\"]') !== null", 10000));
  check('填需求', await setQuestion('把 AES 轮函数替换成一块'));

  check('未配置时点生成', await clickGenerate());
  check(
    '未配置 → 明确提示去设置',
    await waitFor("(document.querySelector('[data-testid=\"proposal-generate-failure\"]')?.textContent ?? '').includes('配置')", 10000),
    await js("document.querySelector('[data-testid=\"proposal-generate-failure\"]')?.textContent ?? ''"),
  );
  check('未配置时一次调用都没发', (await js('window.__modelCalls ?? 0')) === 0);

  // 把 fetch 换成固定回复：只验接线与「一次请求一次调用」，不依赖真实 provider。
  await js(`(() => {
    sessionStorage.setItem('metacrypto.ai-model.session', JSON.stringify({
      baseUrl: 'https://api.example.com/v1',
      modelId: 'test-model',
      apiKey: 'sk-test-only',
      timeoutMs: 20000,
      maxTokens: 300,
    }));
    window.__modelCalls = 0;
    window.__lastPrompt = '';
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (!url.includes('/chat/completions')) return realFetch(input, init);
      window.__modelCalls += 1;
      const body = JSON.parse((init && init.body) || '{}');
      window.__lastPrompt = JSON.stringify(body.messages || []);
      const user = (body.messages && body.messages[1] && body.messages[1].content) || '';
      const at = user.indexOf('作用范围：');
      const end = at >= 0 ? user.indexOf('}', at) : -1;
      const scope = end > at ? JSON.parse(user.slice(at + '作用范围：'.length, end + 1)) : {};
      const content = JSON.stringify({
        version: 1,
        scope,
        actions: [{
          kind: 'workspace.replace',
          state: { blocks: { blocks: [{ type: 'aes_shift_rows', id: 'gen-1' }] } },
          evidence: [{ kind: 'doc-anchor', locator: 'FIPS 197 §5.1.2' }],
        }],
      });
      return new Response(JSON.stringify({
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 120, completion_tokens: 60, total_tokens: 180 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    return true;
  })()`);

  check('配好模型后点生成', await clickGenerate());
  check(
    '生成成功 → 卡片出现一条动作',
    await waitFor(`${CARD} && ${CARD}.querySelectorAll('[data-testid="proposal-checkbox"]').length === 1`, 20000),
  );
  check('模型只被调用一次', (await js('window.__modelCalls')) === 1, await js('window.__modelCalls'));
  check(
    '界面显示调用次数',
    ((await js("document.querySelector('[data-testid=\"proposal-generate-calls\"]')?.textContent ?? ''")) || '').includes('1'),
    await js("document.querySelector('[data-testid=\"proposal-generate-calls\"]')?.textContent ?? ''"),
  );
  check('提示词不含 key', !((await js('window.__lastPrompt')) || '').includes('sk-test-only'));
  await shoot('copilot-09-generated');

  // 9. 生成的提案应用：确认 → 落地 → 审计列表出现新记录，且不再调用模型
  await selectRows([0]);
  check('勾选生成的替换', (await clickApply()) && (await waitFor(CONFIRM, 8000)));
  check('确认生成提案', await clickConfirm(true));
  check(
    '生成提案落地',
    await waitFor(`(${CARD}?.querySelector('[data-testid="proposal-result"]')?.textContent ?? '').includes('已应用')`, 15000),
  );
  check('落地后块数等于提案里的 1 块', (await blockCount()) === 1, await blockCount());
  check('应用不重复调用模型', (await js('window.__modelCalls')) === 1, await js('window.__modelCalls'));
  check(
    '审计列表出现记录',
    await waitFor("document.querySelectorAll('[data-testid=\"proposal-audit-item\"]').length >= 1", 10000),
  );
  const auditListText = await js("document.querySelector('[data-testid=\"proposal-audit\"]')?.textContent ?? ''");
  check('审计列表写清结果', (auditListText || '').includes('已应用'), (auditListText || '').slice(0, 300));
  await shoot('copilot-10-audit-list');
  check('撤销生成的替换', (await clickUndo()) && (await waitFor(`${CARD} && ${CARD}.textContent.includes('已撤销')`, 10000)));
  check('撤销后回到生成前块数', (await blockCount()) === before, { before, now: await blockCount() });

  // 10. 重复导入提示：同一份提案第二次导入时给一句历史提示，但不拦勾选与落地
  check('清掉生成的提案（准备重复导出场次）', await clickClear());
  const repeated = {
    version: 1,
    scope,
    actions: [{ kind: 'workspace.insertBlock', id: 'rep', blockType: 'aes_shift_rows' }],
  };
  await feedProposal(repeated, 'repeat-first.json');
  check(
    '首次导入：卡片就绪且没有重复提示',
    (await waitFor(`${CARD} && ${CARD}.querySelectorAll('[data-testid="proposal-checkbox"]').length === 1`, 8000))
      && (await js("document.querySelectorAll('[data-testid=\"proposal-repeat\"]').length")) === 0,
    await js("document.querySelectorAll('[data-testid=\"proposal-repeat\"]').length"),
  );
  await selectRows([0]);
  check(
    '应用首份提案',
    (await clickApply())
      && (await waitFor(`(${CARD}?.querySelector('[data-testid="proposal-result"]')?.textContent ?? '').includes('已应用')`, 15000)),
  );
  check('清掉应用过的提案', await clickClear());
  await feedProposal(repeated, 'repeat-second.json');
  check(
    '重复导入出现提示',
    await waitFor("document.querySelectorAll('[data-testid=\"proposal-repeat\"]').length === 1", 8000),
  );
  const repeatText = await js("document.querySelector('[data-testid=\"proposal-repeat\"]')?.textContent ?? ''");
  check('提示写清次数与最近一次结果', repeatText.includes('应用过') && repeatText.includes('已应用'), repeatText);
  card = await readCard();
  check('重复导入不拦勾选：默认仍全不勾', (card?.rows ?? []).every((row) => !row.checked), card?.rows);
  await shoot('copilot-11-repeat');

  // 11. 语句链连线：契约记录了「两端连接存在」，link:"statement" 才放开
  check('清掉上一份提案（准备语句链场次）', await clickClear());
  const chainBase = await blockCount();
  await feedProposal({
    version: 1,
    scope,
    actions: [
      { kind: 'workspace.insertBlock', id: 's1', blockType: 'sbox_sub' },
      { kind: 'workspace.insertBlock', id: 'r1', blockType: 'crypto_return' },
      { kind: 'workspace.connect', link: 'statement', from: { ref: '$s1' }, to: { ref: '$r1' } },
    ],
  }, 'statement-chain.json');
  check(
    '语句链提案出三行',
    await waitFor(`${CARD} && ${CARD}.querySelectorAll('[data-testid="proposal-checkbox"]').length === 3`, 8000),
  );
  const chainRows = await js('[...document.querySelectorAll(\'[data-testid="proposal-checkbox"]\')].map((el) => el.closest(\'.pp-row\')?.querySelector(\'.pp-target\')?.textContent ?? \'\')');
  check('语句链目标列写成上下关系、不带端口名', (chainRows[2] ?? '').includes('↓') && !(chainRows[2] ?? '').includes('.undefined'), chainRows);
  check('勾选语句链三条', (await selectRows([0, 1, 2])) === 3);
  check('点应用', await clickApply());
  check(
    '语句链落地',
    await waitFor(`(${CARD}?.querySelector('[data-testid="proposal-result"]')?.textContent ?? '').includes('已应用')`, 15000),
  );
  check('语句链后块数 +2', (await blockCount()) === chainBase + 2, { chainBase, now: await blockCount() });
  await shoot('copilot-12-statement');

  // 12. 阴性对照一：两条语句链抢同一个上半段 → 第二端被占用，整份中止并回滚
  check('清掉语句链提案', await clickClear());
  const occupiedBase = await blockCount();
  await feedProposal({
    version: 1,
    scope,
    actions: [
      { kind: 'workspace.insertBlock', id: 's1', blockType: 'sbox_sub' },
      { kind: 'workspace.insertBlock', id: 's2', blockType: 'sbox_sub' },
      { kind: 'workspace.insertBlock', id: 'r1', blockType: 'crypto_return' },
      { kind: 'workspace.connect', link: 'statement', from: { ref: '$s1' }, to: { ref: '$r1' } },
      { kind: 'workspace.connect', link: 'statement', from: { ref: '$s2' }, to: { ref: '$r1' } },
    ],
  }, 'statement-occupied.json');
  check(
    '抢同一端点的提案出五行',
    await waitFor(`${CARD} && ${CARD}.querySelectorAll('[data-testid="proposal-checkbox"]').length === 5`, 8000),
  );
  check('勾选五条', (await selectRows([0, 1, 2, 3, 4])) === 5);
  check('点应用', await clickApply());
  check(
    '第二端已被占用 → 整份中止并回滚',
    await waitFor(`(${CARD}?.textContent ?? '').includes('已中止')`, 15000),
  );
  check('回滚后块数不变', (await blockCount()) === occupiedBase, { occupiedBase, now: await blockCount() });
  await shoot('copilot-13-statement-occupied');

  // 13. 阴性对照二：源块没有下方连接 → 校验层直接拒绝，不进入落地层
  check('清掉上一份提案（准备校验阴性对照）', await clickClear());
  await feedProposal({
    version: 1,
    scope,
    actions: [
      { kind: 'workspace.insertBlock', id: 'hex', blockType: 'bytes_to_hex' },
      { kind: 'workspace.insertBlock', id: 'r2', blockType: 'crypto_return' },
      { kind: 'workspace.connect', link: 'statement', from: { ref: '$hex' }, to: { ref: '$r2' } },
    ],
  }, 'statement-source.json');
  check(
    '没有下方连接的源块被拒',
    await waitFor(`${CARD} && ${CARD}.textContent.includes('提案被拒绝')`, 8000),
  );
  const statementReject = await js(`${CARD}?.textContent ?? ''`);
  check('拒绝理由写明源块没有下方连接', (statementReject || '').includes('没有下方连接'), (statementReject || '').slice(0, 300));
  check('被拒后画布不变', (await blockCount()) === occupiedBase, { occupiedBase, now: await blockCount() });
  await shoot('copilot-14-statement-rejected');

  check('页面无未捕获异常', pageErrors.length === 0, pageErrors.slice(0, 2));
  check('控制台无 error', consoleErrors.length === 0, consoleErrors.slice(0, 2));
} catch (error) {
  console.error(`verify-copilot FAIL: ${String(error)}`);
  results.push({ name: '运行期异常', ok: false });
} finally {
  ws?.close();
  chrome.kill();
}

const failed = results.filter((item) => !item.ok);
console.log(`\nAI_HELPER_COPILOT_SUMMARY total=${results.length} pass=${results.length - failed.length} fail=${failed.length}`);
process.exit(failed.length === 0 ? 0 : 1);
