// @vitest-environment node
/**
 * 缺块信号与证据报告的回归。
 *
 * 钉住四件事：
 *   1. 计数口径：`semantic-drift` 不算缺块（块已经出来了，只是语义有差），同一来源里
 *      重复的证据只算一条；
 *   2. 哈希口径：浏览器 `crypto.subtle` 与脚本 `node:crypto` 对同一串算出的 sha256
 *      必须相同——不同就是去重键裂成两套，幂等就假了；
 *   3. 报告是证据不是 ticket：`expectedBlock` 恒为 null，序列化稳定，结构可校验；
 *   4. 既有收件箱的 7 条 ticket 在本轮把哈希口径收进共享函数之后仍然自洽。
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  buildMissingBlockReport,
  collectMissingBlockSignals,
  missingBlockSignalKey,
  parseMissingBlockReport,
  reportFileName,
  serializeMissingBlockReport,
  sha256Hex,
} from '@/services/ai-helper/missing-block-signals';
import { evidenceHashInput, normalizeEvidence, ticketId } from '@/services/ai-helper/missing-block-ticket';

const ROOT = process.cwd();
const INBOX = resolve(ROOT, 'experiments/ai-helper-2026-11-14/inbox');

const nodeDigest = (text: string): Promise<string> =>
  Promise.resolve(createHash('sha256').update(text, 'utf8').digest('hex'));

describe('缺块信号', () => {
  it('semantic-drift 不算缺块，其余三类都算', () => {
    const signals = collectMissingBlockSignals('a.c', [
      { text: 'x = 1', reason: 'semantic-drift' },
      { text: 'y = a & b', reason: 'unresolved', line: 3 },
      { text: 'def f()', reason: 'foreign-code' },
      { text: 'z = [i for i in r]', reason: 'unsupported', line: 5 },
    ]);
    expect(signals.map((signal) => signal.reason)).toEqual(['unresolved', 'foreign-code', 'unsupported']);
  });

  it('同一来源里同一行同一句只算一条；不同文件各算一条', () => {
    const duplicated = collectMissingBlockSignals('a.c', [
      { text: 'y = a & b', reason: 'unresolved', line: 3 },
      { text: 'y = a & b', reason: 'unresolved', line: 3 },
    ]);
    expect(duplicated).toHaveLength(1);
    const twoFiles = [
      ...collectMissingBlockSignals('a.c', [{ text: 'y = a & b', reason: 'unresolved', line: 3 }]),
      ...collectMissingBlockSignals('b.c', [{ text: 'y = a & b', reason: 'unresolved', line: 3 }]),
    ];
    expect(twoFiles).toHaveLength(2);
  });
});

describe('哈希口径', () => {
  it('evidenceHashInput 是 kind|locator|规范化原文', () => {
    expect(evidenceHashInput('code-ref', 'a.c', ' x   =  1\n')).toBe('code-ref|a.c|x = 1');
  });

  it('浏览器 sha256Hex 与 node:crypto 逐位相同', async () => {
    for (const text of ['', 'abc', evidenceHashInput('code-ref', 'a.c', 'y = a & b')]) {
      expect(await sha256Hex(text)).toBe(await nodeDigest(text));
    }
  });

  it('既有 7 条 ticket 的来源哈希在共享口径下仍自洽', () => {
    const files = readdirSync(INBOX).filter((name) => name.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const ticket = JSON.parse(readFileSync(resolve(INBOX, name), 'utf8')) as {
        id: string;
        semanticTag: string;
        source: { kind: string; file: string; excerpt: string; hash: string };
      };
      const recomputed = createHash('sha256')
        .update(evidenceHashInput('code-ref', ticket.source.file, ticket.source.excerpt), 'utf8')
        .digest('hex');
      expect(recomputed, `${name} 的 hash 口径变了`).toBe(ticket.source.hash);
      expect(ticketId(ticket.semanticTag, ticket.source.hash)).toBe(ticket.id);
    }
  });
});

describe('证据报告', () => {
  const signals = collectMissingBlockSignals('ref.c', [
    { text: 'for (i = 0; i < n; i++)', reason: 'unresolved', line: 12, detail: '不支持的语句：For' },
    { text: 'a & b', reason: 'semantic-drift', line: 3 },
  ]);

  it('报告条目带 64 位哈希、expectedBlock 为 null、标签为 kebab-case', async () => {
    const report = await buildMissingBlockReport(signals, { digest: sha256Hex, now: new Date('2026-11-19T12:00:00Z') });
    expect(report.total).toBe(1);
    const [item] = report.items;
    expect(item.semanticTag).toBe('missing-unresolved');
    expect(item.expectedBlock).toBeNull();
    expect(item.source.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(item.source.hash).toBe(
      createHash('sha256').update(evidenceHashInput('code-ref', 'ref.c', 'for (i = 0; i < n; i++)'), 'utf8').digest('hex'),
    );
    expect(item.summary.startsWith('ref.c:12 ')).toBe(true);
  });

  it('同一批信号导两次逐字节相同（generatedAt 固定）', async () => {
    const now = new Date('2026-11-19T12:00:00Z');
    const first = serializeMissingBlockReport(await buildMissingBlockReport(signals, { digest: sha256Hex, now }));
    const second = serializeMissingBlockReport(await buildMissingBlockReport(signals, { digest: sha256Hex, now }));
    expect(second).toBe(first);
    expect(reportFileName(now.toISOString())).toBe('missing-block-report-2026-11-19T12-00-00.json');
  });

  it('结构校验：浏览器导出可以过，坏哈希 / 空摘要会被指名', async () => {
    const report = await buildMissingBlockReport(signals, { digest: sha256Hex });
    expect(parseMissingBlockReport(report).ok).toBe(true);

    const badHash = structuredClone(report) as unknown as { items: Array<{ source: { hash: string } }> };
    badHash.items[0].source.hash = 'not-a-hash';
    const rejected = parseMissingBlockReport(badHash);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.problems.map((problem) => problem.field)).toContain('items[0].source.hash');
  });

  it('维护者补齐 expectedBlock 后结构校验放行（入库路径）', async () => {
    const report = await buildMissingBlockReport(signals, { digest: sha256Hex });
    const filled = structuredClone(report) as unknown as {
      items: Array<{ expectedBlock: unknown }>;
    };
    filled.items[0].expectedBlock = {
      name: 'proposed_for_statement',
      inputs: [],
      outputs: [],
      codeShape: '生成 C 的 for 循环（起始/终止/步长三段）',
    };
    expect(parseMissingBlockReport(filled).ok).toBe(true);
  });
});

describe('规范化', () => {
  it('normalizeEvidence 折叠空白，哈希输入不因排版差异漂移', () => {
    expect(normalizeEvidence('  a  &  b\n')).toBe('a & b');
  });
});

/**
 * 模型说法（`modelNote`）：B 线「让模型解释」的结果可以附进报告，但**它不是证据**。
 *
 * 三条钉点，对应三处一旦放松就会出事的边界：
 *   1. 不改变 `expectedBlock`（仍为 null）——模型给不出可验证的端口签名，
 *      签名的正确性没有任何离线判据；
 *   2. 不进哈希、不进去重键——同一条证据无论有没有模型说法，id 都一样；
 *   3. 没带上就与原来逐字节相同——用户没点解释时，报告一个字都不该变。
 */
describe('模型说法：可附进报告，但不是证据', () => {
  const SIG = collectMissingBlockSignals('ref.c', [
    { text: 'for (i = 0; i < n; i++)', reason: 'unresolved', line: 12, detail: '不支持的语句：For' },
  ]);

  it('带上 modelNote 时 expectedBlock 仍为 null，且 self-report 为 model', async () => {
    const note = {
      source: 'model' as const,
      intent: '按字节做列混合',
      missingPrimitive: 'GF(2^8) 乘常数',
      whyUnsupported: '没有对应原语',
    };
    const report = await buildMissingBlockReport(SIG, {
      digest: sha256Hex,
      modelNotes: { [missingBlockSignalKey(SIG[0])]: note },
    });
    const [item] = report.items;
    expect(item.modelNote).toEqual(note);
    // 关键：模型说法不能顶替期望块签名
    expect(item.expectedBlock).toBeNull();
  });

  it('模型说法不进哈希、不进去重键：id 与不带说法时相同', async () => {
    const without = await buildMissingBlockReport(SIG, { digest: sha256Hex });
    const withNote = await buildMissingBlockReport(SIG, {
      digest: sha256Hex,
      modelNotes: {
        [missingBlockSignalKey(SIG[0])]: {
          source: 'model',
          intent: 'a',
          missingPrimitive: 'b',
          whyUnsupported: 'c',
        },
      },
    });
    expect(withNote.items[0].source.hash).toBe(without.items[0].source.hash);
    expect(ticketId(withNote.items[0].semanticTag, withNote.items[0].source.hash)).toBe(
      ticketId(without.items[0].semanticTag, without.items[0].source.hash),
    );
  });

  it('不带说法时序列化与原来逐字节相同（没点解释就一个字都不变）', async () => {
    const now = new Date('2026-11-19T12:00:00Z');
    const plain = serializeMissingBlockReport(await buildMissingBlockReport(SIG, { digest: sha256Hex, now }));
    const empty = serializeMissingBlockReport(
      await buildMissingBlockReport(SIG, { digest: sha256Hex, now, modelNotes: {} }),
    );
    expect(empty).toBe(plain);
    expect(plain).not.toContain('modelNote');
  });

  it('结构校验：带了说法仍可过；source 不是 model 会被指名拒收', async () => {
    const report = await buildMissingBlockReport(SIG, {
      digest: sha256Hex,
      modelNotes: {
        [missingBlockSignalKey(SIG[0])]: {
          source: 'model',
          intent: 'a',
          missingPrimitive: 'b',
          whyUnsupported: '',
        },
      },
    });
    expect(parseMissingBlockReport(report).ok).toBe(true);

    const forged = structuredClone(report) as unknown as { items: Array<{ modelNote: { source: string } }> };
    forged.items[0].modelNote.source = 'human';
    const rejected = parseMissingBlockReport(forged);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.problems.map((problem) => problem.field)).toContain('items[0].modelNote.source');
  });

  it('说法对不上任何信号时静默丢弃（不给上一份代码的缺口安话）', async () => {
    const report = await buildMissingBlockReport(SIG, {
      digest: sha256Hex,
      modelNotes: {
        'unresolved|ref.c|12|别的代码': {
          source: 'model',
          intent: 'a',
          missingPrimitive: 'b',
          whyUnsupported: 'c',
        },
      },
    });
    expect(report.items[0].modelNote).toBeUndefined();
  });
});
