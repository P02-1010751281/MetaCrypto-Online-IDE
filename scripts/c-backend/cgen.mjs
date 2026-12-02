/**
 * C 后端切片 0 的生成器（harness 版）。
 *
 * 源文件：experiments/c-backend-2026-11-27/proto/cgen-proto.mjs，逻辑未改，只做了接线所需
 * 的最小改动：(1) 脚注用法与退出码，(2) 可选 `--driver <file>` 把驱动片段插进 main 收尾前，
 * (3) 生成失败只输出一行 `C-GEN-ERROR: ...`，不吐栈。
 *
 * 为什么住在 scripts/c-backend/ 而不是 src/generators/c/：61 个 demo 里目前只有 1 个能跑 C，
 * 放进产品树会假装成熟度。等设计定案再提升。
 *
 * 切片 0 支持 3 种块：data_value / hash_sha256_pad / hash_sha256_compress。
 * 切片 1 加第 4 种：data_int_list（整数列表/矩阵字面量）。
 *
 * data_int_list 在原始工作区 JSON 里是 `extraState: { shape: '4,4', data: '1,2,…' }`：
 * 单元格扁平存储，shape 只是展示与校验元数据。C 侧与 Python/JS 的差别仍在容器类型：
 * 同一个扁平列表被 sha256 compress 的 V 槽位消费时要落成 `uint32_t`（要 `>>`），
 * 其他槽位落成 `int32_t`（lll_reduce 这类块的输出是负数）。
 *
 * 单元格数超过 MAX_INLINE_CELLS 时不再内联复合字面量，改落成文件作用域的
 * `static const` 表：复合字面量是自动存储期对象，大表会在 -O0 下整个搬到栈上。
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

/** 期望形状：切片 0 只用 Bytes/Words；切片 1 加 Int32（可含负数的通用整数表）。 */
const SHAPE = { BYTES: 'Bytes', WORDS: 'Words', INT32: 'Int32' };

/**
 * 内联复合字面量的单元格上限。
 *
 * 这不是「编译器会炸」的阈值 —— 实测 gcc 16.2.1（-std=c11 -pedantic-errors -O2）吞下
 * 4096 / 5000 / 14671 / 65536 个整数字面量分别只要 32 / 31 / 37 / 98 ms。真正的分界是
 * **存储期**：`(const int32_t[]){…}` 是自动存储期对象，-O0 下 14671 格占 58 KB 栈、
 * 65536 格占 262 KB 栈（-fstack-usage 实测）；`static const` 同内容只占 32 B 栈。
 * 生成代码不该因为数据大小而改变栈行为，超阈值即落成文件作用域静态表。
 *
 * 阈值取 4096：小的常数表（IV、S 盒头几行）留在表达式里最易读，再大就该有名字。
 */
const MAX_INLINE_CELLS = 4096;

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

/** `data_int_list` 的 shape 上限，与 src/constants/grid-shape.ts 的 MAX_DIM / MAX_CELLS 同口径。 */
const GRID_MAX_DIM = 4096;
const GRID_MAX_CELLS = 65536;

/**
 * 解析 shape 文本，口径与 `src/constants/grid-shape.ts` 的 `parseShape` 一致
 * （分隔符 `,` `x` `×` `*`；正整数；多秩每维 ≤ 4096；总格数 ≤ 65536）。非法返回 null。
 */
function parseGridShape(raw) {
  const parts = String(raw ?? '')
    .split(/[,x×*]/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const multiRank = parts.length > 1;
  const dims = [];
  let size = 1;
  for (const part of parts) {
    const value = Number(part);
    if (!Number.isInteger(value) || value <= 0) return null;
    if (multiRank && value > GRID_MAX_DIM) return null;
    size *= value;
    if (size > GRID_MAX_CELLS) return null;
    dims.push(value);
  }
  return dims;
}

/**
 * 从 `data_int_list` 的 `extraState` 取扁平单元格。
 *
 * 块把数据存在 `extraState: { shape: '4,4', data: '1,2,…' }`：单元格扁平、shape 只做客展示
 * 与自洽校验。这里只做「形状合法 + prod(shape) === 单元格数 + 每格是整数」三件事，
 * 任一不成立都抛可读错误——生成器不替用户猜宏块里缺的那几个值。
 */
function parseIntListCells(block) {
  const state = block?.extraState;
  if (!state || typeof state !== 'object') {
    throw new Error('data_int_list 缺 extraState（应有 { shape, data }），无法确定单元格');
  }
  const shapeRaw = typeof state.shape === 'string' ? state.shape : '';
  const dataRaw = typeof state.data === 'string' ? state.data : '';
  const dims = parseGridShape(shapeRaw);
  if (!dims) {
    throw new Error(
      `data_int_list 的 shape 非法: ${JSON.stringify(shapeRaw)}` +
        '（应为 4、4,4 或 3,3,3 这类正整数；多秩每维 ≤ 4096、总格数 ≤ 65536）',
    );
  }
  const cells = dataRaw === '' ? [] : dataRaw.split(',').map((item) => item.trim());
  if (dataRaw !== '' && cells.length === 0) {
    throw new Error('data_int_list 的 data 解析后为空，与 shape 不一致');
  }
  const expected = dims.reduce((acc, dim) => acc * dim, 1);
  if (expected !== cells.length) {
    throw new Error(
      `data_int_list 形状与数据量不一致: shape ${shapeRaw} 需要 ${expected} 个值，` +
        `data 实际 ${cells.length} 个`,
    );
  }
  return {
    values: cells.map((text, index) => {
      if (!/^-?\d+$/.test(text)) {
        throw new Error(`data_int_list 第 ${index + 1} 个单元格不是十进制整数: ${JSON.stringify(text)}`);
      }
      const value = Number(text);
      if (!Number.isSafeInteger(value)) {
        throw new Error(`data_int_list 第 ${index + 1} 个单元格超出安全整数范围: ${text}`);
      }
      return value;
    }),
  };
}

/** `data_int_list` 按期望形状落到哪种 C 容器。 */
function intListContainer(expectedShape) {
  if (expectedShape === SHAPE.WORDS) {
    return {
      ctype: 'uint32_t',
      make: 'cc_words_make',
      min: 0,
      max: 0xffffffff,
    };
  }
  return {
    ctype: 'int32_t',
    make: 'cc_ints_make',
    min: -2147483648,
    max: 2147483647,
  };
}

/** 每个内联元素占几行：16 个一行，避免生成一行上万字符的初始化列表。 */
const INLINE_PER_LINE = 16;

/**
 * 生成器主体。
 *
 * `valueToCode(block, inputName, expectedShape)` 的第三个参数就是这个后端相对 JS/Python
 * 多出来的东西：期望形状随调用边向下传。
 */
class CGenerator {
  constructor(workspace, driver = '') {
    this.workspace = workspace;
    this.driver = driver;
    this.definitions = new Map();
    this.helpers = [];
    this.tempCounter = 0;
    /** 文件作用域的数据表（大表/需要静态存储的整数表），按块 id 去重，按出现顺序输出。 */
    this.dataDecls = [];
    this.dataDeclIds = new Set();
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
      case 'data_int_list': {
        // 扁平单元格 + shape 元数据。容器类型由期望形状决定：
        //   Words（sha256 compress 的 V）→ uint32_t，要做 >> 位运算，必须无符号；
        //   Int32 / 未指定 → int32_t，lll_reduce 这类块会输出负数。
        const { values } = parseIntListCells(block);
        if (expectedShape === SHAPE.BYTES) {
          throw new Error(
            'data_int_list 输出 IntList，不能接 Bytes 槽位（例如 hash_sha256_pad 的 INPUT）；' +
              '字节序列请用 data_value',
          );
        }
        const container = intListContainer(expectedShape);
        for (const [index, value] of values.entries()) {
          if (value < container.min || value > container.max) {
            throw new Error(
              `data_int_list 第 ${index + 1} 个单元格 ${value} 超出 ${container.ctype} 范围` +
                `（${container.min} … ${container.max}）：期望形状 ${expectedShape ?? '未指定'} 决定容器类型`,
            );
          }
        }
        return this.intListExpression(block, values, container);
      }
      case 'data_int_list_to_words32': {
        // IntList → Words32：显式约减到 mod 2^32 的规范代表元。
        //
        // 与 data_value 的差别：data_value 直接拒绝负数（`负数元素`），而 data_int_list
        // 允许负数（lll_reduce 的输出就是这样）。所以这里不能只把期望形状改成 WORDS
        // 再转发 —— 那会拿负数构造 uint32_t。必须逐元素先约减：
        //   负值 x → x + 2^32（与 Python 的 `x & 0xFFFFFFFF`、JS 的 `x >>> 0` 同值）。
        const inner = block.inputs?.INT_LIST?.block;
        if (!inner) throw new Error('data_int_list_to_words32 缺 INT_LIST 输入');
        const { values } = parseIntListCells(inner);
        if (values.length !== 8) {
          throw new Error(
            `data_int_list_to_words32 需要恰好 8 个字，实际 ${values.length} 个：` +
              'Words32 表示 SHA-256 的 8 个状态字',
          );
        }
        const reduced = values.map((value) => {
          if (!Number.isSafeInteger(value)) {
            throw new Error(`data_int_list_to_words32 的元素 ${value} 超出安全整数范围`);
          }
          // ((x % 2^32) + 2^32) % 2^32 —— 对负数取规范代表元，不依赖位运算
          const mod = ((value % 0x100000000) + 0x100000000) % 0x100000000;
          return mod;
        });
        return this.intListExpression(block, reduced, intListContainer(SHAPE.WORDS));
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

  /**
   * 整数表 → C 表达式。
   *
   * 两条路径，按单元格数切：
   *   ≤ MAX_INLINE_CELLS：内联复合字面量，值就在调用处，能直接读；
   *   > MAX_INLINE_CELLS：落成文件作用域的 `static const` 表，表达式只引用它。
   *
   * 大表为什么用静态表而不是内联：不内联的理由不是编译器慢（实测 65536 个整数字面量
   * 只要 98 ms），而是复合字面量是自动存储期对象——-O0 下 14671 格占 58 KB 栈、
   * 65536 格占 262 KB 栈，而 `static const` 同内容只占 32 B 栈（均由 -fstack-usage 实测）。
   *
   * 为什么不再做十六进制/压缩编码：实测同一张 5000 格表，十进制字面量 25 KB、十六进制
   * 56 KB（多 2.2 倍），14671 格是 74 KB 对 163 KB；编译时间也略差。原因是 int32_t 的
   * 十进制平均约 5 字符，而十六进制固定 8 字符再加引号。既然编译器不在乎大小、编码反而
   * 更大且引入一个解码器（也就引入一处能和 Python/JS 对不上的地方），就不编了。
   *
   * 值仍然逐值可对：静态表元素就是 Python/JS 扁平列表里的同一个十进制整数。
   */
  intListExpression(block, values, container) {
    if (values.length === 0) {
      return `${container.make}(&arena, NULL, 0)`;
    }
    if (values.length <= MAX_INLINE_CELLS) {
      this.requireHelper(container.make);
      const rows = [];
      for (let i = 0; i < values.length; i += INLINE_PER_LINE) {
        rows.push(values.slice(i, i + INLINE_PER_LINE).join(','));
      }
      // 与 data_value 同一写法：(const T[]){…}。一行放得下就不换行。
      const literal = `(const ${container.ctype}[]){${rows.join(',\n    ')}}`;
      return `${container.make}(&arena, ${literal}, ${values.length})`;
    }

    // 大表：文件作用域静态表，表达式只取它的地址 —— 不进栈、可被编译器放进 rodata。
    const declId = block?.id ? String(block.id) : `anon_${this.dataDecls.length}`;
    const varName = `cc_data_${declId.replace(/[^A-Za-z0-9_]/g, '_')}`;
    if (!this.dataDeclIds.has(varName)) {
      this.dataDeclIds.add(varName);
      const rows = [];
      for (let i = 0; i < values.length; i += INLINE_PER_LINE) {
        rows.push(`  ${values.slice(i, i + INLINE_PER_LINE).join(', ')},`);
      }
      this.dataDecls.push(
        [
          `/* data_int_list ${declId}: shape ${block?.extraState?.shape ?? '?'}，${values.length} × ${container.ctype} */`,
          `static const ${container.ctype} ${varName}[${values.length}] = {`,
          ...rows,
          '};',
        ].join('\n'),
      );
    }
    this.requireHelper(container.make);
    return `${container.make}(&arena, ${varName}, ${values.length})`;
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
    // 没有 compress 时，顶层的 data_int_list 可以作为输出点：整数表本身就是值，
    // 验收要能把它逐值与 Python/JS 的扁平列表比对。只认 Int32 容器。
    const intSink = sink ? null : roots.find((b) => b.type === 'data_int_list');
    const SUPPORTED = [
      'data_value',
      'data_int_list',
      'data_int_list_to_words32',
      'hash_sha256_pad',
      'hash_sha256_compress',
    ];
    if (!sink && !intSink) {
      const seen = [...new Set([...byId.values()].map((b) => b.type))].sort();
      const unsupported = seen.filter((t) => !SUPPORTED.includes(t));
      throw new Error(
        '工作区里找不到 hash_sha256_compress 或顶层 data_int_list 作为输出点。' +
          `工作区块类型: ${seen.join(', ')}` +
          (unsupported.length ? `；其中 C 后端切片不支持: ${unsupported.join(', ')}` : ''),
      );
    }

    const expr = this.blockToExpression(sink ?? intSink, sink ? SHAPE.WORDS : SHAPE.INT32);

    const lines = [];
    lines.push('/* 由 C 后端切片 0 生成器输出（harness 侧，非产品生成器） */');
    lines.push('#include <stdio.h>');
    lines.push('#include "cc_rt.h"');
    lines.push('');
    // 文件作用域的数据表必须在 main 之前，且只在真的用到时才出现（现有 demo 为空）。
    if (this.dataDecls.length) {
      lines.push(...this.dataDecls);
      lines.push('');
    }
    lines.push('int main(void) {');
    lines.push('  cc_arena arena;');
    lines.push('  cc_arena_init(&arena);');
    lines.push('');
    lines.push(`  ${sink ? 'cc_words' : 'cc_ints'} digest = ${expr};`);
    lines.push('');
    if (this.driver && this.driver.trim() !== '') {
      // 登记了 driver：输出方式交给 driver，生成器不再自己打印。
      lines.push(this.driver.replace(/\n+$/, ''));
    } else if (sink) {
      // 默认输出：digest 的 8 个字按 %08x 逐字拼出，与 py/js 两腿 driver 打印的串同形。
      lines.push('  for (size_t i = 0; i < digest.len; i++) printf("%08x", digest.ptr[i]);');
      lines.push('  printf("\\n");');
    } else {
      // 整数表输出：与 Python 的 `print([1, 2, …])` / JS 的扁平数组同一口径，便于逐值比对。
      lines.push('  printf("[");');
      lines.push('  for (size_t i = 0; i < digest.len; i++) printf(i ? ", %d" : "%d", digest.ptr[i]);');
      lines.push('  printf("]\\n");');
    }
    lines.push('');
    lines.push('  cc_arena_free(&arena);');
    lines.push('  return 0;');
    lines.push('}');
    return { code: lines.join('\n'), helpers: this.helpers };
  }
}

/** 读取命令行参数：位置参数是工作区块路径，`--driver <file>` 给驱动片段。 */
function parseArgs(argv) {
  const out = { file: '', driverFile: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--driver') {
      out.driverFile = argv[i + 1] ?? '';
      i += 1;
    } else if (!out.file) {
      out.file = argv[i];
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.file) {
  console.error('用法: node scripts/c-backend/cgen.mjs <workspace.json> [--driver <driver.c>]');
  process.exit(2);
}
try {
  const workspace = JSON.parse(readFileSync(args.file, 'utf8'));
  const driver = args.driverFile ? readFileSync(args.driverFile, 'utf8') : '';
  const gen = new CGenerator(workspace, driver);
  const { code, helpers } = gen.generate();
  console.log(code);
  console.error(`[用到的运行时函数] ${helpers.join(', ') || '(无)'}`);
} catch (e) {
  // 只吐一行，不吐栈：harness 要把它当可读的失败理由显示，而不是崩溃。
  console.error(`C-GEN-ERROR: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
