#!/usr/bin/env bash
# 重新生成 tests/fixtures/legacy-closure-names/ 下的旧版生成代码。
#
# 用法：bash experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh [rev]
#   rev 默认 b0d691c~1（去重前、闭包名还是 ecdh_point_add/… 的那棵树）。
#
# 产物：在指定 rev 的临时 worktree 里用**那棵树的生成器**跑 5 个 demo 的 Python 代码，
# 直接写进当前仓库的 tests/fixtures/legacy-closure-names/，然后打印 sha256。
# 复跑后如果 sha 与 MANIFEST 一致，说明 fixture 确实来自该 rev，而不是手抄。
# 只验证不覆盖仓库 fixture：LEGACY_OUT_DIR=/tmp/cc-regen bash regenerate.sh
set -euo pipefail

REV="${1:-b0d691c~1}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
OUT="${LEGACY_OUT_DIR:-$ROOT/tests/fixtures/legacy-closure-names}"
WT="$(mktemp -d /tmp/cc-legacy-XXXXXX)"

cleanup() {
  git -C "$ROOT" worktree remove --force "$WT" >/dev/null 2>&1 || true
  rm -rf "$WT"
}
trap cleanup EXIT

git -C "$ROOT" worktree add --detach "$WT" "$REV" >/dev/null
ln -s "$ROOT/node_modules" "$WT/node_modules"
mkdir -p "$OUT"

cat > "$WT/tests/unit/zz-dump-legacy.test.ts" <<'DUMP'
// @vitest-environment jsdom
import { readFileSync, writeFileSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { it } from 'vitest';
import '@/blocks';
import '@/generators/python';

setLocale(enMessages as unknown as Record<string, string>);

const DEMOS = ['ECDH', 'ECDSA', 'Falcon-1024-Verify', 'Falcon-FullChain', 'Falcon-SamplerZ'];
const OUT = process.env.LEGACY_OUT ?? '';

it('dump legacy generated code', () => {
  if (!OUT) throw new Error('LEGACY_OUT is required');
  for (const name of DEMOS) {
    const workspace = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(
        JSON.parse(readFileSync(`demos/procedures/${name}.json`, 'utf8')),
        workspace,
      );
      const code = pythonGenerator.workspaceToCode(workspace);
      writeFileSync(`${OUT}/${name}.py`, code);
    } finally {
      workspace.dispose();
    }
  }
});
DUMP

( cd "$WT" && LEGACY_OUT="$OUT" TMPDIR="$ROOT/.tmp-build" npx vitest run tests/unit/zz-dump-legacy.test.ts )

echo "== sha256 =="
cd "$OUT" && sha256sum ./*.py
