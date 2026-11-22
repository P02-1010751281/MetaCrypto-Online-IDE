/**
 * AST 序列化 · 表达式 → 值块。
 *
 * 只输出已注册的块；IR 已经把不支持的在 IR 层挡掉（带诊断），这里的 null 只可能出现在
 * 空表达式或 IR bug 上。与 `blocks.ts` 的语句序列化共用块上下文（`block-ctx.ts`）。
 */

import type { SerializedBlock } from '../serialize';
import type { IrBinOp, IrExpr } from './ir';
import { type Ctx, callParams, newId, numBlock, varField } from './block-ctx';

const BITWISE_OP: Partial<Record<IrBinOp, string>> = {
  BIT_AND: 'AND',
  BIT_OR: 'OR',
  BIT_XOR: 'XOR',
  SHL: 'LEFT_SHIFT',
  SHR: 'RIGHT_SHIFT',
};

const ARITHMETIC_OP: Partial<Record<IrBinOp, string>> = {
  ADD: 'ADD',
  MINUS: 'MINUS',
  MULTIPLY: 'MULTIPLY',
  DIVIDE: 'DIVIDE',
  POWER: 'POWER',
};

/**
 * 64 位宽度转换（C3.21）：来源 → 目标的块类型。来源/目标相同时没有块（映射层不会产出
 * 这种节点），这里回落原值。
 */
const WIDE_CONVERSIONS: Record<string, string> = {
  'number->u64': 'u64_from_u32',
  'number->i64': 'i64_from_i32',
  'u64->number': 'u32_from_u64',
  'i64->number': 'i32_from_i64',
  'i64->u64': 'u64_from_i64',
  'u64->i64': 'i64_from_u64',
};


/** 表达式 → 值块。IR 已经把不支持的都挡掉了，这里的 null 只可能出现在空表达式上。 */
function exprBlock(expr: IrExpr, ctx: Ctx): SerializedBlock | null {
  switch (expr.kind) {
    case 'num': {
      // >2^53 的精确大整数用 `data_value`：它的两支生成器在 `parseFloat` 不能逐字还原时
      // 直接返回原文，`math_number` 会先过 `Number` 丢精度。
      const exact = /^(0|[1-9][0-9]*)$/.test(expr.value) && !Number.isSafeInteger(Number(expr.value));
      return exact
        ? { type: 'data_value', id: newId(ctx), fields: { NUM: expr.value } }
        : numBlock(ctx, expr.value);
    }
    case 'str':
      return { type: 'text', id: newId(ctx), fields: { TEXT: expr.value } };
    case 'bool':
      return {
        type: 'logic_boolean',
        id: newId(ctx),
        fields: { BOOL: expr.value ? 'TRUE' : 'FALSE' },
      };
    case 'none':
      return { type: 'logic_null', id: newId(ctx) };
    case 'name':
      return { type: 'variables_get', id: newId(ctx), fields: varField(ctx, expr.name) };
    case 'neg': {
      const operand = exprBlock(expr.operand, ctx);
      if (!operand) return null;
      return {
        type: 'math_single',
        id: newId(ctx),
        fields: { OP: 'NEG' },
        inputs: { NUM: { block: operand } },
      };
    }
    case 'not': {
      const operand = exprBlock(expr.operand, ctx);
      if (!operand) return null;
      return { type: 'logic_negate', id: newId(ctx), inputs: { BOOL: { block: operand } } };
    }
    case 'bitnot': {
      // C3.15：产品里已有 32 位按位取反块（两生成器都出 `(~a) & 0xFFFFFFFF` / `>>> 0`）。
      const operand = exprBlock(expr.operand, ctx);
      if (!operand) return null;
      return { type: 'bit_not32', id: newId(ctx), inputs: { A: { block: operand } } };
    }
    case 'binop': {
      const left = exprBlock(expr.left, ctx);
      const right = left ? exprBlock(expr.right, ctx) : null;
      if (!left || !right) return null;
      const bitwise = BITWISE_OP[expr.op];
      if (bitwise) {
        return {
          type: 'bit_operation',
          id: newId(ctx),
          fields: { OP: bitwise },
          inputs: { A: { block: left }, B: { block: right } },
        };
      }
      if (expr.op === 'MOD') {
        return {
          type: 'math_modulo',
          id: newId(ctx),
          inputs: { DIVIDEND: { block: left }, DIVISOR: { block: right } },
        };
      }
      const op = ARITHMETIC_OP[expr.op];
      if (!op) {
        ctx.diagnostics.push({ text: '表达式', reason: 'unsupported', detail: `没有对应运算符块：${expr.op}` });
        return null;
      }
      return {
        type: 'math_arithmetic',
        id: newId(ctx),
        fields: { OP: op },
        inputs: { A: { block: left }, B: { block: right } },
      };
    }
    case 'compare': {
      const left = exprBlock(expr.left, ctx);
      const right = left ? exprBlock(expr.right, ctx) : null;
      if (!left || !right) return null;
      return {
        type: 'logic_compare',
        id: newId(ctx),
        fields: { OP: expr.op },
        inputs: { A: { block: left }, B: { block: right } },
      };
    }
    case 'boolop': {
      const left = exprBlock(expr.left, ctx);
      const right = left ? exprBlock(expr.right, ctx) : null;
      if (!left || !right) return null;
      return {
        type: 'logic_operation',
        id: newId(ctx),
        fields: { OP: expr.op },
        inputs: { A: { block: left }, B: { block: right } },
      };
    }
    case 'list': {
      const items: SerializedBlock[] = [];
      for (const item of expr.items) {
        const block = exprBlock(item, ctx);
        if (!block) return null;
        items.push(block);
      }
      if (!items.length) return { type: 'lists_create_empty', id: newId(ctx) };
      const inputs: Record<string, { block: SerializedBlock }> = {};
      items.forEach((block, index) => {
        inputs[`ADD${index}`] = { block };
      });
      return {
        type: 'lists_create_with',
        id: newId(ctx),
        extraState: { itemCount: items.length },
        inputs,
      };
    }
    case 'listRepeat': {
      // 原生 `lists_repeat`：Python 生成 `[item] * count`（见 blockly 的 lists 生成器）。
      // 数量走一个普通 `math_number` 子块，用户点开就能改，与手搭的块没有区别。
      const item = exprBlock(expr.item, ctx);
      if (!item) return null;
      return {
        type: 'lists_repeat',
        id: newId(ctx),
        inputs: { ITEM: { block: item }, NUM: { block: numBlock(ctx, String(expr.count)) } },
      };
    }
    case 'sboxTable':
      // 只给 extraState：`loadExtraState` 会按预设填 16×16 网格并把 1D 列表交给生成器，
      // 与用户手选同名预设的结果逐字节一致（数据来自 `SBOX_PRESETS`，不另抄一份）。
      return {
        type: 'sbox',
        id: newId(ctx),
        extraState: { row: 16, col: 16, output_format: '1d', preset: expr.preset },
      };
    case 'intList':
      // 只给 extraState：`loadExtraState` 按 shape 建网格、按 data 填单元格；生成器输出扁平列表。
      return {
        type: 'data_int_list',
        id: newId(ctx),
        extraState: { shape: expr.shape, data: expr.data },
      };
    case 'index': {
      const value = exprBlock(expr.value, ctx);
      const at = value ? exprBlock(expr.at, ctx) : null;
      if (!value || !at) return null;
      return {
        type: 'lists_getIndex',
        id: newId(ctx),
        fields: { MODE: 'GET', WHERE: 'FROM_START' },
        inputs: { VALUE: { block: value }, AT: { block: at } },
      };
    }
    case 'int64':
      // C3.21：字面量按原文进字段（`0xFFFFFFFFFFFFFFFF` 已由映射层换成规范十进制）。
      return {
        type: expr.signed ? 'i64_number' : 'u64_number',
        id: newId(ctx),
        fields: { NUM: expr.value },
      };
    case 'int64op': {
      const left = exprBlock(expr.left, ctx);
      const right = left ? exprBlock(expr.right, ctx) : null;
      if (!left || !right) return null;
      return {
        type: expr.signed ? 'i64_operation' : 'u64_operation',
        id: newId(ctx),
        fields: { OP: expr.op },
        inputs: { A: { block: left }, B: { block: right } },
      };
    }
    case 'int64not': {
      const operand = exprBlock(expr.value, ctx);
      if (!operand) return null;
      return {
        type: expr.signed ? 'i64_not' : 'u64_not',
        id: newId(ctx),
        inputs: { A: { block: operand } },
      };
    }
    case 'int64compare': {
      const left = exprBlock(expr.left, ctx);
      const right = left ? exprBlock(expr.right, ctx) : null;
      if (!left || !right) return null;
      return {
        type: expr.signed ? 'i64_compare' : 'u64_compare',
        id: newId(ctx),
        fields: { OP: expr.op },
        inputs: { A: { block: left }, B: { block: right } },
      };
    }
    case 'int64conv': {
      const value = exprBlock(expr.value, ctx);
      if (!value) return null;
      const type = WIDE_CONVERSIONS[`${expr.from}->${expr.to}`];
      if (!type) return value;
      return { type, id: newId(ctx), inputs: { A: { block: value } } };
    }
    case 'int32load': {
      // C3.30：`u32_load`（ORDER 是字段，BYTES 是 IntList，OFFSET 是 Number；输出是 Number）。
      const list = exprBlock(expr.list, ctx);
      const at = list ? exprBlock(expr.offset, ctx) : null;
      if (!list || !at) return null;
      return {
        type: 'u32_load',
        id: newId(ctx),
        fields: { ORDER: expr.order },
        inputs: { BYTES: { block: list }, OFFSET: { block: at } },
      };
    }
    case 'int16load': {
      // C3.33：`u16_load`（ORDER 是字段，BYTES 是 IntList，OFFSET 是 Number；输出是 Number）。
      const list = exprBlock(expr.list, ctx);
      const at = list ? exprBlock(expr.offset, ctx) : null;
      if (!list || !at) return null;
      return {
        type: 'u16_load',
        id: newId(ctx),
        fields: { ORDER: expr.order },
        inputs: { BYTES: { block: list }, OFFSET: { block: at } },
      };
    }
    case 'int64load': {
      // C3.28：`u64_load`（ORDER 是字段，BYTES 是 IntList，OFFSET 是 Number）。
      const list = exprBlock(expr.list, ctx);
      const at = list ? exprBlock(expr.offset, ctx) : null;
      if (!list || !at) return null;
      return {
        type: 'u64_load',
        id: newId(ctx),
        fields: { ORDER: expr.order },
        inputs: { BYTES: { block: list }, OFFSET: { block: at } },
      };
    }
    case 'length': {
      // 原生列表长度块：Python 生成就是 `len(...)`，与 AST 里的 `len(x)` 逐字对应。
      const value = exprBlock(expr.value, ctx);
      if (!value) return null;
      return { type: 'lists_length', id: newId(ctx), inputs: { VALUE: { block: value } } };
    }
    case 'constrain': {
      // Blockly 原生钳位块：Python 生成 `min(max(v, low), high)`。切片长度用它钳到 [0, len]。
      const value = exprBlock(expr.value, ctx);
      const low = value ? exprBlock(expr.low, ctx) : null;
      const high = low ? exprBlock(expr.high, ctx) : null;
      if (!value || !low || !high) return null;
      return {
        type: 'math_constrain',
        id: newId(ctx),
        inputs: {
          VALUE: { block: value },
          LOW: { block: low },
          HIGH: { block: high },
        },
      };
    }
    case 'floor': {
      // 原生 math_round 的 ROUNDDOWN 分支：Python 生成 `math.floor(x)`，JS 生成 `Math.floor(x)`。
      const value = exprBlock(expr.value, ctx);
      if (!value) return null;
      return {
        type: 'math_round',
        id: newId(ctx),
        fields: { OP: 'ROUNDDOWN' },
        inputs: { NUM: { block: value } },
      };
    }
    case 'ifexp': {
      const test = exprBlock(expr.test, ctx);
      const then = test ? exprBlock(expr.then, ctx) : null;
      const otherwise = then ? exprBlock(expr.otherwise, ctx) : null;
      if (!test || !then || !otherwise) return null;
      return {
        type: 'logic_ternary',
        id: newId(ctx),
        inputs: { IF: { block: test }, THEN: { block: then }, ELSE: { block: otherwise } },
      };
    }
    case 'call': {
      // 未定义过程（宏/外部函数）也要按实参个数补形参：ARGO 槽位缺一个，载入就会抛错。
      const params = callParams(ctx, expr.name, expr.args.length);
      const inputs: Record<string, { block: SerializedBlock }> = {};
      for (let index = 0; index < expr.args.length; index += 1) {
        const block = exprBlock(expr.args[index], ctx);
        if (!block) return null;
        inputs[`ARG${index}`] = { block };
      }
      return {
        type: 'procedures_callreturn',
        id: newId(ctx),
        extraState: { name: expr.name, params },
        inputs,
      };
    }
    case 'primitive': {
      const inputs: Record<string, { block: SerializedBlock }> = {};
      for (let index = 0; index < expr.args.length; index += 1) {
        const slot = expr.primitive.inputs[index];
        const block = slot ? exprBlock(expr.args[index], ctx) : null;
        if (!slot || !block) {
          ctx.diagnostics.push({
            text: `${expr.primitive.call}()`,
            reason: 'unsupported',
            detail: `块的输入槽与实参个数对不上（模板只有 ${expr.primitive.inputs.length} 个）`,
          });
          return null;
        }
        inputs[slot] = { block };
      }
      return { type: expr.primitive.type, id: newId(ctx), inputs };
    }
    default:
      return null;
  }
}


export { exprBlock };