/**
 * 字面量形状 → 可表示它的类型标签。
 *
 * 只承诺「该形状能被这些类型表示」，不做语义判断，因此可以安全地用于配对检查：
 *
 * - 整数 / 十六进制 → `Number`（`0xF12186F9` 在 Python 与 JS 里都是整数）。
 * - 小数与科学计数法 → `Number`。两种语言里 `-91.90471153063714` 与 `1e-3` 都是同一个
 *   数值类型，因此浮点字面量喂给 `Number` 槽位合法（Falcon SamplerZ 的 µ 与 σ′ 就取这类值）。
 * - 一维整数数组 / 空数组 → `IntList` 与 `Bytes`。两种类型在语言层的表示分别是
 *   `list[int]` 与 `bytes`，同一个数组字面量对两者都是合法来源，所以**都产出**，
 *   由 `compatibility()` 与父槽的期望取交集决定最终判定。
 * - 引号字符串 → `String` 与 `Bytes`。demo 实测把 `'sample'` 直接喂给 `Bytes` 槽位
 *   （ecdsa/rsa 的 MSG）可跑通官方向量，说明 `Bytes` 在这里是语义标签而非严格容器类型。
 * - 多维嵌套数组与任意表达式**不猜**：当前类型词汇表里没有嵌套类型，
 *   矩阵由块的 `shape` 元数据承载（见 docs 的数组形态口径），返回 null 保持 unknown。
 */

import {
  TYPE_BYTES,
  TYPE_INT_LIST,
  TYPE_NUMBER,
  TYPE_STRING,
  TYPE_WORDS32,
} from '@/constants/block-types';

const INT_RE = /^-?\d+$/;
const HEX_RE = /^0[xX][0-9a-fA-F]+$/;
/** 小数与科学计数法；只认十进制。`1.2.3`、`0x1.8p3` 这类不猜。 */
const FLOAT_RE = /^-?(?:\d+\.\d*|\.\d+)(?:[eE][-+]?\d+)?$|^-?\d+[eE][-+]?\d+$/;
const TEXT_RE = /^(['"])(?:[^\\]|\\.)*\1$/s;

const ARRAY_TYPES = [TYPE_INT_LIST, TYPE_BYTES];
const TEXT_TYPES = [TYPE_STRING, TYPE_BYTES];

/** 十进制或十六进制字面量 → 数值。只在本文件内用于判断数组元素是否落在 uint32 范围内。 */
function toNumber(text: string): number {
  return /^0[xX]/.test(text) ? Number.parseInt(text, 16) : Number(text);
}

/**
 * 一维整数数组可表示的类型标签。
 *
 * 除 `IntList` 与 `Bytes` 外，8 个都落在 `0..2^32−1` 的整数数组还能表示
 * `Words32`（8×uint32 状态字，如 SHA-256 的 `V`）。长度与范围不猜就会漏判：
 * `hash_sha256_compress` 的 `V` 收紧为 `Words32` 之后，`data_value` 字面量是
 * 唯一还能连上去的来源，漏掉这一档会让两个 SHA-256 demo 在类型门禁里变成 mismatch。
 *
 * 长度 8 与「无符号 32 位」是 `Words32` 的定义，不是从 SHA-256 反推的经验值：
 * 同一份标签在 C 后端要决定容器类型（`uint32_t[8]` 而不是有符号/任意宽度）。
 */
function arrayTypes(items: readonly string[]): string[] {
  if (items.length !== 8) return ARRAY_TYPES;
  const inRange = items.every((item) => {
    const value = toNumber(item);
    return Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
  });
  return inRange ? [...ARRAY_TYPES, TYPE_WORDS32] : ARRAY_TYPES;
}

/** 返回可表示该字面量形状的类型标签；形状不可归类时返回 null（不猜）。 */
export function literalShapeType(raw: string): string[] | null {
  const text = raw.trim();
  if (!text) return null;
  if (INT_RE.test(text) || HEX_RE.test(text) || FLOAT_RE.test(text)) return [TYPE_NUMBER];
  if (TEXT_RE.test(text)) return TEXT_TYPES;
  if (!text.startsWith('[') || !text.endsWith(']')) return null;

  const inner = text.slice(1, -1).trim();
  if (!inner) return ARRAY_TYPES;
  const items = inner
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!items.length) return ARRAY_TYPES;
  const allInts = items.every((item) => INT_RE.test(item) || HEX_RE.test(item));
  if (allInts) return arrayTypes(items);
  // 浮点数组不是 IntList（`list[int]` 装不下小数），但仍是合法的一维数值序列；
  // 当前词汇表没有 FloatList，按「不猜」处理比谎报 Bytes 安全。
  return null;
}
