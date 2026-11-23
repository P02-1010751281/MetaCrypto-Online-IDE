import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerHexToBytes } from '../data/helpers';

function registerSha256Pad(): string {
  return pythonGenerator.provideFunction_('sha256_pad', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg):',
    '    if isinstance(msg, str):',
    '        msg = msg.encode("utf-8")',
    '    elif isinstance(msg, (bytes, bytearray)):',
    '        msg = bytes(msg)',
    '    elif isinstance(msg, (list, tuple)):',
    '        if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 255 or int(value) != value for value in msg): raise ValueError("SHA-256 input must contain byte integers from 0 to 255")',
    '        msg = bytes(int(value) for value in msg)',
    '    else:',
    '        raise TypeError("SHA-256 input must be UTF-8 text or bytes")',
    '    mlen = len(msg) * 8',
    '    msg += b"\\x80"',
    '    while (len(msg) * 8) % 512 != 448:',
    '        msg += b"\\x00"',
    '    msg += mlen.to_bytes(8, "big")',
    '    return msg',
  ]);
}

function registerSha256PadText(): string {
  const pad = registerSha256Pad();
  return pythonGenerator.provideFunction_('sha256_pad_text', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(text):',
    '    if not isinstance(text, str): raise TypeError("expected UTF-8 text")',
    '    return ' + pad + '(text)',
  ]);
}

pythonGenerator.forBlock['hash_sha256_pad'] = function (
  block: Block,
): [string, number] {
  const input =
    pythonGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || "b''";
  return [registerSha256Pad() + '(' + input + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha256_pad_hex'] = function (
  block: Block,
): [string, number] {
  const input =
    pythonGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || "''";
  const hexToBytes = registerHexToBytes();
  return [registerSha256Pad() + '(' + hexToBytes + '(' + input + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha256_pad_text'] = function (
  block: Block,
): [string, number] {
  const input = pythonGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || "''";
  return [registerSha256PadText() + '(' + input + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha256_compress'] = function (
  block: Block,
): [string, number] {
  const v = pythonGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = pythonGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';
  const fn = pythonGenerator.provideFunction_('sha256_compress', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(v, block):',
    '    # W 输入为填充后的 512-bit 块（与 sm3_compress/JS 语义对齐），消息调度在内部扩展',
    '    if isinstance(block, (bytes, bytearray)):',
    '        block = list(block)',
    '    if not isinstance(block, (list, tuple)) or len(block) != 64 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 255 or int(x) != x for x in block): raise ValueError("SHA-256 block must contain 64 integer bytes from 0 to 255")',
    '    if not isinstance(v, (list, tuple)) or len(v) != 8 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 0xFFFFFFFF or int(x) != x for x in v): raise ValueError("SHA-256 state must contain 8 unsigned 32-bit integer words")',
    '    block = [int(x) for x in block]',
    '    v = [int(x) for x in v]',
    '    W = [0] * 64',
    '    for j in range(16):',
    '        W[j] = ((block[4*j] << 24) | (block[4*j+1] << 16) | (block[4*j+2] << 8) | block[4*j+3]) & 0xFFFFFFFF',
    '    for j in range(16, 64):',
    '        s0 = (((W[j-15] >> 7) | (W[j-15] << 25)) ^ ((W[j-15] >> 18) | (W[j-15] << 14)) ^ (W[j-15] >> 3)) & 0xFFFFFFFF',
    '        s1 = (((W[j-2] >> 17) | (W[j-2] << 15)) ^ ((W[j-2] >> 19) | (W[j-2] << 13)) ^ (W[j-2] >> 10)) & 0xFFFFFFFF',
    '        W[j] = (W[j-16] + s0 + W[j-7] + s1) & 0xFFFFFFFF',
    '    K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '         0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '         0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '         0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '         0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '         0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '         0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '         0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]',
    '    h = list(v)',
    '    for i in range(64):',
    '        s1 = (((h[4]>>6)|(h[4]<<26))&0xFFFFFFFF)^(((h[4]>>11)|(h[4]<<21))&0xFFFFFFFF)^(((h[4]>>25)|(h[4]<<7))&0xFFFFFFFF)',
    '        ch = ((h[4]&h[5])^((~h[4]&0xFFFFFFFF)&h[6]))&0xFFFFFFFF',
    '        temp1 = (h[7]+s1+ch+K[i]+W[i])&0xFFFFFFFF',
    '        s0 = (((h[0]>>2)|(h[0]<<30))&0xFFFFFFFF)^(((h[0]>>13)|(h[0]<<19))&0xFFFFFFFF)^(((h[0]>>22)|(h[0]<<10))&0xFFFFFFFF)',
    '        maj = ((h[0]&h[1])^(h[0]&h[2])^(h[1]&h[2]))&0xFFFFFFFF',
    '        temp2 = (s0+maj)&0xFFFFFFFF',
    '        h[7],h[6],h[5],h[4],h[3],h[2],h[1],h[0]=h[6],h[5],h[4],(h[3]+temp1)&0xFFFFFFFF,h[2],h[1],h[0],(temp1+temp2)&0xFFFFFFFF',
    '    return [(h[i]+v[i])&0xFFFFFFFF for i in range(8)]',
  ]);
  return [fn + '(' + v + ', ' + w + ')', Order.ATOMIC];
};

/**
 * FIPS 180-4 §6.2.2 步骤 1 与步骤 2–4 的独立实现（与 sha256_compress 一步到位并存）：
 * - sha256_schedule(block)：512-bit 分组 → W[0..63]
 * - sha256_compress_w(v, W)：给定已展开调度做初始化/64 轮/加回
 */
function registerSha256Schedule(): string {
  return pythonGenerator.provideFunction_('sha256_schedule', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(block):',
    '    if isinstance(block, (bytes, bytearray)): block = list(block)',
    '    if not isinstance(block, (list, tuple)) or len(block) != 64 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 255 or int(x) != x for x in block): raise ValueError("SHA-256 schedule input must be a 512-bit block of 64 bytes")',
    '    block = [int(x) for x in block]',
    '    W = [0] * 64',
    '    for j in range(16):',
    '        W[j] = ((block[4*j] << 24) | (block[4*j+1] << 16) | (block[4*j+2] << 8) | block[4*j+3]) & 0xFFFFFFFF',
    '    for j in range(16, 64):',
    '        s0 = (((W[j-15] >> 7) | (W[j-15] << 25)) ^ ((W[j-15] >> 18) | (W[j-15] << 14)) ^ (W[j-15] >> 3)) & 0xFFFFFFFF',
    '        s1 = (((W[j-2] >> 17) | (W[j-2] << 15)) ^ ((W[j-2] >> 19) | (W[j-2] << 13)) ^ (W[j-2] >> 10)) & 0xFFFFFFFF',
    '        W[j] = (W[j-16] + s0 + W[j-7] + s1) & 0xFFFFFFFF',
    '    return W',
  ]);
}

function registerSha256CompressWords(): string {
  return pythonGenerator.provideFunction_('sha256_compress_w', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(v, W):',
    '    if not isinstance(W, (list, tuple)) or len(W) != 64 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 0xFFFFFFFF or int(x) != x for x in W): raise ValueError("SHA-256 message schedule must contain 64 unsigned 32-bit words")',
    '    if not isinstance(v, (list, tuple)) or len(v) != 8 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 0xFFFFFFFF or int(x) != x for x in v): raise ValueError("SHA-256 state must contain 8 unsigned 32-bit integer words")',
    '    W = [int(x) & 0xFFFFFFFF for x in W]',
    '    v0 = [int(x) for x in v]',
    '    K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '         0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '         0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '         0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '         0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '         0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '         0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '         0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]',
    '    h = list(v0)',
    '    for i in range(64):',
    '        s1 = (((h[4]>>6)|(h[4]<<26))&0xFFFFFFFF)^(((h[4]>>11)|(h[4]<<21))&0xFFFFFFFF)^(((h[4]>>25)|(h[4]<<7))&0xFFFFFFFF)',
    '        ch = ((h[4]&h[5])^((~h[4]&0xFFFFFFFF)&h[6]))&0xFFFFFFFF',
    '        temp1 = (h[7]+s1+ch+K[i]+W[i])&0xFFFFFFFF',
    '        s0 = (((h[0]>>2)|(h[0]<<30))&0xFFFFFFFF)^(((h[0]>>13)|(h[0]<<19))&0xFFFFFFFF)^(((h[0]>>22)|(h[0]<<10))&0xFFFFFFFF)',
    '        maj = ((h[0]&h[1])^(h[0]&h[2])^(h[1]&h[2]))&0xFFFFFFFF',
    '        temp2 = (s0+maj)&0xFFFFFFFF',
    '        h[7],h[6],h[5],h[4],h[3],h[2],h[1],h[0]=h[6],h[5],h[4],(h[3]+temp1)&0xFFFFFFFF,h[2],h[1],h[0],(temp1+temp2)&0xFFFFFFFF',
    '    return [(h[i]+v0[i])&0xFFFFFFFF for i in range(8)]',
  ]);
}

pythonGenerator.forBlock['hash_sha256_schedule'] = function (
  block: Block,
): [string, number] {
  const input =
    pythonGenerator.valueToCode(block, 'BLOCK', Order.ATOMIC) || "b''";
  return [registerSha256Schedule() + '(' + input + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha256_compress_w'] = function (
  block: Block,
): [string, number] {
  const v = pythonGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = pythonGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';
  return [registerSha256CompressWords() + '(' + v + ', ' + w + ')', Order.ATOMIC];
};

// SHA-224 一键哈希：复用 sha256 pad/compress，SHA-224 初值 IV，输出截断 28 字节
pythonGenerator.forBlock['hash_sha224_hash'] = function (
  block: Block,
): [string, number] {
  const msg =
    pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || "b''";
  const padFn = registerSha256Pad();
  const compressFn = pythonGenerator.provideFunction_('sha256_compress', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(v, block):',
    '    # W 输入为填充后的 512-bit 块（与 sm3_compress/JS 语义对齐），消息调度在内部扩展',
    '    if isinstance(block, (bytes, bytearray)): block = list(block)',
    '    if not isinstance(block, (list, tuple)) or len(block) != 64 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 255 or int(x) != x for x in block): raise ValueError("SHA-256 block must contain 64 integer bytes from 0 to 255")',
    '    if not isinstance(v, (list, tuple)) or len(v) != 8 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 0xFFFFFFFF or int(x) != x for x in v): raise ValueError("SHA-256 state must contain 8 unsigned 32-bit integer words")',
    '    block = [int(x) for x in block]',
    '    v = [int(x) for x in v]',
    '    W = [0] * 64',
    '    for j in range(16):',
    '        W[j] = ((block[4*j] << 24) | (block[4*j+1] << 16) | (block[4*j+2] << 8) | block[4*j+3]) & 0xFFFFFFFF',
    '    for j in range(16, 64):',
    '        s0 = (((W[j-15] >> 7) | (W[j-15] << 25)) ^ ((W[j-15] >> 18) | (W[j-15] << 14)) ^ (W[j-15] >> 3)) & 0xFFFFFFFF',
    '        s1 = (((W[j-2] >> 17) | (W[j-2] << 15)) ^ ((W[j-2] >> 19) | (W[j-2] << 13)) ^ (W[j-2] >> 10)) & 0xFFFFFFFF',
    '        W[j] = (W[j-16] + s0 + W[j-7] + s1) & 0xFFFFFFFF',
    '    K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '         0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '         0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '         0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '         0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '         0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '         0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '         0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]',
    '    h = list(v)',
    '    for i in range(64):',
    '        s1 = (((h[4]>>6)|(h[4]<<26))&0xFFFFFFFF)^(((h[4]>>11)|(h[4]<<21))&0xFFFFFFFF)^(((h[4]>>25)|(h[4]<<7))&0xFFFFFFFF)',
    '        ch = ((h[4]&h[5])^((~h[4]&0xFFFFFFFF)&h[6]))&0xFFFFFFFF',
    '        temp1 = (h[7]+s1+ch+K[i]+W[i])&0xFFFFFFFF',
    '        s0 = (((h[0]>>2)|(h[0]<<30))&0xFFFFFFFF)^(((h[0]>>13)|(h[0]<<19))&0xFFFFFFFF)^(((h[0]>>22)|(h[0]<<10))&0xFFFFFFFF)',
    '        maj = ((h[0]&h[1])^(h[0]&h[2])^(h[1]&h[2]))&0xFFFFFFFF',
    '        temp2 = (s0+maj)&0xFFFFFFFF',
    '        h[7],h[6],h[5],h[4],h[3],h[2],h[1],h[0]=h[6],h[5],h[4],(h[3]+temp1)&0xFFFFFFFF,h[2],h[1],h[0],(temp1+temp2)&0xFFFFFFFF',
    '    return [(h[i]+v[i])&0xFFFFFFFF for i in range(8)]',
  ]);
  const sha224Fn = pythonGenerator.provideFunction_('sha224_hash', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg):',
    '    iv = [0xc1059ed8,0x367cd507,0x3070dd17,0xf70e5939,0xffc00b31,0x68581511,0x64f98fa7,0xbefa4fa4]',
    '    padded = ' + padFn + '(msg)',
    '    state = list(iv)',
    '    for off in range(0, len(padded), 64):',
    '        state = ' + compressFn + '(state, padded[off:off+64])',
    '    out = bytearray(28)',
    '    for i in range(7):',
    '        x = state[i] & 0xFFFFFFFF',
    '        out[i*4] = (x >> 24) & 0xFF; out[i*4+1] = (x >> 16) & 0xFF; out[i*4+2] = (x >> 8) & 0xFF; out[i*4+3] = x & 0xFF',
    '    return bytes(out)',
  ]);
  return [sha224Fn + '(' + msg + ')', Order.ATOMIC];
};
