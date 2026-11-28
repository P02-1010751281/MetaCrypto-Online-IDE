/**
 * Falcon FFT 拆分/合并生成器（JavaScript）— Falcon Specification v1.2 §3.6，
 * Algorithm 1 (`splitfft`) / Algorithm 2 (`mergefft`)。
 *
 * ## 数据布局（与 `src/blocks/falcon/fft.ts` 的头注释逐条对应）
 *
 * 输入/输出都是 `TYPE_FFT_POLY` 的扁平实数数组 `[re0, im0, re1, im1, …]`
 * （splitfft 的输出、mergefft 的输入与输出三个端口都是这个类型：长度不是它的定义，
 * 语义域才是——拼接结果里全是 FFT 域的浮点值，用 `IntList` 会与整数系数多项式混淆）。
 *
 * 设输入长度 `L = 2n`，则 `n = L/2`（f 的次数）、`m = n/2 = L/4`（f0、f1 的次数）：
 *
 *   - `splitfft`：输入长度 `L = 2n`，输出长度同样是 `L = 4m`；
 *     `[0, 2m)` 是 FFT(f0)，`[2m, 4m)` 是 FFT(f1)；
 *   - `mergefft`：输入是上面这个拼接数组（长度 `L`），输出长度 `L`。
 *
 * 输出长度不是输入的两倍：f0、f1 的次数各减半，两个 FFT 加起来正好与原来的长度相等。
 * 注意「输出 4n」只在 n 指 f0 的次数时成立；按输入 `L = 2n` 记则输出就是 `2n`。
 * 原文里的循环 `0 ≤ k < n/2` 只走输入的前半段，配对的 `−ζ_k` 固定落在 `k + m` 处，
 * 因为 `ζ_{k+m} = −ζ_k`、`ζ_k² = ζ′_k`。
 *
 * ## 两语言逐条对齐的实现约定
 *
 *   0. **与 `ldl.ts` 的根路径不同，这是已知取舍。** `ldl.ts` 用半角递推 + 3 轮 Newton
 *      得到 ζ，因此它的跨语言结果能逐位相等（代价是相对误差约 1e-12）；本块用
 *      `Math.cos/Math.sin` / `math.cos/math.sin` 直接求值，精度更高（约 1.6e-16），
 *      但两语言 libm 有 1 ulp 差异，故跨语言只能保证数值等价（≤ 8ε·scale，实测最坏
 *      1.50ε·scale）。**两块不能逐位组合**：若将来 `ffLDL⋆` 的树要与 `mergefft` 的输出
 *      拼在一起做逐位比较，必须先统一根路径。见 RESULTS §203。
 *   1. **ζ 只用同一个公式**：`angle = (2*k+1)*Math.PI/n` 再取 `Math.cos/Math.sin`。
 *      不用 `Math.exp`、不用查表、不用角度减半，Python 侧写的是同一串运算
 *      （`(2*k+1)*math.pi/n` + `math.cos/math.sin`）；
 *   2. **运算次序逐字相同**：不做 FMA、不重排、不改结合顺序，`/ 2` 不写成 `* 0.5`
 *      以外的等价变形（两者位相同，但两语言都统一写 `/ 2`）；
 *   3. `1/(2ζ)` 按定义算成 `(d·conj ζ)/(2|ζ|²)`，即除以 `2*((c*c)+(s*s))`。
 *      **注意 `|ζ|²` 这一项在数值上恒为 1**（`c²+s²` 只差舍入），所以把分母写成
 *      常数 `2` 在双精度下几乎取同样的值，**现有用例抓不到这个差异**——实测把它
 *      改成 `2` 之后 6 条用例全绿。保留它是因为它是定义里的因子、不是可省的优化；
 *      不要为了「让它可测」去额外造一条断言，也不要把这条观察当成可以放宽写法的许可。
 *   4. 输入不是长度为正的 4 倍数时抛 `RangeError`，元素不是有限实数时抛
 *      `RangeError`（`NaN`/`±Infinity`）或 `TypeError`（非数值），不静默截断、不补零。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/** 校验并规范化输入：扁平实数数组，长度为 4 的正整数倍。 */
export function registerFalconFftRealArray(): string {
  return javascriptGenerator.provideFunction_('falconFftRealArray', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name) {',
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
    '  if (out.length === 0 || out.length % 4 !== 0) {',
    '    throw new RangeError(name + ": length must be a positive multiple of 4 "',
    '      + "(flat [re, im] pairs of an even-degree FFT), got " + out.length);',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * Algorithm 1：对 `k = 0..m−1` 计算
 *   `f0(ζ′_k) = (1/2)[f(ζ_k) + f(−ζ_k)]`、
 *   `f1(ζ′_k) = (1/(2ζ_k))[f(ζ_k) − f(−ζ_k)]`，
 * 其中 `ζ_k = exp(i(2k+1)π/n)`、`ζ′_k = ζ_k²`、`−ζ_k = ζ_{k+m}`。
 */
export function registerFalconSplitFft(): string {
  const realArray = registerFalconFftRealArray();
  return javascriptGenerator.provideFunction_('falconSplitFft', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  var fft = ' + realArray + '(values, "splitfft");',
    '  var length = fft.length;',
    '  var n = length / 2;',
    '  var m = n / 2;',
    '  var out = new Array(length);',
    '  for (var k = 0; k < m; k += 1) {',
    '    var angle = (2 * k + 1) * Math.PI / n;',
    '    var c = Math.cos(angle);',
    '    var s = Math.sin(angle);',
    '    var j = k + m;',
    '    var fr = fft[2 * k];',
    '    var fi = fft[2 * k + 1];',
    '    var gr = fft[2 * j];',
    '    var gi = fft[2 * j + 1];',
    '    var dr = fr - gr;',
    '    var di = fi - gi;',
    '    var den = 2 * ((c * c) + (s * s));',
    '    out[2 * k] = (fr + gr) / 2;',
    '    out[2 * k + 1] = (fi + gi) / 2;',
    '    out[2 * m + 2 * k] = ((dr * c) + (di * s)) / den;',
    '    out[2 * m + 2 * k + 1] = ((di * c) - (dr * s)) / den;',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * Algorithm 2：对 `k = 0..n−1` 计算 `f(ζ_k) = f0(ζ′_j) + ζ_k·f1(ζ′_j)`，
 * 其中 `j = k mod m`——前半段与后半段各自对应同一个 `ζ′_j`。
 */
export function registerFalconMergeFft(): string {
  const realArray = registerFalconFftRealArray();
  return javascriptGenerator.provideFunction_('falconMergeFft', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(parts) {',
    '  var halves = ' + realArray + '(parts, "mergefft");',
    '  var length = halves.length;',
    '  var n = length / 2;',
    '  var m = n / 2;',
    '  var out = new Array(length);',
    '  for (var k = 0; k < n; k += 1) {',
    '    var angle = (2 * k + 1) * Math.PI / n;',
    '    var c = Math.cos(angle);',
    '    var s = Math.sin(angle);',
    '    var j = k % m;',
    '    var f0r = halves[2 * j];',
    '    var f0i = halves[2 * j + 1];',
    '    var f1r = halves[2 * m + 2 * j];',
    '    var f1i = halves[2 * m + 2 * j + 1];',
    '    out[2 * k] = f0r + ((c * f1r) - (s * f1i));',
    '    out[2 * k + 1] = f0i + ((c * f1i) + (s * f1r));',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_splitfft'] = function (
  block: Block,
): [string, number] {
  const value =
    javascriptGenerator.valueToCode(block, 'FFT', Order.ATOMIC) || '[]';
  const fn = registerFalconSplitFft();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock['falcon_mergefft'] = function (
  block: Block,
): [string, number] {
  const value =
    javascriptGenerator.valueToCode(block, 'PARTS', Order.ATOMIC) || '[]';
  const fn = registerFalconMergeFft();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};
