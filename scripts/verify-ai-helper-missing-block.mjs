#!/usr/bin/env node
/**
 * 缺块回流徽标的真浏览器验收（纯前端：会话计数 + 导出证据报告 + 维护者脚本消费）。
 *
 * 为什么必须在浏览器里验：计数来自「一次真实解析的诊断」，导出用的是真的 Blob 下载与
 * WebCrypto；单测里两条都是注入的假实现。这条链断在任一处，用户看到的数字或文件就是假的。
 *
 * 用法：
 *   npm run build && npm run preview -- --host 127.0.0.1 --port 5218 --strictPort
 *   BASE_URL=http://127.0.0.1:5218 node scripts/verify-ai-helper-missing-block.mjs
 *
 * 退出码：0 = 通过；1 = 有断言失败；2 = 环境不满足。
 */
import { Buffer } from 'node:buffer';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5218';
const CDP_PORT = Number(process.env.CDP_PORT || 9365);
const CHROME =
  process.env.CHROME_BIN || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`;
const APP = `${BASE_URL}/#/editor/1`;
const OUT = process.env.OUT_DIR || 'experiments/ai-helper-2026-11-14/out/missing-block';
const DOWNLOADS = join(process.cwd(), '.tmp-build', 'downloads-missing-block');
mkdirSync(OUT, { recursive: true });
rmSync(DOWNLOADS, { recursive: true, force: true });
mkdirSync(DOWNLOADS, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 维护者脚本的 bundle 自建一份：`verify:all` 会把 dist-verify/ 重建一遍，别处的产物随时会变，
 * 这条验收不能依赖「刚好有人先构建过」。
 */
const INBOX_BUNDLE = join(process.cwd(), '.tmp-build', 'inbox-bundle', 'ai-helper-inbox.js');
if (!existsSync(INBOX_BUNDLE)) {
  const built = spawnSync('npx', ['vite', 'build', '--config', 'vite.verify.config.ts'], {
    env: { ...process.env, AIVERIFY_ENTRY: 'scripts/ai-helper-inbox.ts', AIVERIFY_OUTDIR: '.tmp-build/inbox-bundle' },
    encoding: 'utf8',
  });
  if (built.status !== 0 || !existsSync(INBOX_BUNDLE)) {
    console.error(`verify-missing-block ENV: 构建收件箱脚本失败（${(built.stderr ?? '').slice(-400)}）`);
    process.exit(2);
  }
}

try {
  const response = await globalThis.fetch(BASE_URL, { signal: globalThis.AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(String(response.status));
} catch (error) {
  console.error(`verify-missing-block ENV: ${BASE_URL} 不可达（${String(error)}）`);
  process.exit(2);
}

const PROFILE_ROOT = join(process.cwd(), '.tmp-build');
mkdirSync(PROFILE_ROOT, { recursive: true });
const profile = mkdtempSync(join(PROFILE_ROOT, 'chrome-missing-block-'));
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
  console.error(`verify-missing-block ENV: 连不上 Chrome CDP（${String(error)}）`);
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
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS });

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

/** 只含一处「现有块表达不了」的样本：return 里的推导式（AST 测试同款）。 */
const SAMPLE = ['def f(xs):', '    return [i for i in xs]', ''].join('\n');

const openIntake = () => js(`(() => {
  const button = [...document.querySelectorAll('.activity-btn')].find((el) => (el.title ?? '').includes('从文件开始'));
  if (!button) return false;
  button.click();
  return true;
})()`);

const setText = (text) => js(`(() => {
  const el = document.querySelector('.ip-text');
  if (!el) return false;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  setter.call(el, ${JSON.stringify(text)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);

const chooseCode = () => js(`(() => {
  const buttons = [...document.querySelectorAll('.ip-choice')];
  if (!buttons[1]) return false;
  buttons[1].click();
  return true;
})()`);

const continueToPanel = () => js(`(() => {
  const button = document.querySelector('.ip-primary');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()`);

const clickParse = () => js(`(() => {
  const button = [...document.querySelectorAll('.c2w-primary')].find((el) => !el.disabled);
  if (!button) return false;
  button.click();
  return true;
})()`);

const badgeCount = () => js(`(() => {
  const badge = document.querySelector('[data-testid="missing-block-badge"]');
  if (!badge) return 0;
  const text = (badge.textContent ?? '').trim();
  return /^\\d+$/.test(text) ? Number(text) : text;
})()`);

await waitFor(`document.querySelectorAll('.activity-btn').length > 2`);

// 1) 干净页面：没有徽标（不持久化）
check('初始没有缺块徽标（会话内计数，不持久化）', (await badgeCount()) === 0);

// 2) 走单入口：粘贴 → 判为代码 → 进入 B 面板
check('打开「从文件开始」', await openIntake());
check('粘贴样本', await setText(SAMPLE));
check('判为代码', await waitFor(`document.body.textContent.includes('代码')`));
check('选择代码', await chooseCode());
check('继续进入 B 面板', await continueToPanel());

// 3) 解析 → 诊断 → 徽标
check('B 面板出现解析按钮', await waitFor(`!!document.querySelector('.c2w-primary')`));
check('点击解析', await clickParse());
check('出现诊断', await waitFor(`!!document.querySelector('.c2w-diagnostics li')`));
const diagnostics = await js(`document.querySelectorAll('.c2w-diagnostics li').length`);
check('诊断条数与徽标一致', (await badgeCount()) === diagnostics, { diagnostics, badge: await badgeCount() });

// 4) 面板 / 入口都能看到导出条与计数文案
check('活动条入口出现徽标数字', (await badgeCount()) === 1, await badgeCount());
check(
  '入口面板出现「导出缺块报告」条',
  await waitFor(`!!document.querySelector('[data-testid="missing-block-bar"]')`),
);
await shoot('missing-block-01-badge');

// 5) 导出 → 真下载
check('点击导出', await js(`(() => {
  const button = document.querySelector('[data-testid="missing-block-export"]');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()`));
check('出现导出回执', await waitFor(`!!document.querySelector('[data-testid="missing-block-notice"]')`));

let downloaded = null;
for (let i = 0; i < 60; i += 1) {
  const files = readdirSync(DOWNLOADS).filter((name) => name.endsWith('.json'));
  if (files.length) {
    downloaded = join(DOWNLOADS, files[0]);
    break;
  }
  await sleep(200);
}
check('下载到报告文件', !!downloaded, readdirSync(DOWNLOADS));
await shoot('missing-block-02-exported');

if (downloaded) {
  const report = JSON.parse(readFileSync(downloaded, 'utf8'));
  check('报告 schema/kind 正确', report.schemaVersion === 1 && report.kind === 'missing-block-report');
  check('报告只有一条（语义漂移不计入）', report.total === 1 && report.items.length === 1, report.total);
  check('条目 expectedBlock 为 null（证据不是 ticket）', report.items[0].expectedBlock === null);
  check('条目来源哈希是 64 位小写十六进制', /^[0-9a-f]{64}$/u.test(report.items[0].source.hash));
  check('条目摘要指回行号', report.items[0].summary.includes(':2 '), report.items[0].summary);

  // 6) 维护者侧：脚本消费浏览器导出的报告（临时收件箱，不碰真收件箱）
  const tempInbox = join(process.cwd(), '.tmp-build', 'verify-report-inbox');
  rmSync(tempInbox, { recursive: true, force: true });
  let consumed = '';
  let consumeCode = 0;
  try {
    consumed = execFileSync(
      'node',
      [INBOX_BUNDLE, '--report', downloaded, '--inbox', tempInbox],
      { encoding: 'utf8' },
    );
  } catch (error) {
    consumeCode = error.status ?? 1;
    consumed = String(error.stdout || error.stderr || error.message);
  }
  check('维护者脚本接受导出的报告（rc=0）', consumeCode === 0, consumed.slice(-400));
  check(
    '脚本报「待补 expectedBlock 1」并拒绝直接入库',
    consumed.includes('待补 expectedBlock 1'),
    consumed.slice(-400),
  );
}

check('浏览器无未捕获异常', pageErrors.length === 0, pageErrors);
check('console 无 error', consoleErrors.length === 0, consoleErrors);

chrome.kill();
const failed = results.filter((item) => !item.ok);
console.log(`\nSUMMARY total=${results.length} pass=${results.length - failed.length} fail=${failed.length}`);
process.exit(failed.length ? 1 : 0);
