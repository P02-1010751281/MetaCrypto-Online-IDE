/**
 * B 线的分母：把一组**公有领域单文件 C 实现**逐份跑过产品侧反翻译管线
 * （`cSourceToWorkspace`），统计「哪些构造挡住了多少文件」。
 *
 * 为什么要有它：`reverse/c/` 已有 57 个构造级单测与 6 份自选切片，但「能转多少真实代码」
 * 没有分母——9k 行代码给不出一个通过率，切片优先级只能靠手感。这里的分母是 8 份未裁剪的
 * 真实实现（哈希 / 分组密码 / 单文件密码库），判据只有一条：**同一份源文件，产品管线给出
 * 什么诊断**。不做人工「转出/部分/拒绝」判定——诊断层已经分好类（`unsupported` vs
 * `semantic-drift`），人工再记一遍只会引入口径漂移。
 *
 * 输出：`p4/denominator/out.json` + 一张按「挡住多少文件」排序的表。
 * 用法：`npm run reverse:denominator`
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';

const ROOT = process.cwd();
const MANIFEST = 'experiments/ai-helper-2026-11-14/p4/denominator/manifest.json';
const OUT = 'experiments/ai-helper-2026-11-14/p4/denominator/out.json';

interface SampleEntry {
  id: string;
  file: string;
  /** `{ as, file }`：`as` 是源文件里 `#include "…"` 的写法，`file` 是本地副本路径。 */
  includes: Array<{ as: string; file: string }>;
  upstream: string;
  license: string;
  provenance: string;
  note?: string;
  sha256?: string;
}

/**
 * 诊断分两层记，因为序列化会丢掉构造码：
 *   - `parseC` 的 `CDiagnostic` 带 `code`（`struct-array` / `multi-dim-array` / `pointer` …），
 *     这是「哪个构造挡住了」的唯一机器可读来源——序列化只保留 `reason` 与文案；
 *   - 产品管线（`cSourceToWorkspace`）会按已承接的掩码/转换过滤掉一部分诊断，所以它给出的
 *     `unsupported` 数才是用户会看到的数。两个数都报，不混成一个。
 */
interface ParsedDiagnostic {
  line: number;
  kind: string;
  code: string;
  message: string;
}

interface ProductDiagnostic {
  reason?: string;
  line?: number;
  detail?: string;
}

interface SampleResult {
  id: string;
  file: string;
  lines: number;
  sha256: string;
  hashedOk: boolean;
  /** 解析阶段直接失败时的原因（此时没有任何块产出）。 */
  error?: string;
  blocks: number;
  functions: number;
  /** 源文件里解析到的函数个数：`functions / parsedFunctions` 就是这一份的转出比。 */
  parsedFunctions: number;
  topLevel: number;
  /** 已落成块的比例参考：非终结块数 / 源文件行数，仅用于排序展示。 */
  /** 产品管线过滤后用户会看到的 unsupported 条数。 */
  unsupported: number;
  /** 解析层原始 unsupported 条数（构造码的口径）。 */
  parseUnsupported: number;
  drift: number;
  codes: Record<string, number>;
  verdict: 'converted' | 'partial' | 'rejected';
}

/**
 * 把 `parse-error` 按文案细分。
 *
 * 为什么不再往里加产品代码：诊断码是产品侧的「构造标识」，粒度到 `struct-array` 这一层；
 * 但解析中断那几条（`parse-error`）把成因压在文案里，分母要能排序就必须拆开。这里只做
 * **只读的文案分类**，不改产品诊断，也不把分类结果反写进产品。
 */
function parseErrorSubCode(message: string | undefined): string {
  const text = message ?? '';
  if (/预处理行未展开：#include </.test(text)) return 'preprocessor/system-header';
  if (/预处理行未展开/.test(text)) return 'preprocessor/local-include';
  if (/无法识别声明类型/.test(text)) return 'parse-error/unknown-decl-type';
  if (/顶层声明解析中断/.test(text)) return 'parse-error/top-level-decl';
  if (/签名\/声明解析中断/.test(text)) return 'parse-error/signature-break';
  if (/语句解析中断/.test(text)) return 'parse-error/statement-break';
  return 'parse-error/other';
}

const manifestPath = resolve(ROOT, MANIFEST);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { samples: SampleEntry[] };
const baseDir = dirname(manifestPath);

const results: SampleResult[] = [];
const shaMismatch: string[] = [];

for (const sample of manifest.samples) {
  const text = readFileSync(resolve(baseDir, sample.file), 'utf8');
  const digest = createHash('sha256').update(text, 'utf8').digest('hex');
  const hashedOk = !sample.sha256 || sample.sha256 === digest;
  if (!hashedOk) shaMismatch.push(`${sample.id}: 清单 ${sample.sha256?.slice(0, 12)} ≠ 实际 ${digest.slice(0, 12)}`);

  // 键必须是源文件里 `#include "…"` 的**原样写法**：includeMapFor 只按这个键查表，
  // 用本地副本名当键会静默不展开，把「结构体在头文件里」算成「不认识的类型」（实测踩过）。
  const includes = new Map<string, string>();
  for (const include of sample.includes ?? []) {
    includes.set(include.as, readFileSync(resolve(baseDir, include.file), 'utf8'));
  }

  const result = cSourceToWorkspace(text, { includes, fileName: sample.file.split('/').pop() ?? sample.file });

  // 构造码：来自解析层的诊断（带 code），这是「哪个构造挡住」的唯一机器可读来源。
  // 口径：用**产品管线自己**回吐的解析诊断（含 `#include` 展开与全部选项），
  // 而不是拿 parseC 裸跑——裸跑不展开 include，会把「结构体定义在头文件里」算成
  // 「不认识的类型」，那是假红（2026-12-01 实测踩过）。
  const parsedDiagnostics = result.diagnosticCodes ?? [];
  const codes: Record<string, number> = {};
  let parseUnsupported = 0;
  let drift = 0;
  for (const item of parsedDiagnostics as ParsedDiagnostic[]) {
    if (item.kind === 'unsupported') {
      parseUnsupported += 1;
      const code =
        item.code === 'parse-error' || item.code === 'preprocessor'
          ? parseErrorSubCode(item.message)
          : item.code;
      codes[code] = (codes[code] ?? 0) + 1;
    } else if (item.kind === 'semantic-drift') {
      drift += 1;
      codes[`drift:${item.code}`] = (codes[`drift:${item.code}`] ?? 0) + 1;
    }
  }
  // 产品读数：管线过滤后用户实际会看到的 unsupported 条数。
  const surfaced = (result.state.diagnostics ?? []) as ProductDiagnostic[];
  const unsupported = surfaced.filter((item) => item.reason === 'unsupported' || item.reason === 'foreign-code').length;
  const blocks = result.state.blocks.blocks.length;
  // 判据：解析都没过（error）或一块没落 = rejected；落了块但还有构造没接住 = partial。
  const verdict: SampleResult['verdict'] = result.error || blocks === 0 ? 'rejected' : parseUnsupported > 0 ? 'partial' : 'converted';
  results.push({
    id: sample.id,
    file: sample.file,
    lines: text.split(/\r?\n/).length,
    sha256: digest,
    hashedOk,
    error: result.error,
    blocks,
    functions: result.functions,
    parsedFunctions: result.parsedFunctions ?? 0,
    topLevel: result.topLevel,
    unsupported,
    parseUnsupported,
    drift,
    codes,
    verdict,
  });
}

// 构造 → 挡住多少文件（分母的核心读数：一份构造挡住几个文件，比「出现几次」更能排优先级）。
const byCode = new Map<string, { files: string[]; occurrences: number }>();
for (const result of results) {
  for (const [code, count] of Object.entries(result.codes)) {
    const entry = byCode.get(code) ?? { files: [], occurrences: 0 };
    entry.files.push(result.id);
    entry.occurrences += count;
    byCode.set(code, entry);
  }
}
const codes = [...byCode.entries()]
  .map(([code, entry]) => ({ code, files: entry.files.length, occurrences: entry.occurrences, samples: entry.files }))
  .sort((a, b) => b.files - a.files || b.occurrences - a.occurrences);

const summary = {
  generatedBy: 'scripts/ai-helper-c-denominator.ts',
  manifest: MANIFEST,
  pipeline: 'cSourceToWorkspace（产品侧，不是 p3/lib/c-parse.mjs）',
  samples: results.length,
  converted: results.filter((item) => item.verdict === 'converted').length,
  partial: results.filter((item) => item.verdict === 'partial').length,
  rejected: results.filter((item) => item.verdict === 'rejected').length,
  blocks: results.reduce((sum, item) => sum + item.blocks, 0),
  lines: results.reduce((sum, item) => sum + item.lines, 0),
  parsedFunctions: results.reduce((sum, item) => sum + item.parsedFunctions, 0),
  functions: results.reduce((sum, item) => sum + item.functions, 0),
  unsupported: results.reduce((sum, item) => sum + item.unsupported, 0),
  parseUnsupported: results.reduce((sum, item) => sum + item.parseUnsupported, 0),
  shaMismatch,
};

writeFileSync(resolve(ROOT, OUT), `${JSON.stringify({ summary, codes, results }, null, 2)}\n`);

for (const result of results) {
  console.log(
    `C_DENOM ${result.id.padEnd(17)} lines=${String(result.lines).padStart(5)} blocks=${String(result.blocks).padStart(4)} fns=${String(result.functions).padStart(3)}/${String(result.parsedFunctions).padStart(3)} parse=${String(result.parseUnsupported).padStart(3)} shown=${String(result.unsupported).padStart(3)} drift=${String(result.drift).padStart(2)} ${result.verdict}${result.hashedOk ? '' : ' SHA-MISMATCH'}${result.error ? ` error=${result.error}` : ''}`,
  );
}
console.log(`C_DENOM_CODES total=${codes.length}`);
for (const entry of codes) {
  console.log(
    `C_DENOM_CODE ${entry.code.padEnd(28)} files=${String(entry.files).padStart(2)}/${results.length} occurrences=${String(entry.occurrences).padStart(3)}  ${entry.samples.join(', ')}`,
  );
}
console.log(
  `C_DENOM_SUMMARY samples=${summary.samples} converted=${summary.converted} partial=${summary.partial} rejected=${summary.rejected} blocks=${summary.blocks} lines=${summary.lines} fns=${summary.functions}/${summary.parsedFunctions} parseUnsupported=${summary.parseUnsupported} shown=${summary.unsupported} shaMismatch=${shaMismatch.length}`,
);
if (shaMismatch.length) process.exitCode = 1;