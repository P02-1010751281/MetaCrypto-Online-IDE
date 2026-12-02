/**
 * `none` 档 `components >= 2` 这条硬要求的取证脚本（R3 规格 §2.3 A 段）。
 *
 * 为什么入库：`proposals/R3-NONE-COMPONENTS-RULING.md` 的每个数字都是本脚本的输出。
 * 放 `/tmp` 会被清掉，提案里的复跑命令就成了假命令——与 `ai-helper-r3-probe.ts` 记的同一教训。
 *
 * 它**只读**，不改索引、不写任何文件。用法：
 *   npx tsx scripts/ai-helper-none-scan.ts
 *
 * 三节分别回答三个问题：
 *   1. 每个算法名下到底有几块？（`falcon` 是不是真的只有 1 块）
 *   2. 报缺席的查询里，有多少条列不满 2 项 `components`？
 *   3. A 段阈值取 1 / 2 / 3 时，满足率各是多少？（取 1 会不会让判据恒真）
 *
 * 口径纪律：语料复用 `block-search.ts` 导出的 `absenceCorpus`，不在此处复制一份。
 * §183.4 就是复制口径踩的坑——测试侧漏了 `_`→`-` 归一，ML-KEM 少数两块。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  EXISTING_BLOCKS_LIMIT,
  absenceCorpus,
  searchWithAbsence,
  type BlockIndex,
} from '@/services/ai-helper/block-search';
import { ALGO_MARKERS } from '@/services/ai-helper/absence-terms';

const ROOT = process.cwd();

/** 功能维度词：取 `FUNCTION_TERMS` 里的现役口语写法（只读一遍词表，不另造）。 */
const FUNCTION_WORDS = ['密钥扩展', '解封装', '封装', '签名', '轮密钥加', '填充', '加密', 'ntt', 's 盒', '压缩函数'];

/** 算法名：直接用 `ALGO_MARKERS` 的规范名，拼成人会问的写法。 */
const ALGORITHM_NAMES: readonly string[] = ALGO_MARKERS.map(([algo]) => algo);

/**
 * 查询里用的显示名：规范名与用户口语不完全一致（`ml-kem` → `ML-KEM`），
 * 且 `sha2` 这个族名**不能**直接当查询词——`ALGO_MARKERS` 里它对应的是
 * `sha-256`/`sha-512` 等成员写法，写成 `SHA2` 会让判据认不出点名算法，
 * sha2 一族整体静默不计入。所以这里逐个显式给名，不用 `toUpperCase()` 推导。
 */
const DISPLAY_NAMES: Readonly<Record<string, string>> = {
  'ml-kem': 'ML-KEM',
  'ml-dsa': 'ML-DSA',
  'slh-dsa': 'SLH-DSA',
  falcon: 'Falcon',
  sm4: 'SM4',
  sm3: 'SM3',
  sm2: 'SM2',
  sm9: 'SM9',
  aes: 'AES',
  zuc: 'ZUC',
  rsa: 'RSA',
  ecdsa: 'ECDSA',
  eddsa: 'EdDSA',
  sha2: 'SHA-256',
};

function loadIndex(): BlockIndex {
  return JSON.parse(readFileSync(resolve(ROOT, 'src/services/ai-helper/block-index.json'), 'utf8')) as BlockIndex;
}

interface AlgorithmBlocks {
  algo: string;
  markers: readonly string[];
  blocks: string[];
}

/** 按缺席判定的同一口径，列出每个算法名下真实存在的块。 */
function blocksByAlgorithm(index: BlockIndex): AlgorithmBlocks[] {
  const corpora = index.blocks.map((block) => [block.blockType, absenceCorpus(block)] as const);
  return ALGO_MARKERS.map(([algo, markers]) => ({
    algo,
    markers,
    blocks: corpora.filter(([, corpus]) => markers.some((marker) => corpus.includes(marker))).map(([type]) => type),
  }));
}

interface AbsenceSample {
  query: string;
  algo: string;
  func: string;
  reason: string;
  existing: string[];
}

/** 穷举「算法 × 功能词」，收集所有报缺席的查询。 */
function absenceSamples(index: BlockIndex): AbsenceSample[] {
  const samples: AbsenceSample[] = [];
  for (const algo of ALGORITHM_NAMES) {
    const name = DISPLAY_NAMES[algo];
    if (!name) throw new Error(`DISPLAY_NAMES 缺 ${algo} 的显示名：漏了会让该族静默不看`);
    for (const func of FUNCTION_WORDS) {
      const query = `${name} ${func}用哪个块`;
      const report = searchWithAbsence(index, { inTypes: [], outTypes: [], text: query, limit: 5 }).absence;
      if (!report) continue;
      samples.push({ query, algo, func, reason: report.reason, existing: [...report.existingBlocks] });
    }
  }
  return samples;
}

function main(): void {
  const index = loadIndex();

  // ---- 第 1 节：每个算法名下的块数
  const perAlgorithm = blocksByAlgorithm(index);
  console.log('=== 1. 每个算法名下的块数（absenceCorpus 口径，与缺席判定同源） ===');
  console.log(`索引块数: ${index.stats?.blockTypes ?? index.blocks.length}`);
  const ascending = [...perAlgorithm].sort((a, b) => (a.blocks.length !== b.blocks.length ? a.blocks.length - b.blocks.length : a.algo.localeCompare(b.algo)));
  for (const row of ascending) {
    console.log(`  ${row.algo.padEnd(9)} ${String(row.blocks.length).padStart(3)}  ${row.blocks.slice(0, 8).join(', ')}${row.blocks.length > 8 ? ' …' : ''}`);
  }
  const thin = ascending.filter((row) => row.blocks.length < 2);
  console.log(`块数 < 2 的算法: ${thin.length ? thin.map((row) => `${row.algo}(${row.blocks.length})`).join(', ') : '(无)'}  ${thin.length}/${ascending.length}`);

  // ---- 第 2 节：列不满 2 项 components 的缺席查询
  const samples = absenceSamples(index);
  const short = samples.filter((sample) => sample.existing.length < 2);
  console.log('');
  console.log(`=== 2. 报缺席的查询（${ALGORITHM_NAMES.length} 算法 × ${FUNCTION_WORDS.length} 功能词） ===`);
  console.log(`报缺席合计 ${samples.length} 条；其中 existingBlocks < 2 的 ${short.length} 条`);
  for (const sample of short) {
    console.log(`  ${sample.query.padEnd(26)} ${sample.reason}  n=${sample.existing.length}  ${sample.existing.join(',') || '(空)'}`);
  }
  const byAlgo = new Map<string, number>();
  for (const sample of short) byAlgo.set(sample.algo, (byAlgo.get(sample.algo) ?? 0) + 1);
  if (byAlgo.size) console.log(`  按算法归并: ${[...byAlgo].map(([algo, count]) => `${algo}×${count}`).join(', ')}`);

  // ---- 第 3 节：阈值扫描
  console.log('');
  console.log('=== 3. A 段阈值扫描（judgeNoneASegment 现役阈值 = 2） ===');
  const distribution = new Map<number, number>();
  for (const sample of samples) {
    const n = sample.existing.length;
    distribution.set(n, (distribution.get(n) ?? 0) + 1);
  }
  const keys = [...distribution.keys()].sort((a, b) => a - b);
  console.log(
    `existingBlocks 长度分布: ${keys.map((key) => `${key}项:${distribution.get(key)}条`).join('  ')}` +
      `（上限 ${EXISTING_BLOCKS_LIMIT}，右侧为封顶值）`,
  );
  for (const threshold of [1, 2, 3]) {
    const satisfied = samples.filter((sample) => sample.existing.length >= threshold).length;
    const rate = samples.length ? ((satisfied / samples.length) * 100).toFixed(1) : '0.0';
    console.log(`  阈值 >=${threshold}: 满足 ${satisfied}/${samples.length} = ${rate}%`);
  }
}

main();
