/**
 * Falcon 采样积木块定义 — SamplerZ（Falcon Specification v1.2, Algorithm 15）
 *
 * 依据原文 §3.9.3：
 *   - SamplerZ(µ, σ′) 采样整数 z ∼ D_{Z,µ,σ′}；
 *   - 依赖 BaseSampler (Algorithm 12)、ApproxExp (Algorithm 13)、BerExp (Algorithm 14)；
 *   - 原文 Table 3.2 给出 16 组 (µ, σ′, randombytes, z) 已知答案测试向量。
 *
 * 本块把“随机字节流”显式提升为输入 RANDOMBYTES：同一组输入在两种目标语言里给出
 * 同一个整数，才能与 Table 3.2 逐条比对。块内部按原文顺序消费字节，不做任何随机数生成。
 *
 * 参数范围（原文 §3.9.3 与 Table 3.3）：σ′ ∈ [σmin, σmax] = [1.277833697, 1.8205]，
 * σmin 取 Falcon-512 的值；σ′ 越界时生成代码抛错，不静默返回可疑结果。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import { TYPE_BYTES, TYPE_NUMBER } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_BLOCK_TYPES = ['falcon_samplerz'] as const;

export type FalconBlockType = (typeof FALCON_BLOCK_TYPES)[number];

// SamplerZ (Algorithm 15)：给定中心 µ、标准差 σ′ 与随机字节流，返回整数 z。
// x = (z − r)²/(2σ′²) − z₀²/(2σmax²) 用拒绝采样把半高斯提议校正为离散高斯。
Blockly.Blocks['falcon_samplerz'] = {
  init: function () {
    this.appendValueInput('MU')
      .setCheck(TYPE_NUMBER)
      .appendField('SamplerZ(μ =');
    this.appendValueInput('SIGMA')
      .setCheck(TYPE_NUMBER)
      .appendField(', σ′ =');
    this.appendValueInput('RANDOMBYTES')
      .setCheck(TYPE_BYTES)
      .appendField(', randombytes =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(230);
    this.setTooltip(
      'SamplerZ: sample an integer z ~ D_{Z,mu,sigma} from a random byte stream (Falcon v1.2, Algorithm 15). sigma must lie in [1.277833697, 1.8205]; consumes 9 bytes for BaseSampler, 1 byte for the sign bit and 1+ bytes for BerExp per iteration. Reproduces the 16 known-answer vectors of the specification Table 3.2.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
