# Worktree Review of Both Repositories

> Review date: 2026-11-22. The object is the working tree of CipherCat and metacrypt_server at that moment (including untracked files), not a tag or a release; the conclusions expire once either HEAD or worktree changes. Audit conclusions are not certification, formal verification or a security proof.

## Scope

| Repository | HEAD | Tracked changes | Untracked files |
|---|---|---|---|
| CipherCat | `main@f858931` | 65 files (+10,029/−573) | 411 (205 of them are `.tmp-vite/` build cache) |
| metacrypt_server | `master@2649fad` | 120 files (+2,151/−4,382) | 100 |

The review covered every tracked change and all untracked content except the build cache, plus a read-only check of six governance documents.

**Severity**: Critical = a clean checkout cannot build, data loss, or reachable authorization/ledger semantic errors; Warning = reproducible functional defect, contract violation or factual error; Info = robustness, wording and repository hygiene.

## Gate results (at review time)

| Repository | Command | Result |
|---|---|---|
| CipherCat | `npm run type-check` | exit 0 |
| CipherCat | `npm run lint:check` | exit 0 (0 errors / 0 warnings) |
| CipherCat | `npm run docs:check-links` | `files=451 broken=0`, exit 0 |
| CipherCat | `npm run contract:check` | `errors=0`, exit 0 |
| CipherCat | `npm run verify:templates` | `templates: 29/29 PASS`, exit 0 |
| CipherCat | `npm run test:unit` | 197 files, 1973 passed / 1 skipped, exit 0 |
| CipherCat | `npx vitest run tests/unit/ai-helper` | 91 files, 780 passed |
| metacrypt_server | `ruff check .` (backend) | `All checks passed!` |
| metacrypt_server | `npm run type-check` (frontend) | exit 0 |
| metacrypt_server | `pytest tests/backend/unit` | 3263 passed / 5 skipped (mclprover subset 2376 passed / 1 skipped) |
| metacrypt_server | `npm run test:unit` (frontend) | 112 files, 978 passed |
| metacrypt_server | `python3 docs/design/mclprover/tools/mclgate.py` | `RESULT fails=0`, `GATES frozen=yes`, `RELATIVE_LINKS missing=0` |

Counts reconciled: `BLOCK-IO-CONTRACT.json` has 245 keys; the 245/271, 29 templates and 60 demos in README/CONFORMANCE/INDEX agree; tag `v2.0.0` has 222 contract keys and 90 test files, matching the repin notes in the freeze record.

## Findings and status

### Critical

**C1. A tracked HEAD file imports an untracked module, so a clean checkout cannot build (metacrypt_server)**

`frontend/src/features/blockly/views/editor/EditorSidebar.vue:280` statically imports `@/features/spec-review/components/SpecEvidencePanel.vue` in the HEAD tree, while all 17 files of that directory are untracked and not gitignored; `vite.config.ts:49` maps `@` to `frontend/src`. A checkout containing only tracked files must fail at resolution time.

Recheck performed in this round:

- `git ls-tree -r --name-only HEAD | grep -i spec-review` → no output; the same for `SpecEvidencePanel`.
- `git grep -n SpecEvidencePanel HEAD -- frontend` → only `EditorSidebar.vue:255` (template use) and `:280` (import).
- An import-resolution scan over every tracked `.ts/.tsx/.js/.vue` in both HEAD trees found this as the only dangling import on the metacrypt side; CipherCat has none.

**Disposition**: the owner decided on 2026-11-22 to keep `spec-review` local and uncommitted, so C1 is not fixed in this round and remains a known defect. Two repair paths: commit the directory so HEAD is self-consistent, or remove the import and template block from `EditorSidebar.vue` and place the panel elsewhere.

### Warnings (fixed in this round)

| # | Location | Problem | Fix |
|---|---|---|---|
| 1 | `docs/blocks/int64.md:53`, `int64.en.md:53` | little-endian example printed `18364758544493064720` instead of `17356517385562371090` | fixed in both languages |
| 2 | `src/components/ai-helper/useIntakePickedFiles.ts:108,121-131` | companion-file limit is 8 but the message reported 64 | limit and message key now come from the call site: 8 for companions (`includesTooMany`), 64 for project directories |
| 3 | `src/components/ai-helper/CodeToWorkspaceDialog.vue:419-427` | `onIncludeFiles` lacked the `ignored` branch, silently dropping overflow files | branch added, same order and keys as the intake panel |
| 4 | `src/services/ai-helper/reverse/c/init-list.ts:55-64`, `ir-decl.ts:65-78` etc. | flattened/struct arrays were only bounded by `<= 0x7fffffff`, allowing billions of slots | `MAX_ARRAY_ELEMENTS=65536` enforced at parser, initializer and IR layers; over-limit keeps one diagnostic and emits no blocks |
| 5 | `src/utils/projectFiles.ts:145-152,172-179` | non-empty but fully invalid `files` were silently replaced by `workspace`, with empty `repairs` | new `invalid-file-entries` repair reporting each name or `#index`; wired into `useEditorFileActions` and both locale files |
| 6 | `backend/owl_common/mclprover/run_writer.py:571-640` | policy candidate SQL only filtered `withdrawn_by_event_id`, so drafts, retired revisions and other tenants entered the candidate set | joins `review_policy_head` on `state='activated'` and filters scope in SQL |
| 7 | `run_writer.py:939` | effective window used the caller-declared `occurred_at` | `as_of` now uses the transaction's authoritative `created_at` |
| 8 | `backend/owl_common/mclprover/producer_profile_writer.py:1132` | caller `occurred_at` was written directly as the ledger `authoritative_time` | ledger time now comes from the server clock, clamped above head time; `occurred_at` stays a business declaration |
| 9 | `docker/docker-compose.yml:79`, `backend/owl_admin/config/*.yml`, `backend/.env.example:21` | application cache Redis DB moved to 0, sharing with the Celery broker | restored to 1 (broker stays 0) |
| 10 | `frontend/src/views/tool/build/DraggableItem.vue:11` | two-argument `updateDefaultValue` was bound directly to a one-value `@update:model-value`, so editing a default in the canvas treated the new value as `element` | bound as `(value) => updateDefaultValue(element, value)` |

### Warnings (registered, not fixed)

- `backend/owl_framework/service/sys_login.py:69-79`: the seed-password check runs before password verification and returns distinguishable "seed password unchanged" errors, an account-state oracle; `ALLOW_INSECURE_SEED_LOGIN=true` disables the protection wholesale. A fix touches the initialization flow and the operational switch, so it needs a separate decision.
- Repository rules versus in-flight code: the new mclprover modules generally carry `from __future__ import annotations` (`RULES.md:53`), and `run_writer.py` / `producer_profile_writer.py` exceed 500 lines (`RULES.md:29`). This is a cross-module structural issue, untouched here.

### Rejected and downgraded

- **"The second concurrent Run creation must fail" does not hold**: `ledger_writer.read_head` calls `sqldialect.lock_ledger_head`, i.e. `SELECT ... FOR UPDATE`; while the caller holds a transaction the row lock is held until commit, and `allocate_entry` locks the same row. The later writer therefore reads the head after the earlier commit, and predicted and actual sequence agree; the mismatch check in `write_run` is defensive only. The precondition is the documented contract that the caller is inside a transaction.
- **"The freeze README says 89 test files but the tag tree has 90" is a misreading**: README:115 already records the third repin ("test files 89 → 90, cases 1018 → 1024"); the 89s at lines 18/56 are the historical table for the freeze day, and the current manuscript says 1024.
- **The 13 broken links in `experiments/ai-helper-2026-11-14/RESULTS.md`** are Info: `docs:check-links` does not scan `experiments/`, so the gate cannot see them; not fixed here.

### Info (out of scope this round)

Empty catch at `json-migrate.ts:40-42`; empty diagnostic text at `code-to-workspace.ts:115-117`; the `workspace.ts:132-172` try covers only `parseC`; `.tmp-vite/` and `.codestable/work/` are not gitignored; `组会报告-2026-11-19.md` still says 224/250; `ResourcesView.vue:108-141` N+1 and dead 401/403 branch; the `spec-review` panel keeps its own dictionary instead of the global locale; non-ASCII `TypeError` at `sys_setup.py:93`; unauthenticated `/setup/status` and unthrottled `/setup/initialize`; content-addressed replay before authorization at `producer_profile_writer.py:1095-1112`; duplicate section numbers in `DEPLOYMENT.md:196`; migrations 41–43 lack a pre-check SQL.

## Changes made in this round

| Repository | Files | Change |
|---|---|---|
| CipherCat | `docs/blocks/int64.md`, `int64.en.md` | LE example corrected to `17356517385562371090` |
| CipherCat | `src/components/ai-helper/useIntakePickedFiles.ts` | explicit limit passed to `collectPickedFiles`; `reportPickedProblems(picked, max, key)` |
| CipherCat | `src/composables/locale/ui-messages-{zh,en}.ts` | new `includesTooMany` and `entryRepairInvalid`, identical key and placeholder sets |
| CipherCat | `src/components/ai-helper/CodeToWorkspaceDialog.vue` | companion entry gains the `ignored` branch and the 8-file limit |
| CipherCat | `src/services/ai-helper/reverse/c/syntax.ts` | new `MAX_ARRAY_ELEMENTS = 65536` |
| CipherCat | `parser-spec.ts`, `parser-decl.ts`, `init-list.ts`, `ir-decl.ts` | same limit at flattening, struct arrays and initializer allocation; over-limit keeps one diagnostic and emits no blocks |
| CipherCat | `src/utils/projectFiles.ts` | new `invalid-file-entries` repair for fully and partially invalid lists |
| CipherCat | `src/components/editor/useEditorFileActions.ts` | new repair kind surfaced to the user |
| CipherCat | `tests/unit/ai-helper-reverse-c-array-alloc-cap.test.ts` etc. | new negative-control and regression cases |
| metacrypt_server | `backend/owl_common/mclprover/run_writer.py` | policy candidates filtered by activated head and scope; `as_of` uses transaction time |
| metacrypt_server | `backend/owl_common/mclprover/producer_profile_writer.py` | ledger time from the server clock; `occurred_at` stays business time |
| metacrypt_server | `backend/.env.example`, three `app*.yml`, `docker/docker-compose.yml` | cache Redis DB restored to 1 |
| metacrypt_server | `frontend/src/views/tool/build/DraggableItem.vue` | default-value callback binding fixed |
| metacrypt_server | `tests/backend/mysql/test_mclprover_producer_profile_writer.py` | asserts row time equals entry time; new case that a future `occurred_at` does not move the ledger time |

## Verification in this round

- CipherCat: `npm run type-check` exit 0; `npm run lint:check` exit 0; the five related test files pass 49 cases; the full unit suite passes 1982 of 1983 (1 skipped) across 198 files, exit 0.
- Once these two pages entered `docs/`, the documentation corpus grew from 445 to 447 and two AI-Helper baselines were adjusted and recorded in the tests and `RESULTS.md` §114.4: the `doc-answer` tuning set moved from 15 answered / 14 correct sources to 16 / 14 ("环境搭建与验收怎么做" returned above the coverage threshold, citing `docs/guides/DEVELOPMENT.md`); `ai-helper-linkage` rose from 390 to 392 documents with a derivable block word.
- CipherCat doc value: `python3 -c "print(int.from_bytes(bytes.fromhex('123456789abcdef0'),'little'))"` → `17356517385562371090`; the old value appears 0 times and the new one once in each file.
- CipherCat array limit: new cases cover `int a[46300][46300]` (one `multi-dim-array`, no `lists_repeat`), `poly a[1000000000]` (one `struct-array`, no list blocks), `int a[100000]` (still `lists_repeat`), `int a[4][4]` (flattened index 6) and `256×256` (exactly at the limit).
- metacrypt_server: `ruff check` passes; `pytest tests/backend/unit/mclprover` → 2376 passed / 1 skipped; frontend `npm run type-check` exit 0.
- Policy SQL: the same statement run over equivalent SQLite tables selected only the activated global, same-tenant and same-project rows; draft (no head), retired, revoked, other-tenant and withdrawn rows were all excluded.
- The real MySQL/PostgreSQL suites are skipped on this host because no database is available; no clean worktree build was run, so C1 rests on the static import and the tracked-file list.

## Not covered

metacrypt frontend browser regression and bundle size; the full spec-review UI flow; real MySQL/PostgreSQL migrations and write paths; `/setup/*` and login over HTTP; Docker image rebuild; three AI-Helper constants ("12 results", "5 sentences", "45 s timeout") were not located; C-subset behaviour was not executed; `paper/` deliverables were not re-reviewed.

## Review state

This round used the main thread plus four independent read-only reviewers (CipherCat source, metacrypt backend, metacrypt frontend, both repositories' docs); key conclusions were rerun as commands and two were rejected (concurrent sequence, freeze README count). The seven-face paired A/B review of gated-review was not completed. Independent recheck is still advisable for: policy head behaviour on a real database, migrations 41–43, `/setup` end-to-end auth and throttling, and metacrypt frontend delete-to-replacement equivalence.

## Status update (2026-11-22 17:40)

This section only appends; it does not rewrite the text above, which records the state at the morning review. The entries below have changed since then. Evidence is in `.codestable/work/2026-11-22-session-handoff.md` (§2.2, §3.1, §3.3, §5).

**Closed**

| Original item | Status |
|---|---|
| Four Info items (empty `catch` in `json-migrate`, empty diagnostic on the non-Python short circuit, `workspace.ts` try scope, 13 broken links in `RESULTS.md`) | All fixed with tests or a rescan (handoff §2.2); do not redo |
| Warning "not fixed" item 1: seed-password oracle in `sys_login.py` | Password check moved ahead of the seed test, so a wrong password no longer receives "visit /setup first"; new regression case, 17 cases across 4 related test files pass |
| Info: non-ASCII `SETUP_TOKEN` raises `TypeError` in `sys_setup.py` | Both sides of `compare_digest` are UTF-8 encoded and the input is rejected as an invalid token; new case |
| Info: duplicate section numbering in `DEPLOYMENT.md` | Manual deployment and later sections shifted by one (2→3 … 6→7); three anchors updated |
| Warning "not fixed" item 2, first half: mclprover modules widely use `from __future__ import annotations` | The import was removed from all 78 files (no remaining baseline), and the `RULES.md` ban now runs as a script over an empty baseline; full backend suite 3273 passed, `ruff` clean |
| Info: `/setup/status` unauthenticated and `/setup/initialize` unthrottled | Initialization now counts attempts per source IP (5 per 600 s, recorded before the decision, fail-open with a warning when Redis is down), and `status()` is limited to three booleans; 6 new cases, including an HTTP-level sixth attempt reporting "尝试次数过多"; the window, failed-attempt counting and the shared proxy bucket are documented in `docs/API.md` and `docs/DEPLOYMENT.md` |
| Info: `ResourcesView.vue` N+1 and the dead 401/403 branch | List contract changed: the SELECT in `project_mapper.py` now carries the `algorithm_type` column and `list_projects` returns `algorithmType`; the frontend `list()` maps it into `metadata.algorithmType` and `unwrap` attaches the business code to thrown errors; `ResourcesView` no longer issues per-item `projectStore.get` calls (0 occurrences); the new field is documented in `docs/API.md` §2.3 |

**Withdrawn / downgraded**

- "Migrations 41–43 lack prerequisite checks" **does not hold** and should be dropped: 41 probes existence through `information_schema`, 42 uses `CREATE TABLE IF NOT EXISTS` plus `DROP TRIGGER IF EXISTS`, 43 is the same shape.
- The "express the ban in ruff" alternative **does not hold**: `--select FA` and `UP010` report none of the 78 violating files under `target-version = "py311"`, hence the script-plus-baseline approach instead of a ruff rule.

**Still open**

C1 (`spec-review` uncommitted, owner decided not to commit it); `run_writer.py`/`producer_profile_writer.py` above 500 lines (owner deferred on 2026-11-22; 42 existing files registered as technical debt). `.tmp-vite/` and `.codestable/work/` are now in `.gitignore` (2026-11-22 17:45).

Single-source doc sync now ran for the whole tree as the owner directed on 2026-11-22: `scripts/sync-docs-to-metacrypt.sh` exited 0, and two omissions in the script were fixed (`int16`/`int32`/`int64` added to `docs/blocks/`; `experiments/` added to the evidence de-linking regex). Scanning metacrypt afterwards with the same link rules gave `files=630 broken=34`, all of them in target-owned documents this script does not sync: 31 under `docs/reviews/mclprover-design/` (the MCLProver review line, another session's work in progress) and three in `docs/standards/SPEC-CARD-MATRIX.md` pointing at `../guides/SPEC-CARDS.md` (that guide exists only in the source repository and is not on the sync list). Whether to fix those depends on whether metacrypt should host the corresponding documents; that decision is left to the owner.
