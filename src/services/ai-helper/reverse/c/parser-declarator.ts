/**
 * 声明符与窄化判据层：一个声明符列表里数组 / 指针别名 / 结构体数组 / 初值的承接，
 * 以及隐式窄化（C3.8）与右值是否需要转换（C3.41）的判据。
 *
 * 继承自 `ParamParser`（形参层），自身被 `DeclParser` 继承以补上翻译单元与函数签名。
 * 这一层自己不产出顶层结构：声明出来之后的浮点承载诊断由子类 `reportFloatStorage` 实现
 * （它要读结构体字段，属声明说明符层的知识）。
 */

import { ParamParser } from './parser-param';
import { literalBigIntOf } from './init-values';
import {
  flatArrayLength,
  implicitNarrowingMessage,
  MAX_ARRAY_ELEMENTS,
  narrowRangeOf,
  NARROW_CAST_MASKS,
  NARROW_TYPES,
  NARROWING_BIN_OPS,
  signedNarrowOf,
} from './syntax';
import type { ImplicitNarrowSite } from './syntax';
import { normalizeType } from './wide';
import type { CDecl, CExpr, DeclSpec, InitList, Token } from './types';

export abstract class DeclaratorParser extends ParamParser {
  /**
   * C3.57：声明出来的承载对象是浮点（或含浮点字段的结构体）时记一条漂移。
   * 实现在 `DeclParser`：判据要读结构体字段，属声明说明符层。
   */
  protected abstract reportFloatStorage(nameTok: Token, spec: DeclSpec, arraySize: number | null): void;

  protected parseDeclarators(
    spec: DeclSpec,
    firstIdent: Token,
    firstStars = 0,
    pointerMessage = '不支持指针声明符',
  ): CDecl[] {
    const out: CDecl[] = [];
    let nameTok = firstIdent;
    let stars = firstStars;
    let message = pointerMessage;
    while (true) {
      let arraySize: number | null = null;
      let arrayDims: number[] | undefined;
      /** C3.38：`poly r[K]` 是结构体数组，既不按 K 个元素声明，也不猜两维摊平。 */
      let structArray = false;
      /** C3.43：结构体数组/嵌套结构体按「列表的列表」承接，记 [外层, 内层]。 */
      let nestedDims: number[] | undefined;
      let structArrayFlag = false;
      /**
       * 摊平后的元素数超过 `MAX_ARRAY_ELEMENTS`：已记诊断，这个声明符不声明、不落块。
       * 不回落成「第一维长度」的一维列表——那会按错误的形状生成块，且依旧是误导。
       */
      let arrayTooLarge = false;
      if (this.atPunct('[')) {
        this.next();
        const dims: Array<number | null> = [];
        if (this.atPunct(']')) {
          this.diag.unsupported(nameTok.line, 'unsized-array', '数组没有长度');
          dims.push(null);
        } else {
          const expr = this.parseExpression();
          const size = this.arrayLengthOf(expr);
          if (size == null) this.diag.unsupported(nameTok.line, 'nonliteral-array-size', '数组长度不是字面量');
          dims.push(size);
        }
        this.expectPunct(']');
        // 多维数组：同上，块模型只到定长一维；多余维度必须消费掉，否则整份样本解析中断。
        while (this.atPunct('[')) {
          this.next();
          const extra = this.atPunct(']') ? null : this.parseExpression();
          dims.push(extra ? this.arrayLengthOf(extra) : null);
          this.expectPunct(']');
        }
        if (spec.structName) {
          // C3.43：`poly arr[K]` / `polyvec arr[K]` 是「K 个结构体」，按列表的列表承接。
          const alias = this.structAliases.get(spec.structName);
          if (!alias || dims.length !== 1 || dims[0] == null) {
            this.diag.unsupported(
              nameTok.line,
              'struct-array',
              `结构体数组 ${spec.structName} ${nameTok.value}[…] 只承接一维定长`,
            );
            structArray = true;
          } else if (!spec.structNested) {
            const slots = (dims[0] as number) * alias.totalSize;
            if (slots > MAX_ARRAY_ELEMENTS) {
              this.diag.unsupported(nameTok.line, 'struct-array', `结构体数组 ${spec.structName} ${nameTok.value}[…] 元素过多（上限 ${MAX_ARRAY_ELEMENTS}）`);
              structArray = true;
            } else {
              nestedDims = [dims[0], alias.totalSize];
              structArrayFlag = true;
            }
          } else if (alias.nested) {
            // `polyvec a[K]`：列表的列表的列表（K 个 polyvec，每个 K2 个 poly，每个 N 项）。
            const slots = (dims[0] as number) * alias.totalSize * alias.innerSize;
            if (slots > MAX_ARRAY_ELEMENTS) {
              this.diag.unsupported(nameTok.line, 'struct-array', `结构体数组 ${spec.structName} ${nameTok.value}[…] 元素过多（上限 ${MAX_ARRAY_ELEMENTS}）`);
              structArray = true;
            } else {
              nestedDims = [dims[0], alias.totalSize, alias.innerSize];
              structArrayFlag = true;
            }
          } else {
            this.diag.unsupported(nameTok.line, 'struct-array', `不支持结构体数组 ${spec.structName} ${nameTok.value}[…]`);
            structArray = true;
          }
        }
        if (!structArray && !nestedDims) {
          if (this.canFlattenDims(dims)) {
            // C3.10/C3.16：定长多维数组按 C 的行主序摊平；`arraySize` 记摊平后的总长度，
            // 初值合成（数组按 0 初始化）与列表上限都按这段连续内存的真实长度算。
            arrayDims = dims as number[];
            arraySize = flatArrayLength(arrayDims);
          } else {
            const total = dims.every((dim): dim is number => typeof dim === 'number')
              ? flatArrayLength(dims as number[])
              : 0;
            // 上限只针对「多维摊平」：一维大数组走 `[0] * N`，不分配乘积槽位，保持原口径。
            if (dims.length >= 2 && total > MAX_ARRAY_ELEMENTS) {
              // 只判 32 位整数时 `int a[46300][46300]` 会按乘积分配二十多亿个槽位；
              // 这里整条声明不落块，与「宽度不是字面量」一类回落同一处理方式。
              this.diag.unsupported(
                nameTok.line,
                'multi-dim-array',
                `多维数组摊平后 ${total} 项，超过上限 ${MAX_ARRAY_ELEMENTS}，不摊平也不落块`,
              );
              arrayTooLarge = true;
            } else {
              arraySize = dims[0];
              for (let extra = 1; extra < dims.length; extra += 1) {
                this.diag.unsupported(nameTok.line, 'multi-dim-array', '不支持多维数组');
              }
            }
          }
        }
      } else if (stars === 0 && spec.structNested && spec.structOuterSize && spec.structInnerSize) {
        // C3.43：`polyvec pv;`（无方括号）——字段本身是结构体数组，按列表的列表承接。
        nestedDims = [spec.structOuterSize, spec.structInnerSize];
      } else if (stars === 0 && spec.aliasDims && spec.aliasDims.length > 0) {
        // 指针声明符（`state_t *p`）指向整个数组，不是「长度为 N 的数组变量」；维度留给下面
        // 的别名判据（`(*p)[i][j]` 才需要它）。
        if (this.canFlattenDims(spec.aliasDims)) {
          arrayDims = spec.aliasDims as number[];
          arraySize = flatArrayLength(arrayDims);
        } else {
          arraySize = spec.aliasDims[0];
          if (spec.aliasDims.length > 1) this.diag.unsupported(nameTok.line, 'multi-dim-array', '不支持多维数组');
        }
      }
      // C3.57：浮点承载对象声明时一条漂移。修前这类声明一条诊断都没有：`float x;` 按 32 位
      // 整数落块，面板读起来像「已承接」。数值语义（小数、舍入、NaN / ±Inf）在块模型里没有对应。
      this.reportFloatStorage(nameTok, spec, arraySize);
      let init: CExpr | InitList | null = null;
      let initKind: 'list' | 'expr' | null = null;
      let initUnsupported = false;
      if (this.atPunct('=')) {
        this.next();
        if (this.atPunct('{')) {
          initKind = 'list';
          init = this.flattenDeclInit(this.parseInitializerList(), arrayDims);
          initUnsupported = init === null;
        } else {
          init = this.parseExpression();
          initKind = 'expr';
        }
      }
      let pointerAlias = false;
      if (stars > 0) {
        // C3.18：`T *p = 数组名;` 按「别名」承接。C 里 p 指向这段连续内存；块模型里
        // `p = 数组名` 是同一个列表对象，`p[i]` 的读写就落回原缓冲区——逐值等价。
        // 判据只有「一级指针 + 初值是已知的列表/指针变量 + 这个声明符本身不是数组」。
        const target = initKind === 'expr' && init && init.kind === 'ident'
          ? this.lookupVar(init.name)
          : null;
        const listLike = target != null && (target.isArray || target.isPointer === true);
        // 判据只收「T *p = 数组名」这种 C 里本来就成立的退化形式：`uint8_t *p = buf;` 里 buf
        // 退化成首元素指针，`p[i]` 是这段连续内存的摊平下标。`state_t *p`（指向数组的指针）
        // 在 C 里必须配 `&buf`，而取址不在子集里——落回原诊断，不替它放宽类型。
        const plainBase = !spec.aliasDims || spec.aliasDims.length === 0;
        // 目标本身必须是一维的（`dims` 为空）：`uint8_t *p = buf2d` 在 C 里类型不符
        // （`uint8_t[2][2]` 退化出的指针是 `uint8_t (*)[2]`），不替它放宽。
        const scalarTarget = target != null && (target as { dims?: number[] | null }).dims == null;
        if (stars === 1 && arraySize == null && listLike && plainBase && scalarTarget) {
          pointerAlias = true;
          this.declare(nameTok.value, {
            type: spec.baseType,
            isArray: true,
            arraySize: (target as { arraySize: number | null }).arraySize,
            isPointer: true,
            dims: null,
          });
        } else {
          // 老口径：`*` 不认识，名字按标量声明，初值照原样保留（与 C3.5 的多级指针一致）。
          this.diag.unsupported(nameTok.line, 'pointer', message);
        }
      }
      if (arrayTooLarge) {
        // 已记过诊断，且不能按乘积分配槽位；这个声明符不产出 CDecl。
      } else if (structArray) {
        // 已记过诊断，且不能按 K 个元素声明；这个声明符不产出 CDecl。
      } else if (pointerAlias) {
        // 变量已按别名声明；CDecl 的 arraySize 保持 null，映射层只落 `p = 数组名` 这一条赋值。
      } else if (nestedDims) {
        // C3.43：结构体数组/嵌套结构体按「列表的列表」承接；元素是结构体值，
        // 初始化由映射层按全 0 生成（花括号初值不支持，逐条诊断）。
        this.declare(nameTok.value, {
          type: spec.baseType,
          isArray: structArrayFlag,
          arraySize: nestedDims[0],
          dims: null,
          structName: spec.structName ?? undefined,
          nested: true,
          innerSize: nestedDims[nestedDims.length - 1],
          structArray: structArrayFlag,
        });
        if (initKind === 'list') {
          this.diag.unsupported(nameTok.line, 'struct-array-init', `不支持结构体数组 ${nameTok.value} 的花括号初值`);
        }
      } else if (arraySize != null) {
        this.declare(nameTok.value, {
          type: spec.baseType,
          isArray: true,
          arraySize,
          dims: arrayDims ?? null,
          structName: spec.structName ?? undefined,
        });
        if (initKind === 'list' && init) {
          const want: number = arraySize;
          const got = (init as InitList).elements.length;
          if (want != null && got !== want) {
            this.diag.unsupported(nameTok.line, 'initializer-size-mismatch', `数组声明长度 ${want} 与初始化元素数 ${got} 不一致`);
          }
        }
      } else {
        this.declare(nameTok.value, {
          type: spec.baseType,
          isArray: false,
          arraySize: null,
          structName: spec.structName ?? undefined,
        });
        if (initKind === 'expr') init = this.checkNarrowing(nameTok.line, spec.baseType, init as CExpr, 'decl');
      }
      const decl: CDecl = {
        name: nameTok.value,
        line: nameTok.line,
        type: spec.baseType,
        arraySize,
        init,
        initKind,
        isStatic: spec.isStatic,
      };
      if (arrayDims) decl.arrayDims = arrayDims;
      if (nestedDims) decl.nestedDims = nestedDims;
      if (initUnsupported) decl.initUnsupported = true;
      if (pointerAlias) decl.pointerAlias = true;
      if (!structArray && !arrayTooLarge) out.push(decl);
      if (!this.atPunct(',')) break;
      this.next();
      stars = 0;
      while (this.atPunct('*')) { stars += 1; this.next(); }
      message = '不支持指针声明符';
      nameTok = this.expect('ident');
    }
    this.expectPunct(';');
    return out;
  }

  /**
   * 隐式窄化判据（C3.8）：`uint8_t x = <右值>` 与 `x[i] = <右值>` 里 C 会按声明宽度转换，
   * 块模型按 32 位整数。诊断照旧记一条 `implicit-narrowing`；入口开启 `maskNarrowing` 时再把
   * 右值包一层合成 `cast`，映射层复用 C3.7 的「cast → 按位与掩码 / 取低位 + 符号扩展」。
   *
   * 两类右值分两种口径（C3.41 起）：
   *   - **算术表达式 / 三元 / 位取反**：默认口径就记漂移（模型不截断是事实）；开启后补 cast。
   *   - **变量 / 下标 / 调用 / 链式赋值 / 越界字面量**：C 的赋值转换同样发生，转换本身是
   *     可精确建模的（无符号取模、有符号按 gcc 的取低位再符号扩展），开启后补同一个 cast，
   *     **不记漂移**——默认口径（C1 parity 与 P3 落盘基线）因此逐字不动。
   *
   * 只包 `NARROW_CAST_MASKS` / `SIGNED_NARROW_CASTS` 里的类型。默认解析不合成节点，
   * C1 parity 与 V1 计数不变。
   */
  protected checkNarrowing(
    line: number,
    declaredType: string | null,
    expr: CExpr | null,
    site: ImplicitNarrowSite,
  ): CExpr | null {
    // C3.24：判据与掩码都按**归一后**的类型名查表；此前按原始文本查，多词写法与单词
    // 写法对不上，`unsigned short t = a + 1` 既不落掩码也不提示。文案同样用归一后的名字：
    // 入口层按整句认领「已落块」的漂移，文案就是判据（`short int` 与 `short` 必须同句）。
    const narrowType = normalizeType(declaredType);
    if (!NARROW_TYPES.has(narrowType)) return expr;
    if (!expr) return expr;
    // C3.25：有符号窄化（`int8_t` / `short` / `char` …）同样合成转换节点，映射层落成
    // 「取低位 + 符号扩展」三步；这里只判「有没有可落块的目标」，不重复那套算术。
    const mask = NARROW_CAST_MASKS.get(narrowType);
    const signed = signedNarrowOf(narrowType);
    const convertible = Boolean(mask || signed);
    // 默认口径就成立的三类：算术表达式（C3.8）、三元表达式（C3.14，C 先把两支的公共类型
    // 算出来，再转换到目标类型）与位取反（C3.15：`~` 的结果是 int，赋给窄类型同样按宽度
    // 取低位）。
    const arithmetic = expr.kind === 'bin' && NARROWING_BIN_OPS.includes(expr.op);
    const conditional = expr.kind === 'ternary';
    const inverted = expr.kind === 'un' && expr.op === '~';
    if (arithmetic || conditional || inverted) {
      this.diag.drift(
        line,
        'implicit-narrowing',
        implicitNarrowingMessage(conditional ? 'ternary' : site, narrowType),
      );
      if (!this.maskNarrowing || !convertible) return expr;
      return { kind: 'cast', type: narrowType, expr, line };
    }
    // C3.41：其余右值里，只有「值可能超出目标范围」的才需要转换（`uint8_t x = y` 而 y 是
    // `int`）；同宽或更窄的右值（`uint8_t x = 另一个 uint8_t`、`uint16_t x = 一个 uint8_t`）
    // 值域装得进目标，补转换只会多出一个恒等掩码块，跳过。
    if (!this.maskNarrowing || !convertible) return expr;
    return this.rhsNeedsConversion(narrowType, expr) ? { kind: 'cast', type: narrowType, expr, line } : expr;
  }

  /**
   * 右值的值域是否可能超出目标窄类型（C3.41）。
   *
   * 判据只用**声明**给的信息，不按运行期值猜：
   *   - 变量 / 下标：取声明类型，与目标范围比；读不出声明时按「可能超范围」处理；
   *   - 字面量（含一元负号）：按精确十进制值判，装得进目标就不补（`uint8_t x = 5` 原样）；
   *   - 显式转换：看转换后的类型范围；
   *   - 调用 / 链式赋值 / 其余：读不出类型，按「可能超范围」处理；
   *   - `unsupported-expr`：反正落不了块，不在这里包装。
   */
  protected rhsNeedsConversion(narrowType: string, expr: CExpr): boolean {
    const target = narrowRangeOf(narrowType);
    if (!target) return false;
    const fits = (range: readonly [bigint, bigint] | null): boolean =>
      range !== null && range[0] >= target[0] && range[1] <= target[1];
    const rhsType = this.inferType(expr);
    if (rhsType) {
      const rhsRange = narrowRangeOf(normalizeType(rhsType));
      // 读得出范围就按范围判；读得出类型但不在整数范围表里（`int` / `unsigned` / `long` …）
      // 说明它比宽类型还宽，需要转换。
      return rhsRange === null || !fits(rhsRange);
    }
    if (expr.kind === 'num' || (expr.kind === 'un' && expr.op === '-' && expr.expr.kind === 'num')) {
      const value = literalBigIntOf(expr);
      return value === null || value < target[0] || value > target[1];
    }
    if (expr.kind === 'cast') return !fits(narrowRangeOf(normalizeType(expr.type)));
    if (expr.kind === 'unsupported-expr') return false;
    return true;
  }
}
