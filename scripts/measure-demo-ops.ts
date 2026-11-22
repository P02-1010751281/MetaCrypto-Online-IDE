/**
 * Demo 工作区操作成本测量（只读原型，仅供论文「使用侧证据」立项时取数）
 *
 * 用法:
 *   npx vite build --config vite.verify.config.ts   # 或 AIVERIFY_ENTRY / AIVERIFY_OUTDIR
 *   node dist-measure/measure-demo-ops.js [--repeat=5] [--out=dist-measure]
 *
 * 度量口径（每个 demo 工作区）:
 *   parseMs  JSON 文本解析
 *   loadMs   Blockly 反序列化（serialization.workspaces.load）
 *   pyMs     Python 代码生成（pythonGenerator.workspaceToCode）
 *   jsMs     JavaScript 代码生成（javascriptGenerator.workspaceToCode）
 *   *Loc     生成代码行数（非空行 / 全行）
 *
 * 边界（写论文前必须照抄，不得省略）:
 *   1. 这是 jsdom 无头 DOM，不是真实浏览器；测的是反序列化 + 生成器的 CPU 成本，
 *      不含 IDE 首屏渲染、Blockly 画布绘制与脚本执行。
 *   2. 只统计 demos/tests.json 登记的工作区；未登记文件单独列出，不计入汇总。
 *   3. 计时为墙钟单线程，取 R 次中位数；不做 CPU 亲和性绑定，绝对值随宿主机变化，
 *      跨机器比较只能用相对值。
 */
import { JSDOM } from 'jsdom';

const REPEAT = Number(
  (process.argv.find((a) => a.startsWith('--repeat=')) ?? '--repeat=5').slice('--repeat='.length),
);
const OUT_DIR = (process.argv.find((a) => a.startsWith('--out=')) ?? '--out=dist-measure').slice('--out='.length);
const DEMOS_DIR = 'demos';
const REGISTRY = 'demos/tests.json';

type DemoGlobals = typeof globalThis & {
  document: unknown;
  window: unknown;
  DOMParser: unknown;
  XMLSerializer: unknown;
  Node: unknown;
  Element: unknown;
};

interface Sample {
  demo: string;
  blocks: number;
  parseMs: number;
  loadMs: number;
  pyMs: number;
  jsMs: number;
  pyLines: number;
  pyCodeLines: number;
  jsLines: number;
  jsCodeLines: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
}

function countLines(code: string): { total: number; nonEmpty: number } {
  const lines = code.split('\n');
  return {
    total: lines.length,
    nonEmpty: lines.filter((line) => line.trim().length > 0).length,
  };
}

function now(): number {
  return Number(process.hrtime.bigint() / 1000n) / 1000;
}

async function main() {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const registry: Record<string, unknown> = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
  const registered = Object.keys(registry).sort();
  const onDisk = fs
    .readdirSync(DEMOS_DIR, { recursive: true, encoding: 'utf8' })
    .filter((name: string) => name.endsWith('.json'))
    .map((name: string) => name.replaceAll('\\', '/'))
    .filter((name: string) => name !== 'tests.json' && name !== 'evidence.json')
    .sort();
  const unregistered = onDisk.filter((name: string) => !(name in registry));

  // headless DOM 桩必须在 import Blockly 之前设置（与 scripts/verify-demo.ts 一致）
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/' });
  const globals = globalThis as DemoGlobals;
  globals.document = dom.window.document;
  globals.window = dom.window;
  globals.DOMParser = dom.window.DOMParser;
  globals.XMLSerializer = dom.window.XMLSerializer;
  globals.Node = dom.window.Node;
  globals.Element = dom.window.Element;

  const Blockly = (await import('blockly/core')).default ?? (await import('blockly/core'));
  const { setLocale } = await import('blockly/core');
  setLocale(await import('blockly/msg/en'));
  await import('blockly/blocks');
  await import('@/blocks');
  await import('@/generators/python');
  await import('@/generators/javascript');
  const { pythonGenerator } = await import('blockly/python');
  const { javascriptGenerator } = await import('blockly/javascript');

  const samples: Sample[] = [];
  const failures: Array<{ demo: string; error: string }> = [];

  for (const demo of registered) {
    const file = path.join(DEMOS_DIR, demo);
    if (!fs.existsSync(file)) {
      failures.push({ demo, error: '文件不存在' });
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');

    const runOnce = () => {
      const t0 = now();
      const json = JSON.parse(text);
      const t1 = now();
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(json, ws);
      const t2 = now();
      const py = pythonGenerator.workspaceToCode(ws) as string;
      const t3 = now();
      const js = javascriptGenerator.workspaceToCode(ws) as string;
      const t4 = now();
      const blocks = ws.getAllBlocks(false).length;
      ws.dispose();
      return { parseMs: t1 - t0, loadMs: t2 - t1, pyMs: t3 - t2, jsMs: t4 - t3, blocks, py, js };
    };

    try {
      runOnce(); // 预热，不计入
      const runs = Array.from({ length: Math.max(1, REPEAT) }, runOnce);
      const last = runs[runs.length - 1];
      const pyLines = countLines(last.py);
      const jsLines = countLines(last.js);
      samples.push({
        demo,
        blocks: last.blocks,
        parseMs: median(runs.map((r) => r.parseMs)),
        loadMs: median(runs.map((r) => r.loadMs)),
        pyMs: median(runs.map((r) => r.pyMs)),
        jsMs: median(runs.map((r) => r.jsMs)),
        pyLines: pyLines.nonEmpty,
        pyCodeLines: pyLines.total,
        jsLines: jsLines.nonEmpty,
        jsCodeLines: jsLines.total,
      });
    } catch (error) {
      failures.push({ demo, error: error instanceof Error ? error.message : String(error) });
    }
  }

  const col = (key: keyof Sample) => samples.map((s) => s[key] as number);
  const summary = {
    generatedAt: new Date().toISOString(),
    host: process.platform,
    node: process.version,
    repeat: REPEAT,
    registered: registered.length,
    measured: samples.length,
    failures,
    unregistered,
    totals: {
      blocks: col('blocks').reduce((a, b) => a + b, 0),
      pyLines: col('pyLines').reduce((a, b) => a + b, 0),
      jsLines: col('jsLines').reduce((a, b) => a + b, 0),
      loadMs: col('loadMs').reduce((a, b) => a + b, 0),
      pyMs: col('pyMs').reduce((a, b) => a + b, 0),
      jsMs: col('jsMs').reduce((a, b) => a + b, 0),
    },
    distribution: {
      loadMs: { median: median(col('loadMs')), p95: p95(col('loadMs')), max: Math.max(...col('loadMs')) },
      pyMs: { median: median(col('pyMs')), p95: p95(col('pyMs')), max: Math.max(...col('pyMs')) },
      jsMs: { median: median(col('jsMs')), p95: p95(col('jsMs')), max: Math.max(...col('jsMs')) },
      blocks: { median: median(col('blocks')), max: Math.max(...col('blocks')) },
      pyLines: { median: median(col('pyLines')), max: Math.max(...col('pyLines')) },
      jsLines: { median: median(col('jsLines')), max: Math.max(...col('jsLines')) },
    },
    samples,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const jsonPath = path.join(OUT_DIR, 'demo-ops.json');
  fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2) + '\n');

  const fmt = (n: number) => n.toFixed(2);
  const rows = [
    '| 工作区 | 积木 | 反序列化 ms | Python ms | JS ms | Python 行 | JS 行 |',
    '|---|---|---|---|---|---|---|',
    ...samples.map(
      (s) =>
        `| ${s.demo} | ${s.blocks} | ${fmt(s.loadMs)} | ${fmt(s.pyMs)} | ${fmt(s.jsMs)} | ${s.pyLines} | ${s.jsLines} |`,
    ),
  ];
  const d = summary.distribution;
  const md = [
    '# Demo 工作区操作成本（jsdom 无头测量）',
    '',
    `生成时间: ${summary.generatedAt} | Node ${summary.node} | 每项 ${REPEAT} 次取中位数（另有 1 次预热）`,
    '',
    `登记 ${summary.registered} 个，实测 ${summary.measured} 个，失败 ${failures.length} 个，未登记文件 ${unregistered.length} 个。`,
    '',
    '## 分布',
    '',
    '| 指标 | 中位数 | p95 | 最大值 |',
    '|---|---|---|---|',
    `| 反序列化 ms | ${fmt(d.loadMs.median)} | ${fmt(d.loadMs.p95)} | ${fmt(d.loadMs.max)} |`,
    `| Python 生成 ms | ${fmt(d.pyMs.median)} | ${fmt(d.pyMs.p95)} | ${fmt(d.pyMs.max)} |`,
    `| JS 生成 ms | ${fmt(d.jsMs.median)} | ${fmt(d.jsMs.p95)} | ${fmt(d.jsMs.max)} |`,
    `| 积木数 | ${d.blocks.median} | — | ${d.blocks.max} |`,
    `| Python 非空行 | ${d.pyLines.median} | — | ${d.pyLines.max} |`,
    `| JS 非空行 | ${d.jsLines.median} | — | ${d.jsLines.max} |`,
    '',
    `合计: 积木 ${summary.totals.blocks} | Python ${summary.totals.pyLines} 行 | JS ${summary.totals.jsLines} 行 | 反序列化 ${fmt(summary.totals.loadMs)} ms | 生成 ${fmt(summary.totals.pyMs + summary.totals.jsMs)} ms`,
    '',
  ];
  if (failures.length > 0) {
    md.push('## 失败', '', ...failures.map((f) => `- ${f.demo}: ${f.error}`), '');
  }
  if (unregistered.length > 0) {
    md.push('## 未登记文件（不计入汇总）', '', ...unregistered.map((n) => `- ${n}`), '');
  }
  md.push('## 逐项', '', ...rows, '');
  const mdPath = path.join(OUT_DIR, 'demo-ops.md');
  fs.writeFileSync(mdPath, md.join('\n'));

  console.log(`measured=${summary.measured}/${summary.registered} failures=${failures.length} unregistered=${unregistered.length}`);
  console.log(`json=${jsonPath}`);
  console.log(`md=${mdPath}`);
}

await main();
