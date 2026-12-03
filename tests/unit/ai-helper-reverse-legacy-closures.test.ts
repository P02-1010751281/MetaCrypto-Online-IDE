// @vitest-environment jsdom
/**
 * 历史闭包别名回归（RESULTS §227；推翻了 §226 的「不做别名」结论）。
 *
 * 去重改名后 5 个 Python 闭包名从生成器消失。反解析在「代码没有生成器题头」时按
 * 「名单外即 procedure」兜底，而 `locateBlockCode` 也直接用这份名单决定从哪里开始是块代码。
 * 只删题头、不改顺序时，旧闭包后面恰好还排着仍在名单里的闭包，看不出问题；一旦用户/LLM
 * 调整函数顺序或裁掉后面的闭包，就会复现两类故障：
 *   - 0 诊断静默把旧闭包当 procedure（最小例：旧闭包 + 用户函数）；
 *   - 整份被误拒为 foreign-code（真实 ECDH 把 ecdh_shared_secret 排到旧闭包之前）。
 * 修法是把 5 个旧名作为「历史闭包别名」并入 `closure-names.json`（见 scripts/ai-helper-closures.ts）。
 *
 * fixtures 来自 `b0d691c~1` 那棵树的真实输出，由
 * `experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh` 重生成。
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseFieldPayload, reverseCode } from '@/services/ai-helper/reverse';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const FIXTURES = resolve(ROOT, 'tests/fixtures/legacy-closure-names');
const CLOSURES = (
  JSON.parse(readFileSync(resolve(ROOT, 'src/services/ai-helper/reverse/closure-names.json'), 'utf8')) as {
    closures: string[];
  }
).closures;

/** 去重后消失、现作为历史别名并入名单的 5 个 Python 闭包名 */
const LEGACY_CLOSURES = [
  'ecdh_point_add',
  'ecdh_point_mul',
  'ecdsa_point_add',
  'ecdsa_point_mul',
  'falconSamplerZ',
];

function stripDocstrings(code: string): string {
  return code
    .split('\n')
    .filter((line) => {
      const text = line.trim();
      return !(text === '"""' || text.startsWith('Crypto function: '));
    })
    .join('\n');
}

/** 模拟用户/LLM 调整函数顺序：把 ecdh_shared_secret 挪到所有 def 之前 */
function reorderSharedSecretFirst(code: string): string {
  const lines = code.split('\n');
  const defs: { name: string; start: number; end: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^def ([A-Za-z_]\w*)\(/.exec(lines[i]);
    if (match) defs.push({ name: match[1], start: i, end: lines.length });
  }
  for (let i = 0; i < defs.length; i++) {
    defs[i].end = i + 1 < defs.length ? defs[i + 1].start : lines.length;
  }
  const shared = defs.find((def) => def.name === 'ecdh_shared_secret');
  if (!shared) throw new Error('fixture 缺少 ecdh_shared_secret');
  const sharedLines = lines.slice(shared.start, shared.end);
  const rest = [...lines.slice(0, shared.start), ...lines.slice(shared.end)];
  return [...sharedLines, ...rest].join('\n');
}

function regenerate(state: unknown): string {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(state as never, workspace);
    return pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

interface RunResult {
  diagnostics: number;
  procedures: number;
  foreignCode: boolean;
  digest: string;
}

function run(code: string, closures: string[] = CLOSURES): RunResult {
  const payload = parseFieldPayload(
    readFileSync(resolve(ROOT, 'src/services/ai-helper/reverse/field-templates.json'), 'utf8'),
  );
  payload.closures = closures;
  const result = reverseCode(code, payload);
  const diagnostics = (result.state as unknown as { diagnostics: { reason: string }[] }).diagnostics;
  return {
    diagnostics: result.stats.diagnostics,
    procedures: result.stats.procedures,
    foreignCode: diagnostics.some((diag) => diag.reason === 'foreign-code'),
    digest: createHash('sha256').update(regenerate(result.state)).digest('hex'),
  };
}

/** 最小复现：旧闭包 + 用户函数（不含任何仍在名单里的闭包垫底） */
const MINIMAL_CODE = [
  'def ecdh_point_add(x, y):',
  '    return x + y',
  '',
  'def my_add(a: int, b: int) -> int:',
  '    return a + b',
  '',
].join('\n');

describe('历史闭包别名（RESULTS §227）', () => {
  it('ships the five legacy names as aliases', () => {
    for (const name of LEGACY_CLOSURES) expect(CLOSURES, name).toContain(name);
  });

  it.each([
    { name: 'ECDH', procedures: 1 },
    { name: 'ECDSA', procedures: 2 },
  ])('$name 旧输出：保留题头与删题头都能完整读出', ({ name, procedures }) => {
    for (const code of [
      readFileSync(resolve(FIXTURES, `${name}.py`), 'utf8'),
      stripDocstrings(readFileSync(resolve(FIXTURES, `${name}.py`), 'utf8')),
    ]) {
      const result = run(code);
      expect(result.procedures, name).toBe(procedures);
      expect(result.diagnostics, name).toBe(0);
      expect(result.foreignCode, name).toBe(false);
    }
  });

  it('ECDH 旧输出被重排（ecdh_shared_secret 提到最前）：仍能读出，不再误拒为 foreign-code', () => {
    // §226 曾据此得出「不可复现」；实际把顺序一换就翻车（Gemini-Neon 席 Case A，已复现）
    const code = reorderSharedSecretFirst(stripDocstrings(readFileSync(resolve(FIXTURES, 'ECDH.py'), 'utf8')));
    const result = run(code);
    expect(result.procedures).toBe(1);
    expect(result.diagnostics).toBe(0);
    expect(result.foreignCode).toBe(false);
  });

  it('最小例：旧闭包不再被静默当成 procedure（别名是唯一差异）', () => {
    const withoutLegacy = CLOSURES.filter((name) => !LEGACY_CLOSURES.includes(name));
    // 有别名：剥掉旧闭包，只剩用户函数
    expect(run(MINIMAL_CODE).procedures).toBe(1);
    // 去掉别名即可复现「0 诊断静默多出一个 procedure」的旧故障
    const broken = run(MINIMAL_CODE, withoutLegacy);
    expect(broken.procedures).toBe(2);
    expect(broken.diagnostics).toBe(0);
    expect(broken.foreignCode).toBe(false);
  });

  it('Falcon-1024-Verify 与 Falcon-FullChain 旧输出仍能读出（不含被删旧名，属空转对照）', () => {
    for (const name of ['Falcon-1024-Verify', 'Falcon-FullChain']) {
      const result = run(stripDocstrings(readFileSync(resolve(FIXTURES, `${name}.py`), 'utf8')));
      expect(result.foreignCode, name).toBe(false);
      expect(result.procedures, name).toBeGreaterThan(0);
    }
  });

  it('Falcon-SamplerZ：闭包工厂调用显式报诊断，删题头则整份拒绝（别名不改变该边界）', () => {
    const full = run(readFileSync(resolve(FIXTURES, 'Falcon-SamplerZ.py'), 'utf8'));
    expect(full.procedures).toBe(16);
    expect(full.diagnostics).toBeGreaterThan(0);
    expect(full.foreignCode).toBe(false);

    const stripped = run(stripDocstrings(readFileSync(resolve(FIXTURES, 'Falcon-SamplerZ.py'), 'utf8')));
    expect(stripped.procedures).toBe(0);
    expect(stripped.foreignCode).toBe(true);
  });
});
