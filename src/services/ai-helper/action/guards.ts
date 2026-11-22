/**
 * 校验层共用的纯判据。零依赖：不读 DOM、fs、网络，只做字符串与形状判断。
 *
 * 单独成文件的原因是它们被入口、引用检查、路径检查、状态检查四处同时用到；
 * 复制四份会在改动时静默漂移（例如只放宽一处对控制字符的判定）。
 */

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/**
 * 是否含 C0 控制字符或 DEL。
 *
 * 不用正则：`no-control-regex` 禁止在字面量里写控制字符范围，而用 `new RegExp` 拼出来的
 * 正则又会被读成动态构造。逐字符判断最直白，也顺带覆盖了 U+007F。
 */
export function hasControlChar(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** UTF-8 字节长度（浏览器与 Node 都有 TextEncoder，不引三方库）。 */
export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}
