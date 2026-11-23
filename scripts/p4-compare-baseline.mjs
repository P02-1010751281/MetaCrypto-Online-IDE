#!/usr/bin/env node
/** 核对 S3 判据变更未波及其它字段。 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const dir = 'experiments/ai-helper-2026-11-14/';
const before = JSON.parse(readFileSync(`${dir}out/s3-acriteria-2026-11-23/baseline/verdicts.json`, 'utf8'));
const after = JSON.parse(readFileSync(`${dir}p4/verdicts.json`, 'utf8'));
const differences = [];
function compare(left, right, path = '') {
  if (Object.is(left, right)) return;
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
      compare(left[key], right[key], path ? `${path}.${key}` : key);
    }
    return;
  }
  differences.push({ path, left, right });
}
compare(before, after);
for (const item of differences) {
  console.log(`${item.path}: ${JSON.stringify(item.left) ?? '(缺失)'} -> ${JSON.stringify(item.right)}`);
}
assert.equal(differences.filter((item) => item.path === 'inputs.blockTypes').length, 1);
assert.equal(differences.filter((item) => /^clauses\.\d+\.evidence\.l2\.sha256Status$/.test(item.path)).length, 5);
assert.equal(differences.length, 6);
console.log('字段总变化 6：inputs.blockTypes 1，evidence.l2.sha256Status 5；其余深度相等');
