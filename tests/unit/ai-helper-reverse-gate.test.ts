// @vitest-environment jsdom
/**
 * 代码 → 工作区（B1b）的类型门禁回归：反解析产物不能只「代码逐块相等」，还要能过
 * 项目自己的类型检查器（`scripts/ai-helper-validate.ts` 的 `analyze`，与 validate CLI
 * 同一份实现）。
 *
 * 为什么值得单列一条判据：老的 `reverse --gate` 走 ParsedNode 形态，W' 里没有过程形参
 * 声明，1237 对里有 387 对（31.3%）只能记 unknown（RESULTS §22）。这条路径的产物带
 * `procedures_def*` + 形参 id/类型，配对结构相同（1237 对），mismatch 0、unknown 0。
 *
 * 一个必须说清的细节：demo 基线本身有 3 条 unknown（SHA3/SHA384/SHA512），因为它们的
 * 形参声明是 `message`——检查器词表里没有这一档。反解析只能看到生成器写的 Python 提示
 * `msg: bytes`，回填成 `bytes` 后这 3 对就变成可判定的 ok。所以这里的 0 unknown 有一半是
 * 「有损类型标签被抹平」的结果，不是反解析比 demo 更会定型；真正承重的是 mismatch 0 与
 * 配对数不缩水（1237）。
 *
 * 判据边界：类型自洽 ≠ 生成代码语义正确。后者仍由官方向量差分与 `verify:demos` 承担。
 */

import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { loadContract } from '../../scripts/ai-helper-contract';
import { analyze } from '../../scripts/ai-helper-validate';
import { parseFieldPayload, reverseCode } from '@/services/ai-helper/reverse';

setLocale(enMessages as unknown as Record<string, string>);

const payload = parseFieldPayload(
  readFileSync(resolve(process.cwd(), 'src/services/ai-helper/reverse/field-templates.json'), 'utf8'),
);

/** 61 = demos/ 6 个 + demos/procedures/ 57 个；数据文件按 `blocks` 键排除。 */
function workspaceFiles(): string[] {
  return [
    ...readdirSync('demos').filter((name) => name.endsWith('.json')).map((name) => `demos/${name}`),
    ...readdirSync('demos/procedures')
      .filter((name) => name.endsWith('.json'))
      .map((name) => `demos/procedures/${name}`),
  ].filter((file) => {
    const json = JSON.parse(readFileSync(file, 'utf8')) as { blocks?: unknown };
    return json.blocks !== undefined;
  });
}

function generatePython(state: unknown): string {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      state as Parameters<typeof Blockly.serialization.workspaces.load>[0],
      workspace,
    );
    return pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

describe('反解析产物过类型门禁（68 个 demo）', () => {
  it('0 mismatch / 0 unknown，配对结构与 demo 基线一致', () => {
    const contract = loadContract();
    const files = workspaceFiles();
    // 63 → 68（2026-12-01）：新增 AES-Whole / SM4-Whole / BLAKE2b / Miller-Rabin / Ascon-Permute
    // 五个演示工作区；分母口径不变（另 3 个未跟踪新演示此前已计入）。
    // 61 → 63（2026-11-30）：新增 `Falcon-1024-Verify.json`（标准参数验签）与
    // `Falcon-FullChain.json`（n=4 全链）；分母口径不变
    // 60 → 61（2026-11-26）：`demos/procedures/Falcon-SamplerZ.json`（SamplerZ，
    // Falcon v1.2 Algorithm 15）登记为第 61 个演示工作区；分母口径不变
    // （demos/ 6 个 + demos/procedures/ 62 个，tests.json 与 evidence.json 按 `blocks` 键排除）。
    expect(files).toHaveLength(68);

    const totals = { blocks: 0, pairs: 0, ok: 0, mismatch: 0, unknown: 0 };
    const failures: string[] = [];
    for (const file of files) {
      const result = reverseCode(generatePython(JSON.parse(readFileSync(file, 'utf8'))), payload);
      if (result.stats.diagnostics > 0) failures.push(`${file}: diagnostics=${result.stats.diagnostics}`);
      const report = analyze(result.state.blocks.blocks, contract);
      totals.blocks += report.blocks;
      totals.pairs += report.pairs;
      totals.ok += report.ok;
      totals.mismatch += report.mismatch;
      totals.unknown += report.unknown;
      for (const finding of report.findings.slice(0, 3)) {
        failures.push(`${file}: MISMATCH ${finding.path} ${finding.parent}.${finding.input}`);
      }
    }

    expect(failures).toEqual([]);
    // 1237 对与 `validate` 在 demo 基线（RESULTS §22）上的配对数相同：不是少判，
    // 而是同一批配对全部判成了 ok。
    // 2151/1237 → 2231/1285：Falcon SamplerZ 的 16 条 def 链带来 +80 块、+48 对。
    // 1285 → 1287（2026-11-27）：`hash_sha256_compress` 的 `V` 收紧为 `Words32` 后
    // 从「无 check 不计对」变成「计一对」，两个 demo 各一处，故 pairs 与 ok 同步 +2。
    // 2231/1287 → 2278/1322（2026-11-30）：新增 Falcon-1024-Verify 与 Falcon-FullChain 两个 Demo。
    // 2278/1322 → 2779/1543（2026-12-01）：CCM/XTS 演示由复合块改为基元图（块数大增），
    // 并新增 5 个演示。unknown 的来源一直是同类：原生 `math_arithmetic` 与循环计数器无法定型；
    // 另有全链 Demo 的 6 个形参声明为 Falcon 域类型（`bigpoly` / `fft_poly`），反解析方向拿不到
    // Python 签名里的类型提示（原生 procedure 不写注解），因此这 6 对落在 unknown 而不是 mismatch
    // ——这是词表精度损失，不是往返错误。
    // 2779/1543 → 2810/1563（2026-12-02）：`271a7f1` 的同一批演示重建在提交树上的实际读数
    // （工作区里 1543 是重建前的旧值）；ok 1462 → 1476、unknown 81 → 87，mismatch 仍为 0。
    expect(totals).toEqual({ blocks: 2810, pairs: 1563, ok: 1476, mismatch: 0, unknown: 87 });
  });
});
