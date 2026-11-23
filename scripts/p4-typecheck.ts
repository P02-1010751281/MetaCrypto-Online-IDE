/**
 * P4 工程值连接的契约审计：逐条已连接值输入做 ok / mismatch / unknown 三值比较，
 * 可判定者必须 0 mismatch，unknown 逐条输出两端并按「契约 check 缺失位置」归因。
 * unknown 不是相容证据，本脚本不据此声称类型相容。
 *
 * 复跑（隔离构建，不碰 verify:build / verify:all）：
 *   AIVERIFY_ENTRY=scripts/p4-typecheck.ts AIVERIFY_OUTDIR=dist-verify/p4 \
 *     npx vite build --config vite.verify.config.ts && node dist-verify/p4/p4-typecheck.js
 */
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import type { Block, Workspace } from 'blockly/core';
import { compatibility, inputCheck, loadContract, outputCheck } from './ai-helper-contract';

const projects = [
  ['SHA-256', 'project/sha256-multiblock.project.json'],
  ['CMAC', 'project-cmac/cmac-rfc4493.project.json'],
  ['CCM', 'project-ccm/ccm-appendix-c.project.json'],
];
const root = 'experiments/ai-helper-2026-11-14/p4/';
type Globals = typeof globalThis & { document: unknown; window: unknown; DOMParser: unknown; XMLSerializer: unknown; Node: unknown; Element: unknown };

async function main(): Promise<void> {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/' });
  const globals = globalThis as Globals;
  globals.document = dom.window.document;
  globals.window = dom.window;
  globals.DOMParser = dom.window.DOMParser;
  globals.XMLSerializer = dom.window.XMLSerializer;
  globals.Node = dom.window.Node;
  globals.Element = dom.window.Element;
  const Blockly = await import('blockly/core');
  Blockly.setLocale((await import('blockly/msg/en')) as unknown as Record<string, string>);
  await import('blockly/blocks');
  await import('@/blocks');
  await import('@/generators/python');
  await import('@/generators/javascript');
  const contract = loadContract();
  let failed = false;
  for (const [label, path] of projects) {
    const project = JSON.parse(readFileSync(root + path, 'utf8')) as { files: Array<{ name: string; workspace: string }> };
    const counts = { pairs: 0, ok: 0, mismatch: 0, unknown: 0, bothMissing: 0, inputMissing: 0, outputMissing: 0 };
    const edges = new Map<string, number>();
    for (const file of project.files) {
      const workspace: Workspace = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(JSON.parse(file.workspace), workspace);
      for (const block of workspace.getAllBlocks(false) as Block[]) {
        for (const input of block.inputList) {
          if (input.type !== 1) continue;
          const child = input.connection?.targetBlock();
          if (!child) continue;
          const expected = inputCheck(contract, block.type, input.name);
          const actual = outputCheck(contract, child.type);
          const verdict = compatibility(expected, actual);
          counts.pairs += 1;
          counts[verdict] += 1;
          if (verdict !== 'unknown') continue;
          if (!expected && !actual) counts.bothMissing += 1;
          else if (!expected) counts.inputMissing += 1;
          else counts.outputMissing += 1;
          const key = `${block.type}.${input.name} <- ${child.type} expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      workspace.dispose();
    }
    console.log(`${label} ${JSON.stringify(counts)}`);
    for (const [edge, count] of [...edges].sort(([a], [b]) => a.localeCompare(b))) console.log(`  ${count} ${edge}`);
    if (counts.pairs === 0 || counts.mismatch !== 0 || counts.unknown !== counts.bothMissing + counts.inputMissing + counts.outputMissing) failed = true;
  }
  // 正负对照确保契约比较器不是对所有连接返回 unknown。
  if (compatibility(['Bytes'], ['Bytes']) !== 'ok' || compatibility(['Bytes'], ['IntList']) !== 'mismatch') failed = true;
  if (failed) throw new Error('P4 类型判据失败：连接缺失、可判定类型冲突、未知分类不守恒或比较器失效');
  console.log('P4_TYPECHECK PASS；unknown 未验证，契约或工程变化时须重新复核');
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
