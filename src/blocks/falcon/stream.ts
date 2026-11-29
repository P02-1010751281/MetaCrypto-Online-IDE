/**
 * Falcon 随机字节流积木块定义 — 带游标的随机流（Falcon Specification v1.2 §3.9.3）
 *
 * 为什么需要单独的 `RandomStream` 类型：
 *   Algorithm 11 `ffSampling` 在一次签名里调用 `SamplerZ` **2n 次**，原文与参考实现要求
 *   这些调用共享同一条随机流、按序取字节。`Bytes` 语义下每次调用都从下标 0 重新开始，
 *   第二次就会重复消费同一段字节——这是密码学上的静默正确性错误（重复随机数），
 *   不是风格问题。本类型的值是**可变对象**：`{ data: Uint8Array, pos: number }`（JS）/
 *   `FalconRandomStream` 实例（Python），采样块读取 `pos` 并就地推进，因此同一对象
 *   可被多次按序消费。
 *
 * 三个块：
 *   - `falcon_stream_new`：`Bytes` → `RandomStream`，游标置 0；
 *   - `falcon_samplerz_stream`：Algorithm 15 的流版本，采样算法与既有 `falcon_samplerz`
 *     逐字节相同（同一套 RCDT/COEF 与拒绝采样），唯一区别是随机字节取自 STREAM 的顺序
 *     游标并推进它；σ′ 范围同为 [1.277833697, 1.8205]；
 *   - `falcon_stream_position`：返回已消费字节数（`pos`），供测试与证据断言
 *     「到底消费了多少字节」。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import {
  TYPE_BYTES,
  TYPE_NUMBER,
  TYPE_RANDOM_STREAM,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_STREAM_BLOCK_TYPES = [
  'falcon_stream_new',
  'falcon_samplerz_stream',
  'falcon_stream_position',
] as const;

export type FalconStreamBlockType = (typeof FALCON_STREAM_BLOCK_TYPES)[number];

// 把一段字节包成游标在 0 的流。返回的是可变对象（JS 对象 / Python 实例），
// 不是值拷贝：同一块的两个消费者拿到同一个对象时，游标才可能连续推进。
Blockly.Blocks['falcon_stream_new'] = {
  init: function () {
    this.appendValueInput('DATA')
      .setCheck(TYPE_BYTES)
      .appendField('RandomStream(data =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_RANDOM_STREAM);
    this.setColour(230);
    this.setTooltip(
      'RandomStream: wrap a byte sequence into a cursor-based random stream with pos = 0 (Falcon v1.2, §3.9.3). The returned object is mutable: several sequential SamplerZStream calls on the same stream advance pos, unlike Bytes which restarts at index 0 on every call.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// SamplerZ (Algorithm 15) 的流版本：算法与 `falcon_samplerz` 逐字节相同，
// 区别只在随机字节的来源——从 STREAM 的 pos 处逐字节取并推进，而不是每次从 0 开始。
Blockly.Blocks['falcon_samplerz_stream'] = {
  init: function () {
    this.appendValueInput('MU')
      .setCheck(TYPE_NUMBER)
      .appendField('SamplerZStream(μ =');
    this.appendValueInput('SIGMA')
      .setCheck(TYPE_NUMBER)
      .appendField(', σ′ =');
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField(', stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(230);
    this.setTooltip(
      'SamplerZStream: sample an integer z ~ D_{Z,mu,sigma} from a cursor-based random stream (Falcon v1.2, Algorithm 15). Same RCDT/COEF tables and rejection sampling as SamplerZ; each call consumes bytes sequentially from the shared stream and advances its cursor. sigma must lie in [1.277833697, 1.8205]; an exhausted stream throws instead of returning a suspect value.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// 返回当前游标位置，即已消费字节数。用途是让测试与证据能断言消费量，
// 也让多个采样块的拼接可核对。
Blockly.Blocks['falcon_stream_position'] = {
  init: function () {
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField('RandomStreamPos(stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(230);
    this.setTooltip(
      'RandomStreamPos: return the current cursor position (number of bytes already consumed) of a Falcon random stream.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
