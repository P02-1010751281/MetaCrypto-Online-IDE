/**
 * R3 取证：任务式问法在「查块」里的落点，以及过程模板的索引可见性。
 *
 * 为什么入库：R3 提案（`proposals/R3-TASK-QUESTION-CRITERIA.md`）里每个结论都是这个脚本的
 * 输出。放 `.tmp-build/` 会被 gitignore 清掉，复跑命令就变成假命令——与 §173.2 记的同一教训。
 *
 * 它**不改任何东西**：只读现役 `src/services/ai-helper/block-index.json` 跑检索并打印前 5。
 *
 * 用法：
 *   npx tsx scripts/ai-helper-r3-probe.ts              # 默认这批任务式问法
 *   npx tsx scripts/ai-helper-r3-probe.ts "查询一" "查询二"
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { search, type BlockIndex } from '@/services/ai-helper/block-search';

const ROOT = process.cwd();

/**
 * 默认问法是「用户真会问的任务」，不是「算法名 + 步骤名」。
 * 挑选依据：一半是词面能对上的（对照组，证明内核不坏），一半依赖过程模板或任务式词汇
 * （实验组，暴露「正确答案不在索引里」）。
 */
const DEFAULT_QUERIES = [
  // 对照组：正确答案是原子块，词面能对上
  'GCM 认证加密用哪个块',
  '怎么把一段十六进制字符串变成字节数组',
  'AES 轮密钥加用哪个块',
  // 实验组 A：正确答案是过程模板（proc_*，不在索引）
  'ML-KEM 密钥封装用哪个块',
  'SM4 密钥扩展用哪个块',
  'CBC 模式加密用哪个块',
  // 实验组 B：任务式词汇与块标签词面不通
  '我想给文件算个校验和，用哪个块',
  '哈希函数用哪个块',
];

/** 过程模板里最常被问到的几个：它们在 `template-blocks.ts` 有定义，但契约与索引里可能没有。 */
const PROBED_TEMPLATES = [
  'proc_mlkem_encaps',
  'proc_sm4_key_schedule',
  'proc_mode_gcm',
  'proc_sha256_hash',
  'crypto_hash_func',
];

/**
 * 模板成熟度：`template-prefill.ts` 的注释自己写明哪些是空循环/残缺骨架。
 *
 * 为什么必须单列：只看「不在索引」会得出「补进索引就好了」的错误结论。
 * `proc_sm4_key_schedule` 是 32 次空循环、不算轮密钥；`proc_mode_gcm` 只有 CTR 核心、
 * 没有 GHASH/认证标签——它们补进索引也不算出正确结果，反而制造「查到了但搭不对」。
 * 分级明细与证据见 `proposals/R3-TASK-QUESTION-CRITERIA.md` §2.1。
 */
const SKELETON_TEMPLATES = new Set([
  'proc_aes_key_schedule',
  'proc_sm4_key_schedule',
  'proc_md_iterate',
  'proc_mode_gcm',
  'proc_pbkdf2',
  'proc_hkdf',
  'proc_sponge_duplex',
  'proc_pq_mat_mul',
]);


function loadIndex(): BlockIndex {
  return JSON.parse(
    readFileSync(resolve(ROOT, 'src/services/ai-helper/block-index.json'), 'utf8'),
  ) as BlockIndex;
}

function main(): void {
  const index = loadIndex();
  const queries = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_QUERIES;

  for (const query of queries) {
    // inTypes/outTypes 传空数组：本探针不施加类型约束，只看纯文本排序。
    const hits = search(index, { inTypes: [], outTypes: [], text: query, limit: 5 });
    console.log(`\n### ${query}`);
    if (!hits.length) {
      console.log('  (无命中)');
      continue;
    }
    hits.forEach((hit, position) => {
      const matched = hit.matched.map((reason) => `${reason.source}:${reason.term}`).join(' ');
      console.log(`  ${position + 1} ${hit.score.toFixed(2)} ${hit.blockType}  [${matched}]`);
    });
  }

  const types = new Set(index.blocks.map((block) => block.blockType));
  console.log('\n### 过程模板可见性（在 block-index.json 里）');
  for (const name of PROBED_TEMPLATES) {
    const maturity = SKELETON_TEMPLATES.has(name) ? '骨架/残缺' : '含真实计算';
    console.log(`  ${name.padEnd(24)} ${types.has(name) ? '在索引' : '不在索引'}  [${maturity}]`);
  }
  const procInIndex = index.blocks.filter((block) => block.blockType.startsWith('proc_')).length;
  const cryptoInIndex = index.blocks.filter((block) => block.blockType.startsWith('crypto_')).length;
  console.log(`\n索引内 proc_* = ${procInIndex}，crypto_* = ${cryptoInIndex}，块总数 = ${index.blocks.length}`);
}

main();
