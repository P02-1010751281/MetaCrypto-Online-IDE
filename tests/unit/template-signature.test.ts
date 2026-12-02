/**
 * 模板签名（`template-signature.ts`）与它在检索里的行为。
 *
 * 背景：模板块是定义块（BODY/RETURN 都 `setCheck(null)`），没有类型化插槽；
 * 「输入 Bytes / 输出 Bytes」这类筛选只能按**函数签名**判。签名只进过滤、不进打分——
 * 这一点必须单独钉住，否则改 `TERM_FIELDS` 时会把签名悄悄送进打分。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DOMAIN_TO_CHECK,
  TEMPLATE_RETURNS,
  templateSignature,
} from '@/blocks/procedure/blocks/template-signature';
import { scoreBlock, search, type BlockIndex, type IndexEntry } from '@/services/ai-helper/block-search';
import { buildTerms } from '@/services/ai-helper/search-terms';
import { PARAM_TYPE_MAP } from '@/services/ai-helper/typecheck';

const ROOT = resolve(__dirname, '../..');
const INDEX = JSON.parse(
  readFileSync(resolve(ROOT, 'src/services/ai-helper/block-index.json'), 'utf8'),
) as BlockIndex;

describe('域类型 → 契约 check 的映射', () => {
  it('只映射有 setCheck 标签的三族，其余留 null 而不是猜', () => {
    expect(DOMAIN_TO_CHECK.bytes).toBe('Bytes');
    expect(DOMAIN_TO_CHECK.int).toBe('Number');
    expect(DOMAIN_TO_CHECK.int_list).toBe('IntList');
    // seed/key/message 都可能「事实上是字节串」，但没有 setCheck 标签可对应：
    // 映射过去会让「输入 Bytes」这个筛选回答一个并不存在的插槽。
    expect(DOMAIN_TO_CHECK.seed).toBeNull();
    expect(DOMAIN_TO_CHECK.key).toBeNull();
    expect(DOMAIN_TO_CHECK.message).toBeNull();
    expect(DOMAIN_TO_CHECK.poly).toBeNull();
  });

  it('与 typecheck 的 PARAM_TYPE_MAP 同口径（两处漂移会红）', () => {
    // 模板只用到 CRYPTO_PARAM_TYPES 的 7 个域名；typecheck 的表还多三个（bigpoly/fft_poly/string）。
    // 这里只要求「模板词表里出现的键两边一致」。
    for (const key of Object.keys(DOMAIN_TO_CHECK)) {
      expect({ key, value: DOMAIN_TO_CHECK[key] ?? null }).toEqual({ key, value: PARAM_TYPE_MAP[key] ?? null });
    }
  });
});

describe('templateSignature()', () => {
  it('参数全部可映射时拼出签名，返回类型原样保留', () => {
    const signature = templateSignature('proc_mode_gcm', [
      { name: 'key', type: 'bytes' },
      { name: 'iv', type: 'int_list' },
      { name: 'aad', type: 'int_list' },
      { name: 'msg', type: 'bytes' },
    ]);
    expect(signature).toEqual({
      inputs: [
        { name: 'key', check: ['Bytes'] },
        { name: 'iv', check: ['IntList'] },
        { name: 'aad', check: ['IntList'] },
        { name: 'msg', check: ['Bytes'] },
      ],
      outputCheck: ['Bytes'],
    });
  });

  it('返回类型未声明的模板仍给输入签名，outputCheck 为空数组（= 未声明，不是 Bytes）', () => {
    const signature = templateSignature('proc_mlkem_keygen', [{ name: 'seed', type: 'bytes' }]);
    expect(signature?.outputCheck).toEqual([]);
  });

  it('Encaps 的 ret 由 pq_byte_concat 赋值，返回类型是 Bytes', () => {
    const signature = templateSignature('proc_mlkem_encaps', [
      { name: 'ek', type: 'bytes' },
      { name: 'm', type: 'bytes' },
    ]);
    expect(signature?.outputCheck).toEqual(['Bytes']);
    expect(signature?.inputs.map((input) => input.check)).toEqual([['Bytes'], ['Bytes']]);
  });

  it('参数里有未映射的域类型时整条签名缺席（不猜半条）', () => {
    expect(templateSignature('proc_pq_cbd', [{ name: 'seed', type: 'seed' }])).toBeNull();
  });

  it('没有返回声明的块不产生签名', () => {
    expect(templateSignature('not_a_template', [{ name: 'x', type: 'bytes' }])).toBeNull();
  });
});

describe('返回类型声明', () => {
  it('声明的返回类型都落在契约的 check 词表里（不引入新类型名）', () => {
    const contract = JSON.parse(
      readFileSync(resolve(ROOT, 'docs/blocks/BLOCK-IO-CONTRACT.json'), 'utf8'),
    ) as Record<string, { inputs?: Array<{ check?: unknown }>; outputCheck?: unknown }>;
    const checks = new Set<string>();
    const add = (value: unknown): void => {
      if (typeof value === 'string') checks.add(value);
      else if (Array.isArray(value)) value.filter((item): item is string => typeof item === 'string').forEach(add);
    };
    for (const entry of Object.values(contract)) {
      for (const input of entry.inputs ?? []) add(input.check);
      add(entry.outputCheck);
    }
    const declared = [...new Set(Object.values(TEMPLATE_RETURNS).flat())];
    expect(declared.length).toBeGreaterThan(0);
    expect(declared.filter((name) => !checks.has(name))).toEqual([]);
  });
});

describe('索引里的签名', () => {
  const withSignature = INDEX.blocks.filter((block) => block.signature);

  it('签名块没有同时声明插槽端口（两个面不重叠，避免同一事实两处维护）', () => {
    expect(withSignature.length).toBeGreaterThan(0);
    for (const block of withSignature) {
      expect(block.inputs).toEqual([]);
      expect(block.outputCheck).toBeNull();
    }
  });

  it('签名只覆盖已注册的模板块，不落到契约块或原生块上', () => {
    const contract = JSON.parse(
      readFileSync(resolve(ROOT, 'docs/blocks/BLOCK-IO-CONTRACT.json'), 'utf8'),
    ) as Record<string, unknown>;
    for (const block of withSignature) {
      expect(contract[block.blockType]).toBeUndefined();
    }
    // 26 个 `proc_*` 里 5 个参数含未映射域类型（3 个 `seed` + 2 个 `message`），21 个有签名。
    expect(withSignature).toHaveLength(21);
  });

  it('签名不进打分：同一块去掉签名后分数不变', () => {
    const terms = buildTerms('AES-GCM 加密');
    for (const block of withSignature.slice(0, 5)) {
      const stripped: IndexEntry = { ...block };
      delete stripped.signature;
      expect(scoreBlock(stripped, terms).score).toBe(scoreBlock(block, terms).score);
    }
  });

  it('「AES-GCM 加密」按 Bytes→Bytes 过滤时，模板进入前五（Q04 回归）', () => {
    const hits = search(INDEX, {
      inTypes: ['Bytes'],
      outTypes: ['Bytes'],
      text: 'AES-GCM 加密',
      limit: 5,
    });
    expect(hits.map((hit) => hit.blockType)).toContain('proc_mode_gcm');
  });

  it('「AES-CTR 计数器模式加密」按 Bytes→Bytes 过滤时，模板进入前五（Q05 回归）', () => {
    const hits = search(INDEX, {
      inTypes: ['Bytes'],
      outTypes: ['Bytes'],
      text: 'AES-CTR 计数器模式加密',
      limit: 5,
    });
    expect(hits.map((hit) => hit.blockType)).toContain('proc_mode_ctr');
  });

  it('命中理由区分插槽端口与函数签名', () => {
    const hit = search(INDEX, { inTypes: ['Bytes'], outTypes: [], text: 'AES-GCM 加密', limit: 5 }).find(
      (entry) => entry.blockType === 'proc_mode_gcm',
    );
    expect(hit?.matched.some((reason) => reason.source === 'signature')).toBe(true);
  });
});