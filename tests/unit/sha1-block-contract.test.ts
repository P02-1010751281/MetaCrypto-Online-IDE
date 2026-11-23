// @vitest-environment jsdom
/**
 * SHA-1 块契约（FIPS 180-4 §6.1）
 *
 * 数据源：docs/standards/fips180-4-SHA2/vectors/shabytetestvectors.zip（CAVS 11.0）
 *   - `hash_sha1_hash`：SHA1ShortMsg + SHA1LongMsg 全量用例，JavaScript 与 Python 逐条比对。
 *   - `hash_sha1_schedule` → `hash_sha1_compress_w` → `hash_state_to_bytes`：同样用例，
 *     证明「§6.1.2 步骤 1」与「步骤 2–4 + §7 输出变换」拆开后与一次性摘要逐字一致。
 *
 * 边界：SHA-1 在本项目里只作为 FIPS 180-4 §6.1 的构件存在，不用于任何安全用途；
 *       不覆盖 Monte Carlo 与位导向文件，也不构成 CAVP 会话或认证。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';
import '@/generators/python';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const zipPath = resolve(
  process.cwd(),
  'docs/standards/fips180-4-SHA2/vectors/shabytetestvectors.zip',
);

interface ShavsCase {
  len: number;
  msg: string;
  md: string;
}

interface Program {
  javascript: string;
  python: string;
  variable: string;
}

function loadShavs(fileName: string): ShavsCase[] | null {
  if (!existsSync(zipPath)) return null;
  let extractedDir: string | null = null;
  try {
    extractedDir = mkdtempSync(join(tmpdir(), 'sha1-cavp-'));
    execFileSync('unzip', ['-o', '-q', zipPath, '-d', extractedDir]);
    const text = readFileSync(join(extractedDir, 'shabytetestvectors', fileName), 'utf8');
    const cases: ShavsCase[] = [];
    for (const block of text.split(/\n\s*\n/)) {
      const len = block.match(/Len\s*=\s*(\d+)/)?.[1];
      const rawMsg = block.match(/Msg\s*=\s*([0-9a-fA-F]*)/)?.[1];
      const md = block.match(/MD\s*=\s*([0-9a-fA-F]+)/)?.[1];
      if (len !== undefined && rawMsg !== undefined && md) {
        // CAVP 在 Len=0 时写 `Msg = 00` 作为占位；真实消息长度是 Len 位。
        cases.push({
          len: Number(len),
          msg: rawMsg.slice(0, Number(len) / 4),
          md: md.toLowerCase(),
        });
      }
    }
    return cases;
  } catch {
    return null;
  } finally {
    if (extractedDir) rmSync(extractedDir, { recursive: true, force: true });
  }
}

/** 每个用例注入变量后求值表达式，返回十六进制摘要。整批只起一个进程，避免 E2BIG。 */
function runProgram(program: Program, cases: ShavsCase[]): { js: string[]; py: string[] } {
  const dataDir = mkdtempSync(join(tmpdir(), 'sha1-run-'));
  const dataPath = join(dataDir, 'cases.json');
  writeFileSync(dataPath, JSON.stringify(cases.map((entry) => ({ m: entry.msg }))));
  try {
    const jsLines = program.javascript.trim().split('\n');
    const jsExpression = jsLines[jsLines.length - 1].replace(/;$/, '');
    const jsHelpers = jsLines.slice(0, -1).join('\n');
    const jsBody = [
      `const kat = JSON.parse(require('fs').readFileSync(${JSON.stringify(dataPath)}, 'utf8'));`,
      'const out = [];',
      `for (const entry of kat) { var ${program.variable} = Uint8Array.from(Buffer.from(entry.m, 'hex')); out.push(Buffer.from(${jsExpression}).toString('hex')); }`,
      'process.stdout.write(out.join("\\n"));',
    ].join('\n');
    const js = execFileSync(process.execPath, ['-e', `${jsHelpers}\n${jsBody}`], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    })
      .trim()
      .split('\n');

    const pyLines = program.python.trim().split('\n');
    const pyExpression = pyLines[pyLines.length - 1];
    const pyHelpers = pyLines.slice(0, -1).join('\n');
    const pyBody = [
      'import json, sys',
      `kat = json.load(open(${JSON.stringify(dataPath)}))`,
      'out = []',
      'for entry in kat:',
      `    ${program.variable} = bytes.fromhex(entry['m'])`,
      `    out.append(${pyExpression}.hex())`,
      'sys.stdout.write("\\n".join(out))',
    ].join('\n');
    const py = execFileSync(pythonCommand, ['-c', `${pyHelpers}\n${pyBody}`], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    })
      .trim()
      .split('\n');
    return { js, py };
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
}

function buildOneShot(): Program {
  const workspace = new Blockly.Workspace();
  const block = workspace.newBlock('hash_sha1_hash');
  const variable = workspace.getVariableMap().createVariable('kat_msg');
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  block.getInput('MSG')!.connection!.connect(getter.outputConnection!);
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return { javascript, python, variable: variable.getName() };
}

function buildSplit(): Program {
  const workspace = new Blockly.Workspace();
  const pad = workspace.newBlock('hash_sha256_pad');
  const schedule = workspace.newBlock('hash_sha1_schedule');
  const compress = workspace.newBlock('hash_sha1_compress_w');
  const stateToBytes = workspace.newBlock('hash_state_to_bytes');
  const variable = workspace.getVariableMap().createVariable('kat_msg');
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  pad.getInput('INPUT')!.connection!.connect(getter.outputConnection!);
  schedule.getInput('BLOCK')!.connection!.connect(pad.outputConnection!);
  compress.getInput('W')!.connection!.connect(schedule.outputConnection!);
  const iv = workspace.newBlock('data_value');
  iv.setFieldValue('[0x67452301,0xefcdab89,0x98badcfe,0x10325476,0xc3d2e1f0]', 'NUM');
  compress.getInput('V')!.connection!.connect(iv.outputConnection!);
  stateToBytes.getInput('STATE')!.connection!.connect(compress.outputConnection!);
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return { javascript, python, variable: variable.getName() };
}

/** 单块工作区：把 data_value 接到指定输入上，用于负向与小块正向断言。 */
function buildWithData(
  blockType: string,
  inputName: string,
  value: string,
  field?: { name: string; value: string },
): Program {
  const workspace = new Blockly.Workspace();
  const block = workspace.newBlock(blockType);
  const data = workspace.newBlock('data_value');
  data.setFieldValue(value, 'NUM');
  block.getInput(inputName)!.connection!.connect(data.outputConnection!);
  if (field) block.setFieldValue(field.value, field.name);
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return { javascript, python, variable: data.getFieldValue('NUM') };
}

function evaluate(program: Program, language: 'js' | 'py'): { hex?: string; error?: string } {
  const source = language === 'js' ? program.javascript : program.python;
  const lines = source.trim().split('\n');
  const expression = lines[lines.length - 1].replace(language === 'js' ? /;$/ : /$^/, '');
  const helpers = lines.slice(0, -1).join('\n');
  const body =
    language === 'js'
      ? `${helpers}\ntry { process.stdout.write('HEX:' + Buffer.from(${expression}).toString('hex')); } catch (error) { process.stdout.write('ERR:' + error.constructor.name); }`
      : `${helpers}\ntry:\n    print('HEX:' + ${expression}.hex())\nexcept Exception as error:\n    print('ERR:' + type(error).__name__)`;
  const out =
    language === 'js'
      ? execFileSync(process.execPath, ['-e', body], { encoding: 'utf8' }).trim()
      : execFileSync(pythonCommand, ['-c', body], { encoding: 'utf8' }).trim();
  return out.startsWith('HEX:') ? { hex: out.slice(4) } : { error: out.slice(4) };
}

const short = loadShavs('SHA1ShortMsg.rsp');
const long = loadShavs('SHA1LongMsg.rsp');
const cases = [...(short ?? []), ...(long ?? [])];
// 拆分链一次只处理一个 512-bit 分组：Len ≤ 448 − 8（长度字段）= 440 bit。
const singleBlock = cases.filter((entry) => entry.len <= 440);

describe('SHA-1 块契约（FIPS 180-4 §6.1）', () => {
  it.skipIf(cases.length === 0)(
    '一次性摘要覆盖 CAVP ShortMsg + LongMsg 全量',
    { timeout: 180_000 },
    () => {
      const program = buildOneShot();
      const { js, py } = runProgram(program, cases);
      cases.forEach((entry, index) => {
        expect(js[index], `SHA-1 Len=${entry.len} (JS)`).toBe(entry.md);
        expect(py[index], `SHA-1 Len=${entry.len} (Python)`).toBe(entry.md);
      });
    },
  );

  it.skipIf(singleBlock.length === 0)(
    '步骤 1 与步骤 2–4 拆开后仍与一次性摘要逐字一致（单分组用例）',
    { timeout: 180_000 },
    () => {
      const program = buildSplit();
      const { js, py } = runProgram(program, singleBlock);
      singleBlock.forEach((entry, index) => {
        expect(js[index], `SHA-1 split Len=${entry.len} (JS)`).toBe(entry.md);
        expect(py[index], `SHA-1 split Len=${entry.len} (Python)`).toBe(entry.md);
      });
    },
  );

  it('拒绝非法输入：非文本/字节、越界字节、错误分组与状态长度', () => {
    const notText = buildWithData('hash_sha1_hash', 'MSG', '42');
    expect(evaluate(notText, 'js').error).toBe('TypeError');
    expect(evaluate(notText, 'py').error).toBe('TypeError');

    const outOfRange = buildWithData('hash_sha1_hash', 'MSG', '[256]');
    expect(evaluate(outOfRange, 'js').error).toBe('TypeError');
    expect(evaluate(outOfRange, 'py').error).toBe('ValueError');

    const shortBlock = buildWithData(
      'hash_sha1_schedule',
      'BLOCK',
      `[${Array(63).fill(0).join(',')}]`,
    );
    expect(evaluate(shortBlock, 'js').error).toBe('RangeError');
    expect(evaluate(shortBlock, 'py').error).toBe('ValueError');
  });

  it('给定调度压缩校验 5 字状态与 80 字调度', () => {
    const workspace = new Blockly.Workspace();
    const compress = workspace.newBlock('hash_sha1_compress_w');
    const state = workspace.newBlock('data_value');
    state.setFieldValue('[0,1,2,3]', 'NUM');
    const schedule = workspace.newBlock('data_value');
    schedule.setFieldValue('[]', 'NUM');
    compress.getInput('V')!.connection!.connect(state.outputConnection!);
    compress.getInput('W')!.connection!.connect(schedule.outputConnection!);
    const program = {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
      variable: '',
    };
    workspace.dispose();
    expect(evaluate(program, 'js').error).toBe('RangeError');
    expect(evaluate(program, 'py').error).toBe('ValueError');
  });

  it('状态字 → 摘要字节：大端拼接并拒绝越界字', () => {
    const words = buildWithData('hash_state_to_bytes', 'STATE', '[0x67452301,0xefcdab89]');
    expect(evaluate(words, 'js').hex).toBe('67452301efcdab89');
    expect(evaluate(words, 'py').hex).toBe('67452301efcdab89');

    const overflow = buildWithData('hash_state_to_bytes', 'STATE', '[4294967296]');
    expect(evaluate(overflow, 'js').error).toBe('RangeError');
    expect(evaluate(overflow, 'py').error).toBe('ValueError');
  });
});
