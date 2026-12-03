/**
 * Falcon 随机流生成器（Python）— Falcon Specification v1.2 §3.9.3，Algorithm 15 的流版本。
 *
 * 与既有 `falcon_samplerz` 生成器（`src/generators/python/falcon/blocks.ts`）的关系：
 *   - 两者的算法主体（RCDT/COEF、UniformBits 大端装配、z₀ 计数、指数公式、BerExp
 *     逐字节比较、拒绝采样循环）已在 `sampler-core.ts` 合并为同一份
 *     `falcon_sampler_z_core`，不再有第二份需要手工同步的表。
 *   - 本文件只保留流特有的取字节：从共享对象的 `stream.pos` 读并推进游标；
 *     `blocks.ts` 侧则从局部下标读 `rb`。`tests/unit/falcon-stream-contract.test.ts`
 *     仍以原文 Table 3.2 的 16 组向量逐条对照两个块，作为行为等价的可执行守卫。
 *
 * 流表示按 `TYPE_MAP` 的约定：`FalconRandomStream` 实例，带 `data`（bytes）与 `pos`（已消费
 * 字节数）。实例可变、按引用传递，多个采样块接同一条流时游标连续推进；`pos` 只增不减。
 * 与 JS 侧 `{ data: Uint8Array, pos: number }` 是同一语义的两种载体。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerFalconSamplerZCorePy } from './sampler-core';
import type { Block } from 'blockly/core';

/**
 * 流对象：校验字节容器并复制成 `bytes`，游标置 0。
 * 复制而不是共享入参，保证调用方之后修改原列表不会静默改写流的内容。
 */
export function registerFalconRandomStreamClass(): string {
  return pythonGenerator.provideFunction_('FalconRandomStream', [
    'class ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + ':',
    '    def __init__(self, data):',
    '        if not isinstance(data, (bytes, bytearray, list, tuple)):',
    '            raise TypeError("RandomStream: data must be bytes, bytearray or a list of bytes")',
    '        values = list(data)',
    '        for i, b in enumerate(values):',
    '            if isinstance(b, bool) or not isinstance(b, int) or b < 0 or b > 255:',
    '                raise ValueError("RandomStream: byte %d is not an integer in [0, 255]" % i)',
    '        self.data = bytes(values)',
    '        self.pos = 0',
    '',
  ]);
}

/** 读取游标位置（已消费字节数）。 */
function registerFalconRandomStreamPosition(className: string): string {
  return pythonGenerator.provideFunction_('falcon_random_stream_position', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(stream):',
    '    if not isinstance(stream, ' + className + '):',
    '        raise TypeError("RandomStreamPos: stream must be a Falcon random stream")',
    '    return stream.pos',
    '',
  ]);
}

/**
 * 流版 SamplerZ：数学部分在 `sampler-core.ts` 的共享核心里，与 `falcon_samplerz`
 * 同一份（RCDT/COEF、ApproxExp、BerExp、拒绝采样）。这里只保留流特有的取字节：
 * `source()` 先校验流对象，再从 `stream.pos` 取字节并推进游标。
 */
export function registerFalconSamplerZStream(className: string): string {
  const core = registerFalconSamplerZCorePy();
  return pythonGenerator.provideFunction_('falcon_sampler_z_stream', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, stream):',
    '    def source():',
    '        if not isinstance(stream, ' + className + '):',
    '            raise TypeError("SamplerZ: stream must be a FalconRandomStream")',
    '        data = stream.data',
    '',
    '        def nxt():',
    '            if stream.pos >= len(data):',
    '                raise ValueError("SamplerZ: random stream exhausted")',
    '            v = data[stream.pos]',
    '            stream.pos += 1',
    '            return v',
    '',
    '        return nxt',
    '',
    '    return ' + core + '(mu, sigma, source)',
    '',
  ]);
}

/**
 * 供其它 Falcon 块复用一个采样器闭包：注册流类与流版 SamplerZ，返回采样函数名。
 * `provideFunction_` 按名字幂等，重复调用不会生成第二份定义。
 */
export function registerFalconSamplerZOnStream(): string {
  const className = registerFalconRandomStreamClass();
  return registerFalconSamplerZStream(className);
}

pythonGenerator.forBlock['falcon_stream_new'] = function (
  block: Block,
): [string, Order] {
  const data =
    pythonGenerator.valueToCode(block, 'DATA', Order.ATOMIC) || 'bytes()';
  const cls = registerFalconRandomStreamClass();
  return [`${cls}(${data})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_samplerz_stream'] = function (
  block: Block,
): [string, Order] {
  const mu = pythonGenerator.valueToCode(block, 'MU', Order.ATOMIC) || '0';
  const sigma =
    pythonGenerator.valueToCode(block, 'SIGMA', Order.ATOMIC) || '1.8205';
  const cls = registerFalconRandomStreamClass();
  const stream =
    pythonGenerator.valueToCode(block, 'STREAM', Order.ATOMIC) ||
    `${cls}(bytes())`;
  const fn = registerFalconSamplerZStream(cls);
  return [`${fn}(${mu}, ${sigma}, ${stream})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_stream_position'] = function (
  block: Block,
): [string, Order] {
  const cls = registerFalconRandomStreamClass();
  const stream =
    pythonGenerator.valueToCode(block, 'STREAM', Order.ATOMIC) ||
    `${cls}(bytes())`;
  const fn = registerFalconRandomStreamPosition(cls);
  return [`${fn}(${stream})`, Order.FUNCTION_CALL];
};
