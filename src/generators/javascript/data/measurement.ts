import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

javascriptGenerator.forBlock['data_bit_length'] = function(block: Block): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const code = `(function(__crypto_temp_var__) {
    if (typeof __crypto_temp_var__ === 'string') return new TextEncoder().encode(__crypto_temp_var__).length * 8;
    if (__crypto_temp_var__ instanceof Uint8Array || Array.isArray(__crypto_temp_var__)) return __crypto_temp_var__.length * 8;
    if (__crypto_temp_var__ instanceof ArrayBuffer) return __crypto_temp_var__.byteLength * 8;
    if (typeof __crypto_temp_var__ === 'number') return 32;
    return 0;
  })(${x})`;
  return [code, Order.ATOMIC];
};

javascriptGenerator.forBlock['data_byte_length'] = function(block: Block): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const code = `(function(__crypto_temp_var__) {
    if (typeof __crypto_temp_var__ === 'string') return new TextEncoder().encode(__crypto_temp_var__).length;
    if (__crypto_temp_var__ instanceof Uint8Array || Array.isArray(__crypto_temp_var__)) return __crypto_temp_var__.length;
    if (__crypto_temp_var__ instanceof ArrayBuffer) return __crypto_temp_var__.byteLength;
    if (typeof __crypto_temp_var__ === 'number') return 4;
    return 0;
  })(${x})`;
  return [code, Order.ATOMIC];
};

/**
 * `data_block_count`：⌈len(X)/SIZE⌉。
 *
 * 只做长度与分组长度的校验，不复制一份字节归一：这个块的语义是「分几块」，
 * 元素值合不合法由后续真正取块的 `data_bytes_slice` / `data_bytes_pad` 把关。
 */
javascriptGenerator.forBlock['data_block_count'] = function(block: Block): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const size = javascriptGenerator.valueToCode(block, 'SIZE', Order.ATOMIC) || '0';
  const code = `(function (value, size) {
    var length = value instanceof ArrayBuffer ? value.byteLength : (value && typeof value.length === 'number' ? value.length : null);
    if (length === null) throw new TypeError('Block Count expects a byte sequence');
    if (!Number.isSafeInteger(size) || size <= 0) throw new RangeError('block size must be a positive safe integer');
    return Math.ceil(length / size);
  })(${x}, ${size})`;
  return [code, Order.ATOMIC];
};
