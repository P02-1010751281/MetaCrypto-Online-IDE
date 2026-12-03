/**
 * FORS-inspired teaching-variant JavaScript generator; not FIPS 205-compatible.
 *
 * Uses project-specific SHAKE concatenation, not the FIPS 205 PRF/F/T_k functions.
 * Fixed parameters are n=32, k=4, a=4; tests establish only internal consistency.
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerShakeXOF } from './shake';

/** Project teaching variant (closure returning sign, verify, and public-key helpers). */
function registerForsCore(): string {
  const shakeName = registerShakeXOF();
  return javascriptGenerator.provideFunction_('forsCore', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '() {',
    '  function toBytes(x) {',
    '    if (typeof x === "string") return new TextEncoder().encode(x);',
    '    if (Array.isArray(x)) {',
    '      for (let i = 0; i < x.length; i++) {',
    '        const b = x[i];',
    '        if (!Number.isInteger(b) || b < 0 || b > 255) throw new TypeError("FORS byte arrays must contain integers from 0 to 255");',
    '      }',
    '      return Uint8Array.from(x);',
    '    }',
    '    if (x instanceof Uint8Array) return x;',
    '    throw new TypeError("FORS inputs must be strings, byte arrays, or Uint8Array values");',
    '  }',
    '  function seedBytes(x) {',
    '    let seed = toBytes(x);',
    '    if (seed.length !== 32) throw new Error("FORS teaching seed must be 32 bytes");',
    '    return seed;',
    '  }',
    '  function h32(...parts) {',
    '    let len = 0; for (let p of parts) len += toBytes(p).length;',
    '    let data = new Uint8Array(len); let o = 0;',
    '    for (let p of parts) { let b = toBytes(p); data.set(b, o); o += b.length; }',
    '    return ' + shakeName + '(data, 32, 136, true);',
    '  }',
    '  function adrs(kp, typ, height, idx) {',
    '    let a = new Uint8Array(32);',
    '    a[16] = (typ >> 24) & 0xFF; a[17] = (typ >> 16) & 0xFF; a[18] = (typ >> 8) & 0xFF; a[19] = typ & 0xFF;',
    '    for (let i = 0; i < 4; i++) a[23 - i] = Math.floor(kp / Math.pow(256, i)) & 0xFF;',
    '    if (typ === 3) {',
    '      for (let i = 0; i < 4; i++) a[27 - i] = Math.floor(height / Math.pow(256, i)) & 0xFF;',
    '      for (let i = 0; i < 4; i++) a[31 - i] = Math.floor(idx / Math.pow(256, i)) & 0xFF;',
    '    } else if (typ === 6) {',
    '      for (let i = 0; i < 4; i++) a[31 - i] = Math.floor(idx / Math.pow(256, i)) & 0xFF;',
    '    }',
    '    return a;',
    '  }',
    '  function forsSk(skSeed, treeI, leafJ) { return h32(skSeed, adrs(treeI, 6, 0, leafJ)); }',
    '  function forsTree(skSeed, treeI, idx) {',
    '    let level = []; for (let j = 0; j < 16; j++) level.push(forsSk(skSeed, treeI, j));',
    '    let auth = []; let h = 1;',
    '    while (level.length > 1) {',
    '      auth.push(level[(idx >> (h - 1)) ^ 1]);',
    '      let nxt = [];',
    '      for (let j = 0; j < level.length; j += 2) nxt.push(h32(adrs(treeI, 3, h, j / 2 | 0), level[j], level[j + 1]));',
    '      level = nxt; h++;',
    '    }',
    '    return [level[0], auth];',
    '  }',
    '  function forsSign(skSeed, m) {',
    '    skSeed = seedBytes(skSeed);',
    '    m = toBytes(m);',
    '    if (m.length !== 2) throw new Error("FORS M must be 2 bytes (k*a = 16 bits)");',
    '    let mv = (m[0] << 8) | m[1];',
    '    let idxs = []; for (let i = 0; i < 4; i++) idxs.push((mv >> (12 - 4 * i)) & 0xF);',
    '    let sig = new Uint8Array(0);',
    '    for (let i = 0; i < 4; i++) {',
    '      let r = forsTree(skSeed, i, idxs[i]);',
    '      let parts = [forsSk(skSeed, i, idxs[i])].concat(r[1]);',
    '      let total = 0; for (let p of parts) total += p.length;',
    '      let cur = new Uint8Array(total); let o = 0;',
    '      for (let p of parts) { cur.set(p, o); o += p.length; }',
    '      let ns = new Uint8Array(sig.length + cur.length); ns.set(sig); ns.set(cur, sig.length); sig = ns;',
    '    }',
    '    return sig;',
    '  }',
    '  function forsPk(skSeed) {',
    '    skSeed = seedBytes(skSeed);',
    '    let roots = []; for (let i = 0; i < 4; i++) roots.push(forsTree(skSeed, i, 0)[0]);',
    '    let total = 0; for (let r of roots) total += r.length;',
    '    let data = new Uint8Array(total); let o = 0;',
    '    for (let r of roots) { data.set(r, o); o += r.length; }',
    '    return h32(adrs(0, 4, 0, 0), data);',
    '  }',
    '  function forsVerify(pk, m, sig) {',
    '    pk = toBytes(pk); m = toBytes(m); sig = toBytes(sig);',
    '    if (pk.length !== 32) throw new Error("FORS teaching public key must be 32 bytes");',
    '    if (m.length !== 2) throw new Error("FORS M must be 2 bytes (k*a = 16 bits)");',
    '    if (sig.length !== 640) throw new Error("FORS teaching signature must be 640 bytes");',
    '    let mv = (m[0] << 8) | m[1];',
    '    let idxs = []; for (let i = 0; i < 4; i++) idxs.push((mv >> (12 - 4 * i)) & 0xF);',
    '    let roots = []; let off = 0;',
    '    for (let i = 0; i < 4; i++) {',
    '      let idx = idxs[i];',
    '      let node = sig.slice(off, off + 32); off += 32;',
    '      for (let h = 0; h < 4; h++) {',
    '        let sibling = sig.slice(off, off + 32); off += 32;',
    '        let jj = (idx >> (h + 1)) | 0;',
    '        if (((idx >> h) & 1) === 1) node = h32(adrs(i, 3, h + 1, jj), sibling, node);',
    '        else node = h32(adrs(i, 3, h + 1, jj), node, sibling);',
    '      }',
    '      roots.push(node);',
    '    }',
    '    let total = 0; for (let r of roots) total += r.length;',
    '    let data = new Uint8Array(total); let o = 0;',
    '    for (let r of roots) { data.set(r, o); o += r.length; }',
    '    let pk2 = h32(adrs(0, 4, 0, 0), data);',
    '    let ref = toBytes(pk);',
    '    if (pk2.length !== ref.length) return false;',
    '    for (let i = 0; i < pk2.length; i++) if (pk2[i] !== ref[i]) return false;',
    '    return true;',
    '  }',
    '  return { forsSign: forsSign, forsVerify: forsVerify, forsPk: forsPk };',
    '}',
  ]);
}

javascriptGenerator.forBlock['fors_sign'] = function (block: Block): [string, number] {
  const skSeed = javascriptGenerator.valueToCode(block, 'SK_SEED', Order.ATOMIC) || '[]';
  const m = javascriptGenerator.valueToCode(block, 'MESSAGE', Order.ATOMIC) || '[]';
  const fn = registerForsCore();
  return [fn + '().forsSign(' + skSeed + ', ' + m + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['fors_verify'] = function (block: Block): [string, number] {
  const pk = javascriptGenerator.valueToCode(block, 'PUBLIC_KEY', Order.ATOMIC) || '[]';
  const m = javascriptGenerator.valueToCode(block, 'MESSAGE', Order.ATOMIC) || '[]';
  const sig = javascriptGenerator.valueToCode(block, 'SIGNATURE', Order.ATOMIC) || '[]';
  const fn = registerForsCore();
  return [fn + '().forsVerify(' + pk + ', ' + m + ', ' + sig + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['fors_pk_from_sk'] = function (block: Block): [string, number] {
  const skSeed = javascriptGenerator.valueToCode(block, 'SK_SEED', Order.ATOMIC) || '[]';
  const fn = registerForsCore();
  return [fn + '().forsPk(' + skSeed + ')', Order.ATOMIC];
};
