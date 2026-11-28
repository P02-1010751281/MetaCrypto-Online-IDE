/**
 * Falcon Verify 生成器（Python）— Algorithm 16。
 *
 * 与 JavaScript 侧逐句对应：复用同族的 `falcon_hash_to_point` 与 `falcon_decompress`，
 * negacyclic 乘法与归一化各自成函数。两侧都按原文第 5 步比较**范数平方**。
 *
 * 签名位长：原文的 `slen = 8·sbytelen − 328`，而 `sbytelen` 是**整个签名**的字节长，
 * 展开即 `8·(sbytelen − 41)`，正好等于尾部 s 段的字节数 × 8。故直接由尾部长度推 slen。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerFalconDecompress, registerFalconHashToPoint } from './blocks';

/** `Zq[x]/(x^n+1)` 的系数乘法：高次项回绕时取负，最后逐项归一化到 [0,q)。 */
export function registerFalconNegacyclicMul(): string {
  return pythonGenerator.provideFunction_('falcon_negacyclic_mul', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b, q, n):',
    '    if not isinstance(a, (list, tuple)) or not isinstance(b, (list, tuple)): raise TypeError("NegacyclicMul: operands must be integer lists")',
    '    if len(a) != n or len(b) != n: raise ValueError("NegacyclicMul: both operands must have n coefficients")',
    '    out = [0] * n',
    '    for i in range(n):',
    '        if a[i] == 0: continue',
    '        for j in range(n):',
    '            k = i + j',
    '            term = a[i] * b[j]',
    '            if k < n: out[k] += term',
    '            else: out[k - n] -= term',
    '    return [v % q for v in out]',
  ]);
}

/** 把系数从 [0,q) 归一化到 ⌈−q/2⌉…⌊q/2⌋：原文第 4 步要求。 */
export function registerFalconNormalize(): string {
  return pythonGenerator.provideFunction_('falcon_normalize', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, q):',
    '    half = q // 2',
    '    return [(v % q) - q if (v % q) > half else (v % q) for v in a]',
  ]);
}

export function registerFalconVerify(): string {
  const hashName = registerFalconHashToPoint();
  const decompressName = registerFalconDecompress();
  const mulName = registerFalconNegacyclicMul();
  const normName = registerFalconNormalize();
  return pythonGenerator.provideFunction_('falcon_verify', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, sig, pk, bound, q, n):',
    '    if not isinstance(sig, (bytes, bytearray)): raise TypeError("Falcon Verify: sig must be bytes")',
    '    if not isinstance(pk, (list, tuple)): raise TypeError("Falcon Verify: pk must be an integer list")',
    '    if len(pk) != n: raise ValueError("Falcon Verify: pk must have n coefficients")',
    '    if isinstance(bound, bool) or not isinstance(bound, int) or bound < 0: raise ValueError("Falcon Verify: bound must be a non-negative integer")',
    '    nonce_len = 40',
    '    if len(sig) < 1 + nonce_len: return False',
    '    s_bytelen = len(sig) - 1 - nonce_len',
    '    slen = 8 * s_bytelen',
    '    nonce = bytes(sig[1:1 + nonce_len])',
    '    msg_bytes = msg.encode("utf-8") if isinstance(msg, str) else (bytes(msg) if not isinstance(msg, (bytes, bytearray)) else bytes(msg))',
    '    c = ' + hashName + '(nonce + msg_bytes, q, n)',
    '    s2 = ' + decompressName + '(bytes(sig[1 + nonce_len:]), slen, n)',
    '    if s2 is None: return False',
    '    prod = ' + mulName + '(s2, pk, q, n)',
    '    s1 = ' + normName + '([(v - prod[i]) % q for i, v in enumerate(c)], q)',
    '    total = sum(v * v for v in s1) + sum(v * v for v in s2)',
    '    return total <= bound',
  ]);
}

pythonGenerator.forBlock['falcon_verify'] = function (
  block: Block,
): [string, Order] {
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '""';
  const sig = pythonGenerator.valueToCode(block, 'SIG', Order.ATOMIC) || 'bytes()';
  const pk = pythonGenerator.valueToCode(block, 'PK', Order.ATOMIC) || '[]';
  const bound = pythonGenerator.valueToCode(block, 'BOUND', Order.ATOMIC) || '34034726';
  const q = pythonGenerator.valueToCode(block, 'Q', Order.ATOMIC) || '12289';
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '512';
  const fn = registerFalconVerify();
  return [
    `${fn}(${msg}, ${sig}, ${pk}, ${bound}, ${q}, ${n})`,
    Order.FUNCTION_CALL,
  ];
};
