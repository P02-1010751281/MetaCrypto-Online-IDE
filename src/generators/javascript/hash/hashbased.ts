/**
 * 哈希基后量子结构件 JavaScript 代码生成器
 *
 * 项目教学哈希辅助函数以 SHAKE-256 输出 32 字节；不是 FIPS 205 的带地址/种子 H/F/PRF 封装。
 * 复用 hash/shake.ts 的 shakeXOF（provideFunction_ 幂等去重）。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerShakeXOF } from './shake';

/** 一次注册全部哈希基结构件函数 */
function registerHashBased(): string {
  const shakeName = registerShakeXOF();
  return javascriptGenerator.provideFunction_('hashBased', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '() {',
    '  function toBytes(x) { if (typeof x === "string") return new TextEncoder().encode(x); if (Array.isArray(x)) return Uint8Array.from(x); return x; }',
    '  function h32(...parts) {',
    '    let len = 0; for (let p of parts) len += toBytes(p).length;',
    '    let data = new Uint8Array(len); let o = 0;',
    '    for (let p of parts) { let b = toBytes(p); data.set(b, o); o += b.length; }',
    '    return ' + shakeName + '(data, 32, 136, true);',
    '  }',
    '  function hashChain(inp, iters) { let x = toBytes(inp); for (let i = 0; i < iters; i++) x = h32(x); return x; }',
    '  function merkleLeaf(msg, adrs) { return h32(adrs, msg); }',
    '  function merkleNode(l, r, adrs) { return h32(adrs, l, r); }',
    '  function merkleRoot(leaves, leafLen, adrs) {',
    '    let b = toBytes(leaves);',
    '    let n = b.length / leafLen;',
    '    let level = [];',
    '    for (let i = 0; i < n; i++) level.push(b.slice(i * leafLen, (i + 1) * leafLen));',
    '    while (level.length > 1) {',
    '      let next = [];',
    '      for (let i = 0; i < level.length; i += 2) next.push(h32(adrs, level[i], level[i + 1]));',
    '      level = next;',
    '    }',
    '    return level[0];',
    '  }',
    '  function merkleAuthPath(leaves, leafLen, adrs, idx) {',
    '    let b = toBytes(leaves);',
    '    let n = b.length / leafLen;',
    '    let level = [];',
    '    for (let i = 0; i < n; i++) level.push(b.slice(i * leafLen, (i + 1) * leafLen));',
    '    let auth = [];',
    '    let h = 0;',
    '    while (level.length > 1) {',
    '      auth.push(level[(idx >> h) ^ 1]);',
    '      let next = [];',
    '      for (let i = 0; i < level.length; i += 2) next.push(h32(adrs, level[i], level[i + 1]));',
    '      level = next;',
    '      h++;',
    '    }',
    '    let total = 0; for (let p of auth) total += p.length;',
    '    let out = new Uint8Array(total); let o = 0;',
    '    for (let p of auth) { out.set(p, o); o += p.length; }',
    '    return out;',
    '  }',
    '  function forsLeafIndex(m, i) {',
    '    m = toBytes(m);',
    '    let mv = (m[0] << 8) | m[1];',
    '    return (mv >> (12 - 4 * i)) & 0xF;',
    '  }',
    '  function slhAddr(layer, tree, leaf, type) {',
    '    let a = new Uint8Array(32);',
    '    function write(offset, width, value) {',
    '      if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("ADRS fields must be non-negative safe integers");',
    '      let n = BigInt(value); if (n >= (1n << BigInt(width * 8))) throw new RangeError("ADRS field out of range");',
    '      for (let i = width - 1; i >= 0; i--) { a[offset + i] = Number(n & 0xFFn); n >>= 8n; }',
    '    }',
    '    write(0, 4, layer); write(4, 12, tree); write(16, 4, type); write(20, 4, leaf);',
    '    return a;',
    '  }',
    '  function forsRoot(roots, adrs) { return h32(adrs, roots); }',
    '  return { hashChain: hashChain, merkleLeaf: merkleLeaf, merkleNode: merkleNode, merkleRoot: merkleRoot, merkleAuthPath: merkleAuthPath, forsLeafIndex: forsLeafIndex, slhAddr: slhAddr, forsRoot: forsRoot };',
    '}',
  ]);
}

javascriptGenerator.forBlock['hash_chain'] = function (block: Block): [string, number] {
  const inp = javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || '[]';
  const iters = javascriptGenerator.valueToCode(block, 'ITERATIONS', Order.ATOMIC) || '0';
  const fn = registerHashBased();
  return [fn + '().hashChain(' + inp + ', ' + iters + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['merkle_leaf'] = function (block: Block): [string, number] {
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const adrs = javascriptGenerator.valueToCode(block, 'ADRS', Order.ATOMIC) || '[]';
  const fn = registerHashBased();
  return [fn + '().merkleLeaf(' + msg + ', ' + adrs + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['merkle_node'] = function (block: Block): [string, number] {
  const l = javascriptGenerator.valueToCode(block, 'LEFT', Order.ATOMIC) || '[]';
  const r = javascriptGenerator.valueToCode(block, 'RIGHT', Order.ATOMIC) || '[]';
  const adrs = javascriptGenerator.valueToCode(block, 'ADRS', Order.ATOMIC) || '[]';
  const fn = registerHashBased();
  return [fn + '().merkleNode(' + l + ', ' + r + ', ' + adrs + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['merkle_root'] = function (block: Block): [string, number] {
  const leaves = javascriptGenerator.valueToCode(block, 'LEAVES', Order.ATOMIC) || '[]';
  const leafLen = javascriptGenerator.valueToCode(block, 'LEAF_LEN', Order.ATOMIC) || '32';
  const adrs = javascriptGenerator.valueToCode(block, 'ADRS', Order.ATOMIC) || '[]';
  const fn = registerHashBased();
  return [fn + '().merkleRoot(' + leaves + ', ' + leafLen + ', ' + adrs + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['slh_addr'] = function (block: Block): [string, number] {
  const layer = javascriptGenerator.valueToCode(block, 'LAYER', Order.ATOMIC) || '0';
  const tree = javascriptGenerator.valueToCode(block, 'TREE', Order.ATOMIC) || '0';
  const leaf = javascriptGenerator.valueToCode(block, 'LEAF', Order.ATOMIC) || '0';
  const type = block.getFieldValue('TYPE') || '0';
  const fn = registerHashBased();
  return [fn + '().slhAddr(' + layer + ', ' + tree + ', ' + leaf + ', ' + type + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['fors_root'] = function (block: Block): [string, number] {
  const roots = javascriptGenerator.valueToCode(block, 'ROOTS', Order.ATOMIC) || '[]';
  const adrs = javascriptGenerator.valueToCode(block, 'ADRS', Order.ATOMIC) || '[]';
  const fn = registerHashBased();
  return [fn + '().forsRoot(' + roots + ', ' + adrs + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['merkle_auth_path'] = function (block: Block): [string, number] {
  const leaves = javascriptGenerator.valueToCode(block, 'LEAVES', Order.ATOMIC) || '[]';
  const leafLen = javascriptGenerator.valueToCode(block, 'LEAF_LEN', Order.ATOMIC) || '32';
  const adrs = javascriptGenerator.valueToCode(block, 'ADRS', Order.ATOMIC) || '[]';
  const idx = javascriptGenerator.valueToCode(block, 'INDEX', Order.ATOMIC) || '0';
  const fn = registerHashBased();
  return [fn + '().merkleAuthPath(' + leaves + ', ' + leafLen + ', ' + adrs + ', ' + idx + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['fors_leaf_index'] = function (block: Block): [string, number] {
  const m = javascriptGenerator.valueToCode(block, 'M', Order.ATOMIC) || '[]';
  const i = javascriptGenerator.valueToCode(block, 'I', Order.ATOMIC) || '0';
  const fn = registerHashBased();
  return [fn + '().forsLeafIndex(' + m + ', ' + i + ')', Order.ATOMIC];
};
