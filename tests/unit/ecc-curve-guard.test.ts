// @vitest-environment jsdom
/**
 * ECDH / ECDSA 共享 P-256 点运算的曲线防误用契约。
 *
 * 两条通路（ECDH、ECDSA）现在共用 ecc_point_add / ecc_point_mul；
 * 这两个入口的曲线参数是必填项，且会校验参数必须等于 secp256r1/P-256。
 * 本测试同时锁住三件事：
 *   1. 生成代码里点运算只剩一份定义（不再按族各带一份）；
 *   2. 用 secp256k1 的 p/a 调用会被显式拒绝，而不是静默算出别的曲线上的点；
 *   3. 正确的 P-256 调用仍得到标准结果（2G 坐标）。
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/procedure/blocks';
import '@/blocks/ecdh';
import '@/blocks/ecdsa';
import '@/generators/javascript';
import '@/generators/python';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand = process.env.METACRYPTO_PYTHON ||
  process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

const P256_P = 'ffffffff00000001000000000000000000000000ffffffffffffffffffffffff';
const P256_A = 'ffffffff00000001000000000000000000000000fffffffffffffffffffffffc';
const P256_GX = '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296';
const P256_GY = '4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5';
// P-256 的 2G（与 secp256k1 的 2G 不同，用它区分「算对了曲线」）
const P256_2G_X = '7cf27b188d034f7e8a52380304b51ac3c08969e277f21b35a60b48fc47669978';
const P256_2G_Y = '07775510db8ed040293d9ac69f7430dbba7dade63ce982299e04b79d227873d1';
const SECP256K1_P = 'fffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f';

function dataValue(id: string, num: string) {
  return { block: { type: 'data_value', id, fields: { NUM: num } } };
}

/** 同一个工作区里同时放 ECDH 与 ECDSA 两个 procedure，用于观察共享定义是否只发射一份 */
function generateBoth(): { python: string; javascript: string } {
  const workspaceJson = {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'procedures_defreturn',
          id: 'p_eccdh',
          x: 0,
          y: 0,
          extraState: { params: [], hasStatements: false },
          fields: { NAME: 'ECDH_Shared' },
          inputs: {
            RETURN: {
              block: {
                type: 'ecdh_shared_secret',
                id: 'b_eccdh',
                inputs: {
                  D: dataValue('d_eccdh', '"01"'),
                  QX: dataValue('qx_eccdh', `"${P256_GX}"`),
                  QY: dataValue('qy_eccdh', `"${P256_GY}"`),
                },
              },
            },
          },
        },
        {
          type: 'procedures_defreturn',
          id: 'p_ecdsa',
          x: 0,
          y: 200,
          extraState: { params: [], hasStatements: false },
          fields: { NAME: 'ECDSA_Sign' },
          inputs: {
            RETURN: {
              block: {
                type: 'ecdsa_sign',
                id: 'b_ecdsa',
                inputs: {
                  PRIV: dataValue('priv_ecdsa', '[1,2,3]'),
                  MSG: dataValue('msg_ecdsa', '"sample"'),
                },
              },
            },
          },
        },
      ],
    },
  };
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(workspaceJson, workspace);
    return {
      python: pythonGenerator.workspaceToCode(workspace) as string,
      javascript: javascriptGenerator.workspaceToCode(workspace) as string,
    };
  } finally {
    workspace.dispose();
  }
}

function runPython(code: string, tail: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ecc-curve-guard-'));
  try {
    const file = join(dir, 'guard.py');
    writeFileSync(file, `${code}\n${tail}\n`);
    return execFileSync(pythonCommand, [file], {
      encoding: 'utf8',
      timeout: 25_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runJavaScript(code: string, tail: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ecc-curve-guard-'));
  try {
    const file = join(dir, 'guard.mjs');
    writeFileSync(file, `${code}\n${tail}\n`);
    return execFileSync(process.execPath, [file], {
      encoding: 'utf8',
      timeout: 25_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('ECDH/ECDSA shared P-256 point operations', () => {
  it('emits one shared definition and no per-family copies in either language', () => {
    const { python, javascript } = generateBoth();
    expect(python.match(/^def ecc_point_add\(/gm)).toHaveLength(1);
    expect(python.match(/^def ecc_point_mul\(/gm)).toHaveLength(1);
    expect(python.match(/^def ecc_require_p256\(/gm)).toHaveLength(1);
    expect(javascript.match(/^function eccPointAdd\(/gm)).toHaveLength(1);
    expect(javascript.match(/^function eccPointMul\(/gm)).toHaveLength(1);
    expect(javascript.match(/^function eccRequireP256\(/gm)).toHaveLength(1);
    expect(python).not.toMatch(/ecdh_point_add|ecdsa_point_add|ecdh_point_mul|ecdsa_point_mul/);
    expect(javascript).not.toMatch(/ecdhPointAdd|ecdsaPointAdd|ecdhPointMul|ecdsaPointMul/);
  });

  it('rejects non-P-256 curve parameters and still computes P-256 2G (Python)', () => {
    const { python } = generateBoth();
    const tail = [
      `G = (0x${P256_GX}, 0x${P256_GY})`,
      'try:',
      `    ecc_point_mul(2, G, 0x${SECP256K1_P}, 0)`,
      "    print('WRONG-CURVE-ACCEPTED')",
      'except ValueError as error:',
      '    print(\'REJECT\', \'secp256r1\' in str(error))',
      `two = ecc_point_mul(2, G, 0x${P256_P}, 0x${P256_A})`,
      'print(format(two[0], \'064x\'), format(two[1], \'064x\'))',
    ].join('\n');
    expect(runPython(python, tail)).toBe(`REJECT True\n${P256_2G_X} ${P256_2G_Y}`);
  });

  it('rejects non-P-256 curve parameters and still computes P-256 2G (JavaScript)', () => {
    const { javascript } = generateBoth();
    const tail = [
      `const G = { x: 0x${P256_GX}n, y: 0x${P256_GY}n };`,
      'try {',
      `  eccPointMul(2n, G, 0x${SECP256K1_P}n, 0n);`,
      "  console.log('WRONG-CURVE-ACCEPTED');",
      '} catch (error) {',
      "  console.log('REJECT', String(error.message).includes('secp256r1'));",
      '}',
      `const two = eccPointMul(2n, G, 0x${P256_P}n, 0x${P256_A}n);`,
      "console.log(two.x.toString(16).padStart(64, '0'), two.y.toString(16).padStart(64, '0'));",
    ].join('\n');
    expect(runJavaScript(javascript, tail)).toBe(`REJECT true\n${P256_2G_X} ${P256_2G_Y}`);
  });
});
