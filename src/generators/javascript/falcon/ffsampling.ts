/**
 * Falcon ffSampling 生成器（JavaScript）— Algorithm 11，Falcon Specification v1.2 §3.9.2
 *
 * 与原文逐行对应：
 *
 *   1–5 : n = 1 时 z0 ← SamplerZ(t0, σ′)、z1 ← SamplerZ(t1, σ′)（σ′ = T.value）
 *   6   : (ℓ, T0, T1) ← (T.value, T.leftchild, T.rightchild)
 *   7   : t1 ← splitfft(t1)
 *   8   : z1 ← ffSampling_{n/2}(t1, T1)
 *   9   : z1 ← mergefft(z1)
 *  10   : t′0 ← t0 + (t1 − z1) ⊙ ℓ
 *  11   : t0 ← splitfft(t′0)
 *  12   : z0 ← ffSampling_{n/2}(t0, T0)
 *  13   : z0 ← mergefft(z0)
 *  14   : return z = (z0, z1)
 *
 * 树来自 `falcon_ffldl`，是 **未归一化** 的 LDL 树（Keygen 第 5 行）；原文 Keygen 第 6–7 行
 * 才把叶子归一化成 `leaf.value ← σ/√leaf.value`。本块在入口处做这一步归一化，
 * 因此输入是 `(tree, t0, t1, σ, stream)`，而不是一个已经归一化的树。
 *
 * 展平布局（与 `falcon_ffldl` 逐位相同）：先序；内部节点写 ℓ 的 `2m` 个实数（m 为环次数），
 * 基例 m = 2 写 ℓ 的 4 个实数、再写 `D00`、`D11` 两个叶子值。总长 `n·(2·log₂n + 1)`。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconSplitFft, registerFalconMergeFft } from './fft';
import { registerFalconSamplerZStream } from './stream';

export function registerFalconFfSampling(): string {
  const splitFft = registerFalconSplitFft();
  const mergeFft = registerFalconMergeFft();
  const sampler = registerFalconSamplerZStream();
  return javascriptGenerator.provideFunction_('falconFfSampling', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(tree, t0, t1, sigma, stream) {',
    '  if (!Array.isArray(tree) && !(ArrayBuffer.isView(tree) && typeof tree.length === "number")) {',
    '    throw new TypeError("falcon_ffsampling: tree must be a flat FftPoly array");',
    '  }',
    '  if (!Array.isArray(t0) || !Array.isArray(t1)) {',
    '    throw new TypeError("falcon_ffsampling: t0 and t1 must be FftPoly arrays");',
    '  }',
    '  var n = t0.length / 2;',
    '  if (!Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0) {',
    '    throw new RangeError("falcon_ffsampling: degree n = |t0|/2 must be a power of two >= 2, got " + n);',
    '  }',
    '  if (t1.length !== 2 * n) {',
    '    throw new RangeError("falcon_ffsampling: t0 and t1 must have the same length 2n");',
    '  }',
    '  var log = 0;',
    '  while ((1 << log) < n) { log += 1; }',
    '  var expected = n * (2 * log + 1);',
    '  if (tree.length !== expected) {',
    '    throw new RangeError(',
    '      "falcon_ffsampling: tree length must be n*(2*log2(n)+1) = " + expected + ", got " + tree.length,',
    '    );',
    '  }',
    '  if (typeof sigma !== "number" || !isFinite(sigma) || sigma <= 0) {',
    '    throw new RangeError("falcon_ffsampling: sigma must be a finite positive number");',
    '  }',
    // Table 3.3：σmin 按度数分档（512 → 1.277833697，1024 → 1.298280334），σmax 两档同为 1.8205。
    // 小度数（< 512）标准没有参数集，沿用 512 的值作为更宽的那一侧。
    '  var SIGMA_MIN = n >= 1024 ? 1.298280334 : 1.277833697;',
    '  var SIGMA_MAX = 1.8205;',
    '  var cursor = 0;',
    '',
    '  function leaf(sigma2) {',
    '    var value = tree[cursor];',
    '    cursor += 1;',
    '    if (typeof value !== "number" || !isFinite(value) || !(value > 0)) {',
    '      throw new RangeError("falcon_ffsampling: leaf Gram value must be a finite positive number");',
    '    }',
    '    var normalized = sigma / Math.sqrt(value);',
    '    if (!(normalized >= SIGMA_MIN && normalized <= SIGMA_MAX)) {',
    '      throw new RangeError(',
    '        "falcon_ffsampling: normalized leaf sigma " + normalized + " is outside [" + SIGMA_MIN + ", " + SIGMA_MAX + "]"',
    '          + "; the tree probably does not come from the matching sigma",',
    '      );',
    '    }',
    '    return { sigma: normalized };',
    '  }',
    '',
    '  function node(m) {',
    '    var l = tree.slice(cursor, cursor + 2 * m);',
    '    cursor += 2 * m;',
    '    if (l.length !== 2 * m) {',
    '      throw new RangeError("falcon_ffsampling: tree ended before the expected node");',
    '    }',
    '    if (m === 2) {',
    '      return { l: l, left: leaf(), right: leaf() };',
    '    }',
    '    return { l: l, left: node(m / 2), right: node(m / 2) };',
    '  }',
    '',
    '  var root = node(n);',
    '  if (cursor !== tree.length) {',
    '    throw new RangeError("falcon_ffsampling: tree has " + (tree.length - cursor) + " trailing values");',
    '  }',
    '',
    '  function rec(m, a, b, current) {',
    '    if (m === 1) {',
    '      var z1 = ' + sampler + '(a[0], current.sigma, stream);',
    '      var z2 = ' + sampler + '(b[0], current.sigma, stream);',
    '      return [z1, 0, z2, 0];',
    '    }',
    '    var halves = ' + splitFft + '(b);',
    '    var b0 = halves.slice(0, m);',
    '    var b1 = halves.slice(m, 2 * m);',
    '    var zRightPair = rec(m / 2, b0, b1, current.right);',
    '    var zRight = ' + mergeFft + '(zRightPair);',
    '    var shifted = new Array(2 * m);',
    '    for (var k2 = 0; k2 < m; k2 += 1) {',
    '      var dr = b[2 * k2] - zRight[2 * k2];',
    '      var di = b[2 * k2 + 1] - zRight[2 * k2 + 1];',
    '      var lr2 = current.l[2 * k2];',
    '      var li2 = current.l[2 * k2 + 1];',
    '      shifted[2 * k2] = a[2 * k2] + (dr * lr2 - di * li2);',
    '      shifted[2 * k2 + 1] = a[2 * k2 + 1] + (dr * li2 + di * lr2);',
    '    }',
    '    var halves2 = ' + splitFft + '(shifted);',
    '    var a0 = halves2.slice(0, m);',
    '    var a1 = halves2.slice(m, 2 * m);',
    '    var zLeftPair = rec(m / 2, a0, a1, current.left);',
    '    var zLeft = ' + mergeFft + '(zLeftPair);',
    '    var out = new Array(4 * m);',
    '    for (var j = 0; j < 2 * m; j += 1) {',
    '      out[j] = zLeft[j];',
    '      out[2 * m + j] = zRight[j];',
    '    }',
    '    return out;',
    '  }',
    '',
    '  return rec(n, t0, t1, root);',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_ffsampling'] = function (
  block: Block,
): [string, Order] {
  const parts = (['TREE', 'T0', 'T1', 'SIGMA', 'STREAM'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconFfSampling();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};
