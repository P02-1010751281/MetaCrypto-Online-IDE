/**
 * CMAC 原子块 JavaScript 代码生成器
 * NIST SP 800-38B
 *
 * CMAC = 子密钥生成（AES(0) + GF(2^128) 加倍 K1/K2）+ CBC-MAC（最后块 K1/K2 选择）。
 * AES-128 加密复用 symmetric/modes/helpers 的 registerAesEcb（同 generator 注册空间）。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerAesEcb } from '../symmetric/modes/helpers';
import { registerSm4EncryptBlock } from '../symmetric/sm4/whole';

/** GF(2^128) 左移加倍（SP 800-38B §6.1，不可约多项式 x^128+x^7+x^2+x+1） */
function registerCmacDoubling(): string {
  return javascriptGenerator.provideFunction_('cmacDouble', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(block) {',
    '  var msb = block[0] & 0x80;',
    '  var out = [];',
    '  for (var i = 0; i < 15; i++) out.push(((block[i] << 1) | (block[i + 1] >> 7)) & 0xFF);',
    '  out.push((block[15] << 1) & 0xFF);',
    '  if (msb) out[15] ^= 0x87;',
    '  return out;',
    '}',
  ]);
}

/** 子密钥生成：K1 = 2·AES(K,0)，K2 = 2·K1 */
function registerCmacSubkeys(): string {
  return javascriptGenerator.provideFunction_('cmacSubkeys', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, doubleFn) {',
    '  var zero = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];',
    '  var L = aesEncryptBlock(zero, key);',
    '  var K1 = doubleFn(L);',
    '  var K2 = doubleFn(K1);',
    '  return { K1: K1, K2: K2 };',
    '}',
  ]);
}

javascriptGenerator.forBlock['cmac_mac'] = function (block: Block): [string, number] {
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const cipher = block.getFieldValue('CIPHER') || 'aes';
  const doubling = registerCmacDoubling();

  if (cipher === 'aes') {
    // AES-128：复用 aesEncryptBlock（registerAesEcb 内部注册）
    registerAesEcb();
    const subkeys = registerCmacSubkeys();
    const fn = javascriptGenerator.provideFunction_('cmacAesMac', [
      'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, msg) {',
      '  if (key.length !== 16) throw new Error("CMAC-AES key must be 16 bytes");',
      '  var sk = ' + subkeys + '(key, ' + doubling + ');',
      '  var blocks = [];',
      '  for (var i = 0; i < msg.length; i += 16) blocks.push(msg.slice(i, i + 16));',
      '  if (blocks.length === 0) blocks.push([]);',
      '  // 最后块处理：完整 → ⊕K1；不完整 → 补 0x80.. ⊕K2',
      '  var n = blocks.length;',
      '  var last = blocks[n - 1];',
      '  if (msg.length > 0 && msg.length % 16 === 0) {',
      '    for (var j = 0; j < 16; j++) last[j] ^= sk.K1[j];',
      '  } else {',
      '    // 10* padding：原数据 + 0x80 + 补零到 16 字节',
      '    var padded = Array.prototype.slice.call(last); // Bytes 可能是 Uint8Array，typed array 没有 push',
      '    padded.push(0x80);',
      '    while (padded.length < 16) padded.push(0x00);',
      '    for (var k2 = 0; k2 < 16; k2++) padded[k2] ^= sk.K2[k2];',
      '    blocks[n - 1] = padded;',
      '  }',
      '  // CBC-MAC：所有块依次 AES 加密 XOR',
      '  var X = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];',
      '  for (var m = 0; m < blocks.length; m++) {',
      '    var b = blocks[m];',
      '    var inp = [];',
      '    for (var bi = 0; bi < 16; bi++) inp.push((X[bi] ^ (b[bi] || 0)) & 0xFF);',
      '    X = aesEncryptBlock(inp, key);',
      '  }',
      '  return X;',
      '}',
    ]);
    return ['Uint8Array.from(' + fn + '(' + key + ', ' + msg + '))', Order.ATOMIC];
  }

  // SM4（GB/T 15852 同类结构）：分组加密走 symmetric/sm4/whole 的整块入口，
  // 子密钥、末块掩码与 CBC-MAC 仍在本闭包里，与上方 AES 分支逐句同构。
  const sm4 = registerSm4EncryptBlock();
  const fnSm4 = javascriptGenerator.provideFunction_('cmacSm4Mac', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, msg) {',
    '  if (key.length !== 16) throw new Error("CMAC-SM4 key must be 16 bytes");',
    '  var zero = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];',
    '  var L0 = ' + sm4 + '(zero, key);',
    '  var K1 = ' + doubling + '(L0);',
    '  var K2 = ' + doubling + '(K1);',
    '  var blocks = [];',
    '  for (var i = 0; i < msg.length; i += 16) blocks.push(msg.slice(i, i + 16));',
    '  if (blocks.length === 0) blocks.push([]);',
    '  var last = blocks[blocks.length - 1];',
    '  if (msg.length % 16 === 0 && msg.length > 0) {',
    '    for (var j = 0; j < 16; j++) last[j] ^= K1[j];',
    '  } else {',
    '    // 10* padding：原数据 + 0x80 + 补零到 16 字节',
    '    var padded = Array.prototype.slice.call(last); // Bytes 可能是 Uint8Array，typed array 没有 push',
    '    padded.push(0x80);',
    '    while (padded.length < 16) padded.push(0);',
    '    for (var k2 = 0; k2 < 16; k2++) padded[k2] ^= K2[k2];',
    '    blocks[blocks.length - 1] = padded;',
    '  }',
    '  var X = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];',
    '  for (var m = 0; m < blocks.length; m++) {',
    '    var b = blocks[m];',
    '    var inp = [];',
    '    for (var bi = 0; bi < 16; bi++) inp.push((X[bi] ^ (b[bi] || 0)) & 0xFF);',
    '    X = ' + sm4 + '(inp, key);',
    '  }',
    '  return X;',
    '}',
  ]);
  return ['Uint8Array.from(' + fnSm4 + '(' + key + ', ' + msg + '))', Order.ATOMIC];
};

/** AES-128 子密钥 K1‖K2（SP 800-38B §6.1） */
function registerCmacSubkeysAes(): string {
  const doubling = registerCmacDoubling();
  registerAesEcb();
  return javascriptGenerator.provideFunction_('cmacSubkeysAes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key) {',
    '  if (key.length !== 16) throw new Error("CMAC-AES key must be 16 bytes");',
    '  var L = aesEncryptBlock([0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], key);',
    '  var K1 = ' + doubling + '(L);',
    '  var K2 = ' + doubling + '(K1);',
    '  return K1.concat(K2);',
    '}',
  ]);
}

javascriptGenerator.forBlock['cmac_double'] = function (block: Block): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const fn = registerCmacDoubling();
  return [fn + '(' + x + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['cmac_subkeys'] = function (block: Block): [string, number] {
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerCmacSubkeysAes();
  return ['Uint8Array.from(' + fn + '(' + key + '))', Order.ATOMIC];
};

/**
 * 最后块掩码（SP 800-38B §6.2 步骤 2–4）：整块 ⊕K1；不完整块（含空消息）先补 10^j 再 ⊕K2。
 * 与 cmac_mac 闭包内的同一段判定逐字同口径，但独立成函数便于在画布上逐步核对。
 */
function registerCmacLastMask(): string {
  return javascriptGenerator.provideFunction_('cryptoCmacLastMask', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(last, k1, k2) {',
    '  if (last instanceof ArrayBuffer) last = new Uint8Array(last);',
    '  if (!(last instanceof Uint8Array) && !Array.isArray(last)) throw new TypeError("CMAC last block must be a byte sequence");',
    '  if (!(k1 instanceof Uint8Array) && !Array.isArray(k1)) throw new TypeError("CMAC K1 must be a byte sequence");',
    '  if (!(k2 instanceof Uint8Array) && !Array.isArray(k2)) throw new TypeError("CMAC K2 must be a byte sequence");',
    '  if (k1.length !== 16 || k2.length !== 16) throw new RangeError("CMAC subkeys must be 16 bytes");',
    '  if (last.length > 16) throw new RangeError("CMAC last block must be at most 16 bytes");',
    '  var out = new Uint8Array(16);',
    '  if (last.length === 16) {',
    '    for (var i = 0; i < 16; i++) out[i] = last[i] ^ k1[i];',
    '  } else {',
    '    for (var j = 0; j < last.length; j++) out[j] = last[j];',
    '    out[last.length] = 0x80;',
    '    for (var k = 0; k < 16; k++) out[k] ^= k2[k];',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['cmac_last_mask'] = function (block: Block): [string, number] {
  const last = javascriptGenerator.valueToCode(block, 'LAST', Order.ATOMIC) || 'new Uint8Array(0)';
  const k1 = javascriptGenerator.valueToCode(block, 'K1', Order.ATOMIC) || 'new Uint8Array(0)';
  const k2 = javascriptGenerator.valueToCode(block, 'K2', Order.ATOMIC) || 'new Uint8Array(0)';
  const fn = registerCmacLastMask();
  return [fn + '(' + last + ', ' + k1 + ', ' + k2 + ')', Order.ATOMIC];
};
