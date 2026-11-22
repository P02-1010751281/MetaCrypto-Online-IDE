/**
 * `file.write` 的路径判据（阴性对照 2：越界）。
 *
 * 规则不是「看起来像相对路径就行」，而是四条独立闸门：写法合法、不含 `..`、不是仓库元数据、
 * 在允许清单里。任何一条不过就整条动作作废——路径是唯一能把提案带出项目边界的字段。
 *
 * `allowedFiles` 默认只有当前打开的文件（在入口处生成），所以「模型顺手改了另一个文件」
 * 这件事不会悄无声息地发生。
 */

import { hasControlChar, isNonEmptyString } from './guards';
import { problem, type ProposalProblem } from './problems';

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/iu;
const DRIVE_PATTERN = /^[a-z]:/iu;
const FORBIDDEN_PREFIXES = ['.git/', 'node_modules/'];

export type WritePathResult =
  | { readonly ok: true; readonly path: string }
  | { readonly ok: false; readonly problem: ProposalProblem };

/** 校验一条写入路径；通过时返回原串（不做规范化，避免 `a/./b` 这类歧义被悄悄改写）。 */
export function readWritePath(
  raw: unknown,
  index: number,
  allowedFiles: readonly string[],
): WritePathResult {
  const fail = (item: ProposalProblem): WritePathResult => ({ ok: false, problem: item });

  if (!isNonEmptyString(raw) || hasControlChar(raw)) {
    return fail(problem('path-invalid', 'path', '路径必须是非空字符串且不含控制字符', index));
  }
  if (raw.includes('\\')) {
    return fail(problem('path-invalid', 'path', '路径必须用 / 分隔，不接受反斜杠', index));
  }
  if (raw.startsWith('/') || DRIVE_PATTERN.test(raw) || SCHEME_PATTERN.test(raw)) {
    return fail(problem('path-invalid', 'path', `路径必须是项目内相对路径（实际 ${raw}）`, index));
  }
  const segments = raw.split('/');
  if (segments.some((segment) => segment === '..')) {
    return fail(problem('path-traversal', 'path', `路径不能含 ..（实际 ${raw}）`, index));
  }
  if (segments.some((segment) => segment === '' || segment === '.')) {
    return fail(problem('path-invalid', 'path', `路径不能含空段或 .（实际 ${raw}）`, index));
  }
  if (FORBIDDEN_PREFIXES.some((prefix) => raw.startsWith(prefix))) {
    return fail(problem('path-forbidden', 'path', `不允许写 ${FORBIDDEN_PREFIXES.join(' / ')} 下的路径`, index));
  }
  if (!allowedFiles.includes(raw)) {
    return fail(
      problem('path-out-of-scope', 'path', `路径 ${raw} 不在允许清单里（${allowedFiles.join(' / ')}）`, index),
    );
  }
  return { ok: true, path: raw };
}
