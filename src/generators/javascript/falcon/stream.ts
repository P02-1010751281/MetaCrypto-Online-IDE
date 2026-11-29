/**
 * Falcon 随机流生成器（JavaScript）— Falcon Specification v1.2 §3.9.3，Algorithm 15 的流版本。
 *
 * 与既有 `falcon_samplerz` 生成器（`src/generators/javascript/falcon/blocks.ts`）的关系：
 *   - **RCDT/COEF 表是同一份数值，拒绝采样的浮点运算次序也逐字相同**：改一处必须同改另一处。
 *     `tests/unit/falcon-stream-contract.test.ts` 用原文 Table 3.2 的 16 组向量把两个块
 *     逐条对照，该测试就是这条同步约束的可执行守卫。
 *   - 未能直接复用既有闭包：`registerFalcon()` 没有导出（是模块内函数），且它的 `samplerZ`
 *     在自己的局部 `data`/`pos` 上从 0 开始、不报告消耗量，无法把游标交给调用方。
 *     因此这里新建流版本闭包，只把「取字节」一处从局部下标改成共享对象的 `stream.pos`，
 *     其余（UniformBits 大端装配、z₀ 计数、指数公式、BerExp 逐字节比较）逐行保持与既有实现一致。
 *
 * 流表示按 `TYPE_MAP` 的约定：`{ data: Uint8Array, pos: number }`。对象可变、按引用传递，
 * 多个采样块接同一条流时游标连续推进；`pos` 只增不减。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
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
 * 流版 SamplerZ：RCDT/COEF 与既有 `falcon_samplerz` 闭包内那两张表逐项相同。
 *
 * 与既有实现的唯一差异是 `next()`：它从 `stream.pos` 取字节并推进该对象，
 * 而不是每次调用都从局部下标 0 重新开始。耗尽时抛 `RangeError`。
 */
export function registerFalconSamplerZStream(): string {
  return javascriptGenerator.provideFunction_('falconSamplerZStream', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(mu, sigma, stream) {',
    '  var RCDT = [3024686241123004913666n, 1564742784480091954050n, 636254429462080897535n,',
    '    199560484645026482916n, 47667343854657281903n, 8595902006365044063n,',
    '    1163297957344668388n, 117656387352093658n, 8867391802663976n,',
    '    496969357462633n, 20680885154299n, 638331848991n, 14602316184n,',
    '    247426747n, 3104126n, 28824n, 198n, 1n];',
    '  var COEF = [0x00000004741183A3n, 0x00000036548CFC06n, 0x0000024FDCBF140An,',
    '    0x0000171D939DE045n, 0x0000D00CF58F6F84n, 0x000680681CF796E3n,',
    '    0x002D82D8305B0FEAn, 0x011111110E066FD0n, 0x0555555555070F00n,',
    '    0x155555555581FF00n, 0x400000000002B400n, 0x7FFFFFFFFFFF4800n,',
    '    0x8000000000000000n];',
    '  var LN2 = 0.6931471805599453;',
    '  var SIGMA_MIN = 1.277833697;',
    '  var SIGMA_MAX = 1.8205;',
    '  var INV_2SIGMA2 = 1 / (2 * SIGMA_MAX * SIGMA_MAX);',
    '  if (typeof mu !== "number" || !isFinite(mu)) {',
    '    throw new RangeError("SamplerZ: mu must be a finite number");',
    '  }',
    '  if (!(sigma >= SIGMA_MIN && sigma <= SIGMA_MAX)) {',
    '    throw new RangeError("SamplerZ: sigma must lie in [1.277833697, 1.8205]");',
    '  }',
    '  if (!stream || typeof stream !== "object" || !(stream.data instanceof Uint8Array) ||',
    '      typeof stream.pos !== "number" || !Number.isInteger(stream.pos) || stream.pos < 0) {',
    '    throw new TypeError("SamplerZ: stream must be a Falcon random stream { data: Uint8Array, pos: number }");',
    '  }',
    '  var data = stream.data;',
    '  function next() {',
    '    if (stream.pos >= data.length) throw new RangeError("SamplerZ: random stream exhausted");',
    '    var v = data[stream.pos];',
    '    stream.pos += 1;',
    '    return v;',
    '  }',
    '  function approxExp(x, ccs) {',
    '    var y = COEF[0];',
    '    var z = BigInt(Math.floor(x * 9223372036854775808));',
    '    for (var u = 1; u < COEF.length; u += 1) {',
    '      y = COEF[u] - ((z * y) >> 63n);',
    '    }',
    '    var zc = BigInt(Math.floor(ccs * 9223372036854775808)) << 1n;',
    '    return (zc * y) >> 63n;',
    '  }',
    '  function berExp(x, ccs, take) {',
    '    var s = Math.floor(x / LN2);',
    '    var r = x - s * LN2;',
    '    if (s > 63) s = 63;',
    '    var z = (approxExp(r, ccs) - 1n) >> BigInt(s);',
    '    for (var i = 56; i >= 0; i -= 8) {',
    '      var w = take() - Number((z >> BigInt(i)) & 255n);',
    '      if (w !== 0) return w < 0;',
    '    }',
    '    return false;',
    '  }',
    '  var base = Math.floor(mu);',
    '  var frac = mu - base;',
    '  var dss = 1 / (2 * sigma * sigma);',
    '  var ccs = SIGMA_MIN / sigma;',
    '  for (var iter = 0; iter < 1000; iter += 1) {',
    '    var u = 0n;',
    '    for (var k = 0; k < 9; k += 1) u = (u << 8n) | BigInt(next());',
    '    var z0 = 0;',
    '    for (var j = 0; j < RCDT.length; j += 1) if (u < RCDT[j]) z0 += 1;',
    '    var b = next() & 1;',
    '    var z = b + (2 * b - 1) * z0;',
    '    var x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2;',
    '    if (x < 0) x = 0;',
    '    if (berExp(x, ccs, next)) return z + base;',
    '  }',
    '  throw new RangeError("SamplerZ: no acceptance within 1000 iterations");',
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
