/**
 * AST 序列化共用的块上下文：块 id、变量 id、变量字段与数字块。
 *
 * 拆出来只为守住单文件 ≤ 500 行：表达式序列化（`expr-blocks.ts`）与语句序列化（`blocks.ts`）
 * 共用这几个派生规则，派生顺序就是块/变量的出现顺序（确定性）。
 */

import type { SerializeDiagnostic, SerializedBlock } from '../serialize';

export interface Ctx {
  variables: Map<string, string>;
  /** 函数名 → 形参名：call 块的 ARG0.. 输入个数与名字由它决定。 */
  signatures: Map<string, string[]>;
  /**
   * 函数名 → 形参类型（与 `signatures` 同序）。只有 C 路会填 `paramTypes`，Python AST 路没有。
   *
   * 为什么要带类型：call 块的实参标签是「名字: 类型」，缺类型时一律回落 `bytes`。C3.5/C3.6 起
   * 指针与定长数组形参落 `int_list`，若调用点仍按 `bytes` 画标签，同一个函数在定义处与调用处
   * 会显示两种类型——生成的代码不看类型，但画布上的说法必须一致。
   */
  signatureTypes: Map<string, string[]>;
  diagnostics: SerializeDiagnostic[];
  nextId: number;
}

export function newId(ctx: Ctx): string {
  ctx.nextId += 1;
  return `ai-ast-${ctx.nextId.toString(36)}`;
}

export function variableId(ctx: Ctx, name: string): string {
  const existing = ctx.variables.get(name);
  if (existing) return existing;
  const id = `ai-var-${ctx.variables.size + 1}`;
  ctx.variables.set(name, id);
  return id;
}

export function varField(ctx: Ctx, name: string): { VAR: { id: string } } {
  return { VAR: { id: variableId(ctx, name) } };
}

export function numBlock(ctx: Ctx, value: string): SerializedBlock {
  return { type: 'math_number', id: newId(ctx), fields: { NUM: value } };
}

/**
 * call 块 `extraState.params`：有类型就写对象（`{name, type}`），没有类型仍写字符串。
 *
 * 两种形状都能被 procedure 块的 `loadExtraState` 读入；维持续为字符串是为了让 Python AST 路
 * 的序列化结果逐字节不变（那一侧本来就没有类型标签）。
 */
export function callParams(
  ctx: Ctx,
  name: string,
  argCount: number,
): Array<string | { name: string; type: string }> {
  const names = ctx.signatures.get(name) ?? Array.from({ length: argCount }, (_, index) => `arg${index}`);
  const types = ctx.signatureTypes.get(name);
  if (!types?.length) return names;
  return names.map((param, index) => {
    const type = types[index];
    return type ? { name: param, type } : param;
  });
}
