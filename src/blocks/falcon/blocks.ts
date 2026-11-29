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
import {
  TYPE_BYTES,
  TYPE_INT_LIST,
  TYPE_NUMBER,
  TYPE_STRING,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_BLOCK_TYPES = [
  'falcon_samplerz',
  'falcon_compress',
  'falcon_decompress',
  'falcon_hash_to_point',
  'falcon_approx_exp',
  'falcon_ber_exp',
  'falcon_base_sampler',
  'falcon_verify',
  'falcon_splitfft',
  'falcon_mergefft',
  'falcon_ldl',
  'falcon_ffldl',
  'falcon_fft',
  'falcon_invfft',
  'falcon_stream_new',
  'falcon_samplerz_stream',
  'falcon_stream_position',
  'falcon_bigpoly_from_intlist',
  'falcon_bigpoly_to_intlist',
  'falcon_reduce',
  'falcon_ntrusolve',
  'falcon_ntrugen',
  'falcon_ffsampling',
  'falcon_keygen',
  'falcon_gram',
  'falcon_sign',
] as const;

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

// Compress (Algorithm 17)：把系数向量 s ∈ Z[x]（次数 < n）按 §3.11.2 压成 slen 位的
// 规范位串，超长时返回 ⊥。每个系数依次编码为「符号 1 位 + 低 7 位 + |s_i|>>7 个 0 加一个 1」。
// 输出用 Bytes 承载位串（每字节 8 位、高位在前），slen 不必是 8 的倍数。
Blockly.Blocks['falcon_compress'] = {
  init: function () {
    this.appendValueInput('COEFFS')
      .setCheck(TYPE_INT_LIST)
      .appendField('Falcon Compress(s =');
    this.appendValueInput('SLEN')
      .setCheck(TYPE_NUMBER)
      .appendField(', slen =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(230);
    this.setTooltip(
      'Falcon Compress: encode a polynomial s (degree < n) into a slen-bit string (Falcon v1.2, Algorithm 17). Each coefficient is sign bit + low 7 bits + unary high bits. Returns a failure marker when the encoding exceeds slen bits instead of silently truncating.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// Decompress (Algorithm 18)：Compress 的逆运算，并执行原文要求的三条唯一性检查——
// 固定位长、拒绝 si = 0 的负号位为 1 的编码、拒绝尾部非零填充。任一不满足返回 ⊥。
Blockly.Blocks['falcon_decompress'] = {
  init: function () {
    this.appendValueInput('STR')
      .setCheck(TYPE_BYTES)
      .appendField('Falcon Decompress(str =');
    this.appendValueInput('SLEN')
      .setCheck(TYPE_NUMBER)
      .appendField(', slen =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(230);
    this.setTooltip(
      'Falcon Decompress: recover the polynomial s from a slen-bit compressed string (Falcon v1.2, Algorithm 18). Enforces the three unique-encoding checks: fixed bit length, no negative zero, and zero trailing padding. Returns a failure marker on any violation.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// HashToPoint (Algorithm 3)：把字符串经 SHAKE-256 的拒绝采样映射成 Zq[x]/(x^n+1) 的系数向量。
// 每轮从 SHAKE-256 取 16 位、按 §3.7 规定的大端约定装配成整数 t；k = ⌊2^16/q⌋，
// 仅当 t < kq 时收下 t mod q，否则丢弃重取。输出是长度 n 的 IntList。
Blockly.Blocks['falcon_hash_to_point'] = {
  init: function () {
    this.appendValueInput('STR')
      .setCheck([TYPE_STRING, TYPE_BYTES])
      .appendField('HashToPoint(str =');
    this.appendValueInput('Q')
      .setCheck(TYPE_NUMBER)
      .appendField(', q =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(230);
    this.setTooltip(
      'HashToPoint: map a message string into n coefficients of Zq via SHAKE-256 rejection sampling (Falcon v1.2, Algorithm 3). q must satisfy 1 <= q <= 65536; each round extracts 16 bits in big-endian order and keeps t mod q only when t < floor(2^16/q)*q.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
