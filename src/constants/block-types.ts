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

/** 整数列表 — number[] / list[int] / 多项式系数数组 */
export const TYPE_INT_LIST = 'IntList';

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
