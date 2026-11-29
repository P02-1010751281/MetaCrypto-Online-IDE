/**
 * Falcon Sign 生成器（JavaScript）— Algorithm 10，Falcon Specification v1.2 §3.9.1
 *
 * 与原文逐行对应：
 *
 *   1    : r ← {0,1}^{320}                 → 从 RandomStream 游标取 40 字节
 *   2    : c ← HashToPoint(r‖m, q, n)      → 既有 `falcon_hash_to_point`
 *   3    : t ← (−(1/q)·FFT(c)⊙FFT(F), (1/q)·FFT(c)⊙FFT(f)) → 本文件逐点复数乘
 *   4–8  : 内层：ffSampling + ‖s‖ > ⌊β²⌋    → 既有 `falcon_ffsampling`，范数在系数域算
 *   9    : (s1,s2) ← invFFT(s)             → 既有 `falcon_invfft`（带就近取整）
 *   10–11: Compress(s2, slen)，⊥ 则换 nonce → 既有 `falcon_compress`
 *   12   : sig = (r, s)                     → 头字节 `0x30 | log2(n)` + nonce + 压缩串
 *
 * ## 为什么范数在系数域算
 *
 * 原文第 8 行允许在 FFT 域用 (3.8) 算 ‖s‖²。参考实现（`sign.c` 的 `do_sign_tree`）走的是
 * 「先 iFFT、再对整数系数逐项平方」这条；本块跟着参考实现，好处是判据与 `falcon_verify`
 * 完全同口径（verify 只能拿到整数系数）。两路代数等价，差别只在舍入点的位置。
 *
 * ## 复现口径
 *
 * 同一段 `RandomStream` + 同一 `sk`/`tree`/`σ` 在两种语言里给出**同一段签名**：
 * 采样只消费流、不另取随机源；FFT 与 iFFT 是既有的两语言逐字对应实现
 * （跨语言不是逐位相等的那条限制见 `fft-forward.ts`），因此签名内容不承诺跨语言逐位一致，
 * 但**签名必须能通过 `falcon_verify`**——契约测试正是这么判的。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconFfSampling } from './ffsampling';
import { registerFalconFftForward, registerFalconInvFftForward } from './fft-forward';
import { registerFalconCompress, registerFalconHashToPoint } from './blocks';

export function registerFalconSign(): string {
  const fft = registerFalconFftForward();
  const invfft = registerFalconInvFftForward();
  const hashToPoint = registerFalconHashToPoint();
  const compress = registerFalconCompress();
  const ffSampling = registerFalconFfSampling();
  return javascriptGenerator.provideFunction_('falconSign', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(msg, sk, tree, sigma, bound, slen, q, n, stream) {',
    '  if (!Array.isArray(sk)) { throw new TypeError("falcon_sign: sk must be an array of coefficients"); }',
    '  if (typeof n !== "number" || !Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0) {',
    '    throw new RangeError("falcon_sign: n must be an integer power of two >= 2");',
    '  }',
    '  if (typeof q !== "number" || !Number.isInteger(q) || q < 2 || q > 65536) {',
    '    throw new RangeError("falcon_sign: q must be an integer in [2, 65536]");',
    '  }',
    '  if (typeof slen !== "number" || !Number.isInteger(slen) || slen <= 0 || (slen % 8) !== 0) {',
    '    throw new RangeError("falcon_sign: slen must be a positive multiple of 8");',
    '  }',
    '  if (typeof bound !== "number" || !Number.isSafeInteger(bound) || bound < 0) {',
    '    throw new RangeError("falcon_sign: bound must be a non-negative safe integer");',
    '  }',
    '  if (!stream || typeof stream !== "object" || !stream.data || typeof stream.pos !== "number") {',
    '    throw new TypeError("falcon_sign: stream must be a Falcon random stream");',
    '  }',
    '  if (sk.length < 4 * n) {',
    '    throw new RangeError("falcon_sign: sk must have at least 4n coefficients, got " + sk.length);',
    '  }',
    '  var LIMIT = 9007199254740991;',
    '  var coeffs = new Array(4 * n);',
    '  for (var i0 = 0; i0 < 4 * n; i0 += 1) {',
    '    var raw = sk[i0];',
    '    if (typeof raw === "bigint") {',
    '      if (raw > 9007199254740991n || raw < -9007199254740991n) {',
    '        throw new RangeError("falcon_sign: sk coefficient " + i0 + " does not fit in a double");',
    '      }',
    '      coeffs[i0] = Number(raw);',
    '    } else if (typeof raw === "number" && Number.isSafeInteger(raw)) {',
    '      coeffs[i0] = raw;',
    '    } else {',
    '      throw new TypeError("falcon_sign: sk coefficient " + i0 + " is not an integer");',
    '    }',
    '    if (Math.abs(coeffs[i0]) > LIMIT) {',
    '      throw new RangeError("falcon_sign: sk coefficient " + i0 + " does not fit in a double");',
    '    }',
    '  }',
    '  var fh = ' + fft + '(coeffs.slice(0, n));',
    '  var gh = ' + fft + '(coeffs.slice(n, 2 * n));',
    '  var Fh = ' + fft + '(coeffs.slice(2 * n, 3 * n));',
    '  var Gh = ' + fft + '(coeffs.slice(3 * n, 4 * n));',
    '  var logn = Math.round(Math.log2(n));',
    '  var header = 48 | logn;',
    '  var NONCE = 40;',
    '  var sBytes = slen / 8;',
    '  var total = 1 + NONCE + sBytes;',
    '  var msgBytes = typeof msg === "string" ? new TextEncoder().encode(msg) : msg;',
    '  if (!(msgBytes instanceof Uint8Array)) { throw new TypeError("falcon_sign: msg must be a string or a Uint8Array"); }',
    '  var invq = 1 / q;',
    '',
    '  for (var attempt = 0; attempt < 64; attempt += 1) {',
    '    if (stream.pos + NONCE > stream.data.length) {',
    '      throw new RangeError("falcon_sign: the random stream is exhausted while drawing the 40-byte nonce");',
    '    }',
    '    var nonce = stream.data.slice(stream.pos, stream.pos + NONCE);',
    '    stream.pos += NONCE;',
    '    var joined = new Uint8Array(NONCE + msgBytes.length);',
    '    joined.set(nonce, 0);',
    '    joined.set(msgBytes, NONCE);',
    '    var c = ' + hashToPoint + '(joined, q, n);',
    '    var ch = ' + fft + '(c);',
    '    var t0 = new Array(2 * n);',
    '    var t1 = new Array(2 * n);',
    '    for (var k = 0; k < n; k += 1) {',
    '      var cr = ch[2 * k];',
    '      var ci = ch[2 * k + 1];',
    '      var fR = fh[2 * k];',
    '      var fI = fh[2 * k + 1];',
    '      var FR = Fh[2 * k];',
    '      var FI = Fh[2 * k + 1];',
    '      t0[2 * k] = -(cr * FR - ci * FI) * invq;',
    '      t0[2 * k + 1] = -(cr * FI + ci * FR) * invq;',
    '      t1[2 * k] = (cr * fR - ci * fI) * invq;',
    '      t1[2 * k + 1] = (cr * fI + ci * fR) * invq;',
    '    }',
    '    for (var inner = 0; inner < 64; inner += 1) {',
    '      var z = ' + ffSampling + '(tree, t0, t1, sigma, stream);',
    '      if (!Array.isArray(z) || z.length !== 4 * n) {',
    '        throw new RangeError("falcon_sign: ffSampling must return 4n values");',
    '      }',
    '      var s0 = new Array(2 * n);',
    '      var s1 = new Array(2 * n);',
    '      for (var k2 = 0; k2 < n; k2 += 1) {',
    '        var d0r = t0[2 * k2] - z[2 * k2];',
    '        var d0i = t0[2 * k2 + 1] - z[2 * k2 + 1];',
    '        var d1r = t1[2 * k2] - z[2 * n + 2 * k2];',
    '        var d1i = t1[2 * k2 + 1] - z[2 * n + 2 * k2 + 1];',
    '        var gR = gh[2 * k2];',
    '        var gI = gh[2 * k2 + 1];',
    '        var GR = Gh[2 * k2];',
    '        var GI = Gh[2 * k2 + 1];',
    '        var fR2 = fh[2 * k2];',
    '        var fI2 = fh[2 * k2 + 1];',
    '        var FR2 = Fh[2 * k2];',
    '        var FI2 = Fh[2 * k2 + 1];',
    '        s0[2 * k2] = (d0r * gR - d0i * gI) + (d1r * GR - d1i * GI);',
    '        s0[2 * k2 + 1] = (d0r * gI + d0i * gR) + (d1r * GI + d1i * GR);',
    '        s1[2 * k2] = -((d0r * fR2 - d0i * fI2) + (d1r * FR2 - d1i * FI2));',
    '        s1[2 * k2 + 1] = -(d0r * fI2 + d0i * fR2 + d1r * FI2 + d1i * FR2);',
    '      }',
    '      var c0 = ' + invfft + '(s0);',
    '      var c1 = ' + invfft + '(s1);',
    '      var norm = 0;',
    '      var s2 = new Array(n);',
    // 原文第 9 行：(s1, s2) ← invFFT(s)。s 已经等于 (c, 0) − z·B̂，
    // 所以 c0、c1 本身就是 s1、s2；不要再减一次 c、也不要再取负。
    '      for (var i2 = 0; i2 < n; i2 += 1) {',
    '        norm += c0[i2] * c0[i2] + c1[i2] * c1[i2];',
    '        s2[i2] = c1[i2];',
    '      }',
    '      if (norm > bound) { continue; }',
    '      var packed = ' + compress + '(s2, slen, n);',
    '      if (packed === null) { break; }',
    '      var out = new Uint8Array(total);',
    '      out[0] = header;',
    '      out.set(nonce, 1);',
    '      out.set(packed, 1 + NONCE);',
    '      return out;',
    '    }',
    '  }',
    '  throw new RangeError(',
    '    "falcon_sign: no signature passed the norm check and the encoding check in 64 nonces; "',
    '      + "supply a longer random stream or check that the tree matches sigma",',
    '  );',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_sign'] = function (
  block: Block,
): [string, Order] {
  const parts = (['MSG', 'SK', 'TREE', 'SIGMA', 'BOUND', 'SLEN', 'Q', 'N', 'STREAM'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconSign();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};
