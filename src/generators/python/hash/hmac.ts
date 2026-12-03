/**
 * HMAC-SHA256 共享实现（Python 生成器）。
 *
 * 此前两处各注册一份同名 `hmac_sha256`：`remaining.ts` 的 `hash_hmac` SHA-256 分支
 * （带输入规约）与 `ecdsa/blocks.ts`（不带规约）。`provideFunction_` 按名去重，
 * 于是**谁先生成谁的定义生效**——同一工作区里两条路径拿到的可能是不同实现。
 * 抽到这里后两处都调用本函数，名字与函数体唯一。
 *
 * 输入规约（UTF-8 文本 / bytes / 0–255 字节列表）与 SM3-HMAC 共用
 * `registerHmacInputBytes()`，两条 HMAC 路径的非法输入行为因此一致。
 */
import { pythonGenerator } from 'blockly/python';

import { registerHmacInputBytes } from './sm3';

export function registerHmacSha256(): string {
  const inputBytes = registerHmacInputBytes();
  return pythonGenerator.provideFunction_('hmac_sha256', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key,msg):',
    '    import hmac,hashlib',
    '    key = ' + inputBytes + '(key)',
    '    msg = ' + inputBytes + '(msg)',
    "    return hmac.new(key,msg,'sha256').digest()",
  ]);
}
