/**
 * Falcon Sign 生成器（Python）— Algorithm 10，Falcon Specification v1.2 §3.9.1
 *
 * 与 `src/generators/javascript/falcon/sign.ts` 逐行对应：同一段随机流、
 * 同一个 `sk`/`tree`/`σ` 在两侧走同一串步骤（取 nonce → HashToPoint → t → ffSampling →
 * s → 系数域范数 → Compress → 换 nonce）。
 *
 * 跨语言口径：签名内容不承诺逐位一致（FFT/iFFT 的 libm 差异，见 `fft-forward.ts`），
 * 但**两侧都必须能通过 `falcon_verify`**——这是契约测试的判据。
 */
import { pythonGenerator, Order } from 'blockly/python';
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
  return pythonGenerator.provideFunction_('falcon_sign', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, sk, tree, sigma, bound, slen, q, n, stream):',
    '    if not isinstance(sk, list):',
    '        raise TypeError("falcon_sign: sk must be an array of coefficients")',
    '    if isinstance(n, bool) or not isinstance(n, int) or n < 2 or (n & (n - 1)) != 0:',
    '        raise ValueError("falcon_sign: n must be an integer power of two >= 2")',
    '    if isinstance(q, bool) or not isinstance(q, int) or q < 2 or q > 65536:',
    '        raise ValueError("falcon_sign: q must be an integer in [2, 65536]")',
    '    if isinstance(slen, bool) or not isinstance(slen, int) or slen <= 0 or (slen % 8) != 0:',
    '        raise ValueError("falcon_sign: slen must be a positive multiple of 8")',
    '    if isinstance(bound, bool) or not isinstance(bound, int) or bound < 0:',
    '        raise ValueError("falcon_sign: bound must be a non-negative integer")',
    '    if not hasattr(stream, "data") or not hasattr(stream, "pos"):',
    '        raise TypeError("falcon_sign: stream must be a Falcon random stream")',
    '    if len(sk) < 4 * n:',
    '        raise ValueError(',
    '            "falcon_sign: sk must have at least 4n coefficients, got %d" % len(sk)',
    '        )',
    '    LIMIT = 9007199254740991',
    '    coeffs = []',
    '    for i0 in range(4 * n):',
    '        raw = sk[i0]',
    '        if isinstance(raw, bool) or not isinstance(raw, int):',
    '            raise TypeError("falcon_sign: sk coefficient %d is not an integer" % i0)',
    '        if raw > LIMIT or raw < -LIMIT:',
    '            raise ValueError("falcon_sign: sk coefficient %d does not fit in a double" % i0)',
    '        coeffs.append(raw)',
    '    fh = ' + fft + '(coeffs[0:n])',
    '    gh = ' + fft + '(coeffs[n:2 * n])',
    '    Fh = ' + fft + '(coeffs[2 * n:3 * n])',
    '    Gh = ' + fft + '(coeffs[3 * n:4 * n])',
    '    logn = n.bit_length() - 1',
    '    header = 48 | logn',
    '    NONCE = 40',
    '    s_bytes = slen // 8',
    '    total = 1 + NONCE + s_bytes',
    '    if isinstance(msg, str):',
    '        msg_bytes = msg.encode("utf-8")',
    '    elif isinstance(msg, (bytes, bytearray)):',
    '        msg_bytes = bytes(msg)',
    '    else:',
    '        raise TypeError("falcon_sign: msg must be a string or bytes")',
    '    invq = 1.0 / q',
    '',
    '    for _attempt in range(64):',
    '        if stream.pos + NONCE > len(stream.data):',
    '            raise ValueError(',
    '                "falcon_sign: the random stream is exhausted while drawing the 40-byte nonce"',
    '            )',
    '        nonce = stream.data[stream.pos:stream.pos + NONCE]',
    '        stream.pos += NONCE',
    '        c = ' + hashToPoint + '(bytes(nonce) + msg_bytes, q, n)',
    '        ch = ' + fft + '(c)',
    '        t0 = [0.0] * (2 * n)',
    '        t1 = [0.0] * (2 * n)',
    '        for k in range(n):',
    '            cr = ch[2 * k]',
    '            ci = ch[2 * k + 1]',
    '            f_r = fh[2 * k]',
    '            f_i = fh[2 * k + 1]',
    '            F_r = Fh[2 * k]',
    '            F_i = Fh[2 * k + 1]',
    '            t0[2 * k] = -(cr * F_r - ci * F_i) * invq',
    '            t0[2 * k + 1] = -(cr * F_i + ci * F_r) * invq',
    '            t1[2 * k] = (cr * f_r - ci * f_i) * invq',
    '            t1[2 * k + 1] = (cr * f_i + ci * f_r) * invq',
    '        for _inner in range(64):',
    '            z = ' + ffSampling + '(tree, t0, t1, sigma, stream)',
    '            if not isinstance(z, list) or len(z) != 4 * n:',
    '                raise ValueError("falcon_sign: ffSampling must return 4n values")',
    '            s0 = [0.0] * (2 * n)',
    '            s1 = [0.0] * (2 * n)',
    '            for k2 in range(n):',
    '                d0r = t0[2 * k2] - z[2 * k2]',
    '                d0i = t0[2 * k2 + 1] - z[2 * k2 + 1]',
    '                d1r = t1[2 * k2] - z[2 * n + 2 * k2]',
    '                d1i = t1[2 * k2 + 1] - z[2 * n + 2 * k2 + 1]',
    '                gR = gh[2 * k2]',
    '                gI = gh[2 * k2 + 1]',
    '                GR = Gh[2 * k2]',
    '                GI = Gh[2 * k2 + 1]',
    '                fR2 = fh[2 * k2]',
    '                fI2 = fh[2 * k2 + 1]',
    '                FR2 = Fh[2 * k2]',
    '                FI2 = Fh[2 * k2 + 1]',
    '                s0[2 * k2] = (d0r * gR - d0i * gI) + (d1r * GR - d1i * GI)',
    '                s0[2 * k2 + 1] = (d0r * gI + d0i * gR) + (d1r * GI + d1i * GR)',
    '                s1[2 * k2] = -((d0r * fR2 - d0i * fI2) + (d1r * FR2 - d1i * FI2))',
    '                s1[2 * k2 + 1] = -(d0r * fI2 + d0i * fR2 + d1r * FI2 + d1i * FR2)',
    '            c0 = ' + invfft + '(s0)',
    '            c1 = ' + invfft + '(s1)',
    '            norm = 0',
    '            s2 = [0] * n',
    '            for i2 in range(n):',
    '                norm += c0[i2] * c0[i2] + c1[i2] * c1[i2]',
    '                s2[i2] = c1[i2]',
    '            if norm > bound:',
    '                continue',
    '            packed = ' + compress + '(s2, slen, n)',
    '            if packed is None:',
    '                break',
    '            return bytes([header]) + bytes(nonce) + bytes(packed)',
    '    raise ValueError(',
    '        "falcon_sign: no signature passed the norm check and the encoding check in 64 nonces; "',
    '        "supply a longer random stream or check that the tree matches sigma"',
    '    )',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_sign'] = function (
  block: Block,
): [string, Order] {
  const parts = (['MSG', 'SK', 'TREE', 'SIGMA', 'BOUND', 'SLEN', 'Q', 'N', 'STREAM'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconSign();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};
