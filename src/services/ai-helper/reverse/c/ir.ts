/**
 * C AST → IR（C 线 C2）：白名单映射 + 逐条带行号诊断。
 *
 * 与 Python 路共用同一份 IR 与组装器（`reverse/ast/ir` + `irToWorkspace`），因此这一层
 * 只做「C 语法结构 → 结构性 IR」的翻译，不碰块类型、不碰生成器。
 *
 * 映射约定（V1 归一要用，`parity.ts` 按同一份约定核对）：
 *   - 规范 for：`for (i = A; i < B; i++/++i/i += 1)` → `ctrl_range(A, B)`（TO 独占，逐字对应）；
 *     循环的初始化与步进被块吸收：expr 初始化算 1 条赋值、声明式初始化算 0 条，步进 1 条，
 *     比较 1 次。
 *   - 下标写 `a[i] = v` / `a[i] ^= v` → `setIndex` → 原生 `lists_setIndex`。
 *   - 局部数组声明：C 里未初始化，块模型没有「未定义」，合成全 0 列表并标 `semantic-drift`
 *     （合成条数记进 `synthesized`，V1 归一要减掉）。
 *   - 全局常量表：超过 64 项不落块（照 Python 路的列表上限），逐表一条诊断；但 256 项字节表
 *     与某个已登记标准表逐字节相同时，落一个 `sbox` 预设块（C3.4，判据只看字节相等）。
 *   - 形参形状：单级指针 `T*`（C3.5）与定长一维数组 `T x[N]`（C3.6）都落 `int_list`，
 *     其它形参回落 `bytes`；长度、越界与别名不建模。
 */

import type { IrExpr, IrModule, IrProcedure, IrStmt } from '../ast/ir';
import { countStatement, emptyConstructCounts, mergeConstructCounts } from './counts';
import { declsToIr } from './ir-decl';
import type { MapStats, MappingCtx } from './ir-ctx';
import { bumpSynthBinop, reportDiag } from './ir-ctx';
import { boolCastIr, boolIr, cexprToIr } from './ir-expr';
import { globalToIr } from './ir-global';
import { exprStmt } from './ir-stmt';
import { boolFromIr } from './ir-value';
import { matchByteAccess } from './byte-access';
import type { CExpr, CFunction, CParseResult, CStmt, ConstructCounts } from './types';
import { isBoolType, wideTypeOf } from './wide';

export interface CToIrResult {
  ir: IrModule;
  /** 为「局部数组声明」合成的赋值条数（C 里没有对应赋值语句）。 */
  synthesized: number;
  /** 声明式初始化的赋值条数（C 算 declaration，不算 assignment；V1 归一要减掉）。 */
  declInits: number;
  /** 规范 for 的初始化写法：声明式 / 赋值式。V1 归一按它折算被吸收的赋值条数。 */
  rangeInits: { declared: number; assigned: number };
  /**
   * 映射期合成出的二元运算（C 不把它算进 `binaryOps`），按 C 运算符计数：复合赋值 / 自增
   * 自减，以及 C3.7 起 `(uint8_t)` / `(uint16_t)` 落成的按位与掩码。
   */
  synthBinops: Record<string, number>;
  /** 下标复合赋值（`a[i] op= x`）条数：工作区会合成一次下标读，C 的目标下标也算一次读。 */
  indexAugmented: number;
  /** `memcpy` 承接成按字节循环拷贝的条数（C3.44）：工作区多出一个循环与一对下标读写。 */
  synthRanges: number;
  /** `memset` 承接成定长填充循环的条数（C3.45）：工作区多出一个循环与一次下标写（没有读）。 */
  memsetRanges: number;
  /** 被合成循环吸收的 `memcpy` / `memset` 调用条数（C 侧计一次调用，工作区里没有过程调用块）。 */
  consumedCalls: number;
  /** 真落出掩码块的行号：入口层据此认领已承接的窄化诊断（见 `MappingCtx.maskedLines`）。 */
  maskedLines: Set<number>;
  /** 真落出 64 位转换块的行号：入口层据此认领 `(uint64_t)` 那条 32 位口径的漂移。 */
  wideCastLines: Set<number>;
  /** 真落出 `_Bool` 转换块的行号：入口层据此认领 `(bool)` / `(_Bool)` 那条漂移（C3.26）。 */
  boolCastLines: Set<number>;
  /** `sizeof` 折成整数字面量的处数（C3.51）：C 侧算一次调用，V1 归一要加回 `calls` 行。 */
  sizeofFolds: number;
  /** 为「64 位值当布尔用」合成的比较块条数（C 侧没有这两个构造，V1 归一要减掉）。 */
  synthCompares: number;
  /** 被整体丢弃的语句的 AST 足迹（每条都有诊断；V1 归一把它加回 C 侧读数）。 */
  dropped: ConstructCounts;
}

type ReturnStmt = Extract<IrStmt, { kind: 'return' }>;

/**
 * 项目里**别的文件**定义、本文件只调用的函数（C3.46）。
 *
 * 多文件项目里 C 函数通过头文件互相可见，单个文件独立看就是「调用了本翻译单元没有定义的
 * 函数」。把项目内其余文件的签名喂进来，这些调用才落成 procedure 调用块；形参与返回类型
 * 照常参与实参转换与 64 位判定（与本文件内定义的函数同一条路径）。
 */
export interface ExternalCFunction {
  readonly name: string;
  /** 形参声明类型，按位置对应（与 `CParam.type` 同一口径）。 */
  readonly params: readonly string[];
  readonly returnType: string;
}

export function cToIr(parsed: CParseResult, externals: readonly ExternalCFunction[] = []): CToIrResult {
  const macroNames = new Set(
    parsed.preprocessor.defines.filter((define) => define.functionLike).map((define) => define.name),
  );
  // C3.46：项目内其它文件的函数进同一张表——本文件自己的定义优先（同名时按本文件算），
  // 其余按外部签名补形参与返回类型，调用点因此与「本翻译单元内定义的函数」同一条路径。
  const procedureNames = new Set(parsed.functions.map((fn) => fn.name));
  const paramTypes = new Map(parsed.functions.map((fn) => [fn.name, fn.params.map((param) => param.type)]));
  const returnTypes = new Map(parsed.functions.map((fn) => [fn.name, fn.returnType]));
  for (const external of externals) {
    if (procedureNames.has(external.name)) continue;
    procedureNames.add(external.name);
    paramTypes.set(external.name, [...external.params]);
    returnTypes.set(external.name, external.returnType);
  }
  const ctx: MappingCtx = {
    diagnostics: [],
    macroNames,
    procedureNames,
    synthesized: 0,
    // C3.21：列表型变量（数组 / 指针别名）按名字登记，全局的先登记好——函数体可能引用
    // 声明在它前面的全局数组；函数作用域内的登记在进出函数时快照恢复。
    arraySizes: new Map(
      parsed.globals
        .filter((decl) => decl.arraySize != null || decl.pointerAlias)
        .map((decl) => [decl.name, decl.arraySize ?? null]),
    ),
    multiDimParamLines: new Set(
      parsed.diagnostics.filter((diag) => diag.code === 'multi-dim-array').map((diag) => diag.line),
    ),
    unsizedParamLines: new Set(
      parsed.diagnostics
        .filter((diag) => diag.code === 'unsized-array' || diag.code === 'nonliteral-array-size')
        .map((diag) => diag.line),
    ),
    maskCasts: 0,
    signCasts: 0,
    sizeofFolds: 0,
    maskedLines: new Set<number>(),
    synthCompares: 0,
    // C3.21：全局变量的类型先登记（函数体可能引用声明在前面的全局表/变量），
    // 函数与形参的类型表供调用点与返回口判定 64 位性。
    declaredTypes: new Map(parsed.globals.map((decl) => [decl.name, decl.type])),
    paramTypes,
    returnTypes,
    returnWide: null,
    returnBool: false,
    wideCastLines: new Set<number>(),
    boolCastLines: new Set<number>(),
  };
  const stats: MapStats = {
    rangeInits: { declared: 0, assigned: 0 },
    declInits: 0,
    synthBinops: {},
    indexAugmented: 0,
    synthRanges: 0,
    memsetRanges: 0,
    consumedCalls: 0,
    dropped: emptyConstructCounts(),
  };
  const procedures = parsed.functions.map((fn) => functionToIr(fn, ctx, stats));
  const topLevel = parsed.globals.flatMap((decl) => globalToIr(decl, ctx, stats));
  // 显式窄化转换落成的「按位与」是 C 构造计数里没有的二元运算：与复合赋值同一口径，
  // 计入 synthBinops，V1 判据才不用为它单独开一行。
  if (ctx.maskCasts) bumpSynthBinop(stats, '&', ctx.maskCasts);
  // C3.25：有符号窄化一处合成三个运算（`&` / `^` / `-`），同样不计入 C 的构造计数。
  if (ctx.signCasts) {
    bumpSynthBinop(stats, '&', ctx.signCasts);
    bumpSynthBinop(stats, '^', ctx.signCasts);
    bumpSynthBinop(stats, '-', ctx.signCasts);
  }
  return {
    ir: { procedures, topLevel, diagnostics: ctx.diagnostics },
    synthesized: ctx.synthesized,
    declInits: stats.declInits,
    rangeInits: stats.rangeInits,
    synthBinops: stats.synthBinops,
    indexAugmented: stats.indexAugmented,
    synthRanges: stats.synthRanges,
    memsetRanges: stats.memsetRanges,
    consumedCalls: stats.consumedCalls,
    maskedLines: ctx.maskedLines,
    wideCastLines: ctx.wideCastLines,
    boolCastLines: ctx.boolCastLines,
    sizeofFolds: ctx.sizeofFolds,
    synthCompares: ctx.synthCompares,
    dropped: stats.dropped,
  };
}

function functionToIr(fn: CFunction, ctx: MappingCtx, stats: MapStats): IrProcedure {
  const params = fn.params.map((param) => param.name);
  // 「缓冲区 = 一维可写列表」这一条形状约定同时管两种形参：
  //   - 单级指针 `uint8_t* p`（C3.5）：块模型没有指针，体内只以 `p[i]` 出现时逐值等价；
  //   - 定长一维数组 `uint8_t s[16]`（C3.6）：C 里数组形参就是指向首元素的指针，`s[i]`
  //     写回调用方的缓冲区；`bytes` 在 Python 里不可写，会直接抛异常。
  // 多维数组与不定长数组仍回落 `bytes`：解析层已各记一条 `unsupported`，映射层不替它猜形状。
  const paramTypes = fn.params.map((param) => {
    if (param.isPointer) return 'int_list';
    // C3.32：标量形参一律落 `int`。C 里非指针、非数组的形参都是整数值（`int`、`uint8_t`、
    // `uint64_t`、`_Bool`…），块模型里对应的也是 `Number`；早先回落 `bytes` 会让生成代码的
    // 注解（`def xtime(x: bytes) -> int`）与调用点的「名字: 类型」都说成缓冲区，与实际值不符。
    // 宽类型 / `uint32_t` / `_Bool` 三条特例（C3.21 / C3.30 / C3.26）于此合并为同一条。
    // 只有「声明成数组但长度读不出来」的形参仍落 `bytes`：它确实是缓冲区，解析层已各留一条诊断。
    if (param.arraySize == null) {
      return ctx.unsizedParamLines.has(param.line) ? 'bytes' : 'int';
    }
    return ctx.multiDimParamLines.has(param.line) ? 'bytes' : 'int_list';
  });
  // C3.21：形参与函数体内的声明共处一张表，按函数进出快照恢复（同名变量在不同函数里
  // 类型可以不同）；返回口宽度供 `return` 语句取用。
  const outerTypes = ctx.declaredTypes;
  ctx.declaredTypes = new Map(outerTypes);
  const outerArrays = ctx.arraySizes;
  ctx.arraySizes = new Map(outerArrays);
  const outerReturnWide = ctx.returnWide;
  ctx.returnWide = wideTypeOf(ctx, fn.returnType, fn.line);
  const outerReturnBool = ctx.returnBool;
  ctx.returnBool = isBoolType(fn.returnType);
  for (const param of fn.params) {
    ctx.declaredTypes.set(param.name, param.type);
    // 列表型变量（指针形参 / 定长数组形参）登记进来：`wideOfExpr` 据此拒绝把列表当 64 位标量。
    if (param.isPointer) ctx.arraySizes.set(param.name, null);
    else if (param.arraySize != null) ctx.arraySizes.set(param.name, param.arraySize);
  }
  if (fn.bodySkipped) {
    // 两种「只留签名」不能混成一句话：`bodySkipped` 是样本声明整函数不参与映射，
    // `bodyError` 是解析中断（解析层已在中断行记过一条带原因的 parse-error）。
    if (!fn.bodyError) {
      reportDiag(
        ctx,
        fn.line,
        'opaque-body',
        `函数体被整函数块吸收，未做结构映射（${fn.bodyLines ?? '?'} 行）`,
        fn.name,
        'semantic-drift',
      );
    }
    ctx.declaredTypes = outerTypes;
    ctx.arraySizes = outerArrays;
    ctx.returnWide = outerReturnWide;
    ctx.returnBool = outerReturnBool;
    return { name: fn.name, params, paramTypes, body: [], returns: null, line: fn.line };
  }
  const body = cstmtsToIr(fn.body, ctx, false, stats);
  // C3.26：`_Bool` 形参的入口转换——参数对象的类型是 `_Bool`，任何 C 调用点都先转成 0/1，
  // 函数体里读到的永远是 0/1。生成代码也可能被 C 之外的调用方直接调用，入口这一层把同一条
  // 不变式钉住（`p(5)` 不能读成 5）。合成出来的赋值记进 `synthesized`、比较记进
  // `synthCompares`，V1 归一扣掉，C 的构造计数不受影响。
  const prologue: IrStmt[] = fn.params
    .filter((param) => param.arraySize == null && !param.isPointer && isBoolType(param.type))
    .map((param) => {
      ctx.synthesized += 1;
      return {
        kind: 'assign',
        target: param.name,
        value: boolFromIr({ kind: 'name', name: param.name, line: param.line }, param.line, ctx),
        line: param.line,
      };
    });
  const fullBody = [...prologue, ...body];
  const returns = extractReturn(fullBody, ctx, fn);
  ctx.declaredTypes = outerTypes;
  ctx.arraySizes = outerArrays;
  ctx.returnWide = outerReturnWide;
  ctx.returnBool = outerReturnBool;
  return { name: fn.name, params, paramTypes, body: fullBody, returns, line: fn.line };
}

/** 语句序列 → IR；复合块摊平（块模型没有 compound），不支持的语句逐条诊断后跳过。 */
function cstmtsToIr(stmts: CStmt[], ctx: MappingCtx, nested: boolean, stats: MapStats): IrStmt[] {
  const out: IrStmt[] = [];
  for (let index = 0; index < stmts.length; index += 1) {
    const stmt = stmts[index];
    if (nested && stmt.kind === 'return') {
      reportDiag(ctx, stmt.line, 'nested-return', '分支里的 return 不支持（块模型只有一个返回值）', 'return');
      continue;
    }
    // C3.28 / C3.30：先看是不是手写的字节序加载 / 存储（循环或摊平写法，整段吃掉，
    // 按宽度落 `u64_load` / `u64_store` 或 `u32_load` / `u32_store`）。
    const access = matchByteAccess(stmts, index, ctx, stats);
    if (access) {
      out.push(...access.ir);
      index += access.consumed - 1;
      continue;
    }
    const converted = cstmtToIr(stmt, ctx, nested, stats);
    if (Array.isArray(converted)) out.push(...converted);
    else if (converted) out.push(converted);
    else mergeConstructCounts(stats.dropped, countStatement(stmt));
  }
  return out;
}

function cstmtToIr(stmt: CStmt, ctx: MappingCtx, nested: boolean, stats: MapStats): IrStmt | IrStmt[] | null {
  switch (stmt.kind) {
    case 'compound':
      return cstmtsToIr(stmt.body, ctx, nested, stats);
    case 'decl':
      return declsToIr(stmt.decls, ctx, stats);
    case 'expr':
      return exprStmt(stmt.expr, ctx, stats);
    case 'if': {
      const test = boolIr(stmt.cond, ctx);
      if (!test) return null;
      const body = cstmtsToIr(stmt.then ? [stmt.then] : [], ctx, true, stats);
      const orelse = stmt.alternate ? cstmtsToIr([stmt.alternate], ctx, true, stats) : [];
      return { kind: 'if', branches: [{ test, body }], orelse, line: stmt.line };
    }
    case 'for':
      return forToIr(stmt, ctx, stats);
    case 'while': {
      const test = boolIr(stmt.cond, ctx);
      if (!test) return null;
      return {
        kind: 'while',
        test,
        body: cstmtsToIr(stmt.body ? [stmt.body] : [], ctx, true, stats),
        line: stmt.line,
      };
    }
    case 'return':
      // C3.21：返回口按函数声明的返回类型映射（`uint64_t` 返回 32 位值时加宽、有符号
      // 返回口截断，与 C 的赋值转换同向）。
      // C3.26：`_Bool` 函数把返回值转成 0/1（`return a;` 在 `_Bool` 里不是原值）。
      return {
        kind: 'return',
        value: stmt.expr
          ? (ctx.returnBool ? boolCastIr(stmt.expr, ctx) : cexprToIr(stmt.expr, ctx, ctx.returnWide))
          : null,
        line: stmt.line,
      };
    case 'break':
      return { kind: 'flow', flow: 'BREAK', line: stmt.line };
    case 'continue':
      return { kind: 'flow', flow: 'CONTINUE', line: stmt.line };
    case 'unsupported':
      // 解析层已在同一行记过 unsupported（do-while / switch / goto 等），不重复记。
      return null;
    default:
      return null;
  }
}

/**
 * for 的两种形态：
 *   - 规范形态 → `ctrl_range`（init/步进/比较被块吸收，见文件头约定）；
 *   - 其他形态 → 退回 `while` + 显式初始化/步进，并记 `semantic-drift`（body 里有 continue
 *     时 while 会跳过步进，与 C 不同）。退回保证循环体不丢，不会被静默吞掉。
 */
function forToIr(stmt: Extract<CStmt, { kind: 'for' }>, ctx: MappingCtx, stats: MapStats): IrStmt[] {
  let variable: string | null = null;
  let from: IrExpr | null = null;
  let declaredInit = false;
  if (stmt.init && stmt.init.kind === 'decl' && stmt.init.decls.length === 1) {
    const decl = stmt.init.decls[0];
    if (decl.arraySize == null && decl.initKind === 'expr' && decl.init) {
      variable = decl.name;
      from = cexprToIr(decl.init as CExpr, ctx);
      declaredInit = true;
      // C3.22：for 头部声明的循环变量也要登记声明类型——否则 `for (size_t i = 0; …)` 的 i
      // 在体内与循环边界判据里都成了「读不出声明」的变量，64 位承接与 wide-loop 漂移都丢。
      ctx.declaredTypes.set(decl.name, decl.type);
    }
  } else if (stmt.init && stmt.init.kind === 'expr' && stmt.init.expr.kind === 'assign') {
    const assign = stmt.init.expr;
    if (assign.op === '=' && assign.target.kind === 'ident') {
      variable = assign.target.name;
      from = cexprToIr(assign.value, ctx);
    }
  }
  const cond = stmt.cond;
  const bound = cond && cond.kind === 'bin' && cond.op === '<' && variable
    && cond.left.kind === 'ident' && cond.left.name === variable
    ? cexprToIr(cond.right, ctx)
    : null;
  const stepOk = (() => {
    const incr = stmt.incr;
    if (!incr || !variable) return false;
    if (incr.kind === 'incdec' && incr.op === '++' && incr.expr.kind === 'ident' && incr.expr.name === variable) {
      return true;
    }
    if (incr.kind === 'assign' && incr.op === '+=' && incr.target.kind === 'ident'
      && incr.target.name === variable && incr.value.kind === 'num' && incr.value.value === 1) {
      return true;
    }
    // `i = i + 1` / `i = 1 + i`：与 `i++`、`i += 1` 在 C 里逐值相同（整数加法可交换），
    // 参考实现里也很常见（tiny-AES、Kyber 的循环都有这种写法）。收进规范形态后这些循环
    // 不再退回 while 并记一条 `for 不是…` 漂移；`i = i + 2` 一类仍按非规范形态处理。
    if (incr.kind === 'assign' && incr.op === '=' && incr.target.kind === 'ident'
      && incr.target.name === variable && incr.value.kind === 'bin' && incr.value.op === '+') {
      const { left, right } = incr.value;
      const isVar = (expr: CExpr) => expr.kind === 'ident' && expr.name === variable;
      const isOne = (expr: CExpr) => expr.kind === 'num' && expr.value === 1;
      if ((isVar(left) && isOne(right)) || (isOne(left) && isVar(right))) return true;
    }
    return false;
  })();

  if (variable && from && bound && stepOk) {
    const loopWide = wideTypeOf(ctx, ctx.declaredTypes.get(variable), stmt.line);
    if (loopWide) {
      // C3.21：循环变量是 64 位类型时，`ctrl_range` 的边界仍是 Number 输入（块模型的循环
      // 只有 32 位整数），边界值超过 2^32 时不逐值相同——逐循环一条漂移，不静默截断。
      reportDiag(
        ctx,
        stmt.line,
        'wide-loop',
        `循环变量 ${variable} 是 64 位类型，ctrl_range 的边界按 32 位整数承接（超过 2^32 的边界不逐值相同）`,
        `for (… ${variable} …)`,
        'semantic-drift',
      );
    }
    if (isBoolType(ctx.declaredTypes.get(variable))) {
      // C 的 `_Bool` 循环变量：`b++` 的结果按 `_Bool` 归一，1 再加 1 还是 1，循环可能不终止。
      // `ctrl_range` 的步进是整数递增，两者只在「b 到过 1 之后」不同——逐循环一条漂移，不静默承接。
      reportDiag(
        ctx,
        stmt.line,
        'bool-loop',
        `循环变量 ${variable} 是 _Bool：C 里 b++ 的结果按 _Bool 归一（恒为 1，循环可能不终止），ctrl_range 按整数递增承接`,
        `for (… ${variable} …)`,
        'semantic-drift',
      );
    }
    if (declaredInit) stats.rangeInits.declared += 1;
    else stats.rangeInits.assigned += 1;
    return [{
      kind: 'range',
      variable,
      from,
      to: bound,
      body: cstmtsToIr(stmt.body ? [stmt.body] : [], ctx, true, stats),
      line: stmt.line,
    }];
  }

  reportDiag(
    ctx,
    stmt.line,
    'for-shape',
    'for 不是「init; i < B; i++」的规范形态，按 while + 显式步进落块',
    'for (…)',
    'semantic-drift',
  );
  const out: IrStmt[] = stmt.init ? cstmtsToIr([stmt.init], ctx, false, stats) : [];
  // C 的 `for (;;)` 没有条件，等价 `while (1)`：这里补一个布尔真值，否则条件为空会把整个
  // 循环体丢掉（诊断还写着「按 while + 显式步进落块」，等于把丢块说成已承接）。
  const test = stmt.cond
    ? boolIr(stmt.cond, ctx)
    : { kind: 'bool' as const, value: true, line: stmt.line };
  if (!test) return out;
  const body = cstmtsToIr(stmt.body ? [stmt.body] : [], ctx, true, stats);
  const incr = stmt.incr ? exprStmt(stmt.incr, ctx, stats) : null;
  if (incr) body.push(incr);
  out.push({ kind: 'while', test, body, line: stmt.line });
  return out;
}

/** 只有「唯一一个且在末尾」的 return 能对上块模型；其余逐条报出，不静默吞。 */
function extractReturn(body: IrStmt[], ctx: MappingCtx, fn: CFunction): IrExpr | null {
  const returns = body.filter((stmt) => stmt.kind === 'return');
  if (returns.length === 0) return null;
  const last = body[body.length - 1];
  if (returns.length > 1 || last.kind !== 'return') {
    for (const stmt of returns) {
      reportDiag(
        ctx,
        stmt.line,
        'multi-return',
        `函数 ${fn.name} 有多个/非末尾 return，块模型只有一个返回值`,
        'return',
      );
    }
    return null;
  }
  body.pop();
  return (last as ReturnStmt).value;
}
