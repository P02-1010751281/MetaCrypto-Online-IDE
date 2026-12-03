import { pythonGenerator } from 'blockly/python';
import { registerAesSbox } from '../aes/sbox-table';

/** 注册完整 AES-128 块加密函数。 */
export function registerAesEncryptBlock(): string {
  return pythonGenerator.provideFunction_('aes_encrypt_block', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, key):',
    '    SBOX = ' + registerAesSbox() + '()',
    '    def xtime(x):',
    '        return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF',
    '    RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36]',
    '    w = list(key) + [0] * (176 - len(key))',
    '    for i in range(16, 176, 4):',
    '        t = w[i-4:i]',
    '        if i % 16 == 0:',
    '            t = t[1:] + t[:1]',
    '            t = [SBOX[b] for b in t]',
    '            t[0] ^= RCON[(i // 16) - 1]',
    '        for j in range(4):',
    '            w[i+j] = w[i-16+j] ^ t[j]',
    '    def add_round_key(s, round):',
    '        return [s[k] ^ w[round*16 + k] for k in range(16)]',
    '    s = list(state)',
    '    s = add_round_key(s, 0)',
    '    for round in range(1, 10):',
    '        s = [SBOX[b] for b in s]',
    '        t = list(s)',
    '        s[1], s[5], s[9], s[13] = t[5], t[9], t[13], t[1]',
    '        s[2], s[6], s[10], s[14] = t[10], t[14], t[2], t[6]',
    '        s[3], s[7], s[11], s[15] = t[15], t[3], t[7], t[11]',
    '        def mix(c):',
    '            t2 = list(c)',
    '            c[0] = xtime(t2[0]^t2[1]) ^ t2[1] ^ t2[2] ^ t2[3]',
    '            c[1] = xtime(t2[1]^t2[2]) ^ t2[2] ^ t2[3] ^ t2[0]',
    '            c[2] = xtime(t2[2]^t2[3]) ^ t2[3] ^ t2[0] ^ t2[1]',
    '            c[3] = xtime(t2[3]^t2[0]) ^ t2[0] ^ t2[1] ^ t2[2]',
    '        for c in range(4):',
    '            col = [s[4*c], s[4*c+1], s[4*c+2], s[4*c+3]]',
    '            mix(col)',
    '            s[4*c], s[4*c+1], s[4*c+2], s[4*c+3] = col',
    '        s = add_round_key(s, round)',
    '    s = [SBOX[b] for b in s]',
    '    t = list(s)',
    '    s[1], s[5], s[9], s[13] = t[5], t[9], t[13], t[1]',
    '    s[2], s[6], s[10], s[14] = t[10], t[14], t[2], t[6]',
    '    s[3], s[7], s[11], s[15] = t[15], t[3], t[7], t[11]',
    '    s = add_round_key(s, 10)',
    '    return s',
  ]);
}

export function registerAesEcb(): string {
  registerAesEncryptBlock();
  return pythonGenerator.provideFunction_('aes_ecb_encrypt', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key):',
    '    if len(key) != 16: raise ValueError("AES-128 key must be 16 bytes")',
    '    padded = list(data)',
    '    while len(padded) % 16: padded.append(0)',
    '    out = []',
    '    for i in range(0, len(padded), 16):',
    '        out += aes_encrypt_block(padded[i:i+16], key)',
    '    return out',
  ]);
}

export function registerAesCbc(): string {
  registerAesEncryptBlock();
  return pythonGenerator.provideFunction_('aes_cbc_encrypt', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key, iv):',
    '    if len(key) != 16: raise ValueError("AES-128 key must be 16 bytes")',
    '    if len(iv) != 16: raise ValueError("AES-CBC IV must be 16 bytes")',
    '    padded = list(data)',
    '    while len(padded) % 16: padded.append(0)',
    '    out = []',
    '    prev = list(iv)',
    '    for i in range(0, len(padded), 16):',
    '        blk = padded[i:i+16]',
    '        xored = [b ^ prev[j] for j, b in enumerate(blk)]',
    '        prev = aes_encrypt_block(xored, key)',
    '        out += prev',
    '    return out',
  ]);
}

export function registerAesCtr(): string {
  registerAesEncryptBlock();
  return pythonGenerator.provideFunction_('aes_ctr_encrypt', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key, nonce):',
    '    if len(key) != 16: raise ValueError("AES-128 key must be 16 bytes")',
    '    if len(nonce) != 16: raise ValueError("AES-CTR nonce must be 16 bytes")',
    '    out = []',
    '    counter = list(nonce)',
    '    for i in range(0, len(data), 16):',
    '        ks = aes_encrypt_block(counter, key)',
    '        blk = data[i:i+16]',
    '        out += [blk[j] ^ ks[j] for j in range(len(blk))]',
    '        for j in range(15, -1, -1):',
    '            counter[j] = (counter[j] + 1) & 0xFF',
    '            if counter[j] != 0: break',
    '    return out',
  ]);
}

/** 注册完整 AES-128 块解密函数（逆 S-box + 逆轮变换 + 逆列混合）。 */
export function registerAesDecryptBlock(): string {
  return pythonGenerator.provideFunction_('aes_decrypt_block', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, key):',
    '    SBOX = ' + registerAesSbox() + '()',
    '    INVSBOX = [',
    '        0x52,0x09,0x6a,0xd5,0x30,0x36,0xa5,0x38,0xbf,0x40,0xa3,0x9e,0x81,0xf3,0xd7,0xfb,',
    '        0x7c,0xe3,0x39,0x82,0x9b,0x2f,0xff,0x87,0x34,0x8e,0x43,0x44,0xc4,0xde,0xe9,0xcb,',
    '        0x54,0x7b,0x94,0x32,0xa6,0xc2,0x23,0x3d,0xee,0x4c,0x95,0x0b,0x42,0xfa,0xc3,0x4e,',
    '        0x08,0x2e,0xa1,0x66,0x28,0xd9,0x24,0xb2,0x76,0x5b,0xa2,0x49,0x6d,0x8b,0xd1,0x25,',
    '        0x72,0xf8,0xf6,0x64,0x86,0x68,0x98,0x16,0xd4,0xa4,0x5c,0xcc,0x5d,0x65,0xb6,0x92,',
    '        0x6c,0x70,0x48,0x50,0xfd,0xed,0xb9,0xda,0x5e,0x15,0x46,0x57,0xa7,0x8d,0x9d,0x84,',
    '        0x90,0xd8,0xab,0x00,0x8c,0xbc,0xd3,0x0a,0xf7,0xe4,0x58,0x05,0xb8,0xb3,0x45,0x06,',
    '        0xd0,0x2c,0x1e,0x8f,0xca,0x3f,0x0f,0x02,0xc1,0xaf,0xbd,0x03,0x01,0x13,0x8a,0x6b,',
    '        0x3a,0x91,0x11,0x41,0x4f,0x67,0xdc,0xea,0x97,0xf2,0xcf,0xce,0xf0,0xb4,0xe6,0x73,',
    '        0x96,0xac,0x74,0x22,0xe7,0xad,0x35,0x85,0xe2,0xf9,0x37,0xe8,0x1c,0x75,0xdf,0x6e,',
    '        0x47,0xf1,0x1a,0x71,0x1d,0x29,0xc5,0x89,0x6f,0xb7,0x62,0x0e,0xaa,0x18,0xbe,0x1b,',
    '        0xfc,0x56,0x3e,0x4b,0xc6,0xd2,0x79,0x20,0x9a,0xdb,0xc0,0xfe,0x78,0xcd,0x5a,0xf4,',
    '        0x1f,0xdd,0xa8,0x33,0x88,0x07,0xc7,0x31,0xb1,0x12,0x10,0x59,0x27,0x80,0xec,0x5f,',
    '        0x60,0x51,0x7f,0xa9,0x19,0xb5,0x4a,0x0d,0x2d,0xe5,0x7a,0x9f,0x93,0xc9,0x9c,0xef,',
    '        0xa0,0xe0,0x3b,0x4d,0xae,0x2a,0xf5,0xb0,0xc8,0xeb,0xbb,0x3c,0x83,0x53,0x99,0x61,',
    '        0x17,0x2b,0x04,0x7e,0xba,0x77,0xd6,0x26,0xe1,0x69,0x14,0x63,0x55,0x21,0x0c,0x7d',
    '    ]',
    '    def xtime(x):',
    '        return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF',
    '    def mul(a, b):',
    '        r = 0',
    '        while b > 0:',
    '            if b & 1:',
    '                r ^= a',
    '            a = xtime(a)',
    '            b >>= 1',
    '        return r',
    '    RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36]',
    '    w = list(key) + [0] * (176 - len(key))',
    '    for i in range(16, 176, 4):',
    '        t = w[i-4:i]',
    '        if i % 16 == 0:',
    '            t = t[1:] + t[:1]',
    '            t = [SBOX[b] for b in t]',
    '            t[0] ^= RCON[(i // 16) - 1]',
    '        for j in range(4):',
    '            w[i+j] = w[i-16+j] ^ t[j]',
    '    def add_round_key(s, round):',
    '        return [s[k] ^ w[round*16 + k] for k in range(16)]',
    '    def inv_mix_column(c):',
    '        a0, a1, a2, a3 = c[0], c[1], c[2], c[3]',
    '        c[0] = mul(a0,14) ^ mul(a1,11) ^ mul(a2,13) ^ mul(a3,9)',
    '        c[1] = mul(a0,9) ^ mul(a1,14) ^ mul(a2,11) ^ mul(a3,13)',
    '        c[2] = mul(a0,13) ^ mul(a1,9) ^ mul(a2,14) ^ mul(a3,11)',
    '        c[3] = mul(a0,11) ^ mul(a1,13) ^ mul(a2,9) ^ mul(a3,14)',
    '    def inv_shift_rows(s):',
    '        t = list(s)',
    '        s[1], s[5], s[9], s[13] = t[13], t[1], t[5], t[9]',
    '        s[2], s[6], s[10], s[14] = t[10], t[14], t[2], t[6]',
    '        s[3], s[7], s[11], s[15] = t[7], t[11], t[15], t[3]',
    '    s = list(state)',
    '    s = add_round_key(s, 10)',
    '    for round in range(9, 0, -1):',
    '        inv_shift_rows(s)',
    '        s = [INVSBOX[b] for b in s]',
    '        s = add_round_key(s, round)',
    '        for c in range(4):',
    '            col = [s[4*c], s[4*c+1], s[4*c+2], s[4*c+3]]',
    '            inv_mix_column(col)',
    '            s[4*c], s[4*c+1], s[4*c+2], s[4*c+3] = col',
    '    inv_shift_rows(s)',
    '    s = [INVSBOX[b] for b in s]',
    '    s = add_round_key(s, 0)',
    '    return s',
  ]);
}

/** 注册 AES-ECB 块解密函数。 */
export function registerAesEcbDecrypt(): string {
  registerAesDecryptBlock();
  return pythonGenerator.provideFunction_('aes_ecb_decrypt', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, key):',
    '    if len(key) != 16: raise ValueError("AES-128 key must be 16 bytes")',
    '    if len(data) % 16 != 0: raise ValueError("AES-ECB ciphertext length must be a multiple of 16 bytes")',
    '    out = []',
    '    for i in range(0, len(data), 16):',
    '        out += aes_decrypt_block(data[i:i+16], key)',
    '    return out',
  ]);
}
