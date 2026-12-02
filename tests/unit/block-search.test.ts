// @vitest-environment node
/**
 * 浏览器侧块检索内核（`src/services/ai-helper/block-search.ts`）的回归。
 *
 * 内核是从 `scripts/ai-helper-blocksearch.ts` 抽出来的：脚本仍负责建索引与打表，
 * 前端界面与脚本从此共用同一份打分。这里钉住三件事：
 *   1. 抽出来以后判据没变（脚本 eval / eval-hard 仍 100%，本文件钉住几条代表查询）；
 *   2. 索引是**构建期产物**，与 `BLOCK-IO-CONTRACT.json` 必须同步——契约改了不重建索引要在这里红；
 *   3. 运行时副本（`src/`）与实验留档副本逐字节一致，避免两份索引各说各话。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { search } from '@/services/ai-helper/block-search';
import type { BlockIndex } from '@/services/ai-helper/block-search';

const ROOT = process.cwd();
const PRODUCT_INDEX = resolve(ROOT, 'src/services/ai-helper/block-index.json');
const ARCHIVE_INDEX = resolve(ROOT, 'experiments/ai-helper-2026-11-14/out/block-index.json');
const CONTRACT = resolve(ROOT, 'docs/blocks/BLOCK-IO-CONTRACT.json');

const index = JSON.parse(readFileSync(PRODUCT_INDEX, 'utf8')) as BlockIndex;

/** 与脚本 `contentHash` 同一实现（FNV-1a 64）。 */
function contentHash(text: string): string {
  const mask = 0xffffffffffffffffn;
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function types(options: Parameters<typeof search>[1]): string[] {
  return search(index, options).map((hit) => hit.blockType);
}

describe('索引新鲜度', () => {
  it('索引记录的契约摘要与当前 BLOCK-IO-CONTRACT.json 一致', () => {
    const actual = contentHash(readFileSync(CONTRACT, 'utf8'));
    expect(index.sources.contract.contentFnv1a64).toBe(actual);
  });

  it('运行时副本与实验留档副本逐字节一致', () => {
    expect(readFileSync(PRODUCT_INDEX)).toEqual(readFileSync(ARCHIVE_INDEX));
  });

  it('规模与块清单一致（400 块 = 契约 288 ∪ 已注册 112、中英标签各 396、123 个块带下拉选项）', () => {
    // 257 → 261（2026-11-28）：索引此前未跟上两次已提交的块登记——`falcon_samplerz`
    // （§197）与 `data_int_list_to_words32`（bf90dc3）都在代码里但没进索引；本次重建补上这 2 块，
    // 再加上新增的 `falcon_compress` / `falcon_decompress`（§199），合计 257 + 4 = 261。
    // `localizedZh` 37 → 38 同样来自 `data_int_list_to_words32`：它的中英标签不同
    // （「整数列表 → 状态字(」/「Int List → State Words(」），此前没进索引所以没被计入。
    // 带下拉选项的块数不变（66）：这 4 块都没有下拉字段。
    // 266 → 270（2026-11-28）：FFT 四块（splitfft / mergefft / ldl / ffldl）进索引；
    // 均无下拉字段，选项块数仍 66、localizedZh 仍 38。
    // 265 → 266（2026-11-28）：`falcon_verify`（Algorithm 16）进索引；无下拉字段，
    // 选项块数仍 66、localizedZh 仍 38。
    // 261 → 265（2026-11-28）：`falcon_hash_to_point`、`falcon_base_sampler`、
    // `falcon_approx_exp`、`falcon_ber_exp` 四块进索引；中英标签齐备故 labeled 同步 +4；
    // 四者都没有下拉字段，选项块数仍 66、localizedZh 仍 38。
    // 中英标签齐备故 labeled 同步 +1；它没有下拉字段，选项块数仍 66、localizedZh 仍 38。
    // 270 → 278（2026-11-29）：Falcon 四族八块进索引——`falcon_reduce`、`falcon_fft`、
    // `falcon_invfft`、`falcon_stream_new`、`falcon_samplerz_stream`、`falcon_stream_position`、
    // `falcon_bigpoly_from_intlist`、`falcon_bigpoly_to_intlist`。中英标签齐备故 labeled 同步 +8；
    // 选项块数 66 → 67 只因 `falcon_reduce` 带 `MODE` 下拉字段（exact / fast），其余七块无下拉；
    // `localizedZh` 仍 38，因为八块的中英标签都是同一字面量的双语对照、不构成差异统计。
    // 278 → 279（2026-11-29）：`falcon_ntrusolve`（Falcon v1.2 Algorithm 6）进索引；
    // 中英标签齐备故 labeled 同步 +1；它没有下拉字段，选项块数仍 67、localizedZh 仍 38。
    // 279 → 281（2026-11-29）：`falcon_ntrugen`（Algorithm 5）与 `falcon_ffsampling`（Algorithm 11）进索引；
    // 两块中英标签齐备故 labeled 同步 +2；都没有下拉字段，选项块数仍 67、localizedZh 仍 38。
    // 281 → 283（2026-11-29）：`falcon_keygen` / `falcon_gram`（Algorithm 4）进索引；
    // 同样中英标签齐备、无下拉字段，选项块数仍 67、localizedZh 仍 38。
    // 283 → 284（2026-11-29）：`falcon_sign`（Algorithm 10）进索引；同样无下拉字段。
    // 284 → 288（2026-12-01）：块层下沉后的重建。索引按**活动块**建（`ALL_BLOCK_TYPES`）：
    // 11 个降格身份退出（其中 `ccm_encrypt`、`gcm_encrypt`、`hkdf` 等带下拉，选项块数因此
    // 67 → 59），新增的 AES/SM4 整块、BLAKE2b、Miller-Rabin、Ascon 置换与 6 个 `data_*`
    // 基元并入；中英标签齐备，`localizedZh` 38 → 46。
    // 2026-12-02：口径回到「契约键 ∪ 已注册块」。2026-12-01 那句「实验性索引器（那会得到 400 型）」
    // 撤掉——`R3-ABSENCE-CONTRACT.md` §2.5 记有 owner 2026-11-26 的授权与验收读数：只按契约建索引，
    // 26 个 `proc_*` 模板（用户能从「加密模板」勾选后拖进工作区）与 86 个 Blockly 原生块会被答成
    // 「库里没有」。288 只是契约键数，索引覆盖的是用户真能拖进工作区的块。现在的拆法：
    // 契约 288 键 ⊆ 索引，另加 112 个已注册但不在契约里的块。其中 26 个 `proc_*` 模板没有插槽端口，
    // 2026-12-02 起按**函数签名**（`signature`）参与结构化筛选：23 个能映射（3 个 `seed` 参数不映射），
    // 签名只进过滤、不进打分（见 `template-signature.test.ts`）。
    // 三席评审（advisory-r5）一致选这一口径；`localizedZh` 46 → 138 是 112 个新块带来的派生量。
    expect(index.stats.blockTypes).toBe(400);
    expect(index.blocks).toHaveLength(400);
    expect(index.stats.labelCoverage.en).toEqual({ labeled: 396, total: 400 });
    expect(index.stats.labelCoverage.zh).toEqual({ labeled: 396, total: 400 });
    // 缺显示文本的 4 个是 Blockly 原生块，不是漏采。
    expect(index.stats.unlabeled.en).toEqual(['ctrl_assign', 'logic_compare', 'math_arithmetic', 'text']);
    expect(index.stats.localizedZh).toBe(138);
    expect(index.blocks.filter((block) => block.options.length > 0)).toHaveLength(123);
    expect(index.stats.creationErrors).toHaveLength(0);
  });

  it('对象层级分桶：契约 288 / 模板 26 / 兼容身份 12 / 原生 74', () => {
    // 分层的用处：期望值校验要判「答案单位与对象层级一致」，而 `compat` 必须与 `native` 分开——
    // `cmac_mac` 是退役复合块，`text` 是 Blockly 原生块，两者都不是契约原子块但原因不同。
    const count = (objectType: string): number =>
      index.blocks.filter((block) => block.objectType === objectType).length;
    expect(count('contract')).toBe(288);
    expect(count('template')).toBe(26);
    expect(count('compat')).toBe(12);
    expect(count('native')).toBe(74);
    expect(index.blocks.filter((block) => block.objectType === undefined)).toEqual([]);
  });

  it('契约键是索引块集合的子集（口径变更后仍守住契约面）', () => {
    // 「索引覆盖更宽」不等于「契约被绕过」：契约登记的每一个原子块都必须在索引里，
    // 且契约键数仍由 BLOCK-IO-CONTRACT.json 决定，不跟索引规模共用同一个字面量。
    const contractKeys = Object.keys(JSON.parse(readFileSync(CONTRACT, 'utf8')) as Record<string, unknown>);
    const indexed = new Set(index.blocks.map((block) => block.blockType));
    expect(contractKeys).toHaveLength(288);
    expect(contractKeys.filter((key) => !indexed.has(key))).toEqual([]);
  });
});

describe('文本检索（术语层展开后仍能命中）', () => {
  it('「模幂」→ nt_mod_pow 排第一', () => {
    expect(types({ inTypes: [], outTypes: [], text: '模幂', limit: 5 })[0]).toBe('nt_mod_pow');
  });

  it('「按位与」→ bit_operation 排第一（算子只在标签/选项里）', () => {
    expect(types({ inTypes: [], outTypes: [], text: '按位与', limit: 5 })[0]).toBe('bit_operation');
  });

  it('「S 盒」→ sbox_sub / sbox 都在前三', () => {
    const top = types({ inTypes: [], outTypes: [], text: 'S 盒', limit: 3 });
    expect(top.slice(0, 2).sort()).toEqual(['sbox', 'sbox_sub']);
  });

  it('查不到的词返回空，不漏出 score=0 的块', () => {
    expect(types({ inTypes: [], outTypes: [], text: 'zzzqqqnotexists', limit: 5 })).toEqual([]);
  });

  it('每条命中都带可解释的 matched 证据', () => {
    const hits = search(index, { inTypes: [], outTypes: [], text: '模幂', limit: 3 });
    expect(hits[0].matched.length).toBeGreaterThan(0);
    for (const hit of hits) {
      for (const reason of hit.matched) {
        expect(reason.evidence.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('结构化过滤（输入/输出类型）', () => {
  it('Bytes → IntList 返回具备该端口组合的块，且纯结构查询不产生分数', () => {
    const hits = search(index, { inTypes: ['Bytes'], outTypes: ['IntList'], text: null, limit: 5 });
    // 纯结构查询同分时按类型名逐字符排序，`data_bytes_to_int_list` 与 `pq_byte_decode`
    // 都满足 Bytes→IntList；前者字典序在前，后者仍须在前五里（不能把它挤掉）。
    expect(hits[0].blockType).toBe('data_bytes_to_int_list');
    expect(hits.map((hit) => hit.blockType)).toContain('pq_byte_decode');
    for (const hit of hits) {
      expect(hit.score).toBe(0);
      expect(hit.inputs.some((input) => (input.check ?? []).includes('Bytes'))).toBe(true);
      expect((hit.outputCheck ?? []).includes('IntList')).toBe(true);
    }
  });

  it('端口组合不满足时返回空，而不是放宽条件', () => {
    expect(types({ inTypes: ['SBox'], outTypes: ['String'], text: null, limit: 5 })).toEqual([]);
  });
});
