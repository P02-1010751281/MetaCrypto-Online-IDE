// @vitest-environment node
/**
 * 历史闭包别名的**证据完整性**判据（R13 Kimi 席指出两条缺口，本轮补上）。
 *
 * 背景：`scripts/ai-helper-closures.ts` 的 `LEGACY_CLOSURES` 会把 5 个旧闭包名并入
 * `closure-names.json`。别名一旦进入名单，用户自定义的同名函数就会被静默剥除
 * （`code-to-workspace.ts` 的 `defs \ closures`），所以**别名集合本身必须被锁住**：
 * 只允许「确实在旧版本真实生成输出里出现过」的名字进来。
 *
 * 本测试守两件事（两条都是 R13 审查指出的、此前红不了的判据）：
 *   1. fixture 内容与 `MANIFEST.md` 记录的 sha256 一致 —— 手改 fixture 会红。
 *   2. `LEGACY_CLOSURES` 的每个名字都真的出现在 fixture（= 固定提交的真实生成输出）里
 *      —— 往常量里塞一个从未存在过的名字会红。
 *
 * 它不重新生成 fixture（那需要 `git worktree` + 跑旧树生成器，见
 * `experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh`）；
 * 这里守的是「已落盘证据没被改、别名没超出证据」。重生成漂移由 regenerate.sh 负责。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const FIXTURES = resolve(ROOT, 'tests/fixtures/legacy-closure-names');
const MANIFEST = resolve(FIXTURES, 'MANIFEST.md');
const CLOSURE_SCRIPT = resolve(ROOT, 'scripts/ai-helper-closures.ts');

/** 与 `scripts/ai-helper-closures.ts` 的 LEGACY_CLOSURES 是同一组名字，下面有交叉断言 */
const EXPECTED_LEGACY = [
  'ecdh_point_add',
  'ecdh_point_mul',
  'ecdsa_point_add',
  'ecdsa_point_mul',
];

function fixtureFiles(): string[] {
  return readdirSync(FIXTURES).filter((name) => name.endsWith('.py')).sort();
}

function sha256Of(file: string): string {
  return createHash('sha256').update(readFileSync(resolve(FIXTURES, file))).digest('hex');
}

/** 顶格 `def name(` —— 与反解析的 `scanTopLevelDefs` 同一判据 */
function topLevelDefNames(code: string): Set<string> {
  const names = new Set<string>();
  for (const line of code.split('\n')) {
    const match = /^def ([A-Za-z_]\w*)\(/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

describe('历史闭包别名的证据完整性（R13）', () => {
  it('fixture 内容与 MANIFEST 记录的 sha256 一致（手改 fixture 会红）', () => {
    const manifest = readFileSync(MANIFEST, 'utf8');
    const files = fixtureFiles();
    expect(files.length, 'fixture 数量').toBe(5);

    for (const file of files) {
      const digest = sha256Of(file);
      // MANIFEST 的表格行同时含文件名与 sha256；这里不解析表格，只断言二者同行出现
      const row = manifest.split('\n').find((line) => line.includes(file));
      expect(row, `MANIFEST 缺少 ${file} 的行`).toBeTruthy();
      expect(row, `${file} 的 sha256 与 MANIFEST 不一致`).toContain(digest);
    }
  });

  it('LEGACY_CLOSURES 的每个名字都出现在旧版本真实生成输出里（别名不许无依据扩充）', () => {
    const defined = new Set<string>();
    for (const file of fixtureFiles()) {
      for (const name of topLevelDefNames(readFileSync(resolve(FIXTURES, file), 'utf8'))) {
        defined.add(name);
      }
    }

    for (const name of EXPECTED_LEGACY) {
      expect(defined, `fixture 里没有 def ${name}，它不该出现在别名名单里`).toContain(name);
    }
  });

  it('脚本里的 LEGACY_CLOSURES 与本测试锁定的一致（含第 5 个闭包工厂别名）', () => {
    const source = readFileSync(CLOSURE_SCRIPT, 'utf8');
    const block = /const LEGACY_CLOSURES = \[([\s\S]*?)\];/.exec(source);
    expect(block, '找不到 LEGACY_CLOSURES 常量').toBeTruthy();

    const names = [...block![1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
    // 先做语义断言再做计数断言：否则往常量里塞一个假名字时，先红的是「长度不对」，
    // 读报错的人看不出真正问题是被扩充了（本测试首轮变异验证就踩了这个顺序）。
    for (const name of EXPECTED_LEGACY) expect(names, '脚本缺少锁定的别名').toContain(name);
    // 第 5 个是 Falcon SamplerZ 的闭包工厂别名：它不是 def，而是 `name = function(){...}`
    // 形态，所以只在脚本常量里出现、不参与上面的「旧生成输出里有 def」断言。
    expect(names, '别名数量被改动').toHaveLength(5);

    const factoryAlias = names.find((name) => !EXPECTED_LEGACY.includes(name));
    expect(factoryAlias, '第 5 个别名应存在').toBeTruthy();
    // 它必须是一个能在 fixture 文本里找到的标识符（不是凭空编的名字）
    const corpus = fixtureFiles()
      .map((file) => readFileSync(resolve(FIXTURES, file), 'utf8'))
      .join('\n');
    expect(corpus, `fixture 里找不到 ${factoryAlias}`).toContain(factoryAlias!);
    expect(
      factoryAlias!.startsWith('falcon') || factoryAlias!.toLowerCase().includes('sampler'),
      `${factoryAlias} 看起来不是 Falcon SamplerZ 的旧闭包名`,
    ).toBe(true);
  });
});
