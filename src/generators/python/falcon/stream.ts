/**
 * Falcon 随机流生成器（Python）— Falcon Specification v1.2 §3.9.3，Algorithm 15 的流版本。
 *
 * 与既有 `falcon_samplerz` 生成器（`src/generators/python/falcon/blocks.ts`）的关系：
 *   - **RCDT/COEF 表是同一份数值，拒绝采样的浮点运算次序也逐字相同**：改一处必须同改另一处。
 *     `tests/unit/falcon-stream-contract.test.ts` 用原文 Table 3.2 的 16 组向量把两个块
 *     逐条对照，该测试就是这条同步约束的可执行守卫。
 *   - 未能直接复用既有闭包：`registerFalcon()` 没有导出（是模块内函数），且它返回的
 *     `sampler_z` 在自己的局部 `data`/`pos` 上从 0 开始、不报告消耗量，无法把游标交给调用方。
 *     因此这里新建流版本闭包，只把「取字节」一处从局部下标改成共享对象的 `stream.pos`，
 *     其余（UniformBits 大端装配、z₀ 计数、指数公式、BerExp 逐字节比较）逐行保持与既有实现一致。
 *
 * 流表示按 `TYPE_MAP` 的约定：`FalconRandomStream` 实例，带 `data`（bytes）与 `pos`（已消费
 * 字节数）。实例可变、按引用传递，多个采样块接同一条流时游标连续推进；`pos` 只增不减。
 * 与 JS 侧 `{ data: Uint8Array, pos: number }` 是同一语义的两种载体。
 */
import { pythonGenerator, Order } from 'blockly/python';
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
 * 流版 SamplerZ：RCDT/COEF 与既有 `falcon_samplerz` 闭包内那两张表逐项相同。
 *
 * 与既有实现的唯一差异是 `nxt()`：它从 `stream.pos` 取字节并推进该实例，
 * 而不是每次调用都从局部下标 0 重新开始。耗尽时抛 `ValueError`。
 */
export function registerFalconSamplerZStream(className: string): string {
  return pythonGenerator.provideFunction_('falcon_sampler_z_stream', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, stream):',
    '    RCDT = [3024686241123004913666, 1564742784480091954050, 636254429462080897535,',
    '        199560484645026482916, 47667343854657281903, 8595902006365044063,',
    '        1163297957344668388, 117656387352093658, 8867391802663976,',
    '        496969357462633, 20680885154299, 638331848991, 14602316184,',
    '        247426747, 3104126, 28824, 198, 1]',
    '    COEF = [0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A,',
    '        0x0000171D939DE045, 0x0000D00CF58F6F84, 0x000680681CF796E3,',
    '        0x002D82D8305B0FEA, 0x011111110E066FD0, 0x0555555555070F00,',
    '        0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,',
    '        0x8000000000000000]',
    '    LN2 = 0.6931471805599453',
    '    SIGMA_MIN = 1.277833697',
    '    SIGMA_MAX = 1.8205',
    '    INV_2SIGMA2 = 1 / (2 * SIGMA_MAX * SIGMA_MAX)',
    '    if isinstance(mu, bool) or not isinstance(mu, (int, float)):',
    '        raise TypeError("SamplerZ: mu must be a number")',
    '    if mu != mu or mu in (float("inf"), float("-inf")):',
    '        raise ValueError("SamplerZ: mu must be finite")',
    '    if not (SIGMA_MIN <= sigma <= SIGMA_MAX):',
    '        raise ValueError("SamplerZ: sigma must lie in [1.277833697, 1.8205]")',
    '    if not isinstance(stream, ' + className + '):',
    '        raise TypeError("SamplerZ: stream must be a FalconRandomStream")',
    '    data = stream.data',
    '',
    '    def nxt():',
    '        if stream.pos >= len(data):',
    '            raise ValueError("SamplerZ: random stream exhausted")',
    '        v = data[stream.pos]',
    '        stream.pos += 1',
    '        return v',
    '',
    '    def approx_exp(x, ccs):',
    '        y = COEF[0]',
    '        z = int(x * 9223372036854775808)',
    '        for c in COEF[1:]:',
    '            y = c - ((z * y) >> 63)',
    '        zc = int(ccs * 9223372036854775808) << 1',
    '        return (zc * y) >> 63',
    '',
    '    def ber_exp(x, ccs, take):',
    '        s = int(x / LN2)',
    '        r = x - s * LN2',
    '        if s > 63:',
    '            s = 63',
    '        z = (approx_exp(r, ccs) - 1) >> s',
    '        for i in range(56, -8, -8):',
    '            w = take() - ((z >> i) & 0xFF)',
    '            if w != 0:',
    '                return w < 0',
    '        return False',
    '',
    '    base = int(mu // 1)',
    '    frac = mu - base',
    '    dss = 1 / (2 * sigma * sigma)',
    '    ccs = SIGMA_MIN / sigma',
    '    for _ in range(1000):',
    '        u = 0',
    '        for _k in range(9):',
    '            u = (u << 8) | nxt()',
    '        z0 = 0',
    '        for e in RCDT:',
    '            if u < e:',
    '                z0 += 1',
    '        b = nxt() & 1',
    '        z = b + (2 * b - 1) * z0',
    '        x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2',
    '        if x < 0:',
    '            x = 0.0',
    '        if ber_exp(x, ccs, nxt):',
    '            return z + base',
    '    raise ValueError("SamplerZ: no acceptance within 1000 iterations")',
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
