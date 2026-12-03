import { javascriptGenerator } from 'blockly/javascript';
import { registerAesSbox } from '../aes/sbox-table';

/** 注册完整 AES-128 块加密函数（含密钥扩展 + 10 轮）。 */
export function registerAesEncryptBlock(): string {
  return javascriptGenerator.provideFunction_('aesEncryptBlock', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, key) {',
    '  var sbox = ' + registerAesSbox() + ';',
    '  function xtime(x) { return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF; }',
    '  var w = [];',
    '  for (var i = 0; i < 16; i++) w[i] = key[i];',
    '  var rcon = 1;',
    '  for (var i = 4; i < 44; i++) {',
    '    var t = [w[(i-1)*4], w[(i-1)*4+1], w[(i-1)*4+2], w[(i-1)*4+3]];',
    '    if (i % 4 === 0) {',
    '      t = [t[1], t[2], t[3], t[0]];',
    '      t = t.map(function (b) { return sbox[b]; });',
    '      t[0] ^= rcon;',
    '      rcon = xtime(rcon);',
    '    }',
    '    for (var j = 0; j < 4; j++) w[i*4+j] = w[(i-4)*4+j] ^ t[j];',
    '  }',
    '  function addRoundKey(s, round) {',
    '    for (var i = 0; i < 16; i++) s[i] ^= w[round*16 + i];',
    '  }',
    '  var s = state.slice();',
    '  addRoundKey(s, 0);',
    '  for (var round = 1; round < 10; round++) {',
    '    s = s.map(function (b) { return sbox[b]; });',
    '    var t2 = s.slice();',
    '    s[1]=t2[5]; s[5]=t2[9]; s[9]=t2[13]; s[13]=t2[1];',
    '    s[2]=t2[10]; s[6]=t2[14]; s[10]=t2[2]; s[14]=t2[6];',
    '    s[3]=t2[15]; s[7]=t2[3]; s[11]=t2[7]; s[15]=t2[11];',
    '    function mix(c) {',
    '      var t3 = c.slice();',
    '      c[0] = xtime(t3[0]^t3[1]) ^ t3[1] ^ t3[2] ^ t3[3];',
    '      c[1] = xtime(t3[1]^t3[2]) ^ t3[2] ^ t3[3] ^ t3[0];',
    '      c[2] = xtime(t3[2]^t3[3]) ^ t3[3] ^ t3[0] ^ t3[1];',
    '      c[3] = xtime(t3[3]^t3[0]) ^ t3[0] ^ t3[1] ^ t3[2];',
    '    }',
    '    for (var c2 = 0; c2 < 4; c2++) {',
    '      var col = [s[4*c2], s[4*c2+1], s[4*c2+2], s[4*c2+3]];',
    '      mix(col);',
    '      s[4*c2]=col[0]; s[4*c2+1]=col[1]; s[4*c2+2]=col[2]; s[4*c2+3]=col[3];',
    '    }',
    '    addRoundKey(s, round);',
    '  }',
    '  s = s.map(function (b) { return sbox[b]; });',
    '  var t4 = s.slice();',
    '  s[1]=t4[5]; s[5]=t4[9]; s[9]=t4[13]; s[13]=t4[1];',
    '  s[2]=t4[10]; s[6]=t4[14]; s[10]=t4[2]; s[14]=t4[6];',
    '  s[3]=t4[15]; s[7]=t4[3]; s[11]=t4[7]; s[15]=t4[11];',
    '  addRoundKey(s, 10);',
    '  return s;',
    '}',
  ]);
}

export function registerAesEcb(): string {
  registerAesEncryptBlock();
  return javascriptGenerator.provideFunction_('aesEcbEncrypt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key) {',
    '  if (key.length !== 16) throw new Error("AES-128 key must be 16 bytes");',
    '  var padded = Array.from(data);',
    '  while (padded.length % 16) padded.push(0);',
    '  var out = [];',
    '  for (var i = 0; i < padded.length; i += 16) {',
    '    out = out.concat(aesEncryptBlock(padded.slice(i, i + 16), key));',
    '  }',
    '  return out;',
    '}',
  ]);
}

export function registerAesCbc(): string {
  registerAesEncryptBlock();
  return javascriptGenerator.provideFunction_('aesCbcEncrypt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key, iv) {',
    '  if (key.length !== 16) throw new Error("AES-128 key must be 16 bytes");',
    '  if (iv.length !== 16) throw new Error("AES-CBC IV must be 16 bytes");',
    '  var padded = Array.from(data);',
    '  while (padded.length % 16) padded.push(0);',
    '  var out = [];',
    '  var prev = Array.from(iv);',
    '  for (var i = 0; i < padded.length; i += 16) {',
    '    var blk = padded.slice(i, i + 16);',
    '    var xored = blk.map(function (b, j) { return b ^ prev[j]; });',
    '    prev = aesEncryptBlock(xored, key);',
    '    out = out.concat(prev);',
    '  }',
    '  return out;',
    '}',
  ]);
}

export function registerAesCtr(): string {
  registerAesEncryptBlock();
  return javascriptGenerator.provideFunction_('aesCtrEncrypt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key, nonce) {',
    '  if (key.length !== 16) throw new Error("AES-128 key must be 16 bytes");',
    '  if (nonce.length !== 16) throw new Error("AES-CTR nonce must be 16 bytes");',
    '  var out = [];',
    '  var counter = Array.from(nonce);',
    '  for (var i = 0; i < data.length; i += 16) {',
    '    var ks = aesEncryptBlock(counter, key);',
    '    var blk = data.slice(i, i + 16);',
    '    for (var j = 0; j < blk.length; j++) out.push(blk[j] ^ ks[j]);',
    '    for (var j2 = 15; j2 >= 0; j2--) { counter[j2] = (counter[j2] + 1) & 0xFF; if (counter[j2] !== 0) break; }',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** 注册完整 AES-128 块解密函数（逆 S-box + 逆轮变换 + 逆列混合）。 */
export function registerAesDecryptBlock(): string {
  return javascriptGenerator.provideFunction_('aesDecryptBlock', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, key) {',
    '  var sbox = ' + registerAesSbox() + ';',
    '  var invsbox = [' +
      '0x52,0x09,0x6a,0xd5,0x30,0x36,0xa5,0x38,0xbf,0x40,0xa3,0x9e,0x81,0xf3,0xd7,0xfb,' +
      '0x7c,0xe3,0x39,0x82,0x9b,0x2f,0xff,0x87,0x34,0x8e,0x43,0x44,0xc4,0xde,0xe9,0xcb,' +
      '0x54,0x7b,0x94,0x32,0xa6,0xc2,0x23,0x3d,0xee,0x4c,0x95,0x0b,0x42,0xfa,0xc3,0x4e,' +
      '0x08,0x2e,0xa1,0x66,0x28,0xd9,0x24,0xb2,0x76,0x5b,0xa2,0x49,0x6d,0x8b,0xd1,0x25,' +
      '0x72,0xf8,0xf6,0x64,0x86,0x68,0x98,0x16,0xd4,0xa4,0x5c,0xcc,0x5d,0x65,0xb6,0x92,' +
      '0x6c,0x70,0x48,0x50,0xfd,0xed,0xb9,0xda,0x5e,0x15,0x46,0x57,0xa7,0x8d,0x9d,0x84,' +
      '0x90,0xd8,0xab,0x00,0x8c,0xbc,0xd3,0x0a,0xf7,0xe4,0x58,0x05,0xb8,0xb3,0x45,0x06,' +
      '0xd0,0x2c,0x1e,0x8f,0xca,0x3f,0x0f,0x02,0xc1,0xaf,0xbd,0x03,0x01,0x13,0x8a,0x6b,' +
      '0x3a,0x91,0x11,0x41,0x4f,0x67,0xdc,0xea,0x97,0xf2,0xcf,0xce,0xf0,0xb4,0xe6,0x73,' +
      '0x96,0xac,0x74,0x22,0xe7,0xad,0x35,0x85,0xe2,0xf9,0x37,0xe8,0x1c,0x75,0xdf,0x6e,' +
      '0x47,0xf1,0x1a,0x71,0x1d,0x29,0xc5,0x89,0x6f,0xb7,0x62,0x0e,0xaa,0x18,0xbe,0x1b,' +
      '0xfc,0x56,0x3e,0x4b,0xc6,0xd2,0x79,0x20,0x9a,0xdb,0xc0,0xfe,0x78,0xcd,0x5a,0xf4,' +
      '0x1f,0xdd,0xa8,0x33,0x88,0x07,0xc7,0x31,0xb1,0x12,0x10,0x59,0x27,0x80,0xec,0x5f,' +
      '0x60,0x51,0x7f,0xa9,0x19,0xb5,0x4a,0x0d,0x2d,0xe5,0x7a,0x9f,0x93,0xc9,0x9c,0xef,' +
      '0xa0,0xe0,0x3b,0x4d,0xae,0x2a,0xf5,0xb0,0xc8,0xeb,0xbb,0x3c,0x83,0x53,0x99,0x61,' +
      '0x17,0x2b,0x04,0x7e,0xba,0x77,0xd6,0x26,0xe1,0x69,0x14,0x63,0x55,0x21,0x0c,0x7d];',
    '  function xtime(x) { return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF; }',
    '  function mul(a, b) { var r = 0; while (b > 0) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; } return r; }',
    '  var w = [];',
    '  for (var i = 0; i < 16; i++) w[i] = key[i];',
    '  var rcon = 1;',
    '  for (var i = 4; i < 44; i++) {',
    '    var t = [w[(i-1)*4], w[(i-1)*4+1], w[(i-1)*4+2], w[(i-1)*4+3]];',
    '    if (i % 4 === 0) {',
    '      t = [t[1], t[2], t[3], t[0]];',
    '      t = t.map(function (b) { return sbox[b]; });',
    '      t[0] ^= rcon;',
    '      rcon = xtime(rcon);',
    '    }',
    '    for (var j = 0; j < 4; j++) w[i*4+j] = w[(i-4)*4+j] ^ t[j];',
    '  }',
    '  function addRoundKey(s, round) {',
    '    for (var i = 0; i < 16; i++) s[i] ^= w[round*16 + i];',
    '  }',
    '  function invMixColumn(c) {',
    '    var a0 = c[0], a1 = c[1], a2 = c[2], a3 = c[3];',
    '    c[0] = mul(a0,14) ^ mul(a1,11) ^ mul(a2,13) ^ mul(a3,9);',
    '    c[1] = mul(a0,9) ^ mul(a1,14) ^ mul(a2,11) ^ mul(a3,13);',
    '    c[2] = mul(a0,13) ^ mul(a1,9) ^ mul(a2,14) ^ mul(a3,11);',
    '    c[3] = mul(a0,11) ^ mul(a1,13) ^ mul(a2,9) ^ mul(a3,14);',
    '  }',
    '  var s = state.slice();',
    '  addRoundKey(s, 10);',
    '  for (var round = 9; round >= 1; round--) {',
    '    var t1 = s.slice();',
    '    s[1]=t1[13]; s[5]=t1[1]; s[9]=t1[5]; s[13]=t1[9];',
    '    s[2]=t1[10]; s[6]=t1[14]; s[10]=t1[2]; s[14]=t1[6];',
    '    s[3]=t1[7]; s[7]=t1[11]; s[11]=t1[15]; s[15]=t1[3];',
    '    s = s.map(function (b) { return invsbox[b]; });',
    '    addRoundKey(s, round);',
    '    for (var c = 0; c < 4; c++) {',
    '      var col = [s[4*c], s[4*c+1], s[4*c+2], s[4*c+3]];',
    '      invMixColumn(col);',
    '      s[4*c]=col[0]; s[4*c+1]=col[1]; s[4*c+2]=col[2]; s[4*c+3]=col[3];',
    '    }',
    '  }',
    '  var t2 = s.slice();',
    '  s[1]=t2[13]; s[5]=t2[1]; s[9]=t2[5]; s[13]=t2[9];',
    '  s[2]=t2[10]; s[6]=t2[14]; s[10]=t2[2]; s[14]=t2[6];',
    '  s[3]=t2[7]; s[7]=t2[11]; s[11]=t2[15]; s[15]=t2[3];',
    '  s = s.map(function (b) { return invsbox[b]; });',
    '  addRoundKey(s, 0);',
    '  return s;',
    '}',
  ]);
}

/** 注册 AES-ECB 解密函数：只处理完整分组，不移除填充。 */
export function registerAesEcbDecrypt(): string {
  registerAesDecryptBlock();
  return javascriptGenerator.provideFunction_('aesEcbDecrypt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key) {',
    '  if (key.length !== 16) throw new Error("AES-128 key must be 16 bytes");',
    '  if (data.length % 16 !== 0) throw new Error("AES-ECB ciphertext length must be a multiple of 16 bytes");',
    '  var out = [];',
    '  for (var i = 0; i < data.length; i += 16) {',
    '    out = out.concat(Array.from(aesDecryptBlock(data.slice(i, i + 16), key)));',
    '  }',
    '  return out;',
    '}',
  ]);
}
