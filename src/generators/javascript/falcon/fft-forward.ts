/**
 * Falcon 系数域 ↔ FFT 域 生成器（JavaScript）— Falcon Specification v1.2 §3.5
 * 式 (3.18)/(3.19)；递归路径 §3.6 Algorithm 1/2；取整 §3.8.2 Algorithm 7。
 *
 * ## 数据布局（与 `src/blocks/falcon/fft-forward.ts` 的头注释逐条对应）
 *
 *   - `falcon_fft`：输入 n 个系数（`IntList`，n = 2 的幂，n ≥ 1），
 *     输出 `FftPoly` 扁平实数数组 `[re0, im0, re1, im1, …]`，长度 2n，
 *     `out[2k] + out[2k+1]·i = f(ζ_k)`、`ζ_k = exp(i(2k+1)π/n)`；
 *   - `falcon_invfft`：输入长度 2n（即上一层 `falcon_fft` 的输出），输出 n 个**整数**
 *     （`IntList`）。长度是「2n → n」，不要与 `splitfft`/`mergefft` 的「L → L」混淆。
 *
 * ## 递归构造（不直接按 (3.18) 求和）
 *
 * 原文 §3.6 建议「implementing splitfft as part of invFFT, and mergefft as part of the FFT」
 * （`docs/standards/falcon-v1.2/00-Standard-Source.md` 第 1221–1223 行），本文件直接调用
 * 既有的 mergefft / splitfft 生成器函数，两边共用**同一套 ζ 与索引**：
 *
 *   fft:    基例 `[a0] → [a0, 0]`；否则 `mergefft(rec(偶系数), rec(奇系数))`；
 *   invfft: 基例 `[re, im] → [re]`（n = 1 时 ζ = −1，f(ζ) = a0）；否则
 *           `splitfft(v)` 拆出 `(FFT(f0), FFT(f1))`，各自递归，再按奇偶交错。
 *
 * 递归合并在数值上等于直接求和，只差舍入（n=64 随机整数系数实测 5.6e-13）：
 * mergefft 在第 k ≥ m 个点用的是 `ζ_k = −ζ_{k−m}`、`ζ_k² = ζ_{k−m}²`，
 * 所以它的输出恰好就是 (3.19) 全部 n 个根上的取值，而不是另取一套次序。
 *
 * ## invFFT 的输出为什么是整数
 *
 * **这不是 invFFT 天然返回整数。** 本函数把 §3.5 的 invFFT 与 §3.8.2 Algorithm 7
 * 第 2 行的逐系数 `⌊·⌉`（`k ∈ Z[x]/(ϕ)`，语义见 Reduce）合并成一个块，因为下游 `Reduce`
 * 要的就是整数 k，而仓库没有独立的逐元素取整块。块头注释与 tooltip 都写明了这一点。
 *
 * 取整约定（两语言逐字相同，测试依赖）：
 *
 *   - 只在**最外层**取整一次，递归内部保留 double。递归的重建只是对已算好的值做
 *     奇偶交错（纯置换、无算术），所以「最外层取整」与「每层取整」得到同一组整数；
 *     写一次使取整点唯一，便于核对。
 *   - 式子固定 `Math.floor(x + 0.5)`，与 Python 侧 `math.floor(x + 0.5)` 逐字对应。
 *     不用 `Math.round`（对 −0.5 返回 −0）、不用银行家舍入——只有同式才能保证两语言
 *     在 .5 边界上同值（朝 +∞）。对整数系数向量，待取整值与整数相差 ~1e-14，
 *     边界实际不触发，`invFFT(fft(a))` 因此精确回到 a。
 *
 * ## 两语言逐条对齐的实现约定
 *
 *   1. **ζ 只用同一公式**：mergefft / splitfft 内部是 `(2*k+1)*Math.PI/n` 再取
 *      `Math.cos/Math.sin`（本文件不再另算 ζ，只调那两个函数）；
 *   2. **运算次序逐字相同**：不做 FMA、不重排、不合并公共子表达式；
 *   3. **已知限制：跨语言不是逐位相等。** JS 与 Python 的 libm 在部分角度上差 1 ulp，
 *      本组块的跨语言差本机实测最坏 0.86ε·scale（ε = 2.220446049250313e-16，
 *      scale = 结果最大幅值），因此测试断言数值上界（8ε·scale），不写 `===`。
 *      这与 `fft.ts` 的口径一致，也不能与 `ldl.ts` 的逐位路径混用；
 *   4. 校验失败抛错而不是返回部分结果：非数值抛 `TypeError`，`NaN`/`±Infinity`
 *      或长度不是 2 的幂抛 `RangeError`。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconMergeFft, registerFalconSplitFft } from './fft';

/**
 * 校验并规范化输入：有限实数列表，长度为 2 的幂且不小于 `minLength`。
 * `falcon_fft` 传 1（系数个数 n ≥ 1）、`falcon_invfft` 传 2（2n ≥ 2）。
 */
export function registerFalconFftReals(): string {
  return javascriptGenerator.provideFunction_('falconFftReals', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name, minLength) {',
    '  if (!Array.isArray(values) && !(ArrayBuffer.isView(values) && typeof values.length === "number")) {',
    '    throw new TypeError(name + ": expected a flat real array [re0, im0, re1, im1, ...]");',
    '  }',
    '  var out = new Array(values.length);',
    '  for (var i = 0; i < values.length; i += 1) {',
    '    var v = values[i];',
    '    if (typeof v !== "number") {',
    '      throw new TypeError(name + ": element " + i + " is not a number");',
    '    }',
    '    if (!isFinite(v)) {',
    '      throw new RangeError(name + ": element " + i + " is not a finite real number");',
    '    }',
    '    out[i] = v;',
    '  }',
    '  var rest = out.length;',
    '  while (rest > 1) {',
    '    if (rest % 2 !== 0) {',
    '      rest = -1;',
    '      break;',
    '    }',
    '    rest = rest / 2;',
    '  }',
    '  if (rest !== 1 || out.length < minLength) {',
    '    throw new RangeError(name + ": length must be a power of two >= "',
    '      + minLength + ", got " + out.length);',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * `falcon_fft`：§3.5 (3.18)/(3.19) 的递归实现。
 * `rec` 对当前次数做一次奇偶拆分并调用 `falconMergeFft`，基例 n = 1 返回 `[a0, 0]`。
 */
export function registerFalconFftForward(): string {
  const reals = registerFalconFftReals();
  const mergeFft = registerFalconMergeFft();
  return javascriptGenerator.provideFunction_('falconFftForward', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  var coeffs = ' + reals + '(values, "fft", 1);',
    '  function rec(part) {',
    '    if (part.length === 1) {',
    '      return [part[0], 0];',
    '    }',
    '    var even = [];',
    '    var odd = [];',
    '    for (var i = 0; i < part.length; i += 1) {',
    '      if (i % 2 === 0) {',
    '        even.push(part[i]);',
    '      } else {',
    '        odd.push(part[i]);',
    '      }',
    '    }',
    '    return ' + mergeFft + '(rec(even).concat(rec(odd)));',
    '  }',
    '  return rec(coeffs);',
    '}',
  ]);
}

/**
 * `falcon_invfft`：§3.5 invFFT 的递归 splitfft 实现，末尾做一次 §3.8.2 的逐系数
 * `⌊x + 1/2⌋`。基例 n = 1 取实部（n = 1 时 ζ = −1，f(ζ) 是实数，虚部按定义丢弃）。
 */
export function registerFalconInvFftForward(): string {
  const reals = registerFalconFftReals();
  const splitFft = registerFalconSplitFft();
  return javascriptGenerator.provideFunction_('falconInvFftForward', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  var spectrum = ' + reals + '(values, "invfft", 2);',
    '  function rec(part) {',
    '    if (part.length === 2) {',
    '      return [part[0]];',
    '    }',
    '    var halves = ' + splitFft + '(part);',
    '    var half = part.length / 2;',
    '    var f0 = rec(halves.slice(0, half));',
    '    var f1 = rec(halves.slice(half));',
    '    var out = new Array(f0.length * 2);',
    '    for (var i = 0; i < f0.length; i += 1) {',
    '      out[2 * i] = f0[i];',
    '      out[2 * i + 1] = f1[i];',
    '    }',
    '    return out;',
    '  }',
    '  var coeffs = rec(spectrum);',
    '  var out = new Array(coeffs.length);',
    '  for (var i = 0; i < coeffs.length; i += 1) {',
    '    out[i] = Math.floor(coeffs[i] + 0.5);',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_fft'] = function (
  block: Block,
): [string, number] {
  const value =
    javascriptGenerator.valueToCode(block, 'COEFFS', Order.ATOMIC) || '[]';
  const fn = registerFalconFftForward();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock['falcon_invfft'] = function (
  block: Block,
): [string, number] {
  const value =
    javascriptGenerator.valueToCode(block, 'FFT', Order.ATOMIC) || '[]';
  const fn = registerFalconInvFftForward();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};
