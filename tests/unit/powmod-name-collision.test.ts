// @vitest-environment jsdom
/**
 * JS 生成器里曾有两个同名 `powMod` 闭包：
 *   1. `nt_mod_pow` 块自己的——校验 safe integer / 指数非负 / 模数为正，BigInt 实现；
 *   2. 后量子辅助闭包（NTT/INTT 等）共用的 32 位版——不校验，乘法直接按 Number 求值。
 *
 * `provideFunction_` 按名去重且不覆盖已有定义：同一张图里谁先生成谁的定义生效。把
 * `pq_ntt` 排在 `nt_mod_pow` 前面，`nt_mod_pow` 的校验就会静默消失（指数 3.5 不再
 * 抛错；大指数/大模数走 32 位路径算错）。§224 修 XOF 时发现同类问题后，这里把
 * `nt_mod_pow` 的实现改名为 `ntPowMod`，两套实现各有其名。
 */
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';

import { javascriptGenerator } from 'blockly/javascript';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

/** 1000000007 是 nt_mod_pow 的下拉选项，也是 32 位实现的精度会失真的模数 */
const MODULUS = '1000000007';

function zeros256(): string {
  return `[${new Array(256).fill(0).join(',')}]`;
}

/**
 * 生成一段两语句的代码：`item = ntt(...)` 然后是 `item = pow(...)`，
 * 也就是 NTT 的值先被生成——历史上正是这个顺序让 32 位 `powMod` 抢先注册。
 */
function generatePqFirst(exponent: string): string {
  const workspace = new Blockly.Workspace();
  try {
    const ntt = workspace.newBlock('pq_ntt');
    const nttInput = workspace.newBlock('data_value');
    nttInput.setFieldValue(zeros256(), 'NUM');
    ntt.getInput('INPUT')!.connection!.connect(nttInput.outputConnection!);

    const pow = workspace.newBlock('nt_mod_pow');
    pow.setFieldValue(MODULUS, 'MODULUS');
    const base = workspace.newBlock('data_value');
    base.setFieldValue('-2', 'NUM');
    const exp = workspace.newBlock('data_value');
    exp.setFieldValue(exponent, 'NUM');
    pow.getInput('A')!.connection!.connect(base.outputConnection!);
    pow.getInput('B')!.connection!.connect(exp.outputConnection!);

    const first = workspace.newBlock('variables_set');
    first.getInput('VALUE')!.connection!.connect(ntt.outputConnection!);
    const second = workspace.newBlock('variables_set');
    second.getInput('VALUE')!.connection!.connect(pow.outputConnection!);
    first.nextConnection!.connect(second.previousConnection!);

    return javascriptGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

type RunResult = { ok: true; output: string } | { ok: false; stderr: string };

function runJavaScript(code: string): RunResult {
  try {
    const output = execFileSync(process.execPath, ['-e', `${code}\nconsole.log(item);`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, output: output.trim() };
  } catch (error) {
    return { ok: false, stderr: String((error as { stderr?: string | Buffer }).stderr ?? '') };
  }
}

function pythonModPow(exponent: string): number {
  return Number(
    execFileSync(pythonCommand, ['-c', `print(pow(-2, ${exponent}, ${MODULUS}))`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
  );
}

describe('nt_mod_pow 与后量子 powMod 不再同名（生成顺序无关）', () => {
  it('uses a distinct helper name for nt_mod_pow', () => {
    const code = generatePqFirst('4294967296');
    // nt_mod_pow 的校验版只注册一次，名字与后量子闭包不同
    expect(code.match(/function ntPowMod\(/g)).toHaveLength(1);
    expect(code).not.toMatch(/var ntPowMod = function/);
    // 后量子闭包仍叫 powMod（两套实现各有其名，按名去重不会互相覆盖）
    expect(code.match(/function powMod\(/g)).toHaveLength(1);
  });

  it('keeps the nt_mod_pow validation when a PQC block is generated first', () => {
    // 旧实现下这一条会静默返回数值而不是抛 RangeError
    const result = runJavaScript(generatePqFirst('3.5'));
    expect(result.ok, '指数 3.5 应当被拒绝').toBe(false);
    if (!result.ok) expect(result.stderr).toMatch(/expected safe integers/);
  });

  it('matches Python pow() for a 2^32 exponent with the PQC helper present', () => {
    // 32 位实现里 exp >>= 1 会把 2^32 截断成 0，返回 1
    const result = runJavaScript(generatePqFirst('4294967296'));
    expect(result.ok).toBe(true);
    if (result.ok) expect(Number(result.output)).toBe(pythonModPow('4294967296'));
  });
});
