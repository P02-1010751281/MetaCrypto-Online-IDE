/**
 * GM-RNG 原子块 Python 代码生成器
 * SM3-HMAC-DRBG 教学路径：借鉴 SP 800-90A §10.1.2 的 HMAC_DRBG 结构，以 SM3 为 PRF；
 * GM/T 0103 仅作 RNG 总体框架背景。不是完整 RNG，也不声明符合上述标准。
 *
 * sm3_hmac 由 hash/sm3.ts 的 registerSm3Hmac() 统一提供（SM3 压缩/填充复用共享实现），
 * 其输出已对照 GB/T 32905-2016 官方向量与 hashlib/hmac 的 SM3 复算；回退仍只覆盖
 * Demo 登记样例，未运行 NIST CAVP / Botan 完整向量集。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerSm3Hmac } from '../hash/sm3';

/** SM3-HMAC-DRBG 确定性教学路径（不是完整 RNG） */
function registerGmDrbg(): string {
  registerSm3Hmac();
  return pythonGenerator.provideFunction_('gm_drbg', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(entropy, nonce, perso, length):',
    "    if type(length) is not int or not 0 <= length <= 65536: raise ValueError('GM-RNG output length must be an integer from 0 to 65536 bytes')",
    '    seed = bytes(entropy or []) + bytes(nonce or []) + bytes(perso or [])',
    '    k = bytes([0]) * 32',
    '    v = bytes([1]) * 32',
    '    def upd(provided):',
    '        nonlocal k, v',
    '        k = sm3_hmac(k, v + b"\\x00" + provided)',
    '        v = sm3_hmac(k, v)',
    '        k = sm3_hmac(k, v + b"\\x01" + provided)',
    '        v = sm3_hmac(k, v)',
    '    upd(seed)',
    '    out = b""',
    '    while len(out) < length:',
    '        v = sm3_hmac(k, v)',
    '        out += v',
    '    k = sm3_hmac(k, v + b"\\x00")',
    '    v = sm3_hmac(k, v)',
    '    return list(out[:length])',
  ]);
}

pythonGenerator.forBlock['gm_rng'] = function (block: Block): [string, number] {
  const entropy = pythonGenerator.valueToCode(block, 'ENTROPY', Order.ATOMIC) || '[]';
  const nonce = pythonGenerator.valueToCode(block, 'NONCE', Order.ATOMIC) || '[]';
  const perso = pythonGenerator.valueToCode(block, 'PERSO', Order.ATOMIC) || '[]';
  const len = pythonGenerator.valueToCode(block, 'LEN', Order.ATOMIC) || '32';
  const fn = registerGmDrbg();
  return ['bytes(' + fn + '(' + entropy + ', ' + nonce + ', ' + perso + ', ' + len + '))', Order.ATOMIC];
};
