/**
 * Falcon 采样积木块定义 — BaseSampler（Falcon Specification v1.2, Algorithm 12）
 *
 * 依据原文 §3.9.3 与 `docs/standards/falcon-v1.2/12-basesampler.md`：
 *   Algorithm 12 BaseSampler()
 *     1: u ← UniformBits(72)
 *     2: z0 ← 0
 *     3: for i = 0, . . . , 17 do
 *     4:     z0 ← z0 + Ju < RCDT[i]K
 *     5: return z0
 *
 * 本块把「72 位随机字节」显式提升为输入 RANDOMBYTES：同一组 9 字节输入在两种目标语言里
 * 必须给出同一个 z0 ∈ {0, . . . , 18}，块内部不生成随机数、也不缓存状态。输入长度不是
 * 9 字节时生成代码抛错（JS `RangeError` / Python `ValueError`），不静默截断或补零。
 *
 * RCDT 是原文 Table 3.1 第 5 列（缩放 2^72 的反向累积分布表），与 `falcon_samplerz`
 * 生成器闭包内那张表逐项相同（该闭包已通过 Table 3.2 的 16 组 KAT）。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import * as Blockly from 'blockly/core';
import { TYPE_BYTES, TYPE_NUMBER } from '@cc/constants/block-types';

export const FALCON_BASESAMPLER_BLOCK_TYPES = [
  'falcon_base_sampler',
] as const;

export type FalconBaseSamplerBlockType =
  (typeof FALCON_BASESAMPLER_BLOCK_TYPES)[number];

// BaseSampler (Algorithm 12)：9 个随机字节按大端装配成 72 位整数 u，
// z0 统计 u 严格小于 RCDT[i] 的次数（i = 0..17），即半高斯 χ 的整数样本。
Blockly.Blocks['falcon_base_sampler'] = {
  init: function () {
    this.appendValueInput('RANDOMBYTES')
      .setCheck(TYPE_BYTES)
      .appendField('BaseSampler(randombytes =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(230);
    this.setTooltip(
      'BaseSampler: sample z0 in {0, ..., 18} from 9 uniform random bytes (Falcon v1.2, Algorithm 12). The 72-bit value u is assembled big-endian and compared with the 18 entries of the reverse cumulative distribution table RCDT; an input that is not exactly 9 bytes throws instead of silently truncating or padding.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
