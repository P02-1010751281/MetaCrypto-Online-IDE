/**
 * A 线「标准 → 工作区」只读制品：结构、计数与新鲜度的门禁。
 *
 * 这里守的是四件容易被「看起来对」骗过去的事：
 *   1. 制品里的计数必须能由 clauses 重算出来（不是抄源文件的 counts）；
 *   2. 三条档位数字与 p4 的实测结论一致（4/0/1、1/2/0、0/3/1），换数据时会红；
 *   3. 每一步点名的块必须能落到真实块身份上（拼错块名 → 界面显示不存在的块）；
 *   4. 锚点指向的文档必须存在、行号在文件范围内，否则「点回原文」落到越界行；
 *   5. 源文件 sha256 与制品记录一致（源改了没重生成 = 制品过期）。
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { DEPRECATED_BLOCKS } from '@/blocks/deprecated';
import { planDocLine } from '@/services/ai-helper/doc-hit-target';
import {
  anchorLineLabel,
  loadVerdictsIndex,
  parseVerdictsIndex,
  summarizeStandard,
  type VerdictsIndex,
} from '@/services/ai-helper/verdicts';

const ROOT = process.cwd();
const ARTIFACT = join(ROOT, 'src/services/ai-helper/verdicts-index.json');
const CONTRACT = join(ROOT, 'docs/blocks/BLOCK-IO-CONTRACT.json');

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

const index: VerdictsIndex = parseVerdictsIndex(readFileSync(ARTIFACT, 'utf8'));
// 「还是不是活动块」以契约为准，不看搜索索引：2026-12-02 起索引口径是「契约键 ∪ 已注册块」，
// 降格块（`ccm_encrypt` / `mode_cbc_encrypt` 等）仍在索引里可被检索，但它们已不在工具箱。
// 用索引判断会把降格块当成活动块，下面那条 `sunk` 覆核就恒空，判据形同失效。
const blockTypes = new Set(Object.keys(readJson(CONTRACT) as Record<string, unknown>));

/**
 * 原生核心块不在 block-index / BLOCK-IO-CONTRACT.json 里（端口与代码生成由 Blockly 核心负责），
 * 但 p4 的步骤可以点名它们。清单与 `scripts/check-block-contract.mjs` 的 NATIVE_BLOCK_TYPES
 * 同口径，另加裁决里实际用到的 math_round；新增原生块时两处一起补。
 */
const NATIVE_CORE_BLOCKS = new Set([
  'procedures_defreturn',
  'procedures_defnoreturn',
  'procedures_callreturn',
  'procedures_callnoreturn',
  'procedures_ifreturn',
  'math_number',
  'math_arithmetic',
  'math_round',
  'math_modulo',
  'variables_get',
  'variables_set',
]);

describe('裁决索引：结构与新鲜度', () => {
  it('制品由生成脚本产出，且 note 里写明「机器候选、语义未验证」', () => {
    expect(index.generatedBy).toBe('scripts/build-verdicts-index.mjs');
    expect(index.note).toContain('机器候选');
    expect(index.note).toContain('语义等价未验证');
  });

  it('每份源文件的 sha256 与制品记录一致（源改了要重跑 verdicts:index）', () => {
    for (const source of index.generatedFrom) {
      const text = readFileSync(join(ROOT, source.path), 'utf8');
      expect(sha256(text), `${source.path} 已变化`).toBe(source.sha256);
    }
  });

  it('totals 能由各标准的 clauses 重算出来', () => {
    const recomputed = index.standards.reduce(
      (sum, standard) => {
        const summary = summarizeStandard(standard);
        sum.clauses += summary.clauses;
        sum.build += summary.build;
        sum.partial += summary.partial;
        sum.missing += summary.missing;
        sum.gaps += summary.gaps;
        return sum;
      },
      { standards: index.standards.length, clauses: 0, build: 0, partial: 0, missing: 0, gaps: 0 },
    );
    expect(index.totals).toEqual(recomputed);
  });

  it('每份标准的 counts 也能由自己的 clauses 重算', () => {
    for (const standard of index.standards) {
      const summary = summarizeStandard(standard);
      expect(standard.counts.clauses, standard.standard.id).toBe(summary.clauses);
      expect(standard.counts.build, standard.standard.id).toBe(summary.build);
      expect(standard.counts.partial, standard.standard.id).toBe(summary.partial);
      expect(standard.counts.missing, standard.standard.id).toBe(summary.missing);
      expect(standard.counts.gaps, standard.standard.id).toBe(summary.gaps);
    }
  });

  it('三份切片的实测档位没有被改写（SHA-2 4/0/1，CMAC 3/0/0，CCM 3/0/1）', () => {
    const sha2 = index.standards.find((standard) => standard.standard.id === 'fips180-4-SHA2');
    const cmac = index.standards.find((standard) => standard.standard.id === 'sp800-38b-cmac');
    const ccm = index.standards.find((standard) => standard.standard.id === 'sp800-38c-ccm');
    if (!sha2 || !cmac || !ccm) throw new Error('制品缺 SHA-2 / CMAC / CCM 切片');
    expect(summarizeStandard(sha2)).toMatchObject({ clauses: 5, build: 4, partial: 0, missing: 1 });
    // CMAC 01/03 由 partial 改判 build：§165 的 cmac_last_mask 把「整块选 K1、不完整块补 10^j 选 K2」
    // 收成一个画布块；02-Subkeys 早在 §78/§164 已改判。
    expect(summarizeStandard(cmac)).toMatchObject({ clauses: 3, build: 3, partial: 0, missing: 0 });
    // CCM 03/04 由 §164 改判；02-Formatting 在 §165 随 pad_zero 的对齐语义修正改判 build。
    // 只剩 01-CCM（组合导航页，无独立可执行单元）。
    expect(summarizeStandard(ccm)).toMatchObject({ clauses: 4, build: 3, partial: 0, missing: 1 });
    expect(index.totals).toMatchObject({ standards: 3, clauses: 12, build: 10, partial: 0, missing: 2, gaps: 2 });
  });

  it('否定对照：缺标准 / 非法档位都要被 parse 拒绝', () => {
    expect(() => parseVerdictsIndex('{}')).toThrow(/schemaVersion/);
    expect(() =>
      parseVerdictsIndex(
        JSON.stringify({ schemaVersion: 1, generatedBy: 'x', standards: [{ standard: { id: 'x' }, clauses: [] }] }),
      ),
    ).toThrow(/没有条款/);
    expect(() =>
      parseVerdictsIndex(
        JSON.stringify({
          schemaVersion: 1,
          generatedBy: 'x',
          standards: [
            {
              standard: { id: 'x' },
              clauses: [{ clauseId: 'c', title: 't', tier: 'covered', steps: [] }],
            },
          ],
        }),
      ),
    ).toThrow(/tier=covered 非法/);
  });
});

/**
 * 一个块名能否落到真实块身份上：活动块（block-index）、原生核心块、已降格的复合块。
 *
 * 第三档的存在理由：`src/blocks/deprecated.ts` 写明了被下沉的块**没有删除**——ID 仍注册、
 * 已保存的工作区照旧加载、生成器都还在，只是不出现在工具箱、也不再计入活动块清单
 * （`ALL_BLOCK_TYPES` 剔除 `DEPRECATED_BLOCK_TYPES`）。所以它们本来就不该出现在
 * block-index 里，而「不在索引里」并不等于「界面显示不存在的块」。
 *
 * 2026-12-01：分层（`mode_ecb_encrypt` / `mode_cbc_encrypt`）与整段吸收
 * （`ccm_encrypt` / `ccm_decrypt` / `cmac_mac`）下沉成 `demos/procedures/*.json` 的过程之后，
 * p4 的 9 条步骤仍点名它们。**不重写裁决夹具**：那是 2026-11-23 的签核包
 * （`experiments/ai-helper-2026-11-14/p4/SIGNOFF-REVIEW-2026-11-23.md`），
 * `clauseFingerprint` 已经把 `steps[].blocks` 算进指纹，改一个块名就让第 4 节留档的指纹
 * 与面板对不上，而「这段现在由哪些基元搭出」是新结论、没有人复核过。
 *
 * 代价说清楚：这一档只证明「块身份真的存在、且登记表能给出替代链与等效演示」，
 * 不证明它还在工具箱里。面板目前仍只显示块 ID（组件已到 R-FILE-01 的 499 行，
 * 加注记要先拆文件），所以读者看不出它已降格——这一条记为待办，不在本门禁里假装解决。
 */
function unresolvedBlocks(blocks: string[]): string[] {
  return blocks.filter((block) => {
    if (blockTypes.has(block) || NATIVE_CORE_BLOCKS.has(block)) return false;
    const entry = DEPRECATED_BLOCKS[block];
    return !entry || !entry.replacement.trim() || !entry.demo.trim();
  });
}

describe('裁决索引：块与锚点都能落地', () => {
  it('每一步点名的块都能落到块索引、原生核心块或已降格的登记身份上', () => {
    const missing: string[] = [];
    const sunk = new Set<string>();
    for (const standard of index.standards) {
      for (const clause of standard.clauses) {
        for (const step of clause.steps) {
          for (const block of unresolvedBlocks(step.blocks)) {
            missing.push(`${standard.standard.id}/${clause.clauseId}/${step.id}: ${block}`);
          }
          for (const block of step.blocks) {
            if (!blockTypes.has(block) && !NATIVE_CORE_BLOCKS.has(block)) sunk.add(block);
          }
        }
      }
    }
    expect(missing).toEqual([]);
    // 覆盖量钉子：降格面缩水（夹具被改成基元）或新增夹具点名别的降格块时直接红。
    // 4 → 2（2026-12-02）：CMAC 的两处 CBC 链与 `L = E_K(0^b)` 已按 `deprecated.ts` 的替代链
    // 改写成基元（`data_bytes_slice` → `data_bytes_xor` → `aes_encrypt_block`），因为
    // `mode_cbc_encrypt` / `mode_ecb_encrypt` 在工具箱里已经取不到，继续拿它们当证据等于
    // 拿一个用户拼不出来的块自证。剩下两条是 CCM 的整段吸收身份（§6.1/§6.2），它们本来就不在
    // 工具箱，作为「这块降格为过程」的标记保留。
    expect([...sunk].sort()).toEqual(['ccm_decrypt', 'ccm_encrypt']);
    // 登记表里的替代链与等效演示必须真的能查到，否则「已降格」只是把名字换个地方藏起来。
    for (const block of sunk) expect(existsSync(join(ROOT, DEPRECATED_BLOCKS[block].demo)), block).toBe(true);
  });

  it('阴性对照：拼错的块名不会被登记表放过', () => {
    // 这一条守的是本门禁自己的判据——放宽到「已降格」档之后，错字仍必须红。
    expect(unresolvedBlocks(['mode_cbc_encrypt'])).toEqual([]);
    expect(unresolvedBlocks(['mode_cbc_encryp'])).toEqual(['mode_cbc_encryp']);
    expect(unresolvedBlocks(['ccm_encryptt'])).toEqual(['ccm_encryptt']);
    expect(unresolvedBlocks(['cmac_mach'])).toEqual(['cmac_mach']);
  });

  it('锚点指向的文档存在，行号在文件范围内', () => {
    const problems: string[] = [];
    for (const standard of index.standards) {
      for (const clause of standard.clauses) {
        for (const anchor of clause.anchors) {
          const path = join(ROOT, anchor.click.doc);
          if (!existsSync(path)) {
            problems.push(`${clause.clauseId}/${anchor.section}: 文档不存在 ${anchor.click.doc}`);
            continue;
          }
          const lineCount = readFileSync(path, 'utf8').split('\n').length;
          const end = anchor.click.line_end ?? anchor.click.line_start;
          if (anchor.click.line_start < 1 || end > lineCount) {
            problems.push(`${clause.clauseId}/${anchor.section}: L${anchor.click.line_start}–L${end} 超出 ${lineCount} 行`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('锚点行区间文案与深链格式', () => {
    expect(anchorLineLabel({ section: '1', click: { doc: 'a.md', line_start: 12 } })).toBe('L12');
    expect(anchorLineLabel({ section: '1', click: { doc: 'a.md', line_start: 12, line_end: 40 } })).toBe('L12–L40');
    const plan = planDocLine('docs/standards/fips180-4-SHA2/00-Standard-Source.md', 886, '/editor/3');
    expect(plan).toEqual({
      kind: 'navigate',
      href: '/editor/3#/docs?doc=%2Fdocs%2Fstandards%2Ffips180-4-SHA2%2F00-Standard-Source.md&line=886',
    });
  });

  it('每份标准都写明了来源钉死信息（标准号 + 校验日期）', () => {
    for (const standard of index.standards) {
      expect(standard.standard.id).toBeTruthy();
      expect(standard.standard.source_checked_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(standard.inputs.anchorsSource?.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('loadVerdictsIndex 返回同一份数据（懒加载路径可用）', async () => {
    const loaded = await loadVerdictsIndex();
    expect(loaded.totals).toEqual(index.totals);
  });
});
