/**
 * 摘要装配块 Python 生成器（FIPS 180-4 §6 步骤 5–6）
 *
 * 内嵌 state_to_bytes / digest_truncate，供生成的代码与 demo driver 直接调用。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

function registerDigestCore(): string {
  return pythonGenerator.provideFunction_('digest_core', [
    'def state_to_bytes(state, word_bits):',
    '    if not isinstance(state, (list, tuple)) or len(state) == 0: raise ValueError("digest state must be a non-empty list of words")',
    '    if word_bits not in (32, 64): raise ValueError("digest word size must be 32 or 64 bits")',
    '    width = word_bits // 8',
    '    out = bytearray()',
    '    for x in state:',
    '        if isinstance(x, bool) or not isinstance(x, int) or not 0 <= x < (1 << word_bits): raise ValueError("digest state words must be unsigned %d-bit integers" % word_bits)',
    '        out += x.to_bytes(width, "big")',
    '    return bytes(out)',
    '',
    'def digest_truncate(digest, size_bits):',
    '    n = size_bits // 8',
    '    if n not in (28, 32, 48, 64): raise ValueError("digest size must be 224, 256, 384 or 512 bits")',
    '    if isinstance(digest, str): raise TypeError("digest must be bytes")',
    '    data = bytes(digest)',
    '    for x in data:',
    '        if not 0 <= x <= 255: raise ValueError("digest bytes must be integers from 0 to 255")',
    '    if len(data) < n: raise ValueError("digest is shorter than the requested truncation")',
    '    return data[:n]',
  ]);
}

pythonGenerator.forBlock['hash_state_to_bytes'] = function (
  block: Block,
): [string, number] {
  const state =
    pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const wordBits = block.getFieldValue('WORDBITS') || '32';
  registerDigestCore();
  return ['state_to_bytes(' + state + ', ' + wordBits + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_truncate'] = function (
  block: Block,
): [string, number] {
  const digest =
    pythonGenerator.valueToCode(block, 'DIGEST', Order.ATOMIC) || "b''";
  const size = block.getFieldValue('SIZE') || '256';
  registerDigestCore();
  return ['digest_truncate(' + digest + ', ' + size + ')', Order.ATOMIC];
};
