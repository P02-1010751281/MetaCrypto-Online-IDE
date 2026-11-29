/**
 * Falcon NTRUGen 积木块定义 — Algorithm 5（Falcon Specification v1.2 §3.8.2）
 *
 * 原文：
 *
 *   Algorithm 5 NTRUGen(ϕ, q)
 *   Require: A monic polynomial ϕ ∈ Z[x] of degree n, a modulus q
 *   Ensure: Polynomials f, g, F, G
 *    1: σ_{f,g} ← 1.17·√(q/2n)
 *    2: for i from 0 to n − 1 do
 *    3:     f_i ← D_{Z,σ_{f,g},0}
 *    4:     g_i ← D_{Z,σ_{f,g},0}
 *    5: f ← Σ f_i x^i
 *    6: g ← Σ g_i x^i
 *    7: if NTT(f) contains 0 as a coefficient then restart
 *    9: γ ← max{‖(g,−f)‖, ‖qf⋆/(ff⋆+gg⋆)‖, ‖qg⋆/(ff⋆+gg⋆)‖}
 *   10: if γ > 1.17·√q then restart
 *   12: F, G ← NTRUSolve_{n,q}(f, g)
 *   13: if (F, G) = ⊥ then restart
 *   15: return f, g, F, G
 *
 * ## 端口与输出
 *
 * 块上端口为 `n, q, stream`：`n` 与 `q` 是 `Number`，`stream` 是 `RandomStream`。
 * 一个输出口返回**一条** `BigPoly`，长度 `4n`：
 * `[0, n)` 是 `f`，`[n, 2n)` 是 `g`，`[2n, 3n)` 是 `F`，`[3n, 4n)` 是 `G`。
 * 与 `falcon_ntrusolve` 的 `[F | G]` 折中同源：Blockly 一个块只有一个输出口，
 * 而原文返回四个多项式；展平规则写进本注释与 tooltip，不做隐式变化。
 *
 * ## 为什么固定 `n` 而由调用方给 `q`
 *
 * 原文的 ϕ 是 `x^n + 1`（§3.8 的塔结构要求 n 是 2 的幂），块上不引入 ϕ 对象，
 * 只留 `n` 与 `q` 两个标量。`q` 必须是质数，且
 * `σ* = 1.17·√(q/8192)` 必须落在 `SamplerZ` 的定义域 `[σmin, σmax]` 内
 * （原文式 (3.29) 的 `σ*` 必须 ≤ σmax）——即 `q` 大约在 `[9771, 19835]`；
 * Falcon-512/1024 的 `q = 12289` 正在其中。越界时块抛错，不静默改参数。
 *
 * ## 采样口径（原文式 (3.29)）
 *
 * 原文说 `D_{Z,σ_{f,g},0}` 可以用 `4096/n` 个独立 `SamplerZ(0, σ*)` 求和实现，
 * 其中 `σ* = 1.17·√(q/8192)`。本块就按这条实现：每个系数消费 `4096/n` 次
 * `SamplerZ`，因此 `n ≤ 4096`，且 `f` 与 `g` 交错采样（原文第 2–4 行，第 i 轮先 f_i 后 g_i）。
 * 随机字节全部取自输入的 `RandomStream` 游标：`f`、`g` 是纯整数采样，同一段字节在两种语言里
 * **逐位相同**；`F`、`G` 由 `falcon_ntrusolve` 的 `fast` 规约产出，那条路径按规格 §4.4 用双精度算
 * `k`，两种语言不保证逐位一致，只保证各自满足式 (3.15)。
 *
 * ## restart 语义
 *
 * 原文有三处 restart：`f` 模 `q` 不可逆（第 7 行）、`γ` 超界（第 10 行）、
 * `NTRUSolve` 返回 ⊥（第 13 行）。本块按原文重试，上限 64 轮；超出时抛错并提示
 * 换一条更长的随机流，而不是返回一个没通过检查的样本。
 * `f` 可逆的判据用原文第 7 行注释给出的等价条件（`NTT(f)` 无零系数），
 * 实现上取 `gcd(f, x^n+1) = 1 mod q`——两者等价，且不需要额外要求 `2n | q−1`。
 */
import {
  TYPE_BIG_POLY,
  TYPE_NUMBER,
  TYPE_RANDOM_STREAM,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_NTRUGEN_BLOCK_TYPES = ['falcon_ntrugen'] as const;

export type FalconNtruGenBlockType = (typeof FALCON_NTRUGEN_BLOCK_TYPES)[number];

Blockly.Blocks['falcon_ntrugen'] = {
  init: function () {
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField('NTRUGen(n =');
    this.appendValueInput('Q')
      .setCheck(TYPE_NUMBER)
      .appendField(', q =');
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField(', stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BIG_POLY);
    this.setColour(230);
    this.setTooltip(
      'NTRUGen(n, q, stream): generate f, g, F, G with f*G - g*F = q in Z[x]/(x^n+1) (Falcon v1.2, Algorithm 5). n is a power of two in [2, 4096]; q is a prime with 1.17*sqrt(q/8192) inside the SamplerZ range [1.277833697, 1.8205] (roughly q in [9771, 19835]; Falcon-512 uses 12289). Each coefficient sums 4096/n SamplerZ(0, sigma*) draws from the shared random stream, f and g interleaved in the order of the spec. Restarts on a non-invertible f mod q, on gamma > 1.17*sqrt(q) (gamma uses the norm convention (3.9) with the 1/n factor) and on NTRUSolve returning the bottom symbol; 64 attempts at most. The single output is one BigPoly of length 4n laid out as [f (n) | g (n) | F (n) | G (n)].',
    );
    this.setCommentText(
      'NTRUGen (Falcon v1.2, Alg. 5). Inputs: n Number (power of two, 2..4096), q Number (prime, sigma* = 1.17*sqrt(q/8192) in [sigma_min, sigma_max]), stream RandomStream. Output: one BigPoly of length 4n = [f | g | F | G]. Samples each coefficient as the sum of 4096/n SamplerZ(0, sigma*) draws, checks f invertible mod q (gcd(f, x^n+1) = 1), checks gamma <= 1.17*sqrt(q) with the (3.9) inner product, then calls NTRUSolve; any of the three failures restarts the sample. Throws instead of returning a sample that failed a check.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
