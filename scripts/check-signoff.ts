/**
 * A 线签核导出件的复核：`experiments/ai-helper-2026-11-14/p4/signoff/*.json`。
 *
 * 为什么需要它：签核记录只存浏览器 localStorage，仓库里取不到证；导出件是唯一能提交、
 * 能复核的形态。但「导出过」不等于「还作数」——产物重生成、原文改写、试点工程重搭、
 * 向量结论翻转，任何一项都会让旧签核失效。这个脚本把导出件按**当前**裁决索引重算指纹，
 * 逐条给出 `match` / `stale`，有不符就退出码 1。
 *
 * 判据（缺一不可，任一不满足即 fail）：
 *   - 导出件的 `indexFingerprint` 与当前索引一致（中间重生成过产物就不能算数）；
 *   - 每条记录的 `fingerprint` 与当前 `clauseFingerprint(clause, pilot)` 一致；
 *   - 记录里的条款在索引里仍然存在（条款被删/改名就是漂移）。
 *
 * 用法：`node dist-verify/track-signoff/check-signoff.js [目录]`（默认 p4/signoff）。
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { clauseFingerprint, indexFingerprint } from '@/services/ai-helper/signoff';
import { parseVerdictsIndex } from '@/services/ai-helper/verdicts';

const ROOT = process.cwd();

/** 索引指纹是「path:sha256」的有序长串，日志里只显示它的短摘要，避免把整串打出来。 */
const short = (value: string): string =>
  createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12);
const DEFAULT_DIR = 'experiments/ai-helper-2026-11-14/p4/signoff';
const INDEX_PATH = 'src/services/ai-helper/verdicts-index.json';

interface ExportedRecord {
  standardId: string;
  clauseId: string;
  decision: string;
  operator: string;
  at: string;
  fingerprint: string;
  currentFingerprint?: string;
  fingerprintMatches?: boolean;
}

interface ExportFile {
  schemaVersion: number;
  exportedAt: string;
  indexFingerprint: string;
  recordedIndexFingerprint: string;
  records: ExportedRecord[];
}

const dir = resolve(ROOT, process.argv[2] ?? DEFAULT_DIR);
if (!existsSync(dir)) {
  // 还没人签过：不是错误，但要说清「这里应当放什么」。
  console.log(`SIGNOFF_CHECK empty（${process.argv[2] ?? DEFAULT_DIR} 不存在，暂无签核导出件）`);
  process.exit(0);
}

const index = parseVerdictsIndex(readFileSync(resolve(ROOT, INDEX_PATH), 'utf8'));
const currentIndexFingerprint = indexFingerprint(index);
const lookup = new Map<string, { fingerprint: string; title: string }>();
for (const standard of index.standards) {
  for (const clause of standard.clauses) {
    lookup.set(`${standard.standard.id}/${clause.clauseId}`, {
      fingerprint: clauseFingerprint(clause, standard.pilot ?? null),
      title: clause.title,
    });
  }
}

const files = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .sort();
if (!files.length) {
  console.log(`SIGNOFF_CHECK empty（${dir} 下没有 .json）`);
  process.exit(0);
}

let errors = 0;
let checked = 0;
for (const name of files) {
  const path = join(dir, name);
  const book = JSON.parse(readFileSync(path, 'utf8')) as ExportFile;
  if (book.schemaVersion !== 1) {
    console.error(`SIGNOFF_CHECK ${name} schemaVersion=${String(book.schemaVersion)}，只认 1`);
    errors += 1;
    continue;
  }
  const indexMatches = book.indexFingerprint === currentIndexFingerprint;
  if (!indexMatches) {
    console.error(`SIGNOFF_CHECK ${name} 产物已重生成：导出时 ${short(book.indexFingerprint)}… ≠ 当前 ${short(currentIndexFingerprint)}…`);
    errors += 1;
  }
  for (const record of book.records) {
    checked += 1;
    const key = `${record.standardId}/${record.clauseId}`;
    const found = lookup.get(key);
    if (!found) {
      console.error(`SIGNOFF_CHECK ${name} ${key} 条款已不在索引里（漂移）`);
      errors += 1;
      continue;
    }
    const match = found.fingerprint === record.fingerprint;
    console.log(
      `SIGNOFF_RECORD ${record.standardId}/${record.clauseId} ${record.decision} operator=${record.operator} at=${record.at} ${match ? 'match' : 'stale'}`,
    );
    if (!match) {
      console.error(`SIGNOFF_CHECK ${name} ${key} 指纹不符：记录 ${record.fingerprint.slice(-8)} ≠ 当前 ${found.fingerprint.slice(-8)}（原文/试点/向量变过）`);
      errors += 1;
    }
  }
}

console.log(
  `SIGNOFF_CHECK_SUMMARY files=${files.length} records=${checked} index=${short(currentIndexFingerprint)} errors=${errors}`,
);
if (errors) process.exitCode = 1;