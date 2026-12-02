#!/usr/bin/env node
/**
 * 人签核前的机器复核（只读）。
 *
 * 三档判据是构建期机器候选，签核由人做；签核前需要确认「这份判据自身没有漂移」。
 * 本脚本逐条复核，不重新判定标准语义：
 *   1. 条款指纹（与 src/services/ai-helper/signoff.ts 的 clauseFingerprint 同算法）；
 *   2. 锚点：行区间在原文件内，且该切片的 sha256 等于产物记录的 slice_sha256；
 *   3. 步骤点名的块：在活动契约、原生清单或已降格登记里；降格块的替代演示文件必须存在；
 *   3. 步骤：可见性取值合法、点名的块在 BLOCK-IO-CONTRACT.json 或原生核心块清单里；
 *      按脚本口径重算档位（全 canvas → build / 全 none → missing / 其余 partial）；
 *   4. 探针：connect-probe-*.json 全部 pass，并统计 blocked/allowed；
 *   5. 面板一致性：直接 import 产品侧 `signoff.ts` 的 `clauseFingerprint`，在同一份
 *      verdicts-index.json 上重算，证明「包里写的指纹 = 面板里显示的指纹」，而不是只靠
 *      「脚本里那份副本与它同算法」的肉眼比对。Node 不支持 import .ts 时如实报 skipped。
 *
 * 输出 JSON 供人签核包引用：--out <path>；--verdicts <path> 可指向一份被改坏的副本做负向验证。
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const VERDICTS = join(ROOT, 'src/services/ai-helper/verdicts-index.json');
const CONTRACT = join(ROOT, 'docs/blocks/BLOCK-IO-CONTRACT.json');
const P4_DIR = join(ROOT, 'experiments/ai-helper-2026-11-14/p4');

/** 与 scripts/check-block-contract.mjs 的 NATIVE_BLOCK_TYPES 同口径，另加裁决实际点名的原生块。 */
const NATIVE_BLOCKS = new Set([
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

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * 与 src/services/ai-helper/signoff.ts 的 clauseFingerprint 逐字同算法。
 *
 * 2026-12-01 起还绑两件东西：锚点的 `slice_sha256`（同一行区间里改写原文必须让指纹变），
 * 以及试点工程的制品/源工程/向量读数（判据说「能搭」，工程说「搭出来跑通了」）。
 */
function clauseFingerprint(clause, pilot = null) {
  const canonical = [
    clause.clauseId,
    clause.tier,
    clause.tierReason ?? '',
    clause.steps.map((step) => `${step.id}:${step.visibility}:${step.text}:${step.blocks.join(',')}`).join(';'),
    (clause.gaps ?? []).join(';'),
    (clause.claimBoundaries ?? []).join(';'),
    clause.anchors
      .map(
        (anchor) =>
          `${anchor.section}@${anchor.click.line_start}-${anchor.click.line_end ?? anchor.click.line_start}#${anchor.slice_sha256 ?? ''}`,
      )
      .join(';'),
    pilot
      ? `${pilot.sha256}|${pilot.source.sha256}|${
          pilot.vectors ? `${pilot.vectors.sha256}:${pilot.vectors.pass}:${pilot.vectors.name}` : 'no-vectors'
        }`
      : 'no-pilot',
  ].join('|');
  return [
    clause.clauseId,
    clause.tier,
    String(clause.steps.length),
    String(clause.gaps?.length ?? 0),
    String(clause.anchors.length),
    fnv1a(canonical),
  ].join('|');
}

/**
 * 产品侧的指纹函数。
 *
 * 上面那份副本只能证明「写法一样」；面板显示的是 `signoff.ts` 的真函数算出来的串。要证明
 * 签核包里写的值与面板一致，必须让真函数跑在同一份 `verdicts-index.json` 上。Node ≥ 22.6
 * 能直接 import `.ts`（类型剥离）；更老的 Node 上如实返回原因，由调用方报 skipped——
 * 校验不了就说校验不了，不把 skipped 记成通过。
 */
/**
 * 已降格为过程的块（`src/blocks/deprecated.ts` 是唯一事实源）。
 *
 * 判据不是「块还在契约里」：这些块被刻意移出活动块集合，但**仍注册**、旧工作区照旧打开。
 * 它们在条款步骤里出现是合法的，条件是替代链不悬空——登记的演示工作区必须真的存在。
 * 这一步同时给出「替代链零悬空」的可执行定义（此前这条只写在方案里，没有判据）。
 */
async function loadDeprecatedBlocks() {
  try {
    const url = pathToFileURL(join(ROOT, 'src/blocks/deprecated.ts')).href;
    const mod = await import(url);
    const entries = Object.entries(mod.DEPRECATED_BLOCKS ?? {});
    const missingDemo = entries.filter(([, entry]) => !existsSync(join(ROOT, entry.demo)));
    return { table: new Map(entries), reason: null, missingDemo };
  } catch (error) {
    return { table: new Map(), reason: error.message, missingDemo: [] };
  }
}

async function loadProductFingerprint() {
  try {
    const url = pathToFileURL(join(ROOT, 'src/services/ai-helper/signoff-fingerprint.ts')).href;
    const module = await import(url);
    if (typeof module.clauseFingerprint !== 'function') {
      return { fn: null, reason: 'signoff.ts 未导出 clauseFingerprint' };
    }
    return { fn: module.clauseFingerprint, reason: null };
  } catch (error) {
    return { fn: null, reason: `当前 Node（${process.version}）无法 import .ts：${error.message}` };
  }
}

function checkAnchors(clause) {
  return clause.anchors.map((anchor) => {
    const path = join(ROOT, anchor.click.doc);
    const problems = [];
    let lines = [];
    try {
      lines = readFileSync(path, 'utf8').split('\n');
    } catch {
      problems.push('文件不存在');
    }
    const start = anchor.click.line_start;
    const end = anchor.click.line_end ?? start;
    if (lines.length) {
      if (start < 1 || end > lines.length || start > end) problems.push(`行区间越界（文件 ${lines.length} 行）`);
      else {
        const slice = lines.slice(start - 1, end).join('\n');
        const got = sha256(slice);
        if (anchor.slice_sha256 && got !== anchor.slice_sha256) problems.push(`切片 sha256 不符：${got}`);
        if (anchor.heading) {
          const window = lines.slice(Math.max(0, start - 4), end + 2).join('\n');
          if (!window.toLowerCase().includes(anchor.heading.toLowerCase())) problems.push(`邻近文本找不到标题「${anchor.heading}」`);
        }
      }
    }
    return { section: anchor.section, doc: anchor.click.doc, start, end, heading: anchor.heading ?? null, problems };
  });
}

const tiers = (clause) => {
  const visibilities = clause.steps.map((step) => step.visibility);
  const allCanvas = visibilities.every((v) => v === 'canvas');
  const allNone = visibilities.every((v) => v === 'none');
  return { expected: allCanvas ? 'build' : allNone ? 'missing' : 'partial', allCanvas, allNone };
};

function checkSteps(clause, contractTypes, deprecated) {
  const problems = [];
  const notes = [];
  for (const step of clause.steps) {
    if (!['canvas', 'internal', 'none'].includes(step.visibility)) problems.push(`${step.id}: 未知可见性 ${step.visibility}`);
    if (step.visibility === 'canvas' && step.blocks.length === 0) problems.push(`${step.id}: canvas 步骤没有块`);
    if (step.visibility === 'none' && step.blocks.length > 0) {
      // 组合导航页的写法：整段过程被一个端点块吸收，步骤本身不记画布可见。missing 档允许，
      // 记成 note 供签核人确认「这个端点块确实覆盖了这一步」；其它档位视为可疑。
      if (clause.tier === 'missing') notes.push(`${step.id}: none 但点名 ${step.blocks.join(',')}（按「整段被端点吸收」记录）`);
      else problems.push(`${step.id}: none 步骤却点名了块 ${step.blocks.join(',')}`);
    }
    for (const block of step.blocks) {
      if (contractTypes.has(block) || NATIVE_BLOCKS.has(block)) continue;
      const sunk = deprecated.get(block);
      if (sunk) {
        // 降格块仍注册、旧工作区仍能开：问题只在于「替代演示指向的文件必须存在」。
        notes.push(`${step.id}: ${block} 已降格为过程，替代演示 ${sunk.demo}`);
        continue;
      }
      problems.push(`${step.id}: 块 ${block} 不在契约、原生清单或已降格登记里`);
    }
  }
  const engine = tiers(clause);
  if (engine.expected !== clause.tier) problems.push(`档位口径不符：按步骤应为 ${engine.expected}，产物是 ${clause.tier}`);
  return { problems, notes, expectedTier: engine.expected };
}

/** 步骤 note 里点名的探针（支持 `last-mask-*` 这种前缀通配），必须真的存在于探针产物。 */
function checkProbeMentions(clause, probeIds) {
  const problems = [];
  let checked = 0;
  for (const step of clause.steps) {
    const mentioned = [...(step.note ?? '').matchAll(/探针\s+([A-Za-z0-9*_-]+)/g)].map((match) => match[1]);
    for (const token of mentioned) {
      checked += 1;
      const pattern = new RegExp(`^${token.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
      if (![...probeIds].some((id) => pattern.test(id))) problems.push(`${step.id}: note 点名的探针「${token}」不在探针产物里`);
    }
  }
  return { problems, checked };
}

function loadProbes() {
  const files = readdirSync(P4_DIR)
    .filter((name) => /^connect-probe-.*\.json$/.test(name))
    .sort();
  return files.map((name) => {
    const data = readJson(join(P4_DIR, name));
    const cases = data.cases ?? [];
    const pass = cases.filter((item) => item.pass).length;
    const blocked = cases.filter((item) => item.blocked).length;
    return {
      file: `experiments/ai-helper-2026-11-14/p4/${name}`,
      schemaVersion: data.schemaVersion,
      generatedBy: data.generatedBy,
      cases: cases.length,
      pass,
      fail: cases.length - pass,
      blocked,
      allowed: cases.length - blocked,
      ids: cases.map((item) => item.id),
      counts: data.counts ?? null,
    };
  });
}

function argValue(name) {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
}

async function main() {
  const verdictsPath = argValue('--verdicts') ? resolve(argValue('--verdicts')) : VERDICTS;
  const index = readJson(verdictsPath);
  const contract = readJson(CONTRACT);
  const contractTypes = new Set(Object.keys(contract.blocks ?? contract));
  const probes = loadProbes();
  const probeIds = new Set(probes.flatMap((probe) => probe.ids));
  const product = await loadProductFingerprint();
  const deprecated = await loadDeprecatedBlocks();
  if (deprecated.reason) {
    console.log(`DEPRECATED_TABLE skipped: ${deprecated.reason}`);
  }
  for (const [block, entry] of deprecated.missingDemo) {
    console.log(`DEPRECATED_DEMO_MISSING ${block} -> ${entry.demo}`);
  }

  const standards = index.standards.map((standard) => ({
    standardId: standard.standard.id,
    name: standard.standard.name,
    version: standard.standard.version,
    sourceCheckedAt: standard.standard.source_checked_at,
    clauses: standard.clauses.map((clause) => {
      const anchorChecks = checkAnchors(clause);
      const stepChecks = checkSteps(clause, contractTypes, deprecated.table);
      const probeMentions = checkProbeMentions(clause, probeIds);
      return {
        clauseId: clause.clauseId,
        title: clause.title,
        entryPath: clause.entryPath,
        tier: clause.tier,
        tierReason: clause.tierReason ?? null,
        evidenceLayer: clause.evidenceLayer ?? null,
        steps: clause.steps.length,
        fingerprint: clauseFingerprint(clause, standard.pilot ?? null),
        productFingerprint: product.fn ? product.fn(clause, standard.pilot ?? null) : null,
        gaps: clause.gaps ?? [],
        claimBoundaries: clause.claimBoundaries ?? [],
        anchors: anchorChecks,
        notes: stepChecks.notes,
        problems: [
          ...anchorChecks.flatMap((a) => a.problems.map((p) => `${a.section}: ${p}`)),
          ...stepChecks.problems,
          ...probeMentions.problems,
        ],
        probeMentions: probeMentions.checked,
        expectedTier: stepChecks.expectedTier,
      };
    }),
  }));

  const probeProblems = probes.filter((probe) => probe.fail > 0).map((probe) => `${probe.file}: ${probe.fail} 例失败`);

  // 包里的指纹 vs 面板里的指纹：只比「产品侧真函数也算出了同一串」。
  const parity = {
    node: process.version,
    source: 'src/services/ai-helper/signoff-fingerprint.ts',
    checked: 0,
    mismatches: [],
    skippedReason: product.reason,
  };
  if (product.fn) {
    for (const standard of standards) {
      for (const clause of standard.clauses) {
        parity.checked += 1;
        if (clause.productFingerprint !== clause.fingerprint) {
          parity.mismatches.push(`${standard.standardId}/${clause.clauseId}: 包=${clause.fingerprint} 产品=${clause.productFingerprint}`);
        }
      }
    }
  }

  const report = {
    schemaVersion: 1,
    generatedBy: 'scripts/p4-signoff-review.mjs',
    purpose: '人签核前的机器复核：判据自身是否漂移；不重新判定标准语义，语义等价仍为 unverified',
    verdictsSource: {
      path: relative(ROOT, verdictsPath) || verdictsPath,
      generatedBy: index.generatedBy,
      note: index.note,
      sources: index.generatedFrom ?? [],
    },
    standards,
    probes,
    probeMentionsChecked: standards.reduce((sum, standard) => sum + standard.clauses.reduce((n, clause) => n + clause.probeMentions, 0), 0),
    fingerprintParity: parity,
    notes: standards.flatMap((standard) =>
      standard.clauses.flatMap((clause) => clause.notes.map((note) => `${standard.standardId}/${clause.clauseId}: ${note}`)),
    ),
    problems: [
      ...standards.flatMap((standard) =>
        standard.clauses.flatMap((clause) => clause.problems.map((p) => `${standard.standardId}/${clause.clauseId}: ${p}`)),
      ),
      ...parity.mismatches,
      ...probeProblems,
      ...deprecated.missingDemo.map(([block, entry]) => `已降格块 ${block} 的替代演示不存在：${entry.demo}`),
    ],
  };

  const outArg = process.argv.indexOf('--out');
  if (outArg > 0 && process.argv[outArg + 1]) {
    const out = resolve(process.argv[outArg + 1]);
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`SIGNOFF_REVIEW out=${out}`);
  }

  for (const standard of standards) {
    console.log(`== ${standard.standardId} (${standard.name} ${standard.version})`);
    for (const clause of standard.clauses) {
      const status = clause.problems.length ? `PROBLEMS ${clause.problems.length}` : 'ok';
      console.log(
        `   ${clause.clauseId} tier=${clause.tier} steps=${clause.steps} anchors=${clause.anchors.length} fp=${clause.fingerprint} ${status}`,
      );
      for (const problem of clause.problems) console.log(`      - ${problem}`);
    }
  }
  for (const probe of probes) {
    console.log(`PROBE ${probe.file} cases=${probe.cases} pass=${probe.pass} fail=${probe.fail} blocked=${probe.blocked} allowed=${probe.allowed}`);
  }
  if (product.fn) {
    console.log(`FINGERPRINT_PARITY node=${process.version} checked=${parity.checked} mismatches=${parity.mismatches.length}`);
  } else {
    console.log(`FINGERPRINT_PARITY skipped: ${parity.skippedReason}`);
  }
  console.log(`SIGNOFF_REVIEW problems=${report.problems.length} probeMentionsChecked=${report.probeMentionsChecked}`);
  if (report.problems.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`SIGNOFF_REVIEW 失败：${error.stack ?? error.message}`);
  process.exitCode = 1;
});
