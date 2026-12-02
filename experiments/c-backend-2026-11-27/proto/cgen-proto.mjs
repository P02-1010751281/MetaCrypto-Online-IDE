/**
 * C 后端切片 0 的原型生成器。
 *
 * 这不是产品代码，只回答一个问题：**从真实 Blockly 工作区出发，能不能机械地生成出
 * 前面那份手写验证过的 C 代码**。如果不能，说明值模型还缺东西。
 *
 * 与 JS/Python 生成器最大的结构差异（本原型要证明的那件事）：
 *
 *   JS/Python 里 `data_value` 的产物是「文本字面量」，`[0x61,0x62,0x63]` 原样吐出去，
 *   接收方自己决定怎么解释。C 没有这种自由：`[0x61,0x62,0x63]` 必须落成
 *   `cc_bytes{ptr,len}` 还是 `cc_words{ptr,len}`，取决于**接收槽位**是什么。
 *
 *   所以 C 生成器必须做**双向类型期望传播**：调用块先声明它要什么形状，值块再按期望
 *   生成。JS/Python 生成器没有这个步骤。这是第三种目标语言的本质增量，不是移植工作量。
 *
 * 运行：node cgen-proto.mjs <workspace.json>
 */

import { readFileSync } from 'node:fs';

/** 期望形状：原型阶段只区分本切片用到的两种容器。 */
const SHAPE = { BYTES: 'Bytes', WORDS: 'Words' };

/** 把 data_value 里的文本解析成数字数组。C 侧不接受任意表达式。 */
function parseNumberList(raw) {
  const text = String(raw ?? '').trim();
  if (!text.startsWith('[') || !text.endsWith(']')) {
    throw new Error(`data_value 在 C 后端只接受数字数组字面量，收到: ${text}`);
  }
  const body = text.slice(1, -1).trim();
  if (body === '') return [];
  return body.split(',').map((part) => {
    const t = part.trim();
    const value = Number(t);
    if (!Number.isInteger(value)) throw new Error(`非整数元素 ${JSON.stringify(t)}`);
    if (value < 0) throw new Error(`负数元素 ${value}`);
    return value;
  });
}

/** 按期望形状把数组渲染成 C 字面量。 */
function renderArray(values, shape) {
  if (values.length === 0) return { literal: 'NULL', length: 0 };
  const suffix = shape === SHAPE.BYTES ? 'u' : 'u';
  const literal = `(const ${shape === SHAPE.BYTES ? 'uint8_t' : 'uint32_t'}[]){${values
    .map((v) => `0x${v.toString(16)}${suffix}`)
    .join(',')}}`;
  return { literal, length: values.length };
}

/**
 * 生成器主体。
 *
 * `valueToCode(block, inputName, expectedShape)` 的第三个参数就是这个后端相对 JS/Python
 * 多出来的东西：期望形状随调用边向下传。
 */
class CGenerator {
  constructor(workspace) {
    this.workspace = workspace;
    this.definitions = new Map();
    this.helpers = [];
    this.tempCounter = 0;
  }

  /** 按 id 建块索引：demo 里同一个 id 既是顶层块又是嵌套引用，必须去重。 */
  indexBlocks() {
    const byId = new Map();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (typeof node.type === 'string') {
        if (node.id && !byId.has(node.id)) byId.set(node.id, node);
        else if (node.id) return; // 同一 id 的重复描述，跳过整棵子树
      }
      if (node.inputs) for (const v of Object.values(node.inputs)) walk(v.block);
      if (node.next) walk(node.next.block);
    };
    for (const top of this.workspace.blocks?.blocks ?? []) walk(top);
    return byId;
  }

  /** 值块 → C 表达式。expectedShape 决定容器解释。 */
  valueToCode(block, inputName, expectedShape) {
    const input = block?.inputs?.[inputName];
    if (!input?.block) return null;
    return this.blockToExpression(input.block, expectedShape);
  }

  blockToExpression(block, expectedShape) {
    switch (block.type) {
      case 'data_value': {
        const values = parseNumberList(block.fields?.NUM);
        const { literal, length } = renderArray(values, expectedShape);
        return expectedShape === SHAPE.BYTES
          ? `cc_bytes_make(&arena, ${literal}, ${length})`
          : `cc_words_make(&arena, ${literal}, ${length})`;
      }
      case 'hash_sha256_pad': {
        // 输出 Bytes；输入端接受任意 Bytes 来源
        const inner = this.valueToCode(block, 'INPUT', SHAPE.BYTES);
        if (inner == null) throw new Error('hash_sha256_pad 的 INPUT 未接线');
        this.requireHelper('cc_sha256_pad');
        return `cc_sha256_pad(&arena, ${inner})`;
      }
      case 'hash_sha256_compress': {
        // V 要 Words，W 要 Bytes —— 这就是期望传播
        const v = this.valueToCode(block, 'V', SHAPE.WORDS);
        const w = this.valueToCode(block, 'W', SHAPE.BYTES);
        if (v == null || w == null) throw new Error('hash_sha256_compress 缺输入');
        this.requireHelper('cc_sha256_compress');
        return `cc_sha256_compress(&arena, ${v}, ${w})`;
      }
      default:
        throw new Error(`C 后端尚未支持的块类型: ${block.type}`);
    }
  }

  requireHelper(name) {
    if (!this.helpers.includes(name)) this.helpers.push(name);
  }

  /** 工作区 → 完整 C 翻译单元。 */
  generate() {
    const byId = this.indexBlocks();
    const roots = [];
    for (const top of this.workspace.blocks?.blocks ?? []) {
      if (byId.get(top.id) === top) roots.push(top);
    }
    // 顶层的 hash_sha256_compress 是这条 demo 的终点。
    // 没有它时，先把工作区里的块类型全报出来——否则挡在「找不到输出点」后面，
    // 会掩盖真正的理由（本切片只支持 3 种块），阴性对照就证不到东西。
    const sink = roots.find((b) => b.type === 'hash_sha256_compress');
    if (!sink) {
      const seen = [...new Set([...byId.values()].map((b) => b.type))].sort();
      const unsupported = seen.filter((t) => !['data_value', 'hash_sha256_pad', 'hash_sha256_compress'].includes(t));
      throw new Error(
        `工作区里找不到 hash_sha256_compress 作为输出点。` +
          `工作区块类型: ${seen.join(', ')}` +
          (unsupported.length ? `；其中 C 后端切片 0 不支持: ${unsupported.join(', ')}` : ''),
      );
    }

    const expr = this.blockToExpression(sink, SHAPE.WORDS);

    const lines = [];
    lines.push('/* 由 C 后端原型生成器输出 */');
    lines.push('#include <stdio.h>');
    lines.push('#include "cc_rt.h"');
    lines.push('');
    lines.push('int main(void) {');
    lines.push('  cc_arena arena;');
    lines.push('  cc_arena_init(&arena);');
    lines.push('');
    lines.push(`  cc_words digest = ${expr};`);
    lines.push('');
    lines.push('  for (size_t i = 0; i < digest.len; i++) printf("%08x", digest.ptr[i]);');
    lines.push('  printf("\\n");');
    lines.push('');
    lines.push('  cc_arena_free(&arena);');
    lines.push('  return 0;');
    lines.push('}');
    return { code: lines.join('\n'), helpers: this.helpers };
  }
}

const file = process.argv[2];
if (!file) {
  console.error('用法: node cgen-proto.mjs <workspace.json>');
  process.exit(1);
}
const workspace = JSON.parse(readFileSync(file, 'utf8'));
const gen = new CGenerator(workspace);
const { code, helpers } = gen.generate();
console.log(code);
console.error(`\n[用到的运行时函数] ${helpers.join(', ') || '(无)'}`);
