/**
 * 数学原语 + HMAC + 编码工具 — Python 生成器
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerHmacInputBytes, registerSm3Hmac } from './hash/sm3';

// ═══ M3 数学 ═══════════════════════════════════════════

pythonGenerator.forBlock['nt_mod'] = function(b: Block): [string, number] {
  const a = pythonGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const n = pythonGenerator.valueToCode(b,'B',Order.ATOMIC)||'1';
  const mod = pythonGenerator.provideFunction_('positive_mod', [
    'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(a, modulus):',
    '    import math',
    '    limit = 2**53 - 1',
    '    def is_safe_integer(value):',
    '        if isinstance(value, bool): return False',
    '        if isinstance(value, int): return abs(value) <= limit',
    '        return isinstance(value, float) and math.isfinite(value) and value.is_integer() and abs(value) <= limit',
    '    if not is_safe_integer(a) or not is_safe_integer(modulus):',
    '        raise ValueError("modular arithmetic requires safe integers")',
    '    if modulus <= 0:',
    '        raise ValueError("modulus must be positive")',
    '    return int(a) % int(modulus)',
  ]);
  return [mod+'('+a+', '+n+')', Order.ATOMIC];
};
pythonGenerator.forBlock['nt_mod_pow'] = function(b: Block): [string, number] {
  const a = pythonGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const e = pythonGenerator.valueToCode(b,'B',Order.ATOMIC)||'0';
  const m = b.getFieldValue('MODULUS')||'1';
  const modPow = pythonGenerator.provideFunction_('pow_mod', [
    'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(base, exponent, modulus):',
    '    limit = 2**53 - 1',
    '    import math',
    '    def is_safe_integer(value):',
    '        if isinstance(value, bool) or not isinstance(value, (int, float)):',
    '            return False',
    '        if isinstance(value, int):',
    '            return abs(value) <= limit',
    '        return math.isfinite(value) and value.is_integer() and abs(value) <= limit',
    '    if not all(is_safe_integer(value) for value in (base, exponent, modulus)):',
    '        raise ValueError("modular exponentiation requires safe integers")',
    '    if exponent < 0 or modulus <= 0:',
    '        raise ValueError("expected a non-negative exponent and positive modulus")',
    '    return pow(int(base), int(exponent), int(modulus))',
  ]);
  return [modPow+'('+a+', '+e+', '+m+')', Order.ATOMIC];
};
pythonGenerator.forBlock['nt_div_rem'] = function(b: Block): [string, number] {
  const a = pythonGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const d = pythonGenerator.valueToCode(b,'B',Order.ATOMIC)||'1';
  const divmod = pythonGenerator.provideFunction_('safe_divmod', [
    'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(a, d):',
    '    import math',
    '    limit = 2**53 - 1',
    '    def is_safe_integer(value):',
    '        if isinstance(value, bool): return False',
    '        if isinstance(value, int): return abs(value) <= limit',
    '        return isinstance(value, float) and math.isfinite(value) and value.is_integer() and abs(value) <= limit',
    '    if not is_safe_integer(a) or not is_safe_integer(d): raise ValueError("dividend and divisor must be safe integers")',
    '    return list(divmod(int(a), int(d)))',
  ]);
  return [divmod+'('+a+', '+d+')', Order.ATOMIC];
};

const _bnToInt = () => pythonGenerator.provideFunction_('bn_to_int', [
  'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(limbs):',
  '    if not isinstance(limbs, list): raise TypeError("big-number limbs must be a list")',
  '    value = 0',
  '    for limb in reversed(limbs):',
  '        if isinstance(limb, bool) or not isinstance(limb, (int, float)) or not 0 <= limb <= 0xFFFFFFFF or int(limb) != limb: raise ValueError("limbs must be unsigned 32-bit integers")',
  '        value = (value << 32) | int(limb)',
  '    return value',
]);
const _bnFromInt = () => pythonGenerator.provideFunction_('bn_from_int', [
  'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(value):',
  '    limbs = []',
  '    while value > 0:',
  '        limbs.append(value & 0xFFFFFFFF)',
  '        value >>= 32',
  '    return limbs or [0]',
]);
const _bnPy = (op: string) => (b: Block): [string, number] => {
  const a = pythonGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const v = pythonGenerator.valueToCode(b,'B',Order.ATOMIC)||'0';
  const left = _bnToInt()+'('+a+')';
  const right = _bnToInt()+'('+v+')';
  if (op === '-') {
    const subtract = pythonGenerator.provideFunction_('bn_subtract', [
      'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(left, right):',
      '    if left < right:',
      '        raise ValueError("unsigned big-number underflow")',
      '    return '+_bnFromInt()+'(left - right)',
    ]);
    return [subtract+'('+left+', '+right+')', Order.ATOMIC];
  }
  return [_bnFromInt()+'(('+left+' '+op+' '+right+'))', Order.ATOMIC];
};
pythonGenerator.forBlock['bn_add'] = _bnPy('+');
pythonGenerator.forBlock['bn_sub'] = _bnPy('-');
pythonGenerator.forBlock['bn_mul'] = _bnPy('*');
pythonGenerator.forBlock['bn_div'] = _bnPy('//');

pythonGenerator.forBlock['hash_hmac'] = function(b: Block): [string, number] {
  const key = pythonGenerator.valueToCode(b,'KEY',Order.ATOMIC)||'b""';
  const msg = pythonGenerator.valueToCode(b,'MSG',Order.ATOMIC)||'b""';
  const hash = b.getFieldValue('HASH')||'SHA-256';
  const inputBytes = registerHmacInputBytes();
  if (hash === 'SM3') {
    const fn = registerSm3Hmac();
    return [fn+'('+key+','+msg+')', Order.ATOMIC];
  }
  const h = '\'sha256\'';
  const fn = pythonGenerator.provideFunction_('hmac_sha256', [
    'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(key,msg):',
    '    import hmac,hashlib',
    '    key = ' + inputBytes + '(key)',
    '    msg = ' + inputBytes + '(msg)',
    '    return hmac.new(key,msg,'+h+').digest()',
  ]);
  return [fn+'('+key+','+msg+')', Order.ATOMIC];
};

// ═══ 编码工具 ═════════════════════════════════════════

pythonGenerator.forBlock['base64_encode'] = function(b: Block): [string, number] {
  return ['__import__("base64").b64encode('+(pythonGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'b""')+').decode()', Order.ATOMIC];
};
pythonGenerator.forBlock['base64_decode'] = function(b: Block): [string, number] {
  return ['__import__("base64").b64decode('+(pythonGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'""')+', validate=True)', Order.ATOMIC];
};
pythonGenerator.forBlock['hex_to_bytes'] = function(b: Block): [string, number] {
  const input = pythonGenerator.valueToCode(b, 'INPUT', Order.ATOMIC) || '""';
  const fn = pythonGenerator.provideFunction_('hex_to_bytes', [
    'def '+pythonGenerator.FUNCTION_NAME_PLACEHOLDER_+'(value):',
    '    if not isinstance(value, str) or len(value) % 2 or any(char not in "0123456789abcdefABCDEF" for char in value):',
    '        raise ValueError("expected an even-length hexadecimal string")',
    '    return bytes.fromhex(value)',
  ]);
  return [fn+'('+input+')', Order.ATOMIC];
};
pythonGenerator.forBlock['bytes_to_hex'] = function(b: Block): [string, number] {
  return ['('+(pythonGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'b""')+').hex()', Order.ATOMIC];
};
pythonGenerator.forBlock['endian_swap'] = function(b: Block): [string, number] {
  return ['list(reversed('+(pythonGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'[]')+'))', Order.ATOMIC];
};
