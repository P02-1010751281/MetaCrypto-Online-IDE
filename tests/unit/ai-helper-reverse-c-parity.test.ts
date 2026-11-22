// @vitest-environment node
/**
 * C1 切片验收：产品里的 TS 解析器与 P3 的 `.mjs` 原型「同输入、同输出」。
 *
 * 判据不是「能跑」，而是逐字段相等：AST、V1 构造计数、调用点、诊断、预处理读数。
 * 原型仍在 `experiments/.../p3/lib/c-parse.mjs`，这里用 node 子进程现场跑它，
 * 所以是活的双实现比对，不是对着手抄的期望值。另加两道锚：
 *   - 6 份样本的 SHA-256 必须等于 SHA256SUMS 登记值（基线被换掉要红）；
 *   - KeyExpansion 的 V1 读数必须等于 P3 落盘的 `blocked-kokke-keyexpansion.json`。
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

import { parseC } from '@/services/ai-helper/reverse/c';

const ROOT = process.cwd();
const P3_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3');
const SAMPLES_DIR = resolve(P3_DIR, 'samples');
const PROTOTYPE = resolve(P3_DIR, 'lib/c-parse.mjs');
const KEYEXPANSION_BASELINE = resolve(P3_DIR, 'out/blocked-kokke-keyexpansion.json');

/** manifest.json 与 SHA256SUMS 登记的同一批样本（C1 验收面）。 */
const SAMPLE_FILES = [
  'jia-aes-round.c',
  'yi-aes-ecb.c',
  'bing-sm4-sbox.c',
  'kokke-shiftrows.c',
  'kokke-mixcolumns.c',
  'kokke-keyexpansion.c',
];

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * 样本的解析选项必须与 P3 的 V1 调用一致：`opaqueFunctions` 里的函数体按「整函数被块吸收」
 * 跳过（shiftrows / mixcolumns 的入口函数就是这样），不传就会把解引用当结构去解析。
 */
function sampleOptions(): Map<string, string[]> {
  const manifest = JSON.parse(readFileSync(resolve(SAMPLES_DIR, 'manifest.json'), 'utf8')) as {
    samples: Array<{ file: string; opaqueFunctions?: string[] }>;
  };
  return new Map(manifest.samples.map((s) => [s.file, s.opaqueFunctions ?? []]));
}

const OPTIONS = sampleOptions();

/** 用 node 跑 `.mjs` 原型，返回它的 `parseC` 输出（选项与 TS 侧逐项相同）。 */
function prototypeParse(sourcePath: string, opaqueFunctions: string[]): unknown {
  const script = [
    "import { readFileSync } from 'node:fs';",
    `import { parseC } from ${JSON.stringify(pathToFileURL(PROTOTYPE).href)};`,
    `const source = readFileSync(${JSON.stringify(sourcePath)}, 'utf8');`,
    `const opaqueFunctions = new Set(${JSON.stringify(opaqueFunctions)});`,
    'process.stdout.write(JSON.stringify(parseC(source, { opaqueFunctions })));',
  ].join('\n');
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(out) as unknown;
}

interface BaselineV1 {
  constructs: unknown;
  diagnostics: Array<{ kind: string; code: string; line: number }>;
  preprocessor: unknown;
}

describe('C1：TS 解析器与 .mjs 原型逐字段一致', () => {
  it('样本 SHA-256 与 manifest 登记值一致（基线没被换过）', () => {
    // manifest.json 是 V0 的唯一哈希真值表；SHA256SUMS 是辅助清单（只登记了先到的 4 份），
    // 因此以 manifest 为准，并额外核对 SHA256SUMS 里出现过的条目不得与 manifest 冲突。
    const manifest = JSON.parse(readFileSync(resolve(SAMPLES_DIR, 'manifest.json'), 'utf8')) as {
      samples: Array<{ file: string; sha256: string }>;
    };
    const truth = new Map(manifest.samples.map((s) => [s.file, s.sha256]));
    const sums = new Map<string, string>();
    for (const line of readFileSync(resolve(SAMPLES_DIR, 'SHA256SUMS'), 'utf8').trim().split('\n')) {
      const [hash, file] = line.trim().split(/\s+/);
      if (hash && file) sums.set(file, hash);
    }
    for (const file of SAMPLE_FILES) {
      expect(truth.get(file), `${file} 未在 manifest 登记`).toBeDefined();
      const actual = sha256(readFileSync(resolve(SAMPLES_DIR, file), 'utf8'));
      expect(actual, `${file} 与 manifest 哈希不符`).toBe(truth.get(file));
      const aux = sums.get(file);
      if (aux) expect(aux, `${file} 的 SHA256SUMS 与 manifest 冲突`).toBe(actual);
    }
  });

  it.each(SAMPLE_FILES)('%s：AST / 计数 / 调用点 / 诊断 / 预处理全相等', (file) => {
    const sourcePath = resolve(SAMPLES_DIR, file);
    const source = readFileSync(sourcePath, 'utf8');
    const opaqueFunctions = new Set(OPTIONS.get(file) ?? []);
    expect(parseC(source, { opaqueFunctions })).toEqual(prototypeParse(sourcePath, [...opaqueFunctions]));
  });

  it('KeyExpansion 的 V1 读数与 P3 落盘记录一致', () => {
    const baseline = JSON.parse(readFileSync(KEYEXPANSION_BASELINE, 'utf8')) as {
      pipeline: { v1: BaselineV1 };
    };
    const result = parseC(readFileSync(resolve(SAMPLES_DIR, 'kokke-keyexpansion.c'), 'utf8'));
    expect(result.constructCounts).toEqual(baseline.pipeline.v1.constructs);
    expect(result.diagnostics.map((d) => ({ kind: d.kind, code: d.code, line: d.line })))
      .toEqual(baseline.pipeline.v1.diagnostics.map((d) => ({ kind: d.kind, code: d.code, line: d.line })));
    expect(result.preprocessor).toEqual(baseline.pipeline.v1.preprocessor);
  });
});
