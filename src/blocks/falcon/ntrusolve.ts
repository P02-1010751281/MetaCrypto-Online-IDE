/**
 * Falcon NTRUSolve 积木块定义 — Algorithm 6（Falcon Specification v1.2 §3.8.2）
 *
 * 原文：
 *
 *   Algorithm 6 NTRUSolve_{n,q}(f, g)
 *   Require: f, g ∈ Z[x]/(x^n + 1) with n a power of two
 *   Ensure: Polynomials F, G such that (3.15) is verified
 *    1: if n = 1 then
 *    2:     Compute u, v ∈ Z such that uf − vg = gcd(f, g)      ▷ extended GCD
 *    3:     if gcd(f, g) ≠ 1 then
 *    4:         abort and return ⊥
 *    5:     (F, G) ← (vq, uq)
 *    6:     return (F, G)
 *    7: else
 *    8:     f′ ← N(f)                             ▷ f′, g′, F′, G′ ∈ Z[x]/(x^{n/2} + 1)
 *    9:     g′ ← N(g)                             ▷ N as defined in either (3.25) or (3.26)
 *   10:     (F′, G′) ← NTRUSolve_{n/2,q}(f′, g′)                       ▷ Recursive call
 *   11:     F ← F′(x²)g(−x)                                          ▷ F, G ∈ Z[x]/(x^n + 1)
 *   12:     G ← G′(x²)f(−x)
 *   13:     Reduce(f, g, F, G)                    ▷ (F, G) is reduced with respect to (f, g)
 *   14: return (F, G)
 *
 * 式 (3.15) 即 `f·G − g·F = q mod (x^n + 1)`。
 *
 * ## 端口与输出
 *
 * 块上端口为 `f, g, q`：`f`、`g` 是 `BigPoly`，`q` 是 `Number`（原文的模数参数）。
 * 与 `falcon_reduce` 的折中一致，一个输出口返回**一条** `BigPoly`，长度 `2n`：
 * 前半段 `[0, n)` 是 `F`，后半段 `[n, 2n)` 是 `G`。
 *
 * ## 为什么系数必须任意精度
 *
 * 原文 §3.8.1 明确这一步不做模 `q` 约减，递归底层的系数规模是
 * 「a few thousands of bits per coefficient」，`number` 会静默丢精度。
 * 因此输入输出都是 `BigPoly`，内部只用 `BigInt`（JavaScript）/ `int`（Python）。
 *
 * ## 判据与失败语义
 *
 * 原文第 3–4 行规定：底层 `gcd(f, g) ≠ 1` 时 abort 并返回 ⊥。本块没有 ⊥ 值，
 * 按同族块的既有约定**抛错**（JavaScript `RangeError`、Python `ValueError`），
 * 不返回未解出的部分结果。n 不是 2 的幂时同样抛错——原文的塔结构要求 n 是 2 的幂。
 */
import { TYPE_BIG_POLY } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_NTRUSOLVE_BLOCK_TYPES = ['falcon_ntrusolve'] as const;

export type FalconNtruSolveBlockType = (typeof FALCON_NTRUSOLVE_BLOCK_TYPES)[number];

Blockly.Blocks['falcon_ntrusolve'] = {
  init: function () {
    this.appendValueInput('f').setCheck(TYPE_BIG_POLY).appendField('NTRUSolve(f =');
    this.appendValueInput('g').setCheck(TYPE_BIG_POLY).appendField(', g =');
    this.appendValueInput('q').setCheck('Number').appendField(', q =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BIG_POLY);
    this.setColour(230);
    this.setTooltip(
      'NTRUSolve(f, g, q): solve f*G - g*F = q in Z[x]/(x^n+1) (Falcon v1.2, Algorithm 6). f and g are BigPoly of the same length n (a power of two); q is the modulus as a Number. The recursion takes the field norm down to Z, uses an extended gcd there, and lifts the solutions back up, reducing at each level. The single output is one BigPoly of length 2n: the first n coefficients are F and the last n are G. Throws instead of returning a partial result when n is not a power of two or when the bottom-level gcd is not 1 (the spec says abort and return the bottom symbol).',
    );
    this.setCommentText(
      'NTRUSolve (Falcon v1.2, Alg. 6). Inputs: f, g BigPoly (length n, power of two) and q Number. Output: one BigPoly of length 2n = [F | G] with f*G - g*F = q. Uses field norm N(f) = f0^2 - x*f1^2 (3.25) recursively; bottom level solves u*f - v*g = gcd via extended gcd and aborts when the gcd is not 1. Coefficients are arbitrary precision (the spec says a few thousand bits at the lowest levels), so this block works on BigPoly rather than IntList.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
