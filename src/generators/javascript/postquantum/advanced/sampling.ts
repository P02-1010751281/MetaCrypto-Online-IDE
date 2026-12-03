/**
 * 后量子 NTT 域采样 JavaScript 代码生成器 — 后量子高级块
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerShakeXOF } from '../../hash/shake';
import { registerSampleCbdEta } from '../helpers';

/** Sample a polynomial from a seed using SHAKE128/NTT-domain rejection sampling. */
javascriptGenerator.forBlock['pq_sample_ntt'] = function (
  block: Block,
): [string, number] {
  const seed =
    javascriptGenerator.valueToCode(block, 'SEED', Order.ATOMIC) || '[]';
  const modulus = block.getFieldValue('MODULUS') || '3329';

  const shakeName = registerShakeXOF();

  const sampleNttFn = javascriptGenerator.provideFunction_('sampleNtt', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(seed, q) {',
    '  q = q || 3329;',
    '  if (typeof seed === "string") seed = new TextEncoder().encode(seed);',
    '  else if (Array.isArray(seed)) seed = Uint8Array.from(seed);',
    '  let buf = ' + shakeName + '(seed, 768, 168, true);',
    '  let coeffs = [];',
    '  if (q === 8380417) {',
    '    // ML-DSA (FIPS 204 Alg 30): 3 bytes → 23-bit value < q accepted',
    '    for (let pos = 0; pos + 3 <= buf.length && coeffs.length < 256; pos += 3) {',
    '      let z = buf[pos] | (buf[pos + 1] << 8) | ((buf[pos + 2] & 0x7F) << 16);',
    '      if (z < q) coeffs.push(z);',
    '    }',
    '    return coeffs;',
    '  }',
    '  for (let pos = 0; pos + 3 <= buf.length && coeffs.length < 256; pos += 3) {',
    '    let d1 = (buf[pos] | ((buf[pos + 1] & 0x0F) << 8)) & 0xFFF;',
    '    let d2 = ((buf[pos + 1] >> 4) | (buf[pos + 2] << 4)) & 0xFFF;',
    '    if (d1 < q) coeffs.push(d1);',
    '    if (d2 < q && coeffs.length < 256) coeffs.push(d2);',
    '  }',
    '  return coeffs;', // 无 NTT！SHAKE128 输出即 NTT 域
    '}',
  ]);

  return [`${sampleNttFn}(${seed}, ${modulus})`, Order.ATOMIC];
};

/** Sample from CBD distribution using PRF/SHAKE256. */
javascriptGenerator.forBlock['pq_sample_poly_cbd'] = function (
  block: Block,
): [string, number] {
  const seed =
    javascriptGenerator.valueToCode(block, 'SEED', Order.ATOMIC) || '[]';
  const eta = parseInt(block.getFieldValue('ETA') || '2');
  const modulus = block.getFieldValue('MODULUS') || '3329';

  const cbdFn = registerSampleCbdEta(eta);
  return [`${cbdFn}(${seed}, ${modulus})`, Order.ATOMIC];
};
