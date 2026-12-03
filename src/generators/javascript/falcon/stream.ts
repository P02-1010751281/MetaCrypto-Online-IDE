/**
 * Falcon 随机流生成器（JavaScript）— Falcon Specification v1.2 §3.9.3，Algorithm 15 的流版本。
 *
 * 与既有 `falcon_samplerz` 生成器（`src/generators/javascript/falcon/blocks.ts`）的关系：
 *   - 两者的算法主体（RCDT/COEF、UniformBits 大端装配、z₀ 计数、指数公式、BerExp
 *     逐字节比较、拒绝采样循环）已在 `sampler-core.ts` 合并为同一份
 *     `falconSamplerZCore`，不再有第二份需要手工同步的表。
 *   - 本文件只保留流特有的取字节：从共享对象的 `stream.pos` 读并推进游标；
 *     `blocks.ts` 侧则从局部下标读 `rb`。`tests/unit/falcon-stream-contract.test.ts`
 *     仍以原文 Table 3.2 的 16 组向量逐条对照两个块，作为行为等价的可执行守卫。
 *
 * 流表示按 `TYPE_MAP` 的约定：`{ data: Uint8Array, pos: number }`。对象可变、按引用传递，
 * 多个采样块接同一条流时游标连续推进；`pos` 只增不减。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import { registerFalconSamplerZCore } from './sampler-core';
import type { Block } from 'blockly/core';

/**
 * 流构造：校验字节容器并复制成 `Uint8Array`，返回游标在 0 的可变对象。
 * 复制而不是共享入参，保证调用方之后修改原数组不会静默改写流的内容。
 */
function registerFalconRandomStreamNew(): string {
  return javascriptGenerator.provideFunction_('falconRandomStreamNew', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(data) {',
    '  var bytes;',
    '  if (data instanceof Uint8Array) {',
    '    bytes = Uint8Array.from(data);',
    '  } else if (data && typeof data.length === "number") {',
    '    bytes = new Uint8Array(data.length);',
    '    for (var i = 0; i < data.length; i += 1) {',
    '      var b = data[i];',
    '      if (typeof b !== "number" || !Number.isInteger(b) || b < 0 || b > 255) {',
    '        throw new RangeError("RandomStream: byte " + i + " is not an integer in [0, 255]");',
    '      }',
    '      bytes[i] = b;',
    '    }',
    '  } else {',
    '    throw new TypeError("RandomStream: data must be a Uint8Array or an array of bytes");',
    '  }',
    '  return { data: bytes, pos: 0 };',
    '}',
  ]);
}

/** 读取游标位置（已消费字节数）。 */
function registerFalconRandomStreamPosition(): string {
  return javascriptGenerator.provideFunction_('falconRandomStreamPosition', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(stream) {',
    '  if (!stream || typeof stream !== "object" || typeof stream.pos !== "number" ||',
    '      !Number.isInteger(stream.pos) || stream.pos < 0) {',
    '    throw new TypeError("RandomStreamPos: stream must be a Falcon random stream");',
    '  }',
    '  return stream.pos;',
    '}',
  ]);
}

/**
 * 流版 SamplerZ：数学部分在 `sampler-core.ts` 的共享核心里，与 `falcon_samplerz`
 * 同一份（RCDT/COEF、ApproxExp、BerExp、拒绝采样）。这里只保留流特有的取字节：
 * `source()` 先校验流对象，再从 `stream.pos` 取字节并推进游标。
 */
export function registerFalconSamplerZStream(): string {
  const core = registerFalconSamplerZCore();
  return javascriptGenerator.provideFunction_('falconSamplerZStream', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(mu, sigma, stream) {',
    '  function source() {',
    '    if (!stream || typeof stream !== "object" || !(stream.data instanceof Uint8Array) ||',
    '        typeof stream.pos !== "number" || !Number.isInteger(stream.pos) || stream.pos < 0) {',
    '      throw new TypeError("SamplerZ: stream must be a Falcon random stream { data: Uint8Array, pos: number }");',
    '    }',
    '    var data = stream.data;',
    '',
    '    function next() {',
    '      if (stream.pos >= data.length) throw new RangeError("SamplerZ: random stream exhausted");',
    '      var v = data[stream.pos];',
    '      stream.pos += 1;',
    '      return v;',
    '    }',
    '',
    '    return next;',
    '  }',
    '  return ' + core + '(mu, sigma, source);',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_stream_new'] = function (
  block: Block,
): [string, number] {
  const data =
    javascriptGenerator.valueToCode(block, 'DATA', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const fn = registerFalconRandomStreamNew();
  return [fn + '(' + data + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['falcon_samplerz_stream'] = function (
  block: Block,
): [string, number] {
  const mu = javascriptGenerator.valueToCode(block, 'MU', Order.ATOMIC) || '0';
  const sigma =
    javascriptGenerator.valueToCode(block, 'SIGMA', Order.ATOMIC) || '1.8205';
  const stream =
    javascriptGenerator.valueToCode(block, 'STREAM', Order.ATOMIC) ||
    registerFalconRandomStreamNew() + '(new Uint8Array(0))';
  const fn = registerFalconSamplerZStream();
  return [
    fn + '(' + mu + ', ' + sigma + ', ' + stream + ')',
    Order.ATOMIC,
  ];
};

javascriptGenerator.forBlock['falcon_stream_position'] = function (
  block: Block,
): [string, number] {
  const stream =
    javascriptGenerator.valueToCode(block, 'STREAM', Order.ATOMIC) ||
    registerFalconRandomStreamNew() + '(new Uint8Array(0))';
  const fn = registerFalconRandomStreamPosition();
  return [fn + '(' + stream + ')', Order.ATOMIC];
};
