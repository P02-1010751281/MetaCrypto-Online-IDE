/**
 * SM4 整块操作 JavaScript 代码生成器 (GB/T 32907-2016)
 *
 * 两个基元：
 * - sm4_key_expand    → sm4WholeKeyExpand(key)     : 16 字节 → 128 字节轮密钥
 * - sm4_encrypt_block → sm4WholeEncryptBlock(state, key) : 16 + 16 字节 → 16 字节
 *
 * 全部内嵌代码走 provideFunction_ 字符串数组形式，生成结果自包含、无运行时依赖。
 *
 * 内嵌函数名一律带 Whole 前缀。这些名字是生成代码里的内部符号：provideFunction_ 只按
 * desiredName 去重、不比较函数体，改名不会报错但会让老工作区重新生成出无谓差异，故保持稳定。
 * 例外是 `sm4_sbox`：它与 ./blocks.ts 的函数体逐字相同，同名去重后共用一份表。
 *
 * CMAC 的 SM4 分支（`src/generators/javascript/cmac/blocks.ts`）原先自带一份完整 SM4，
 * 现已改为调用本文件的整块入口（2026-12 去重），两份实现不再并存。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/**
 * SM4 S-box (GB/T 32907-2016 附录 A)。
 *
 * 为什么不 import `./blocks.ts` 里的常量：该文件的 `registerSm4Sbox()` 是模块私有函数，
 * 未导出，本任务不允许改动已注册的接线文件，因此这里重放一份同值常量。
 * 注意这里注册的函数名与 `./blocks.ts` 完全相同（`sm4_sbox`、函数体逐字相同），
 * Blockly 的 provideFunction_ 以 desiredName 去重：同一个工作区里同时用到
 * `sm4_sbox` 原子块与本文件的整块操作时，生成代码里只有一份 S 盒表。
 */
const SM4_SBOX = [
  0xd6,0x90,0xe9,0xfe,0xcc,0xe1,0x3d,0xb7,0x16,0xb6,0x14,0xc2,0x28,0xfb,0x2c,0x05,
  0x2b,0x67,0x9a,0x76,0x2a,0xbe,0x04,0xc3,0xaa,0x44,0x13,0x26,0x49,0x86,0x06,0x99,
  0x9c,0x42,0x50,0xf4,0x91,0xef,0x98,0x7a,0x33,0x54,0x0b,0x43,0xed,0xcf,0xac,0x62,
  0xe4,0xb3,0x1c,0xa9,0xc9,0x08,0xe8,0x95,0x80,0xdf,0x94,0xfa,0x75,0x8f,0x3f,0xa6,
  0x47,0x07,0xa7,0xfc,0xf3,0x73,0x17,0xba,0x83,0x59,0x3c,0x19,0xe6,0x85,0x4f,0xa8,
  0x68,0x6b,0x81,0xb2,0x71,0x64,0xda,0x8b,0xf8,0xeb,0x0f,0x4b,0x70,0x56,0x9d,0x35,
  0x1e,0x24,0x0e,0x5e,0x63,0x58,0xd1,0xa2,0x25,0x22,0x7c,0x3b,0x01,0x21,0x78,0x87,
  0xd4,0x00,0x46,0x57,0x9f,0xd3,0x27,0x52,0x4c,0x36,0x02,0xe7,0xa0,0xc4,0xc8,0x9e,
  0xea,0xbf,0x8a,0xd2,0x40,0xc7,0x38,0xb5,0xa3,0xf7,0xf2,0xce,0xf9,0x61,0x15,0xa1,
  0xe0,0xae,0x5d,0xa4,0x9b,0x34,0x1a,0x55,0xad,0x93,0x32,0x30,0xf5,0x8c,0xb1,0xe3,
  0x1d,0xf6,0xe2,0x2e,0x82,0x66,0xca,0x60,0xc0,0x29,0x23,0xab,0x0d,0x53,0x4e,0x6f,
  0xd5,0xdb,0x37,0x45,0xde,0xfd,0x8e,0x2f,0x03,0xff,0x6a,0x72,0x6d,0x6c,0x5b,0x51,
  0x8d,0x1b,0xaf,0x92,0xbb,0xdd,0xbc,0x7f,0x11,0xd9,0x5c,0x41,0x1f,0x10,0x5a,0xd8,
  0x0a,0xc1,0x31,0x88,0xa5,0xcd,0x7b,0xbd,0x2d,0x74,0xd0,0x12,0xb8,0xe5,0xb4,0xb0,
  0x89,0x69,0x97,0x4a,0x0c,0x96,0x77,0x7e,0x65,0xb9,0xf1,0x09,0xc5,0x6e,0xc6,0x84,
  0x18,0xf0,0x7d,0xec,0x3a,0xdc,0x4d,0x20,0x79,0xee,0x5f,0x3e,0xd7,0xcb,0x39,0x48,
];

/** 系统参数 FK (GB/T 32907-2016 §6.3) */
const SM4_FK = [0xa3b1bac6, 0x56aa3350, 0x677d9197, 0xb27022dc];

/** 固定参数 CK[0..31]，CK[i] = (ck[i][0]‖ck[i][1]‖ck[i][2]‖ck[i][3])，ck[i][j] = (4i+j)×7 mod 256 (§6.3) */
const SM4_CK = [
  0x00070e15, 0x1c232a31, 0x383f464d, 0x545b6269, 0x70777e85, 0x8c939aa1, 0xa8afb6bd, 0xc4cbd2d9,
  0xe0e7eef5, 0xfc030a11, 0x181f262d, 0x343b4249, 0x50575e65, 0x6c737a81, 0x888f969d, 0xa4abb2b9,
  0xc0c7ced5, 0xdce3eaf1, 0xf8ff060d, 0x141b2229, 0x30373e45, 0x4c535a61, 0x686f767d, 0x848b9299,
  0xa0a7aeb5, 0xbcc3cad1, 0xd8dfe6ed, 0xf4fb0209, 0x10171e25, 0x2c333a41, 0x484f565d, 0x646b7279,
];

/** S-box 表：与 ./blocks.ts 同名同体，靠 provideFunction_ 的去重共享同一份表。 */
function registerSm4Sbox(): string {
  return javascriptGenerator.provideFunction_('sm4_sbox', [
    'var ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + ' = ' + JSON.stringify(SM4_SBOX) + ';',
  ]);
}

/**
 * 16 字节输入的校验器：容器类型错 → TypeError，长度或元素越界 → RangeError。
 * 不做静默截断或补齐。
 */
function registerSm4BlockBytes(): string {
  return javascriptGenerator.provideFunction_('sm4WholeBlockBytes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, name) {',
    '  if (value === null || typeof value !== "object" || typeof value.length !== "number") {',
    '    throw new TypeError("SM4 " + name + " must be a byte array");',
    '  }',
    '  if (value.length !== 16) {',
    '    throw new RangeError("SM4 " + name + " must be 16 bytes");',
    '  }',
    '  var bytes = Array.prototype.slice.call(value);',
    '  for (var i = 0; i < 16; i++) {',
    '    var b = bytes[i];',
    '    if (typeof b !== "number" || !Number.isInteger(b) || b < 0 || b > 255) {',
    '      throw new RangeError("SM4 " + name + " byte " + i + " must be an integer in 0..255");',
    '    }',
    '  }',
    '  return bytes;',
    '}',
  ]);
}

/** 密钥扩展：16 字节主密钥 → 128 字节（rk[0..31] 依次大端拼接）。 */
export function registerSm4KeyExpand(): string {
  const sbox = registerSm4Sbox();
  const bytes = registerSm4BlockBytes();
  return javascriptGenerator.provideFunction_('sm4WholeKeyExpand', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key) {',
    '  var mk = ' + bytes + '(key, "key");',
    '  var sbox = ' + sbox + ';',
    '  var rotl = function (x, k) { x = x >>> 0; return ((x << k) | (x >>> (32 - k))) >>> 0; };',
    '  var tau = function (a) {',
    '    a = a >>> 0;',
    '    return ((sbox[(a >>> 24) & 0xFF] << 24) | (sbox[(a >>> 16) & 0xFF] << 16) | (sbox[(a >>> 8) & 0xFF] << 8) | sbox[a & 0xFF]) >>> 0;',
    '  };',
    '  // L\'(B) = B ^ (B<<<13) ^ (B<<<23)',
    '  var tPrime = function (x) { var b = tau(x); return (b ^ rotl(b, 13) ^ rotl(b, 23)) >>> 0; };',
    '  var FK = ' + JSON.stringify(SM4_FK) + ';',
    '  var CK = ' + JSON.stringify(SM4_CK) + ';',
    '  var word = function (i) { return ((mk[4 * i] << 24) | (mk[4 * i + 1] << 16) | (mk[4 * i + 2] << 8) | mk[4 * i + 3]) >>> 0; };',
    '  var k = [];',
    '  for (var i = 0; i < 4; i++) k.push((word(i) ^ FK[i]) >>> 0);',
    '  var out = [];',
    '  for (var r = 0; r < 32; r++) {',
    '    // K[r+4] = K[r] ^ T\'(K[r+1] ^ K[r+2] ^ K[r+3] ^ CK[r]), rk[r] = K[r+4]',
    '    k.push((k[r] ^ tPrime((k[r + 1] ^ k[r + 2] ^ k[r + 3] ^ CK[r]) >>> 0)) >>> 0);',
    '    var rk = k[r + 4];',
    '    out.push((rk >>> 24) & 0xFF, (rk >>> 16) & 0xFF, (rk >>> 8) & 0xFF, rk & 0xFF);',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** 单分组加密：16 字节分组 + 16 字节主密钥 → 16 字节密文（内部密钥扩展 + 32 轮）。 */
export function registerSm4EncryptBlock(): string {
  const sbox = registerSm4Sbox();
  const bytes = registerSm4BlockBytes();
  const keyExpand = registerSm4KeyExpand();
  return javascriptGenerator.provideFunction_('sm4WholeEncryptBlock', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, key) {',
    '  var pt = ' + bytes + '(state, "state");',
    '  var rk = ' + keyExpand + '(key);',
    '  var sbox = ' + sbox + ';',
    '  var rotl = function (x, k) { x = x >>> 0; return ((x << k) | (x >>> (32 - k))) >>> 0; };',
    '  var tau = function (a) {',
    '    a = a >>> 0;',
    '    return ((sbox[(a >>> 24) & 0xFF] << 24) | (sbox[(a >>> 16) & 0xFF] << 16) | (sbox[(a >>> 8) & 0xFF] << 8) | sbox[a & 0xFF]) >>> 0;',
    '  };',
    '  // L(B) = B ^ (B<<<2) ^ (B<<<10) ^ (B<<<18) ^ (B<<<24)',
    '  var T = function (x) { var b = tau(x); return (b ^ rotl(b, 2) ^ rotl(b, 10) ^ rotl(b, 18) ^ rotl(b, 24)) >>> 0; };',
    '  var w = function (bytes, i) { return ((bytes[4 * i] << 24) | (bytes[4 * i + 1] << 16) | (bytes[4 * i + 2] << 8) | bytes[4 * i + 3]) >>> 0; };',
    '  var x = [w(pt, 0), w(pt, 1), w(pt, 2), w(pt, 3)];',
    '  for (var r = 0; r < 32; r++) {',
    '    var rkWord = ((rk[4 * r] << 24) | (rk[4 * r + 1] << 16) | (rk[4 * r + 2] << 8) | rk[4 * r + 3]) >>> 0;',
    '    var next = (x[0] ^ T((x[1] ^ x[2] ^ x[3] ^ rkWord) >>> 0)) >>> 0;',
    '    x = [x[1], x[2], x[3], next];',
    '  }',
    '  // 反序变换 R: (X35, X34, X33, X32)',
    '  var out = [];',
    '  for (var j = 3; j >= 0; j--) out.push((x[j] >>> 24) & 0xFF, (x[j] >>> 16) & 0xFF, (x[j] >>> 8) & 0xFF, x[j] & 0xFF);',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['sm4_key_expand'] = function (block: Block): [string, number] {
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerSm4KeyExpand();
  return ['Uint8Array.from(' + fn + '(' + key + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['sm4_encrypt_block'] = function (block: Block): [string, number] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerSm4EncryptBlock();
  return ['Uint8Array.from(' + fn + '(' + state + ', ' + key + '))', Order.ATOMIC];
};
