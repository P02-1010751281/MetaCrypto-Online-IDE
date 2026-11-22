/**
 * V1「结构保真」判据（C 路）：C AST 的构造计数 vs 工作区里**实际落出的块**计数。
 *
 * 两侧口径按 `ir.ts` 文件头的映射约定归一，每一行都把公式写在 `formula` 里，便于人工复核：
 *   - `ctrl_range` 吸收规范 for 的初始化、步进与比较：赋值 +2（声明式初始化只 +1）、
 *     比较 +1、二元运算 +1；
 *   - 局部数组合成初值会给工作区凭空加 `variables_set`：用 `synthesized` 减掉；
 *   - C 的 `subscriptReads` 把赋值目标的那个下标节点也算一次读：工作区侧补 `setIndex` 条数。
 *
 * 判据只看「少没少」：少一个 `for`、少一次下标读、把 `^` 落成 `|`，对应行立刻红。
 * 它不评判块的坐标、id 或字段默认值。
 */

import type { SerializedBlock, SerializedWorkspace } from '../serialize';
import type { CToIrResult } from './ir';
import type { CParseResult } from './types';

/** 块字段 OP → C 运算符（只列 C 样本会产出的那些）。 */
const OP_FROM_FIELD: Record<string, string> = {
  ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/',
  AND: '&', OR: '|', XOR: '^', LEFT_SHIFT: '<<', RIGHT_SHIFT: '>>',
  EQ: '==', NEQ: '!=', LT: '<', GT: '>', LTE: '<=', GTE: '>=',
};

/**
 * 64 位运算块的字段值 → C 运算符（C3.21）。
 *
 * 64 位族是另一套块类型（`u64_operation` / `i64_operation`），字段值与 32 位族不同名
 * （`SUB` / `MUL` / `SHL` …）。不折算的话，`x >> 32` 这类样本会让 `binop >>` 行从 1 掉到 0，
 * 而 C 侧明明有一次二元运算——V1 会把「落对了」读成「少落了」。
 */
const WIDE_OP_FROM_FIELD: Record<string, string> = {
  ADD: '+', SUB: '-', MUL: '*', DIV: '/', MOD: '%',
  AND: '&', OR: '|', XOR: '^', SHL: '<<', SHR: '>>',
};

const COMPARE_OPS = ['==', '!=', '<', '>', '<=', '>='];

export interface WorkspaceCounts {
  functions: number;
  returns: number;
  ranges: number;
  whiles: number;
  loops: number;
  ifs: number;
  compare: number;
  variablesSet: number;
  setIndex: number;
  getIndex: number;
  calls: number;
  binops: number;
  /** C 运算符 → 工作区出现次数（从块字段反推）。 */
  ops: Map<string, number>;
}

function childrenOf(block: SerializedBlock): SerializedBlock[] {
  const out: SerializedBlock[] = [];
  for (const input of Object.values(block.inputs ?? {})) out.push(input.block);
  if (block.next) out.push(block.next.block);
  return out;
}

/** 工作区状态 → 构造计数（纯 JSON 遍历，不需要 Blockly 实例）。 */
export function countWorkspace(state: SerializedWorkspace): WorkspaceCounts {
  const counts: WorkspaceCounts = {
    functions: 0,
    returns: 0,
    ranges: 0,
    whiles: 0,
    loops: 0,
    ifs: 0,
    compare: 0,
    variablesSet: 0,
    setIndex: 0,
    getIndex: 0,
    calls: 0,
    binops: 0,
    ops: new Map<string, number>(),
  };
  const bump = (op: string): void => {
    counts.ops.set(op, (counts.ops.get(op) ?? 0) + 1);
  };
  const walk = (block: SerializedBlock): void => {
    const op = typeof block.fields?.OP === 'string' ? block.fields.OP : '';
    switch (block.type) {
      case 'procedures_defreturn':
        counts.functions += 1;
        counts.returns += 1;
        break;
      case 'procedures_defnoreturn':
        counts.functions += 1;
        break;
      case 'ctrl_range':
        counts.ranges += 1;
        counts.loops += 1;
        break;
      case 'controls_for':
      case 'ctrl_iterate':
        counts.loops += 1;
        break;
      case 'controls_whileUntil':
        counts.whiles += 1;
        counts.loops += 1;
        break;
      case 'controls_if':
        counts.ifs += 1;
        break;
      case 'logic_compare':
      case 'u64_compare':
      case 'i64_compare':
        counts.compare += 1;
        counts.binops += 1;
        if (OP_FROM_FIELD[op]) bump(OP_FROM_FIELD[op]);
        break;
      case 'u64_operation':
      case 'i64_operation':
        counts.binops += 1;
        if (WIDE_OP_FROM_FIELD[op]) bump(WIDE_OP_FROM_FIELD[op]);
        break;
      case 'logic_operation':
        counts.binops += 1;
        bump(op === 'AND' ? '&&' : '||');
        break;
      case 'math_arithmetic':
      case 'bit_operation':
        counts.binops += 1;
        if (OP_FROM_FIELD[op]) bump(OP_FROM_FIELD[op]);
        break;
      case 'math_modulo':
        counts.binops += 1;
        bump('%');
        break;
      case 'variables_set':
        counts.variablesSet += 1;
        break;
      case 'lists_setIndex':
        counts.setIndex += 1;
        break;
      case 'lists_getIndex':
        counts.getIndex += 1;
        break;
      case 'procedures_callreturn':
      case 'procedures_callnoreturn':
        counts.calls += 1;
        break;
      default:
        break;
    }
    childrenOf(block).forEach(walk);
  };
  state.blocks.blocks.forEach(walk);
  return counts;
}

export interface ParityRow {
  construct: string;
  /** C AST 侧读数。 */
  c: number;
  /** 工作区块侧按归一公式折算后的期望值。 */
  derived: number;
  ok: boolean;
  /** 归一公式（人工复核用）。 */
  formula: string;
}

export interface ParityReport {
  rows: ParityRow[];
  ok: boolean;
  counts: WorkspaceCounts;
}

/** 按映射约定把工作区读数折算成「C 侧应有的读数」，逐项与 C AST 对照。 */
export function compareParity(
  parsed: CParseResult,
  mapping: CToIrResult,
  state: SerializedWorkspace,
): ParityReport {
  const c = parsed.constructCounts;
  const w = countWorkspace(state);
  const absorbedAssigns = mapping.rangeInits.assigned * 2 + mapping.rangeInits.declared;
  const synthBinops = Object.values(mapping.synthBinops).reduce((sum, n) => sum + n, 0);
  // C3.21：`if (x)` / `x && y` 里的 64 位值要落成 `≠ 0` 的 64 位比较，C 里没有这个构造。
  const synthCompares = mapping.synthCompares;
  // C3.44：`memcpy` 承接成「按字节循环拷贝」——C 侧没有这个循环，工作区多出 ctrl_range、
  // 一次下标读与一次下标写；那条调用的 C 侧计数也要在这次归一中留着。
  const synthRanges = mapping.synthRanges;
  // C3.45：`memset` 同样合成一个循环，但值是字面量——只有下标写，没有下标读。
  const memsetRanges = mapping.memsetRanges;
  // 两种合成循环在「循环 / 赋值 / 写」三行上折算相同，只在 `indexReads` 上差一次读。
  const synthLoops = synthRanges + memsetRanges;
  // 被整体丢弃的语句（每条都有诊断）按 AST 足迹加回 C 侧读数：漏记一条，对应行就红。
  const d = mapping.dropped;
  const rows: ParityRow[] = [];
  const row = (construct: string, cCount: number, derived: number, formula: string): void => {
    rows.push({ construct, c: cCount, derived, ok: cCount === derived, formula });
  };

  row('functions', c.functions, w.functions + d.functions, 'procedure 定义块 + 被丢弃语句里的函数（不应出现）');
  row('returns', c.returns, w.returns + d.returns, 'procedures_defreturn 的 RETURN 口 + 被丢弃语句里的 return');
  row('for', c.for, w.ranges - synthLoops + d.for, 'ctrl_range − memcpy / memset 合成的循环 + 被丢弃语句里的 for');
  row('while', c.while, w.whiles + d.while, 'controls_whileUntil + 被丢弃语句里的 while');
  row('loops', c.for + c.while, w.loops - synthLoops + d.for + d.while, '循环块 − memcpy / memset 合成的循环 + 被丢弃语句里的循环');
  row('branches', c.if, w.ifs + d.if, 'controls_if + 被丢弃语句里的分支');
  row(
    'assignments',
    c.assignments,
    w.variablesSet + w.setIndex - synthLoops + absorbedAssigns - mapping.synthesized - mapping.declInits + d.assignments,
    'variables_set + lists_setIndex − memcpy / memset 合成的循环体赋值 + (for 初始化与步进 × 2，声明式 × 1) − 合成数组初值 − 声明式初始化（C 算 declaration）',
  );
  row(
    'indexReads',
    c.subscriptReads,
    w.getIndex + w.setIndex - mapping.indexAugmented - synthRanges * 2 - memsetRanges + d.subscriptReads,
    'lists_getIndex + lists_setIndex − 下标复合赋值（它的目标读已由合成读计入）− memcpy 合成的读/写各一次 − memset 合成的写',
  );
  row('indexWrites', c.subscriptWrites, w.setIndex - synthLoops + d.subscriptWrites, 'lists_setIndex − memcpy / memset 合成的写 + 被丢弃语句里的下标写');
  row(
    'calls',
    c.calls,
    w.calls + d.calls + mapping.consumedCalls + mapping.sizeofFolds,
    'procedures_call* + 被丢弃语句里的调用 + 被 memcpy / memset 循环吸收的调用 + 被 sizeof 折成常量的调用',
  );
  const cCompares = COMPARE_OPS.reduce((sum, op) => sum + (c.binaryByOp[op] ?? 0), 0);
  row(
    'compares',
    cCompares,
    w.compare + w.ranges - synthLoops + COMPARE_OPS.reduce((sum, op) => sum + (d.binaryByOp[op] ?? 0), 0) - synthCompares,
    'logic_compare + ctrl_range（吸收 for 的比较）− memcpy / memset 合成的循环 + 被丢弃语句里的比较 − 64 位布尔语境合成的比较（C 不算它）',
  );
  row(
    'binaryOps',
    c.binaryOps,
    w.binops + w.ranges - synthLoops - synthBinops - synthCompares + d.binaryOps,
    '算术/位/取模/比较块 + ctrl_range（吸收 for 的比较）− memcpy / memset 合成的循环 − 复合赋值 / 自增自减 / 显式窄化转换合成出的二元运算（C 不算它）',
  );

  for (const op of Object.keys(c.binaryByOp).sort()) {
    const absorbed = op === '<' ? w.ranges - synthLoops : 0;
    // 合成的 64 位布尔比较一律是 `OP: '!='`（`≠ 0`）。
    const synth = (mapping.synthBinops[op] ?? 0) + (op === '!=' ? synthCompares : 0);
    row(
      `binop ${op}`,
      c.binaryByOp[op],
      (w.ops.get(op) ?? 0) + absorbed - synth + (d.binaryByOp[op] ?? 0),
      [absorbed ? `ctrl_range × ${absorbed}` : '', synth ? `合成（复合赋值 / 窄化掩码）× ${synth}` : '']
        .filter(Boolean).join(' + ') || '分算子块',
    );
  }

  return { rows, ok: rows.every((item) => item.ok), counts: w };
}
