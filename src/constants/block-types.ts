/**
 * MetaCrypto Online IDE 密码学积木块类型常量
 *
 * 定义 Blockly 输入/输出类型字符串，用于 `setCheck()` 和 `setOutput()` 的类型约束。
 * 与 Blockly 原生类型（Number, String, Boolean, Array）共同构成完整的类型体系。
 *
 * 设计原则：
 *   - Bytes：字节序列（密码学中最常用的数据类型）
 *   - IntList：整数列表（多项式系数、NTT 域元素等）
 *   - SBox：S-box 查找表（复用已有的自定义类型）
 */

/** 字节序列 — Uint8Array / bytes / bytearray */
export const TYPE_BYTES = 'Bytes';

/** 整数列表 — number[] / list[int] / 多项式系数数组；元素可为负数（如 LLL 约减输出），无位宽约束 */
export const TYPE_INT_LIST = 'IntList';

/**
 * 8×uint32 状态字 — 如 SHA-256 的中间状态 `V = [H0..H7]`。
 *
 * 与 `IntList` 的区别有两个独立维度，不要压成一个：
 *
 *   - **代数**：`IntList` 是 ℤⁿ（自由阿贝尔群，无界，有无穷阶元素）；
 *     `Words32` 是 (ℤ/2³²)⁸（商环上的模）。位宽属于代数——ℤ/2³² 与 ℤ/2⁶⁴ 是不同商环；
 *     而 `uint32_t` 与 `int32_t` 是同一 ℤ/2³² 的两种代表元系，**属于表示**。
 *   - **运算契约**：`>>>`、循环移位与 mod 2³² 回绕只在规范代表元（0…2³²−1）上封闭，
 *     所以端口要求无符号。这是契约要求，不是代数要求。
 *
 * 所以本标签真正固定的是「长度为 8 的定宽无符号字序列」这一**契约 + 表示**组合，
 * 而不是某个纯代数结构。转换判据同全仓库：保结构且单射可隐式，有损必须显式块
 * （见 `TYPE_U64` 的同款理由与 `data_int_list_to_words32`）。
 */
export const TYPE_WORDS32 = 'Words32';

/** S-box 查找表 — 需与 blocks/sbox 中的类型字符串保持一致 */
export const TYPE_SBOX = 'SBox';

/** 比特数组 — {0,1} 序列，严格区别于 IntList */
export const TYPE_BITS = 'Bits';

/** Blockly 原生数字类型（用于标量常数） */
export const TYPE_NUMBER = 'Number';

/**
 * 无符号 64 位整数 — 生成 Python 侧是 0..2^64−1 的 int、JavaScript 侧是 BigInt。
 *
 * 独立标签而不是复用 `Number`：位宽要参与连接检查，32 位值只能经显式转换块进入 64 位槽位，
 * 否则同一张工作区会在两种位宽之间静默漂移。
 */
export const TYPE_U64 = 'U64';

/** 有符号 64 位整数 — Python 侧 −2^63..2^63−1、JavaScript 侧 BigInt。 */
export const TYPE_I64 = 'I64';


/**
 * FFT 表示的多项式：`Z[x]/(x^n+1)` 在复数域上的求值向量。
 *
 * 表示为**扁平的实数数组** `[re0, im0, re1, im1, …]`，长度恒为 `2n`。选它而不是
 * 对象数组，是为了让两语言表示完全一致（JS `number[]` / Python `list[float]`）、
 * 可以直接用 `IntList`/`Bytes` 的既有桥接与 JSON 往返，不需要引入新的容器约定。
 *
 * 这是 Falcon §3.5 的 `FFT(f) = (f(ζ))` 的落点：`ζ = exp((2k+1)πi/n)`（原文 eq. 3.19）。
 * 与 `IntList` 的区别是**语义域**不同（复数值 vs 整数系数），不能直接混用；
 * `splitfft` / `mergefft` / `LDL⋆` / `ﬀLDL⋆` / `Reduce` 的输入输出都用它。
 */
export const TYPE_FFT_POLY = 'FftPoly';

/**
 * 任意精度整数多项式：`Z[x]/(x^n+1)` 的系数向量，系数**不限于** JavaScript 安全整数。
 *
 * 表示为 `bigint[]`（JavaScript）/ `list[int]`（Python）。它与 `IntList`（`number[]` /
 * `list[int]`，但两侧都要求落在 ±(2^53−1)）的区别只有一条：**系数可以任意大**。
 *
 * 为什么必须单独一个类型：Falcon `NTRUSolve` 的递归底层系数规模原文自陈为
 * 「a few thousands of bits per coefficient」（§3.8.1）。实测 n=32 时已达 191 位，
 * 远超 `number` 的 53 位尾数。用 `IntList` 装它会在 JS 侧静默丢精度——这是比报错更坏的失败，
 * 因此不提供从 `IntList` 的隐式提升，只允许显式转换。
 *
 * 与 `FftPoly` 的区别是**表示域**：`FftPoly` 是 FFT 域的复数值（浮点），本类型是系数域的整数。
 * 二者只能经 `falcon_fft` / `falcon_invfft` 互转，不能直接混接。
 */
export const TYPE_BIG_POLY = 'BigPoly';

/**
 * 带游标的随机字节流：一条只可顺序消费的字节序列。
 *
 * 表示为 `{ data: Uint8Array, pos: number }`（JavaScript）/ 一个带 `pos` 属性的小对象（Python）。
 * 它与 `Bytes` 的区别只有一条：**可分多次顺序消费**，每次推进游标，耗尽时抛错。
 *
 * 为什么必须单独一个类型：`SamplerZ`（Algorithm 15）在 `ffSampling` 里被调用 2n 次，
 * 原文与参考实现都要求这些调用**共享同一条随机流**、按序取字节。用 `Bytes` 时每次调用
 * 都从同一个下标 0 重新开始，第二次就会重复消费同一段字节——这在密码学上是静默的正确性错误
 * （重复的随机数），不是风格问题。因此 `ffSampling` 这类多次采样的算法必须用本类型。
 */
export const TYPE_RANDOM_STREAM = 'RandomStream';

/** Blockly 原生字符串类型 */
export const TYPE_STRING = 'String';

/** Blockly 原生布尔类型 */
export const TYPE_BOOLEAN = 'Boolean';

/**
 * Blockly 原生数组类型。
 *
 * 保留它是因为 Blockly 原生列表块（`lists_create_with` / `lists_repeat` …）的输出标签就是
 * `'Array'`；`src/blocks/list-bridge.ts` 把这一族桥接进密码槽位时必须以它作为可接受标签之一，
 * 否则就只能在各处写裸字符串。它**不是**密码学领域类型，不出现在契约里。
 */
export const TYPE_ARRAY = 'Array';

/**
 * 密码学自定义类型列表（用于 Blockly 变量系统的 variableTypes 等场景）
 */
export const CRYPTO_VARIABLE_TYPES = [TYPE_BYTES, TYPE_INT_LIST, TYPE_SBOX] as const;

// ─────────────────────────────────────────────────────────
// Blockly ↔ Python ↔ JavaScript 类型映射表
//
// 统一底层语言对齐：每个 Blockly 类型在各目标语言中的标准表示。
// 生成器应参照此表确保输出的代码表达式类型与 Blockly 约束一致。
// ─────────────────────────────────────────────────────────

/** 类型映射描述 */
export interface TypeMapping {
  /** Blockly setCheck/setOutput 类型字符串 */
  blockly: string;
  /** Python 中的运行时类型 */
  python: string;
  /** Python 类型提示语法 */
  pythonHint: string;
  /** JavaScript 中的运行时类型 */
  javascript: string;
  /** MCL 中的类型表示 (MetaCrypt Language) */
  mcl: string;
  /** 转换辅助函数（Python 侧将其他类型转为此类型的表达式） */
  pythonCoerce?: string;
  /** 转换辅助函数（JS 侧将其他类型转为此类型的表达式） */
  jsCoerce?: string;
}

/** Blockly ↔ Python ↔ JavaScript 类型对齐表 */
export const TYPE_MAP: Record<string, TypeMapping> = {
  [TYPE_BYTES]: {
    blockly: TYPE_BYTES,
    python: 'bytes',
    pythonHint: 'bytes',
    javascript: 'Uint8Array',
    mcl: 'BYTES',
    pythonCoerce: 'bytes(_v)' as const,
    jsCoerce: 'new Uint8Array(_v)' as const,
  },
  [TYPE_INT_LIST]: {
    blockly: TYPE_INT_LIST,
    python: 'list[int]',
    pythonHint: 'list[int]',
    javascript: 'number[]',
    mcl: 'INT_LIST',
    pythonCoerce: 'list(_v)' as const,
    jsCoerce: 'Array.from(_v)' as const,
  },
  [TYPE_NUMBER]: {
    blockly: TYPE_NUMBER,
    python: 'int',
    pythonHint: 'int',
    javascript: 'number',
    mcl: 'NUMBER',
    pythonCoerce: 'int(_v)' as const,
    jsCoerce: 'Number(_v)' as const,
  },
  [TYPE_U64]: {
    blockly: TYPE_U64,
    python: 'int',
    pythonHint: 'int',
    javascript: 'bigint',
    mcl: 'U64',
    pythonCoerce: '(_v) & 0xFFFFFFFFFFFFFFFF' as const,
    jsCoerce: 'BigInt.asUintN(64, BigInt(_v))' as const,
  },
  [TYPE_I64]: {
    blockly: TYPE_I64,
    python: 'int',
    pythonHint: 'int',
    javascript: 'bigint',
    mcl: 'I64',
    pythonCoerce: '(((_v) & 0xFFFFFFFFFFFFFFFF) ^ 0x8000000000000000) - 0x8000000000000000' as const,
    jsCoerce: 'BigInt.asIntN(64, BigInt(_v))' as const,
  },
  [TYPE_SBOX]: {
    blockly: TYPE_SBOX,
    python: 'list[list[int]]',
    pythonHint: 'list[list[int]]',
    javascript: 'number[][]',
    mcl: 'SBOX',
  },
  [TYPE_BITS]: {
    blockly: TYPE_BITS,
    python: 'list[int]',
    pythonHint: 'list[int]',
    javascript: 'number[]',
    mcl: 'BITS',
  },
  [TYPE_FFT_POLY]: {
    blockly: TYPE_FFT_POLY,
    python: 'list[float]',
    pythonHint: 'list[float]',
    javascript: 'number[]',
    mcl: 'INT_LIST',
    pythonCoerce: '[float(x) for x in (_v)]' as const,
    jsCoerce: 'Array.from(_v, Number)' as const,
  },
  [TYPE_BIG_POLY]: {
    blockly: TYPE_BIG_POLY,
    python: 'list[int]',
    pythonHint: 'list[int]',
    javascript: 'bigint[]',
    mcl: 'INT_LIST',
    // 只在显式转换块里调用；提升时不做静默取模或截断（那会变成静默丢精度）。
    pythonCoerce: '[int(x) for x in (_v)]' as const,
    jsCoerce: 'Array.from(_v, (x) => BigInt(x))' as const,
  },
  [TYPE_RANDOM_STREAM]: {
    blockly: TYPE_RANDOM_STREAM,
    python: 'FalconRandomStream',
    pythonHint: 'FalconRandomStream',
    javascript: '{ data: Uint8Array, pos: number }',
    mcl: 'BYTES',
  },
  [TYPE_WORDS32]: {
    blockly: TYPE_WORDS32,
    python: 'list[int]',
    pythonHint: 'list[int]',
    javascript: 'number[]',
    mcl: 'INT_LIST',
    // 约到规范代表元：Python 侧 & 掩码，JS 侧 >>> 0。只在显式转换块里调用。
    pythonCoerce: '[(x) & 0xFFFFFFFF for x in (_v)]' as const,
    jsCoerce: 'Array.from(_v, (x) => (x >>> 0))' as const,
  },
};

// ─────────────────────────────────────────────────────────
// 类型强制转换工具
// ─────────────────────────────────────────────────────────

/** 获取从 fromType 到 toType 的强制转换表达式 */
export function getTypeCoercion(
  fromType: string,
  toType: string,
  variable: string,
  lang: 'python' | 'javascript',
): string | null {
  if (fromType === toType) return variable;

  const to = TYPE_MAP[toType] as TypeMapping | undefined;
  if (!to) return null;

  const key = lang === 'python' ? 'pythonCoerce' : 'jsCoerce';
  const expr = (to as unknown as Record<string, string | undefined>)[key];
  return expr ? expr.replace('_v', variable) : null;
}
