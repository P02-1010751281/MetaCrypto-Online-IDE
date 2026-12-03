// @vitest-environment node
/**
 * 任务集 `expect` 三档解析与内容校验（`scripts/ai-helper-eval-expect.ts`）的回归。
 *
 * 这套单测的对象是 **schema 本身**，不是检索质量：正例取自规格 §2.1–§2.3 的三条示例与实测
 * 探针，阴性对照全是合成夹具。所以它不依赖第 3 步的题面征集——四席评审里「没有题就没法测」
 * 的担心在这里不成立（见 advisory-r4/seat-opus55.md Q1、seat-glm53.md Q1）。
 *
 * 两条来自 2026-11-25 四席评审的硬约束，这里各钉一条：
 *   1. 裸 `none`（空数组、或 `components` 少于 2 项）必须报错——否则「前五里没有正确块」
 *      会让任何错答案都算通过，变成永远通过的假题。
 *   2. `requiredBlocks` 必须是该 demo 实际用到的块——规格 §2.2 的 t02 自己就写错了 2/3。
 *      这条校验器第一次跑就把规格的示例拒了（`GCM-Encrypt` 只用 1 个块）。
 *
 * 判据边界：校验器只查「这道题写得自洽吗」，查不出「你该不该选这一档」（规格 §4.2 第 5 条）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ExpectError,
  MIN_DEMO_BLOCKS,
  judgeNoneASegment,
  loadExpectContext,
  normalizeExpect,
  substantiveDemoBlocks,
  workspaceBlockTypes,
  type ExpectContext,
} from '../../scripts/ai-helper-eval-expect';

const ROOT = process.cwd();
const context = loadExpectContext(ROOT);

/** 把一个夹具跑成「拒收理由列表」，通过时返回空数组——比 try/catch 更好读。 */
function issuesOf(raw: unknown): string[] {
  try {
    normalizeExpect(raw, context, 'fixture');
    return [];
  } catch (caught) {
    if (caught instanceof ExpectError) return caught.issues;
    throw caught;
  }
}

const sign = { source: 'fixture', signedBy: 'fixture' };

describe('上下文来自真实索引与登记表', () => {
  it('索引块数与 stats 一致，且 demos/tests.json 全部登记项可读', () => {
    expect(context.currentIndexBlockTypes).toBe(context.indexed.size);
    // 257 → 358（2026-11-26）：索引收进契约外的 proc_* 模板与 Blockly 原生块。
    // 358 → 359（2026-11-26）：`falcon_samplerz`（SamplerZ，Falcon v1.2 Algorithm 15）进索引。
    // 359 → 360（2026-11-27）：`data_int_list_to_words32`（IntList → Words32 显式约减）进索引。
    // 360 → 362（2026-11-28）：`falcon_compress` / `falcon_decompress`
    // （Falcon v1.2 Algorithm 17/18）进索引。
    // 362 → 363（2026-11-28）：`falcon_hash_to_point`（Falcon v1.2 Algorithm 3）进索引。
    // 363 → 366（2026-11-28）：BaseSampler / ApproxExp / BerExp 三块进索引。
    // 379 → 380（2026-11-29）：`falcon_ntrusolve`（Falcon v1.2 Algorithm 6）进索引。
    // 380 → 400（2026-12-02）：索引口径回到「契约键 ∪ 已注册块」，补回 26 个 `proc_*` 模板
    // 与 86 个 Blockly 原生块（R3 §2.5 的 owner 授权与验收读数，见 `block-search.test.ts`）。
    expect(context.currentIndexBlockTypes).toBe(401);
    for (const demo of context.registeredDemos) {
      expect(context.demoBlockTypes(demo)).not.toBeNull();
    }
  });
});

describe('向后兼容：裸 string[] 等价 blocks 档', () => {
  it('旧集形态原序规范化，不补造 source / signedBy', () => {
    // 夹具原用 `cmac_mac`，它是退役兼容身份；加了「旧集按 §2.1 视为原子块」的层级检查后
    // 会被拒，改用两个契约原子块，保持「原序 + 不补签核字段」这一条断言的对象不变。
    const spec = normalizeExpect(['hash_hmac', 'cmac_subkeys'], context);
    expect(spec.kind).toBe('blocks');
    expect(spec.kind === 'blocks' && spec.blocks).toEqual(['hash_hmac', 'cmac_subkeys']);
    // 旧集是冻结的，没有这两个字段；编造一个值会让报告看起来像有签核。
    expect(spec.source).toBe('');
    expect(spec.signedBy).toBe('');
  });

  it('五套现有集 95 题全部通过校验（旧集不会被新校验器误伤）', () => {
    const sets = ['', '-hard', '-holdout2', '-holdout3', '-holdout4'];
    let total = 0;
    for (const suffix of sets) {
      const file = resolve(ROOT, `experiments/ai-helper-2026-11-14/out/blocksearch-queries${suffix}.json`);
      const doc = JSON.parse(readFileSync(file, 'utf8')) as { queries: Array<{ id: string; expect: unknown }> };
      for (const entry of doc.queries) {
        total += 1;
        expect(issuesOf(entry.expect), `${suffix || 'main'} ${entry.id}`).toEqual([]);
      }
    }
    expect(total).toBe(95);
  });
});

describe('正例：规格 §2.1–§2.3 的示例', () => {
  it('§2.1 t01 blocks 档通过（unit=contract）', () => {
    const spec = normalizeExpect(
      { kind: 'blocks', unit: 'contract', blocks: ['aes_add_round_key'], ...sign },
      context,
    );
    expect(spec.kind).toBe('blocks');
    expect(spec.kind === 'blocks' && spec.unit).toBe('contract');
  });

  it('blocks 档换成 procedure 模板并声明 template 也通过', () => {
    const spec = normalizeExpect(
      { kind: 'blocks', unit: 'template', blocks: ['proc_mode_gcm'], ...sign },
      context,
    );
    expect(spec.kind === 'blocks' && spec.blocks).toEqual(['proc_mode_gcm']);
  });

  it('§2.3 t03 none 档通过，witness 原样保留', () => {
    const spec = normalizeExpect(
      {
        kind: 'none',
        components: ['sm4_linear_transform', 'sm4_sbox', 'sm4_round_func'],
        // witness 必须与当前索引一致，否则 normalizeExpect 判「题目过期」。块数随索引增长，
        // 这条夹具跟着走；`commit` 字段只是出处记录，不参与比对。
        witness: { indexBlockTypes: 401, commit: 'bc66249', evidence: '索引内 sm4 仅 3 块' },
        ...sign,
      },
      context,
    );
    expect(spec.kind).toBe('none');
    expect(spec.kind === 'none' && spec.witness.commit).toBe('bc66249');
  });

  it('§2.2 t02 档位反例：只用到 1 个非脚手架块的 demo 被拒', () => {
    // 这条是校验器最有价值的输出：规格 §2.2 示例自己就违反了 §4.2 第 4 条。
    // 2026-12-02：原反例 `GCM-Encrypt` 在块层下沉后已重建成 8 个原子块（gcm_j0 / gcm_gctr /
    // gcm_inc32 / gcm_ghash / data_* 等），不再触发下限判据；规格同一节已记这次更换。
    // ASCON 仍只有 `ascon_encrypt` 一个实质块，形态不变。
    const issues = issuesOf({
      kind: 'demo',
      demo: 'procedures/ASCON.json',
      requiredBlocks: ['ascon_encrypt'],
      ...sign,
    });
    expect(issues.join('\n')).toContain('低于 demo 档下限');
    expect(issues.join('\n')).toContain('应归 blocks 档');
  });

  it('换成 ≥2 个块的 demo 后同一形态通过（边界值 SM3-Hash 恰好 2 块）', () => {
    expect(substantiveDemoBlocks(context.demoBlockTypes('procedures/SM3-Hash.json') ?? [], context)).toHaveLength(
      MIN_DEMO_BLOCKS,
    );
    const spec = normalizeExpect(
      {
        kind: 'demo',
        demo: 'procedures/SM3-Hash.json',
        requiredBlocks: ['hash_sm3_pad', 'hash_sm3_compress'],
        ...sign,
      },
      context,
    );
    expect(spec.kind).toBe('demo');
  });
});

describe('阴性对照：裸 none 必须报错', () => {
  it('空字符串数组被拒（旧集语义下这是「永远不命中」，新语义下是假题）', () => {
    expect(issuesOf([]).join('\n')).toContain('裸 none 不可判');
  });

  it('components 少于 2 项被拒', () => {
    const base = {
      kind: 'none',
      witness: { indexBlockTypes: 358, commit: 'bc66249', evidence: 'x' },
      ...sign,
    };
    expect(issuesOf({ ...base, components: ['sm4_sbox'] }).join('\n')).toContain('至少 2 项');
    expect(issuesOf({ ...base, components: [] }).join('\n')).toContain('至少 2 项');
  });

  it('witness 缺失被拒', () => {
    expect(issuesOf({ kind: 'none', components: ['sm4_sbox', 'sm4_round_func'], ...sign }).join('\n')).toContain(
      '缺少 witness',
    );
  });

  it('witness 用 "<sha>" 占位被拒（占位符会被当成已填）', () => {
    const issues = issuesOf({
      kind: 'none',
      components: ['sm4_sbox', 'sm4_round_func'],
      witness: { indexBlockTypes: 358, commit: '<sha>', evidence: 'x' },
      ...sign,
    });
    expect(issues.join('\n')).toContain('不是 7–40 位小写十六进制');
  });

  it('witness.indexBlockTypes 与当前索引不一致时判「题目过期」', () => {
    const issues = issuesOf({
      kind: 'none',
      components: ['sm4_sbox', 'sm4_round_func'],
      witness: { indexBlockTypes: 225, commit: 'bc66249', evidence: 'x' },
      ...sign,
    });
    expect(issues.join('\n')).toContain('题目已过期');
  });
});

describe('阴性对照：档位互斥与形状', () => {
  it('两档并存被拒', () => {
    const issues = issuesOf({
      kind: 'blocks',
      blocks: ['aes_add_round_key'],
      components: ['sm4_sbox', 'sm4_round_func'],
      ...sign,
    });
    expect(issues.join('\n')).toContain('三档互斥');
  });

  it('未知 kind 被拒', () => {
    expect(issuesOf({ kind: 'demo2', blocks: ['aes_add_round_key'], ...sign }).join('\n')).toContain('未知 kind');
  });

  it('缺 kind 但能唯一推断时报出推断结果，不放行', () => {
    expect(issuesOf({ components: ['sm4_sbox', 'sm4_round_func'], ...sign }).join('\n')).toContain(
      '推断为 none',
    );
  });

  it('kind 与判别字段不符时报错（components 对应 none 档）', () => {
    const issues = issuesOf({
      kind: 'demo',
      components: ['sm4_sbox', 'sm4_round_func'],
      ...sign,
    });
    expect(issues.join('\n')).toContain('不一致');
  });

  it('null / 数字 / 字符串这类形状被拒', () => {
    for (const raw of [null, 42, 'hash_hmac']) {
      expect(issuesOf(raw).join('\n')).toContain('必须是字符串数组或三档对象');
    }
  });

  it('缺 source / signedBy 被拒（档位归属须人签核）', () => {
    const issues = issuesOf({ kind: 'blocks', unit: 'contract', blocks: ['aes_add_round_key'] });
    expect(issues.join('\n')).toContain('缺少 source');
    expect(issues.join('\n')).toContain('缺少 signedBy');
  });

  it('缺 unit 被拒（新对象必须声明答案单位）', () => {
    const issues = issuesOf({ kind: 'blocks', blocks: ['aes_add_round_key'], ...sign });
    expect(issues.join('\n')).toContain('缺少 unit');
  });

  it('unit=contract 收 procedure 模板被拒', () => {
    const issues = issuesOf({ kind: 'blocks', unit: 'contract', blocks: ['proc_mode_gcm'], ...sign });
    expect(issues.join('\n')).toContain('unit=contract 要求 objectType=contract');
  });

  it('unit=template 收契约块被拒', () => {
    const issues = issuesOf({ kind: 'blocks', unit: 'template', blocks: ['aes_add_round_key'], ...sign });
    expect(issues.join('\n')).toContain('unit=template 要求 objectType=template');
  });

  it('unit=contract 收退役兼容身份被拒（cmac_mac 不在契约里）', () => {
    const issues = issuesOf({ kind: 'blocks', unit: 'contract', blocks: ['cmac_mac'], ...sign });
    expect(issues.join('\n')).toContain('compat');
  });

  it('旧集裸数组里出现退役身份被拒（按 §2.1 档名核层级）', () => {
    const issues = issuesOf(['gcm_encrypt']);
    expect(issues.join('\n')).toContain('旧集按规格 §2.1 视为契约块');
  });
});

describe('阴性对照：块名与依赖', () => {
  it('不在索引里的块名被拒', () => {
    expect(issuesOf(['zzz_not_a_block']).join('\n')).toContain('不在索引里');
  });

  it('demo 未在 demos/tests.json 登记被拒', () => {
    const issues = issuesOf({
      kind: 'demo',
      demo: 'procedures/Not-Registered.json',
      requiredBlocks: ['aes_add_round_key'],
      ...sign,
    });
    expect(issues.join('\n')).toContain('未在 demos/tests.json 登记');
  });

  it('requiredBlocks 是该 demo 的假依赖时被拒（规格 §2.2 初稿就是这个错）', () => {
    const issues = issuesOf({
      kind: 'demo',
      demo: 'procedures/CCM-Encrypt.json',
      requiredBlocks: ['gcm_encrypt'],
      ...sign,
    });
    expect(issues.join('\n')).toContain('不是该 demo 实际用到的块');
  });

  it('requiredBlocks 为空数组被拒（空集合下自动段恒真）', () => {
    const issues = issuesOf({
      kind: 'demo',
      demo: 'procedures/CCM-Encrypt.json',
      requiredBlocks: [],
      ...sign,
    });
    expect(issues.join('\n')).toContain('不得为空数组');
  });

  it('blocks 为空数组被拒', () => {
    expect(issuesOf({ kind: 'blocks', blocks: [], ...sign }).join('\n')).toContain('不得为空数组');
  });

  it('witness.misleading 里写不在索引的块也被拒', () => {
    const issues = issuesOf({
      kind: 'none',
      components: ['sm4_sbox', 'sm4_round_func'],
      witness: { indexBlockTypes: 358, commit: 'bc66249', evidence: 'x', misleading: ['zzz_nope'] },
      ...sign,
    });
    expect(issues.join('\n')).toContain('witness.misleading 的 zzz_nope 不在索引里');
  });
});

describe('工作区块类型提取', () => {
  it('递归穿过 next 与 inputs 的 {block: …} 包装', () => {
    const doc = {
      blocks: {
        blocks: [
          {
            type: 'procedures_defreturn',
            inputs: { RETURN: { block: { type: 'aes_add_round_key', next: { block: { type: 'aes_sub_bytes' } } } } },
          },
        ],
      },
    };
    expect(workspaceBlockTypes(doc)).toEqual(['aes_add_round_key', 'aes_sub_bytes', 'procedures_defreturn']);
  });

  it('脚手架块不计入 demo 的「实质性块」', () => {
    const fake: ExpectContext = {
      indexed: new Set(['data_value', 'gcm_encrypt']),
      currentIndexBlockTypes: 2,
      registeredDemos: new Set(),
      demoBlockTypes: () => null,
      objectTypeOf: () => undefined,
    };
    expect(substantiveDemoBlocks(['data_value', 'gcm_encrypt'], fake)).toEqual(['gcm_encrypt']);
  });
});

describe('校验器查得出层级、查不出题意（判据边界，规格 §4.2 第 5 条）', () => {
  it('期望写退役复合块会被告知层级不符，而不是静默通过', () => {
    // 2026-12-02 之前这条是「自洽就放行」的例证；加了答案单位后，层级错配是可机器判的
    // （`gcm_encrypt` 是 compat，不在契约里）。仍然查不出的是「这题该不该考组合」。
    const issues = issuesOf({ kind: 'blocks', unit: 'contract', blocks: ['gcm_encrypt'], ...sign });
    expect(issues.join('\n')).toContain('compat');
  });

  it('组合语义是否真的对，仍靠人签核', () => {
    // `proc_cmac` 不存在这类事实可判；但「AES-GCM 加密」该由哪个模板承载，机器不判。
    const spec = normalizeExpect(
      { kind: 'blocks', unit: 'template', blocks: ['proc_mode_gcm'], ...sign },
      context,
    );
    expect(spec.kind === 'blocks' && spec.unit).toBe('template');
  });
});

describe('none 档 A 段判据（judgeNoneASegment）', () => {
  // 规格 §2.3：A 段 = 「含『没有现成块』这层意思」+「至少列出 2 个 components」。
  // 这条判据要防的是「none 题变成永远通过的假题」，所以每条正例都要配一条反例。

  it('两半都成立时判满足', () => {
    const verdict = judgeNoneASegment({ existingBlocks: ['pq_compress', 'pq_decompress'] });
    expect(verdict.satisfied).toBe(true);
    expect(verdict.shortfall).toBeNull();
    expect(verdict.components).toEqual(['pq_compress', 'pq_decompress']);
  });

  it('判据没报缺席时直接不成立，不去看 components', () => {
    // 这正是变异「把功能被接住的查询写成 none 档」的形态：`ML-KEM 封装` 有
    // `proc_mlkem_encaps` 接住，absence 为 undefined。若这里只看 components 数量，
    // 一条写错档位的题会静默通过。
    const verdict = judgeNoneASegment(null);
    expect(verdict.satisfied).toBe(false);
    expect(verdict.shortfall).toBe('no-absence');
    expect(verdict.components).toEqual([]);
  });

  it('components 只有 1 个时判不成立（裸 none 不可判）', () => {
    // 实测这条不是假想：`Falcon 签名用哪个块` 报缺席但 existingBlocks 只有
    // `gauss_pmf` 一个（falcon 名下全库仅此一块），所以它**无法**出成合法 none 题。
    const verdict = judgeNoneASegment({ existingBlocks: ['gauss_pmf'] });
    expect(verdict.satisfied).toBe(false);
    expect(verdict.shortfall).toBe('components<2');
  });

  it('components 为 0 个时同样判不成立', () => {
    const verdict = judgeNoneASegment({ existingBlocks: [] });
    expect(verdict.satisfied).toBe(false);
    expect(verdict.shortfall).toBe('components<2');
  });

  it('下限与校验器同源：MIN_DEMO_BLOCKS 改成 3 时这里跟着变', () => {
    // 防「两处各写一个 2」。这条断言在常量不变时恒真，它的价值是钉住「同源」这件事：
    // 谁要是把下限改成 3，这里会立刻红，提醒规格 §2.3 与校验器要同改。
    const two = judgeNoneASegment({ existingBlocks: ['a', 'b'] });
    expect(two.satisfied).toBe(MIN_DEMO_BLOCKS <= 2);
  });
});
