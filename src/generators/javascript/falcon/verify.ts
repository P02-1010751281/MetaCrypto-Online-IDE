/**
 * Falcon Verify 生成器（JavaScript）— Algorithm 16。
 *
 * 复用同族的 `falconHashToPoint` 与 `falconDecompress`，不重写这两步：
 * 重写会让「Verify 用的哈希/解码」与「独立块用的」有分叉风险。
 *
 * negacyclic 乘法单独写成 `falconNegacyclicMul`：`Zq[x]/(x^n+1)` 里
 * `x^(n−1+i)` 的回绕项系数取负，与普通卷积（`pq_poly_mul`）不是一回事。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerFalconDecompress, registerFalconHashToPoint } from './blocks';

/** `Zq[x]/(x^n+1)` 的系数乘法：高次项回绕时取负，最后逐项归一化到 [0,q)。 */
export function registerFalconNegacyclicMul(): string {
  return javascriptGenerator.provideFunction_('falconNegacyclicMul', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b, q, n) {',
    '  if (!Array.isArray(a) || !Array.isArray(b)) throw new TypeError("NegacyclicMul: operands must be integer arrays");',
    '  if (a.length !== n || b.length !== n) throw new RangeError("NegacyclicMul: both operands must have n coefficients");',
    '  var out = new Array(n).fill(0);',
    '  for (var i = 0; i < n; i += 1) {',
    '    if (a[i] === 0) continue;',
    '    for (var j = 0; j < n; j += 1) {',
    '      var k = i + j;',
    '      var term = a[i] * b[j];',
    '      if (k < n) { out[k] += term; } else { out[k - n] -= term; }',
    '    }',
    '  }',
    '  for (var t = 0; t < n; t += 1) { out[t] = ((out[t] % q) + q) % q; }',
    '  return out;',
    '}',
  ]);
}

/** 把系数从 [0,q) 归一化到 ⌈−q/2⌉…⌊q/2⌋：原文第 4 步要求。 */
export function registerFalconNormalize(): string {
  return javascriptGenerator.provideFunction_('falconNormalize', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, q) {',
    '  var half = Math.floor(q / 2);',
    '  return a.map(function (v) {',
    '    var r = ((v % q) + q) % q;',
    '    return r > half ? r - q : r;',
    '  });',
    '}',
  ]);
}

export function registerFalconVerify(): string {
  const hashName = registerFalconHashToPoint();
  const decompressName = registerFalconDecompress();
  const mulName = registerFalconNegacyclicMul();
  const normName = registerFalconNormalize();
  return javascriptGenerator.provideFunction_('falconVerify', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(msg, sig, pk, bound, q, n) {',
    '  if (!(sig instanceof Uint8Array)) throw new TypeError("Falcon Verify: sig must be a Uint8Array");',
    '  if (!Array.isArray(pk)) throw new TypeError("Falcon Verify: pk must be an integer array");',
    '  if (pk.length !== n) throw new RangeError("Falcon Verify: pk must have n coefficients");',
    '  if (!Number.isSafeInteger(bound) || bound < 0) throw new RangeError("Falcon Verify: bound must be a non-negative integer");',
    // 签名总长 = 1 字节头 + 40 字节 nonce r + ⌈slen/8⌉ 字节压缩的 s。
    '  var nonceLen = 40;',
    '  if (sig.length < 1 + nonceLen) return false;',
    // 原文的 slen = 8·sbytelen − 328，而 sbytelen 是**整个签名**的字节长。
    // 展开即 slen = 8·(sbytelen − 41)，正好等于尾部 s 段的字节数 × 8——
    // 所以直接由尾部长度推出 slen，不必再减 328。
    '  var sByteLen = sig.length - 1 - nonceLen;',
    '  var slen = 8 * sByteLen;',
    // 第 1 步：r||m 的哈希。r 是 nonce 那 40 字节，m 是消息。
    '  var nonce = sig.slice(1, 1 + nonceLen);',
    '  var msgBytes = typeof msg === "string" ? new TextEncoder().encode(msg) : msg;',
    '  var joined = new Uint8Array(nonce.length + msgBytes.length);',
    '  joined.set(nonce); joined.set(msgBytes, nonce.length);',
    '  var c = ' + hashName + '(joined, q, n);',
    // 第 2 步：s2 ← Decompress(尾部, slen, n)；⊥ 时拒绝。
    '  var s2 = ' + decompressName + '(sig.slice(1 + nonceLen), slen, n);',
    '  if (s2 === null) return false;',
    // 第 4 步：s1 ← c − s2·h mod q，再归一化到 ⌈−q/2⌉…⌊q/2⌋。
    '  var prod = ' + mulName + '(s2, pk, q, n);',
    '  var s1 = c.map(function (v, i) { return (((v - prod[i]) % q) + q) % q; });',
    '  s1 = ' + normName + '(s1, q);',
    // 第 5 步：比较范数平方（原文明确说避免开方，只用整数比较平方）。
    '  var total = 0;',
    '  for (var i = 0; i < n; i += 1) { total += s1[i] * s1[i]; }',
    '  for (var j = 0; j < n; j += 1) { total += s2[j] * s2[j]; }',
    '  return total <= bound;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_verify'] = function (
  block: Block,
): [string, Order] {
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '""';
  const sig =
    javascriptGenerator.valueToCode(block, 'SIG', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const pk = javascriptGenerator.valueToCode(block, 'PK', Order.ATOMIC) || '[]';
  const bound = javascriptGenerator.valueToCode(block, 'BOUND', Order.ATOMIC) || '34034726';
  const q = javascriptGenerator.valueToCode(block, 'Q', Order.ATOMIC) || '12289';
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '512';
  const fn = registerFalconVerify();
  return [fn + '(' + msg + ', ' + sig + ', ' + pk + ', ' + bound + ', ' + q + ', ' + n + ')', Order.FUNCTION_CALL];
};
