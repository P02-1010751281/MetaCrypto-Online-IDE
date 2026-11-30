/**
 * Falcon ffSampling 生成器（Python）— Algorithm 11，Falcon Specification v1.2 §3.9.2
 *
 * 与 `src/generators/javascript/falcon/ffsampling.ts` 逐行对应，差别只有语言层面。
 * 树来自 `falcon_ffldl`（未归一化），入口处按 Keygen 第 6–7 行把叶子归一化成
 * `σ′ = σ/√leaf.value`；`math.sqrt` 与 `Math.sqrt` 都是正确舍入。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

import { registerFalconSplitFft, registerFalconMergeFft } from './fft';
import { registerFalconSamplerZOnStream } from './stream';

export function registerFalconFfSampling(): string {
  const splitFft = registerFalconSplitFft();
  const mergeFft = registerFalconMergeFft();
  const sampler = registerFalconSamplerZOnStream();
  return pythonGenerator.provideFunction_('falcon_ff_sampling', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(tree, t0, t1, sigma, stream):',
    '    import math',
    '    if not isinstance(tree, (list, tuple)):',
    '        raise TypeError("falcon_ffsampling: tree must be a flat FftPoly list")',
    '    if not isinstance(t0, (list, tuple)) or not isinstance(t1, (list, tuple)):',
    '        raise TypeError("falcon_ffsampling: t0 and t1 must be FftPoly lists")',
    '    n = len(t0) // 2',
    '    if n < 2 or (n & (n - 1)) != 0:',
    '        raise ValueError(',
    '            "falcon_ffsampling: degree n = |t0|/2 must be a power of two >= 2, got %d" % n',
    '        )',
    '    if len(t1) != 2 * n:',
    '        raise ValueError("falcon_ffsampling: t0 and t1 must have the same length 2n")',
    '    log = 0',
    '    while (1 << log) < n:',
    '        log += 1',
    '    expected = n * (2 * log + 1)',
    '    if len(tree) != expected:',
    '        raise ValueError(',
    '            "falcon_ffsampling: tree length must be n*(2*log2(n)+1) = %d, got %d"',
    '            % (expected, len(tree))',
    '        )',
    '    if isinstance(sigma, bool) or not isinstance(sigma, (int, float)) or sigma <= 0:',
    '        raise ValueError("falcon_ffsampling: sigma must be a finite positive number")',
    '    sigma = float(sigma)',
    // Table 3.3：σmin 按度数分档（512 → 1.277833697，1024 → 1.298280334），σmax 两档同为 1.8205。
    '    SIGMA_MIN = 1.298280334 if n >= 1024 else 1.277833697',
    '    SIGMA_MAX = 1.8205',
    '    cursor = [0]',
    '',
    '    def leaf():',
    '        value = tree[cursor[0]]',
    '        cursor[0] += 1',
    '        if not isinstance(value, (int, float)) or isinstance(value, bool) or not (value > 0):',
    '            raise ValueError(',
    '                "falcon_ffsampling: leaf Gram value must be a finite positive number"',
    '            )',
    '        normalized = sigma / math.sqrt(value)',
    '        if not (SIGMA_MIN <= normalized <= SIGMA_MAX):',
    '            raise ValueError(',
    '                "falcon_ffsampling: normalized leaf sigma %r is outside [%r, %r]"',
    '                " the tree probably does not come from the matching sigma"',
    '                % (normalized, SIGMA_MIN, SIGMA_MAX)',
    '            )',
    '        return {"sigma": normalized}',
    '',
    '    def node(m):',
    '        start = cursor[0]',
    '        cursor[0] += 2 * m',
    '        part = tree[start:start + 2 * m]',
    '        if len(part) != 2 * m:',
    '            raise ValueError("falcon_ffsampling: tree ended before the expected node")',
    '        if m == 2:',
    '            return {"l": part, "left": leaf(), "right": leaf()}',
    '        return {"l": part, "left": node(m // 2), "right": node(m // 2)}',
    '',
    '    root = node(n)',
    '    if cursor[0] != len(tree):',
    '        raise ValueError(',
    '            "falcon_ffsampling: tree has %d trailing values" % (len(tree) - cursor[0])',
    '        )',
    '',
    '    def rec(m, a, b, current):',
    '        if m == 1:',
    '            z1 = ' + sampler + '(a[0], current["sigma"], stream)',
    '            z2 = ' + sampler + '(b[0], current["sigma"], stream)',
    '            return [z1, 0.0, z2, 0.0]',
    '        halves = ' + splitFft + '(b)',
    '        b0 = list(halves[:m])',
    '        b1 = list(halves[m:2 * m])',
    '        z_right_pair = rec(m // 2, b0, b1, current["right"])',
    '        z_right = ' + mergeFft + '(z_right_pair)',
    // ⊙ 是 FFT 表示下的逐点积，ℓ 是复值：必须做复数乘法，不能把实部虚部各乘一次。
    '        shifted = [0.0] * (2 * m)',
    '        for k2 in range(m):',
    '            dr = b[2 * k2] - z_right[2 * k2]',
    '            di = b[2 * k2 + 1] - z_right[2 * k2 + 1]',
    '            lr2 = current["l"][2 * k2]',
    '            li2 = current["l"][2 * k2 + 1]',
    '            shifted[2 * k2] = a[2 * k2] + (dr * lr2 - di * li2)',
    '            shifted[2 * k2 + 1] = a[2 * k2 + 1] + (dr * li2 + di * lr2)',
    '        halves2 = ' + splitFft + '(shifted)',
    '        a0 = list(halves2[:m])',
    '        a1 = list(halves2[m:2 * m])',
    '        z_left_pair = rec(m // 2, a0, a1, current["left"])',
    '        z_left = ' + mergeFft + '(z_left_pair)',
    '        return list(z_left) + list(z_right)',
    '',
    '    return rec(n, list(t0), list(t1), root)',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_ffsampling'] = function (
  block: Block,
): [string, Order] {
  const parts = (['TREE', 'T0', 'T1', 'SIGMA', 'STREAM'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconFfSampling();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};
