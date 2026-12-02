/**
 * 面板 chrome 的门禁：把 `src/styles/panel-chrome.css` 里写的契约变成可执行判据。
 *
 * 判据（对应契约 R1–R4）：
 *   C1 除 panel-chrome.css 与窄屏媒体查询外，没有任何选择器改 `.section-head`
 *      —— 这是「唯一来源」的机器证明（历史上有两处局部覆盖漂成了三种头部内边距）。
 *   C2 头部里不得出现裸动作按钮：`<button` 不能直接是 `.section-head` 的子元素，
 *      动作要包在 `.section-actions` 里（正则近似，只查同一行/紧随其后的写法）。
 *   C3 关闭按钮字形统一 `×`（U+00D7）；出现 `✕`（U+2715）即报错。
 *   C4 非默认面板必须有关闭按钮：DEFAULT_PANEL 是 files，其余面板源码里要出现 closePanel。
 *   C5 挂了 `.panel-shell` 的面板根类不得自带 `gap`：头部到正文的间距只来自
 *      `.panel-body` 的 padding-top（实测曾有 6px 与 8px 两套，正文起点差 2px）。
 *   C6 `.panel-backdrop` 只允许在 panel-chrome.css 定义：它是全局类，写进组件 scoped
 *      样式只对本组件生效，另一个面板用了同一个类会得到 0×0 的隐形遮罩。
 *
 * 用法：`node scripts/check-panel-chrome.mjs`；`--json` 输出机读结果。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const CHROME = 'src/styles/panel-chrome.css';
/** 白名单：窄屏媒体查询需要清零内边距并隐藏标题，这是唯一允许改头部的地方。 */
const OVERRIDE_WHITELIST = [{ file: 'src/components/editor/editor-sidebar.css', mustContain: '@media' }];

const errors = [];

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(vue|css)$/.test(name)) files.push(path);
  }
};
walk(SRC);

for (const path of files) {
  const rel = relative(ROOT, path).split('\\').join('/');
  const raw = readFileSync(path, 'utf8');
  // 注释里会提到 .section-head / ✕，先剥注释再判，否则全是假红。
  const text = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  // C1：头部选择器的局部覆盖
  if (rel !== CHROME) {
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      if (!/\.section-head(\s|[{,.:>])/.test(line)) return;
      // 注释、类名出现在模板属性里、白名单文件都跳过
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (/class=|\{\{|:class/.test(line)) return;
      const white = OVERRIDE_WHITELIST.find((item) => item.file === rel);
      if (white && text.includes(white.mustContain)) return;
      errors.push(`C1 ${rel}:${index + 1} 局部改写了 .section-head（唯一来源是 ${CHROME}）：${line.trim()}`);
    });
  }

  // C3：关闭字形。只看关闭按钮自己那几行，行删除用的 ✕ 不在契约范围内。
  text.split('\n').forEach((line, index, lines) => {
    if (!line.includes('✕')) return;
    const near = lines.slice(Math.max(0, index - 4), index + 5).join('\n');
    if (!/close/i.test(near)) return;
    errors.push(`C3 ${rel}:${index + 1} 关闭按钮用了 ✕（U+2715），契约要求 ×（U+00D7）`);
  });

  // C6：浮层遮罩是全局类，组件里再写一份只对本组件生效（另一个面板会落空）。
  if (rel !== CHROME && /\.panel-backdrop\s*\{/.test(text)) {
    errors.push(`C6 ${rel} 重写了 .panel-backdrop（唯一来源是 ${CHROME}，契约 R5）`);
  }
}

// C2/C4：逐个面板模板
const panels = files.filter((path) => /components\/(editor|ai-helper)\/.*\.vue$/.test(path));
const DEFAULT_PANEL_FILE = 'src/components/editor/EditorSidebar.vue';
for (const path of panels) {
  const rel = relative(ROOT, path).split('\\').join('/');
  const text = readFileSync(path, 'utf8');
  if (!text.includes('class="section-head"')) continue;

  // C2：头部块内出现裸 button（没有 .section-actions 包裹）
  const headBlock = text.slice(text.indexOf('class="section-head"'));
  const headEnd = headBlock.indexOf('</div>');
  const head = headEnd > 0 ? headBlock.slice(0, headEnd) : headBlock.slice(0, 600);
  if (/<button/.test(head) && !/section-actions/.test(head)) {
    errors.push(`C2 ${rel} 头部有裸动作按钮，未包进 .section-actions`);
  }

  // C4：非默认面板必须有 ×（默认面板是 files，见 EditorSidebar）
  const closeKeys = ["ui('closePanel')", "t('CRYPTO_CLOSE'", "'docSearchClose'", "ui('docSearchClose')"];
  if (rel !== DEFAULT_PANEL_FILE && !closeKeys.some((key) => text.includes(key))) {
    errors.push(`C4 ${rel} 非默认面板缺少关闭动作（契约 R3）`);
  } else if (rel !== DEFAULT_PANEL_FILE && !text.includes("ui('closePanel')")) {
    // 有 × 但文案键不统一：先记 warning，不挡门禁（改键要同步语言包与测试）。
    console.log(`PANEL_CHROME_WARN ${rel} 关闭按钮文案键不是 ui('closePanel')`);
  }

  // C5：panel-shell 根元素上的其它类不得声明 gap（R1）。
  const stripped = text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  for (const match of stripped.matchAll(/class="([^"]*\bpanel-shell\b[^"]*)"/g)) {
    const tokens = match[1].split(/\s+/).filter((token) => token && token !== 'panel-shell');
    for (const token of tokens) {
      const rule = stripped.match(new RegExp(`\\.${token}\\s*\\{([^}]*)\\}`));
      if (rule && /(^|[;\s])gap\s*:/.test(rule[1])) {
        errors.push(
          `C5 ${rel} .${token} 在 panel-shell 根上声明了 gap（R1：间距只来自 .panel-body 的 padding-top）`,
        );
      }
    }
  }
}

const json = process.argv.includes('--json');
if (json) {
  console.log(JSON.stringify({ ok: errors.length === 0, errors }, null, 2));
} else if (errors.length) {
  for (const error of errors) console.error(`PANEL_CHROME ${error}`);
  console.log(`PANEL_CHROME_SUMMARY errors=${errors.length}`);
} else {
  console.log(`PANEL_CHROME_SUMMARY errors=0（扫了 ${files.length} 个 vue/css 文件）`);
}
if (errors.length) process.exitCode = 1;