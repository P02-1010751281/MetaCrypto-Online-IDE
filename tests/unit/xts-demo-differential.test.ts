// @vitest-environment jsdom
/**
 * XTS 演示工作区的长度边界差分（ITEM-2 的补强）。
 *
 * 登记向量只有 5 条（64/16/17/31/47 字节），覆盖不到「多块 tail=0」「tail=1」
 * 「跨 1 块边界」这些分支；这里把 `demos/procedures/XTS-Encrypt.json` 的生成代码
 * 直接跑起来，与 `cryptography` 的 XTS 模式在 18 种数据单元长度 × 2 组 tweak 上逐字节比对。
 *
 * 它核对的是「演示工作区的生成代码 == 第三方实现」，不是块契约测试，也不替代
 * SP 800-38E 的官方测试集；`cryptography` 缺 XTS 模式或 python3 不可用时整组跳过，
 * 不做“通过”记录。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/data/bytes';
import '@/blocks/data/measurement';
import '@/blocks/data/convert';
import '@/blocks/ctrl/iterate';
import '@/blocks/ctrl/abort';
import '@/blocks/xts';
import '@/blocks/symmetric';
import '@/blocks/procedure';
import '@/generators/javascript';
import '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.METACRYPTO_PYTHON ||
  process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

const workDir = mkdtempSync(resolve(tmpdir(), 'cc-xts-diff-'));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));

/** 数据单元长度覆盖：整块、tail=1、tail=15、多块 tail=0、跨 1 KiB。 */
const SIZES = [16, 17, 31, 32, 33, 47, 48, 63, 64, 65, 80, 96, 127, 128, 129, 255, 256, 1024];
const TWEAKS = [
  { label: '全零 tweak', bytes: Array.from({ length: 16 }, () => 0) },
  { label: '递增 tweak', bytes: Array.from({ length: 16 }, (_, i) => i) },
];
const KEY = Array.from({ length: 32 }, (_, i) => i);

const cases = SIZES.flatMap((size) =>
  TWEAKS.map((tweak) => ({
    size,
    tweakLabel: tweak.label,
    tweak: tweak.bytes,
    data: Array.from({ length: size }, (_, i) => (i * 37 + 11) & 0xff),
  })),
);

/** 与 tests/unit/demo-vector-crosscheck.test.ts 同口径：缺 XTS 模式时整组跳过。 */
function pythonWithXtsAvailable(): boolean {
  try {
    execFileSync(
      pythonCommand,
      ['-c', 'from cryptography.hazmat.primitives.ciphers import modes; assert hasattr(modes, "XTS")'],
      { stdio: ['ignore', 'ignore', 'ignore'] },
    );
    return true;
  } catch {
    return false;
  }
}

function generatedCode(): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      JSON.parse(
        readFileSync(resolve(process.cwd(), 'demos/procedures/XTS-Encrypt.json'), 'utf8'),
      ) as { [key: string]: unknown },
      workspace,
    );
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  } finally {
    workspace.dispose();
  }
}

function runJavaScript(program: string): string[] {
  const driver = `
const __cases = ${JSON.stringify(cases)};
const __key = ${JSON.stringify(KEY)};
const __answers = __cases.map((c) => Array.from(XTS_Encrypt(__key, c.tweak, c.data))
  .map((b) => b.toString(16).padStart(2, '0')).join(''));
console.log(JSON.stringify(__answers));
`;
  const file = resolve(workDir, 'xts-diff.mjs');
  writeFileSync(file, `${program}\n${driver}`, 'utf8');
  return JSON.parse(execFileSync('node', [file], { encoding: 'utf8' })) as string[];
}

function runPython(program: string): string[] {
  const driver = `
import json as _json
_cases = _json.loads(r"""${JSON.stringify(cases)}""")
_key = ${JSON.stringify(KEY)}
_answers = []
for _case in _cases:
    _answers.append(bytes(XTS_Encrypt(_key, _case["tweak"], _case["data"])).hex())
print(_json.dumps(_answers))
`;
  const file = resolve(workDir, 'xts_diff.py');
  writeFileSync(file, `${program}\n${driver}`, 'utf8');
  return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' })) as string[];
}

/** 第三方参考：`cryptography` 的 XTS 模式，同一组 (key, tweak, data)。 */
function reference(): string[] {
  const source = `
import json
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
cases = json.loads(r"""${JSON.stringify(cases)}""")
key = bytes(${JSON.stringify(KEY)})
answers = []
for case in cases:
    encryptor = Cipher(algorithms.AES(key), modes.XTS(bytes(case["tweak"]))).encryptor()
    answers.append((encryptor.update(bytes(case["data"])) + encryptor.finalize()).hex())
print(json.dumps(answers))
`;
  const file = resolve(workDir, 'xts_reference.py');
  writeFileSync(file, source, 'utf8');
  return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' })) as string[];
}

describe('XTS demo generated code vs an independent implementation', () => {
  it.skipIf(!pythonWithXtsAvailable())(
    'matches cryptography over data-unit length boundaries',
    () => {
      const expected = reference();
      const code = generatedCode();
      const js = runJavaScript(code.javascript);
      const py = runPython(code.python);

      expect(js).toHaveLength(cases.length);
      expect(py).toHaveLength(cases.length);
      cases.forEach((testCase, index) => {
        const label = `${testCase.size} 字节 / ${testCase.tweakLabel}`;
        expect(expected[index], `${label} 参考实现缺值`).toBeTruthy();
        expect(js[index], `${label} / JS 生成代码`).toBe(expected[index]);
        expect(py[index], `${label} / Python 生成代码`).toBe(expected[index]);
      });
    },
    120_000,
  );
});