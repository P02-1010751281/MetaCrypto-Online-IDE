/**
 * 摘要装配块 JavaScript 生成器（FIPS 180-4 §6 步骤 5–6）
 *
 * 内嵌 stateToBytes / digestTruncate，供生成的代码与 demo driver 直接调用。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

function registerDigestCore(): string {
  return javascriptGenerator.provideFunction_('digest_core', [
    'function stateToBytes(state, wordBits) {',
    '  if (!Array.isArray(state) || state.length === 0) throw new RangeError("digest state must be a non-empty list of words");',
    '  if (wordBits !== 32 && wordBits !== 64) throw new RangeError("digest word size must be 32 or 64 bits");',
    '  var bytesPerWord = wordBits / 8;',
    '  var out = new Uint8Array(state.length * bytesPerWord);',
    '  for (var i = 0; i < state.length; i++) {',
    '    var x = state[i];',
    '    if (typeof x === "bigint") {',
    '      if (wordBits !== 64) throw new TypeError("32-bit digest words must be numbers");',
    '      if (x < 0n || x >= (1n << 64n)) throw new RangeError("digest state words must be unsigned 64-bit integers");',
    '      for (var j = 7; j >= 0; j--) out[i * 8 + (7 - j)] = Number((x >> BigInt(j * 8)) & 0xffn);',
    '    } else {',
    '      if (!Number.isSafeInteger(x) || x < 0 || x >= Math.pow(2, wordBits)) throw new RangeError("digest state words must be unsigned " + wordBits + "-bit integers");',
    '      for (var j2 = bytesPerWord - 1; j2 >= 0; j2--) out[i * bytesPerWord + (bytesPerWord - 1 - j2)] = Math.floor(x / Math.pow(2, 8 * j2)) & 0xff;',
    '    }',
    '  }',
    '  return out;',
    '}',
    'function digestTruncate(digest, sizeBits) {',
    '  var bytes = sizeBits / 8;',
    '  if (bytes !== 28 && bytes !== 32 && bytes !== 48 && bytes !== 64) throw new RangeError("digest size must be 224, 256, 384 or 512 bits");',
    '  if (!(digest instanceof Uint8Array) && !Array.isArray(digest)) throw new TypeError("digest must be bytes");',
    '  for (var i = 0; i < digest.length; i++) if (!Number.isSafeInteger(digest[i]) || digest[i] < 0 || digest[i] > 255) throw new RangeError("digest bytes must be integers from 0 to 255");',
    '  var data = digest instanceof Uint8Array ? digest : Uint8Array.from(digest);',
    '  if (data.length < bytes) throw new RangeError("digest is shorter than the requested truncation");',
    '  return data.slice(0, bytes);',
    '}',
  ]);
}

javascriptGenerator.forBlock['hash_state_to_bytes'] = function (
  block: Block,
): [string, number] {
  const state =
    javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const wordBits = block.getFieldValue('WORDBITS') || '32';
  registerDigestCore();
  return ['stateToBytes(' + state + ', ' + wordBits + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_truncate'] = function (
  block: Block,
): [string, number] {
  const digest =
    javascriptGenerator.valueToCode(block, 'DIGEST', Order.ATOMIC) || '[]';
  const size = block.getFieldValue('SIZE') || '256';
  registerDigestCore();
  return ['digestTruncate(' + digest + ', ' + size + ')', Order.ATOMIC];
};
