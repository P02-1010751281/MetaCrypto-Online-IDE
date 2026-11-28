// @vitest-environment jsdom
/**
 * Falcon ApproxExp / BerExp 块契约（Falcon Specification v1.2 §3.9.3，Algorithm 13 / 14）。
 *
 * 判据分四层，分别给不同证据：
 *   1. **块签名**：`X`（Number）/ `CCS`（Number）→ `U64`；`X` / `CCS` / `RANDOMBYTES`（Bytes）
 *      → `Number`。两个块类型都在 `FALCON_BEREXP_BLOCK_TYPES` 里，且两个生成器都有入口。
 *   2. **已知答案**：期望值由**独立的标准库 Python 参考实现**（整数运算 + 原文系数表）
 *      预先算出后写死；同一文件里再实跑一遍该参考，证明写死的值不是由被测生成器反推的。
 *   3. **跨语言同值**：JavaScript 侧用 BigInt，Python 侧用任意精度 int，两套实现给出同一个
 *      十进制串。U64 一律转成字符串比较，避免 JSON 对 2^53 以上整数丢精度。
 *   4. **性质与非法输入**：`ccs = 0` 时 ApproxExp 恒为 0、`x = 0, ccs = 1` 时为 2^63；
 *      BerExp 只返回 0/1；字节不足时 JS 抛 `RangeError`、Python 抛 `ValueError`。
 *
 * BerExp 的向量按「z 的最高字节 → 最低字节」设计：前几个字节与 z 相同、靠后面的字节决定
 * 返回值，这样能压到「逐字节消费、相等才继续」这条规则；其中两组把 s 压到 63 的封顶分支。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon';
import '@/blocks/falcon/berexp';
import '@/blocks/int64';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/javascript/falcon/berexp';
import '@/generators/javascript/int64';
import '@/generators/python';
import '@/generators/python/falcon';
import '@/generators/python/falcon/berexp';
import '@/generators/python/int64';
import { FALCON_BEREXP_BLOCK_TYPES } from '@/blocks/falcon/berexp';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/** 一块待测调用：块类型 + 三个输入端口的文本表达式（RANDOMBYTES 用十六进制串给）。 */
type ProbeCase = {
  type: 'falcon_approx_exp' | 'falcon_ber_exp';
  x: string;
  ccs: string;
  rb?: string;
};

function connectValue(
  workspace: Blockly.Workspace,
  block: Blockly.Block,
  name: string,
  expression: string,
): void {
  const value = workspace.newBlock('data_value');
  value.setFieldValue(expression, 'NUM');
  block.getInput(name)!.connection!.connect(value.outputConnection!);
}

function bytesLiteral(language: 'javascript' | 'python', hex: string): string {
  const bytes = (hex.match(/../g) ?? []).map((pair) => `0x${pair}`).join(', ');
  return language === 'javascript' ? `Uint8Array.from([${bytes}])` : `bytes([${bytes}])`;
}

/**
 * 每个 case 建一个 procedure（`P0`, `P1`, …），返回整段生成代码。
 * 表达式直接写在顶层会被生成器当成语句丢弃，所以包一层函数让调用成为返回值。
 */
function buildProgram(language: 'javascript' | 'python', cases: ProbeCase[]): string {
  const workspace = new Blockly.Workspace();
  try {
    cases.forEach((item, index) => {
      const definition = workspace.newBlock('procedures_defreturn');
      definition.setFieldValue(`P${index}`, 'NAME');
      const call = workspace.newBlock(item.type);
      connectValue(workspace, call, 'X', item.x);
      connectValue(workspace, call, 'CCS', item.ccs);
      if (item.rb !== undefined) {
        connectValue(workspace, call, 'RANDOMBYTES', bytesLiteral(language, item.rb));
      }
      definition.getInput('RETURN')!.connection!.connect(call.outputConnection!);
    });
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

/**
 * ApproxExp(0, 1) 接到 `u64_operation` 的加法上（加 0），验证 U64 输出与既有 64 位块族同一种表示。
 * 若输出口给的是 Number，2^63 这一位会丢，加法块回读出的值就对不上。
 */
function buildU64AddProgram(language: 'javascript' | 'python'): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('P0', 'NAME');
    const add = workspace.newBlock('u64_operation');
    add.setFieldValue('ADD', 'OP');
    const approx = workspace.newBlock('falcon_approx_exp');
    connectValue(workspace, approx, 'X', '0');
    connectValue(workspace, approx, 'CCS', '1');
    add.getInput('A')!.connection!.connect(approx.outputConnection!);
    const zero = workspace.newBlock('u64_number');
    zero.setFieldValue('0', 'NUM');
    add.getInput('B')!.connection!.connect(zero.outputConnection!);
    definition.getInput('RETURN')!.connection!.connect(add.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

/** 每个结果都转成字符串：U64 在两侧分别是 BigInt 与 int，字符串比较才不受精度影响。 */
function runJs(program: string, count: number): string[] {
  const driver = Array.from({ length: count }, (_, index) => `String(P${index}())`).join(', ');
  return new Function(`${program}\nreturn [${driver}];`)() as string[];
}

function runPy(program: string, count: number): string[] {
  const driver = Array.from({ length: count }, (_, index) => `str(P${index}())`).join(', ');
  const dir = mkdtempSync(join(tmpdir(), 'falcon-berexp-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\nimport json\nprint(json.dumps([${driver}]))\n`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim()) as string[];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 只跑 `P0`，把异常类型作为字符串返回；抛出未列出的异常会让子进程非零退出。 */
function runPyOutcome(program: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-berexp-'));
  try {
    const file = join(dir, 'probe.py');
    const tail = [
      'import json',
      'try:',
      '    print(json.dumps(str(P0())))',
      'except ValueError:',
      '    print(json.dumps("ValueError"))',
      'except TypeError:',
      '    print(json.dumps("TypeError"))',
      '',
    ].join('\n');
    writeFileSync(file, `${program}\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return (JSON.parse(stdout.trim()) as string).toString();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * 已知答案：由独立 Python 参考实现（只用标准库、整数运算、原文 C 表写死）算出。
 * x = 0 一行是原文注明的例外（循环结束时 y = 2^63），其余行覆盖 ccs = 0、ccs = 1 与中间值。
 */
const APPROX_EXP_VECTORS: Array<{ x: string; ccs: string; expected: string }> = [
  { x: '0', ccs: '1', expected: '9223372036854775808' },
  { x: '0', ccs: '0', expected: '0' },
  { x: '0.6931471805599453', ccs: '1', expected: '4611686018427389640' },
  { x: '0.6931471805599453', ccs: '0.25', expected: '1152921504606847410' },
  { x: '0.5', ccs: '0.5', expected: '2797128963144290736' },
  { x: '0.25', ccs: '1', expected: '7183169364861395488' },
  { x: '0.125', ccs: '0.75', expected: '6104697940432285209' },
  { x: '0.3333333333333333', ccs: '0.9', expected: '5947951368129472915' },
];

/** BerExp 向量：x、ccs、随机字节（十六进制）→ 0/1。 */
const BER_EXP_VECTORS: Array<{ x: string; ccs: string; rb: string; expected: string }> = [
  { x: '0', ccs: '1', rb: 'ffffffffffffffff', expected: '0' },
  { x: '0', ccs: '1', rb: '0000000000000000', expected: '1' },
  { x: '0.5', ccs: '0.5', rb: '4da2cbf1be582360', expected: '0' },
  { x: '0.5', ccs: '0.5', rb: '4da2cbf1be58235e', expected: '1' },
  { x: '1', ccs: '1', rb: '5e2d58d8b3bcd720', expected: '0' },
  { x: '1', ccs: '1', rb: '5e2d58d8b3bcd71e', expected: '1' },
  { x: '10', ccs: '1', rb: '0002f9af36ac8f93', expected: '0' },
  { x: '10', ccs: '1', rb: '0002f9af36ac8f91', expected: '1' },
  { x: '100', ccs: '1', rb: '0000000000000001', expected: '0' },
  { x: '100', ccs: '1', rb: '0000000000000000', expected: '1' },
  { x: '0', ccs: '0', rb: '0000000000000000', expected: '1' },
  { x: '0', ccs: '0', rb: 'ffffffffffffffff', expected: '0' },
  { x: '0.5', ccs: '0.5', rb: '4da2cbf1be58235f', expected: '0' },
];

function approxCases(): ProbeCase[] {
  return APPROX_EXP_VECTORS.map((vector) => ({
    type: 'falcon_approx_exp',
    x: vector.x,
    ccs: vector.ccs,
  }));
}

function berCases(): ProbeCase[] {
  return BER_EXP_VECTORS.map((vector) => ({
    type: 'falcon_ber_exp',
    x: vector.x,
    ccs: vector.ccs,
    rb: vector.rb,
  }));
}

describe('falcon_approx_exp / falcon_ber_exp 块契约', () => {
  it('FALCON_BEREXP_BLOCK_TYPES 声明两个块类型', () => {
    expect(FALCON_BEREXP_BLOCK_TYPES).toEqual(['falcon_approx_exp', 'falcon_ber_exp']);
  });

  it('ApproxExp 端口：X / CCS 接受 Number，输出 U64', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_approx_exp');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.getInput('CCS')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.outputConnection!.getCheck()).toEqual(['U64']);
    } finally {
      workspace.dispose();
    }
  });

  it('BerExp 端口：X / CCS 接受 Number、RANDOMBYTES 接受 Bytes，输出 Number', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_ber_exp');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.getInput('CCS')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.getInput('RANDOMBYTES')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.outputConnection!.getCheck()).toEqual(['Number']);
    } finally {
      workspace.dispose();
    }
  });

  it('两个生成器都注册了两个块类型', () => {
    for (const type of FALCON_BEREXP_BLOCK_TYPES) {
      expect(typeof javascriptGenerator.forBlock[type], type).toBe('function');
      expect(typeof pythonGenerator.forBlock[type], type).toBe('function');
    }
  });

  it('ApproxExp 已知答案：八组定点值与独立参考实现一致（双语言）', () => {
    const expected = APPROX_EXP_VECTORS.map((vector) => vector.expected);
    const program = buildProgram('javascript', approxCases());
    const pyProgram = buildProgram('python', approxCases());
    expect(runJs(program, expected.length)).toEqual(expected);
    // Python 生成器只编译一份，两种调用共用同一个程序实例。
    expect(runPy(pyProgram, expected.length)).toEqual(expected);
  });

  it('ApproxExp 跨语言同值：U64 转十进制串逐项相同', () => {
    const cases = approxCases();
    const js = runJs(buildProgram('javascript', cases), cases.length);
    const py = runPy(buildProgram('python', cases), cases.length);
    expect(js).toEqual(py);
    expect(js.every((text) => /^(0|[1-9][0-9]*)$/.test(text))).toBe(true);
  });

  it('U64 表示与既有 u64_operation 块互通：结果直接参与 64 位加法', () => {
    // ApproxExp(0, 1) 恰好是 2^63，加 0 后仍是 2^63；若输出口给的是 Number，
    // 这一位会丢，加法块回读出的值就对不上。
    const expected = ['9223372036854775808'];
    expect(runJs(buildU64AddProgram('javascript'), 1)).toEqual(expected);
    expect(runPy(buildU64AddProgram('python'), 1)).toEqual(expected);
  });

  it('ApproxExp 性质：ccs = 0 恒为 0，x = 0 时为 2^63，其余落在 (0, 2^63)', () => {
    const zeroCases = ['0', '0.1', '0.34657359027997264', '0.6931471805599453'].map((x) => ({
      type: 'falcon_approx_exp' as const,
      x,
      ccs: '0',
    }));
    const zeros = runJs(buildProgram('javascript', zeroCases), zeroCases.length);
    expect(zeros).toEqual(['0', '0', '0', '0']);
    expect(runPy(buildProgram('python', zeroCases), zeroCases.length)).toEqual(zeros);

    const grid = ['0', '0.05', '0.2', '0.4', '0.6', '0.6931471805599453'].map((x) => ({
      type: 'falcon_approx_exp' as const,
      x,
      ccs: '1',
    }));
    const values = runJs(buildProgram('javascript', grid), grid.length).map((text) =>
      BigInt(text),
    );
    expect(values[0]).toBe(9223372036854775808n);
    for (const value of values.slice(1)) {
      expect(value > 0n && value < 9223372036854775808n).toBe(true);
    }
    // 同输入同输出：再跑一遍必须完全相同。
    expect(runJs(buildProgram('javascript', grid), grid.length)).toEqual(
      values.map((value) => value.toString()),
    );
  });

  it('ApproxExp 非法输入：x 越界或 ccs 越界时两侧都抛错', () => {
    const cases: ProbeCase[] = [
      { type: 'falcon_approx_exp', x: '-0.1', ccs: '1' },
      { type: 'falcon_approx_exp', x: '0.7', ccs: '1' },
      { type: 'falcon_approx_exp', x: '0.5', ccs: '1.5' },
      { type: 'falcon_approx_exp', x: '0.5', ccs: '-0.1' },
    ];
    for (const item of cases) {
      expect(() =>
        runJs(buildProgram('javascript', [item]), 1),
      ).toThrow();
      expect(runPyOutcome(buildProgram('python', [item])), `${item.x}/${item.ccs}`).toBe(
        'ValueError',
      );
    }
  });

  it('BerExp 已知答案：十三组随机字节向量与独立参考实现一致（双语言）', () => {
    const expected = BER_EXP_VECTORS.map((vector) => vector.expected);
    const js = runJs(buildProgram('javascript', berCases()), expected.length);
    const py = runPy(buildProgram('python', berCases()), expected.length);
    expect(js).toEqual(expected);
    expect(py).toEqual(expected);
  });

  it('BerExp 跨语言同值：十三组向量逐项相同且只取 0/1', () => {
    const cases = berCases();
    const js = runJs(buildProgram('javascript', cases), cases.length);
    const py = runPy(buildProgram('python', cases), cases.length);
    expect(js).toEqual(py);
    expect(new Set(js)).toEqual(new Set(['0', '1']));
  });

  it('BerExp 性质：同输入同输出，字节序列逐字节消费而非整体比较', () => {
    // 同一前缀、只改最后一个字节：前七个字节相等才轮到第八个比较。
    const prefix = '4da2cbf1be5823';
    const cases: ProbeCase[] = ['00', '5f', '60', 'ff'].map((tail) => ({
      type: 'falcon_ber_exp' as const,
      x: '0.5',
      ccs: '0.5',
      rb: `${prefix}${tail}`,
    }));
    const first = runJs(buildProgram('javascript', cases), cases.length);
    expect(first).toEqual(['1', '0', '0', '0']);
    expect(runJs(buildProgram('javascript', cases), cases.length)).toEqual(first);
    expect(runPy(buildProgram('python', cases), cases.length)).toEqual(first);
  });

  it('BerExp 非法输入：随机字节不足时 JS 抛 RangeError、Python 抛 ValueError', () => {
    const cases: ProbeCase[] = [
      { type: 'falcon_ber_exp', x: '0.5', ccs: '0.5', rb: '' },
      { type: 'falcon_ber_exp', x: '0.5', ccs: '0.5', rb: '4d' },
      { type: 'falcon_ber_exp', x: '0.5', ccs: '0.5', rb: '4da2cb' },
    ];
    for (const item of cases) {
      expect(() => runJs(buildProgram('javascript', [item]), 1)).toThrow(RangeError);
      expect(runPyOutcome(buildProgram('python', [item])), item.rb).toBe('ValueError');
    }
    // 阴性对照在本文件内：首字节就小于 z 的最高字节时不需要更多字节，不抛错。
    const oneByte: ProbeCase = { type: 'falcon_ber_exp', x: '0.5', ccs: '0.5', rb: '4c' };
    expect(runJs(buildProgram('javascript', [oneByte]), 1)).toEqual(['1']);
    expect(runPyOutcome(buildProgram('python', [oneByte]))).toBe('1');
  });

  it('BerExp 非法输入：x 为负或 ccs 越界时两侧都抛错', () => {
    const cases: ProbeCase[] = [
      { type: 'falcon_ber_exp', x: '-1', ccs: '1', rb: '0000000000000000' },
      { type: 'falcon_ber_exp', x: '0.5', ccs: '1.2', rb: '0000000000000000' },
    ];
    for (const item of cases) {
      expect(() => runJs(buildProgram('javascript', [item]), 1)).toThrow();
      expect(runPyOutcome(buildProgram('python', [item])), `${item.x}/${item.ccs}`).toBe(
        'ValueError',
      );
    }
  });

  it('写死的已知答案能被内嵌的独立参考实现重算出来', () => {
    const script = REFERENCE_SCRIPT.replace('__APPROX__', JSON.stringify(APPROX_EXP_VECTORS.map((v) => [Number(v.x), Number(v.ccs)]))).replace(
      '__BER__',
      JSON.stringify(BER_EXP_VECTORS.map((v) => [Number(v.x), Number(v.ccs), v.rb])),
    );
    const derived = JSON.parse(
      execFileSync(pythonCommand, ['-c', script], { encoding: 'utf8' }).trim(),
    ) as { approx: string[]; ber: string[] };
    expect(derived.approx).toEqual(APPROX_EXP_VECTORS.map((vector) => vector.expected));
    expect(derived.ber).toEqual(BER_EXP_VECTORS.map((vector) => vector.expected));
  });
});

/**
 * 独立参考实现：不经过本仓库任何生成器，只用 Python 标准库 + 原文 Algorithm 13/14。
 * 与生成代码的差异只在实现手段（`math.floor` vs `int()`）——两处对非负输入等价。
 */
const REFERENCE_SCRIPT = `
import json, math
COEF = [
    0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A, 0x0000171D939DE045,
    0x0000D00CF58F6F84, 0x000680681CF796E3, 0x002D82D8305B0FEA, 0x011111110E066FD0,
    0x0555555555070F00, 0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
    0x8000000000000000,
]
TWO63 = 1 << 63
LN2 = 0.6931471805599453

def approx_exp(x, ccs):
    y = COEF[0]
    z = int(math.floor(TWO63 * x))
    for u in range(1, 13):
        y = COEF[u] - ((z * y) >> 63)
    zc = int(math.floor(TWO63 * ccs))
    return (zc * y) >> 63

def ber_exp(x, ccs, rb):
    s = int(math.floor(x / LN2))
    r = x - s * LN2
    if r < 0:
        r = 0.0
    if s > 63:
        s = 63
    z = (2 * approx_exp(r, ccs) - 1) >> s
    pos = 0
    for i in range(56, -8, -8):
        w = rb[pos] - ((z >> i) & 0xFF)
        pos += 1
        if w != 0:
            return 1 if w < 0 else 0
    return 0

print(json.dumps({
    'approx': [str(approx_exp(x, ccs)) for x, ccs in __APPROX__],
    'ber': [str(ber_exp(x, ccs, bytes.fromhex(h))) for x, ccs, h in __BER__],
}))
`;
