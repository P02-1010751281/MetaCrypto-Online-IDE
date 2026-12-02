/**
 * P4 A 线 · 画布类型门探针（第二 / 第三份标准切片）
 *
 * 判决器（p4-verdicts.ts）说「某几步在画布上拼不出来」时，依据必须来自 Blockly 的运行时连接结果，
 * 而不是读 `BLOCK-IO-CONTRACT.json`。本脚本在 jsdom + Blockly 里**真的连一次**，每个用例一个
 * 期望（blocked / allowed），并同时记录契约层的 `compatibility()` 判定——两者同向且独立。
 *
 * 两份标准的用例（`--standard` 选择，默认 sp800-38b-cmac 以保持既有产物逐字节不变）：
 *   - sp800-38b-cmac：
 *     subkey-l:   aes_encrypt_block.Bytes → cmac_double.X(IntList)    预期被拒（直连仍不可行）
 *     subkey-l-convert: aes_encrypt_block.Bytes → data_bytes_to_int_list.BYTES 预期通过（§78 转换块）
 *     subkey-double: data_bytes_to_int_list.IntList → cmac_double.X  预期通过（两条边合成 L→K1→K2）
 *     subkey-K:   cmac_double.IntList     → cmac_subkeys.KEY(Bytes)   预期被拒（缺 IntList→Bytes）
 *     mac-key:    aes_encrypt_block.Bytes → cmac_mac.KEY(Bytes)       预期通过（正对照）
 *     subkey-back: data_int_list_to_bytes.IntList → cmac_subkeys.KEY  预期通过（§164 的新反向转换）
 *     mask-xor:   aes_encrypt_block.Bytes → data_bytes_xor.A(Bytes)    预期通过（§164 的字节异或）
 *     last-mask-k1: pq_bytes_slice.Bytes  → cmac_last_mask.K1(Bytes)   预期通过（§165 的最后块掩码块）
 *     last-mask-last: data_bytes_xor.Bytes → cmac_last_mask.LAST(Bytes) 预期通过
 *   - sp800-38c-ccm（分解链：格式化 → CBC-MAC / CTR）：
 *     nonce-format: data_int_list.IntList → ccm_b0.NONCE              预期通过
 *     b0-aad:       ccm_b0.IntList        → ccm_cbc_mac.AAD(IntList)  预期通过（同类型门正对照）
 *     b0-msg:       ccm_b0.IntList        → ccm_cbc_mac.MSG(Bytes)    预期被拒
 *     aadprefix-msg: ccm_aad_len_prefix.IntList → ccm_cbc_mac.MSG     预期被拒
 *     counter-ecb:  ccm_counter_block.IntList → aes_encrypt_block.STATE 预期被拒
 *     counter-convert: ccm_counter_block.IntList → data_bytes_to_int_list.BYTES 预期被拒（§78 块是 Bytes→IntList，方向相反）
 *     concat-intlist: ccm_counter_block.IntList → pq_byte_concat.A(Bytes) 预期被拒（拼接块在，但不收 IntList）
 *     concat-bytes: aes_encrypt_block.Bytes → pq_byte_concat.A(Bytes) 预期通过（拼接块的 Bytes×Bytes 正对照）
 *     encode-trap:  ccm_counter_block.IntList → pq_byte_encode.INPUT(IntList) 预期通过但语义不成立
 *                   （ByteEncode_d 固定 256 个系数、按 d 位打包；d 下拉只有 1/4/5/10/11/12）
 *     state-trap:   ccm_counter_block.IntList → hash_state_to_bytes.STATE(IntList) 预期通过但语义不成立
 *                   （按 32/64 位状态字大端串接，逐元素 4/8 字节）
 *     concat-carry: pq_byte_encode.Bytes → pq_byte_concat.A(Bytes)     预期通过（错值可以继续往后流）
 *     key-cbc:      aes_encrypt_block.Bytes → ccm_cbc_mac.KEY(Bytes) 预期通过（正对照）
 *     counter-bytes: ccm_counter_block.IntList → data_int_list_to_bytes.INT_LIST 预期通过
 *     bytes-ecb:    data_int_list_to_bytes.Bytes → aes_encrypt_block.STATE      预期通过（两步合成 S_i）
 *     mask-xor:     ccm_cbc_mac.Bytes → data_bytes_xor.A(Bytes)       预期通过（标签掩码的异或）
 *     xor-slice:    data_bytes_xor.Bytes → pq_bytes_slice.INPUT(Bytes) 预期通过（T = MSB_t(...)）
 *     pad-zero-concat: pq_byte_concat.Bytes → pad_zero.DATA(Bytes)     预期通过（§165 修好对齐语义后）
 *     pad-zero-msg:  pad_zero.Bytes      → ccm_cbc_mac.MSG(Bytes)      预期通过
 *
 * 后四条是同一件事的两面：**类型门放行不等于语义成立**。CCM 缺的是「逐字节」的 IntList→Bytes，
 * 而画布上两个 IntList→Bytes 块（pq_byte_encode / hash_state_to_bytes）类型对得上、取值域对不上，
 * 探针必须把这两种情况分开记，否则「类型可连」会被误读成「这一步能搭」。
 *
 * 用法：
 *   AIVERIFY_ENTRY=scripts/p4-connect-probe.ts AIVERIFY_OUTDIR=dist-verify/p4-connect \
 *     npx vite build --config vite.verify.config.ts
 *   node dist-verify/p4-connect/p4-connect-probe.js [--standard <id>] [--out <json>]
 */
import { resolve } from 'node:path';

import { JSDOM } from 'jsdom';

type Globals = typeof globalThis & {
  document: unknown;
  window: unknown;
  DOMParser: unknown;
  XMLSerializer: unknown;
  Node: unknown;
  Element: unknown;
};

interface ConnectionLike {
  connect(other: ConnectionLike): void;
  isConnected(): boolean;
  getCheck(): string[] | null;
}

interface BlockLike {
  type: string;
  outputConnection: ConnectionLike | null;
  getInput(name: string): { connection: ConnectionLike | null } | null;
  dispose(): void;
}

interface WorkspaceLike {
  newBlock(type: string): BlockLike;
  dispose(): void;
}

interface Case {
  id: string;
  note: string;
  source: string;
  target: string;
  targetInput: string;
  expect: 'blocked' | 'allowed';
}

interface ProbeConfig {
  id: string;
  purpose: string;
  cases: Case[];
}

const PROBES: Record<string, ProbeConfig> = {
  'sp800-38b-cmac': {
    id: 'sp800-38b-cmac',
    purpose: '判定 SP 800-38B §6.1 的四步能否在画布上拼出来（运行时连接结果，不读契约 JSON）',
    cases: [
      {
        id: 'subkey-l',
        note: '§6.1 第一步 L = CIPH_K(0^b) 的产物接到加倍：Bytes → IntList',
        source: 'aes_encrypt_block',
        target: 'cmac_double',
        targetInput: 'X',
        expect: 'blocked',
      },
      {
        id: 'subkey-l-convert',
        note: '§6.1 第一步落到转换块：L（Bytes）接 §78 的 data_bytes_to_int_list.BYTES，预期通过',
        source: 'aes_encrypt_block',
        target: 'data_bytes_to_int_list',
        targetInput: 'BYTES',
        expect: 'allowed',
      },
      {
        id: 'subkey-double',
        note: '§6.1 第二步入口：转换块产出的 IntList 接 cmac_double.X，预期通过——与上一条合起来即 L→K1→K2 的分解链',
        source: 'data_bytes_to_int_list',
        target: 'cmac_double',
        targetInput: 'X',
        expect: 'allowed',
      },
      {
        id: 'subkey-K',
        note: '§6.1 最后一步返回 K1‖K2：加倍产出的 IntList 接到只收 Bytes 的子密钥块（反向转换块不存在）',
        source: 'cmac_double',
        target: 'cmac_subkeys',
        targetInput: 'KEY',
        expect: 'blocked',
      },
      {
        id: 'subkey-back',
        note: '§164 新块：加倍链产出的 IntList 经 data_int_list_to_bytes 回到 Bytes，接 cmac_subkeys.KEY（修复 §162 记的残留边界）',
        source: 'data_int_list_to_bytes',
        target: 'cmac_subkeys',
        targetInput: 'KEY',
        expect: 'allowed',
      },
      {
        id: 'mask-xor',
        note: '§164 新块：最后块掩码要用的字节异或块在画布上（Bytes×Bytes→Bytes）',
        source: 'aes_encrypt_block',
        target: 'data_bytes_xor',
        targetInput: 'A',
        expect: 'allowed',
      },
      {
        id: 'last-mask-k1',
        note: '§165 新块：cmac_subkeys（32 字节）经 pq_bytes_slice 拆出的 K1 接 cmac_last_mask.K1，预期通过',
        source: 'pq_bytes_slice',
        target: 'cmac_last_mask',
        targetInput: 'K1',
        expect: 'allowed',
      },
      {
        id: 'last-mask-last',
        note: '§165 新块：最后块（Bytes）接 cmac_last_mask.LAST，预期通过',
        source: 'data_bytes_xor',
        target: 'cmac_last_mask',
        targetInput: 'LAST',
        expect: 'allowed',
      },
      {
        id: 'mac-key',
        note: '正对照：同一份 Bytes 接 cmac_mac 的 KEY（Bytes→Bytes）必须连得上',
        source: 'aes_encrypt_block',
        target: 'cmac_mac',
        targetInput: 'KEY',
        expect: 'allowed',
      },
    ],
  },
  'sp800-38c-ccm': {
    id: 'sp800-38c-ccm',
    purpose: '判定 SP 800-38C CCM 的分解链能否在画布上拼出来：格式化产物（IntList）与 CBC-MAC/CTR 入口（Bytes）之间的关键类型门（运行时连接结果，不读契约 JSON）',
    cases: [
      {
        id: 'nonce-format',
        note: '§A.2 格式化的入口：7–13 字节 nonce 用 IntList 字面量喂 ccm_b0.NONCE',
        source: 'data_int_list',
        target: 'ccm_b0',
        targetInput: 'NONCE',
        expect: 'allowed',
      },
      {
        id: 'b0-aad',
        note: '同类型门正对照：ccm_b0 的 IntList 产物能接 ccm_cbc_mac 的 IntList 入口（只是类型门，B0 语义上不是 AAD）',
        source: 'ccm_b0',
        target: 'ccm_cbc_mac',
        targetInput: 'AAD',
        expect: 'allowed',
      },
      {
        id: 'b0-msg',
        note: '格式化产物接明文入口：ccm_b0（IntList）→ ccm_cbc_mac.MSG（Bytes），预期被拒',
        source: 'ccm_b0',
        target: 'ccm_cbc_mac',
        targetInput: 'MSG',
        expect: 'blocked',
      },
      {
        id: 'aadprefix-msg',
        note: 'AAD 长度前缀（IntList）接明文入口（Bytes），预期被拒——AAD 正文编码只能留在块闭包里',
        source: 'ccm_aad_len_prefix',
        target: 'ccm_cbc_mac',
        targetInput: 'MSG',
        expect: 'blocked',
      },
      {
        id: 'counter-ecb',
        note: 'S_i = AES_K(Ctr_i)：计数器块（IntList）接 AES 块 DATA（Bytes），预期被拒——画布不能单独算计数器密钥流',
        source: 'ccm_counter_block',
        target: 'aes_encrypt_block',
        targetInput: 'STATE',
        expect: 'blocked',
      },
      {
        id: 'counter-convert',
        note: '§78 的 data_bytes_to_int_list 是 Bytes→IntList，方向与「计数器 IntList→AES Bytes」相反，预期被拒',
        source: 'ccm_counter_block',
        target: 'data_bytes_to_int_list',
        targetInput: 'BYTES',
        expect: 'blocked',
      },
      {
        id: 'concat-intlist',
        note: '字节拼接块在画布上（pq_byte_concat，Bytes×Bytes→Bytes），但它不收 IntList——「缺拼接块」不成立，缺的是逐字节的 IntList→Bytes',
        source: 'ccm_counter_block',
        target: 'pq_byte_concat',
        targetInput: 'A',
        expect: 'blocked',
      },
      {
        id: 'concat-bytes',
        note: '正对照：两段 Bytes 用 pq_byte_concat 拼接必须连得上——C‖T 这类字节串组装本身有块',
        source: 'aes_encrypt_block',
        target: 'pq_byte_concat',
        targetInput: 'A',
        expect: 'allowed',
      },
      {
        id: 'encode-trap',
        note: '类型门放行、语义不成立：pq_byte_encode 收 IntList 出 Bytes，但 ByteEncode_d 固定 256 个系数并按 d 位打包（d 下拉只有 1/4/5/10/11/12），16 元素的计数器块不是它的取值域',
        source: 'ccm_counter_block',
        target: 'pq_byte_encode',
        targetInput: 'INPUT',
        expect: 'allowed',
      },
      {
        id: 'state-trap',
        note: '类型门放行、语义不成立：hash_state_to_bytes 按 32/64 位状态字大端串接（逐元素 4/8 字节），不是逐字节转换',
        source: 'ccm_counter_block',
        target: 'hash_state_to_bytes',
        targetInput: 'STATE',
        expect: 'allowed',
      },
      {
        id: 'concat-carry',
        note: '上一条的错值还能继续往后流：pq_byte_encode 的 Bytes 产物接拼接块（类型门对「语义错」没有分辨力）',
        source: 'pq_byte_encode',
        target: 'pq_byte_concat',
        targetInput: 'A',
        expect: 'allowed',
      },
      {
        id: 'counter-bytes',
        note: '§164 新块：计数器块（IntList）经 data_int_list_to_bytes 转成等长字节串',
        source: 'ccm_counter_block',
        target: 'data_int_list_to_bytes',
        targetInput: 'INT_LIST',
        expect: 'allowed',
      },
      {
        id: 'bytes-ecb',
        note: '§164：转换后的字节串接 AES 块 DATA——与上一条两步合成 S_i = AES_K(Ctr_i)',
        source: 'data_int_list_to_bytes',
        target: 'aes_encrypt_block',
        targetInput: 'STATE',
        expect: 'allowed',
      },
      {
        id: 'mask-xor',
        note: '§164 新块：标签掩码 T = MSB_t(X ⊕ S0) 的异或段在画布上',
        source: 'ccm_cbc_mac',
        target: 'data_bytes_xor',
        targetInput: 'A',
        expect: 'allowed',
      },
      {
        id: 'xor-slice',
        note: '§164：异或结果接 pq_bytes_slice 取 MSB_t（t 为字节长度）',
        source: 'data_bytes_xor',
        target: 'pq_bytes_slice',
        targetInput: 'INPUT',
        expect: 'allowed',
      },
      {
        id: 'pad-zero-concat',
        note: '§165：拼接产物（Bytes）接 pad_zero.DATA——pad_zero 现在补到整数倍、已对齐不补，两步合成 §A.2 的 Pad',
        source: 'pq_byte_concat',
        target: 'pad_zero',
        targetInput: 'DATA',
        expect: 'allowed',
      },
      {
        id: 'pad-zero-msg',
        note: '§165：补零后的明文块（Bytes）接 ccm_cbc_mac.MSG，预期通过',
        source: 'pad_zero',
        target: 'ccm_cbc_mac',
        targetInput: 'MSG',
        expect: 'allowed',
      },
      {
        id: 'key-cbc',
        note: '正对照：AES 块的 Bytes 输出接 ccm_cbc_mac.KEY（Bytes→Bytes）必须连得上',
        source: 'aes_encrypt_block',
        target: 'ccm_cbc_mac',
        targetInput: 'KEY',
        expect: 'allowed',
      },
    ],
  },
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  const standardIndex = process.argv.indexOf('--standard');
  const standardId = standardIndex >= 0 ? process.argv[standardIndex + 1] : 'sp800-38b-cmac';
  const probe = PROBES[standardId];
  if (!probe) {
    console.error(`未知标准 ${standardId}；可选：${Object.keys(PROBES).join(' / ')}`);
    process.exit(2);
  }
  const outIndex = process.argv.indexOf('--out');
  const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : '';

  // headless DOM 桩（必须先于 import Blockly）
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/' });
  const globals = globalThis as Globals;
  globals.document = dom.window.document;
  globals.window = dom.window;
  globals.DOMParser = dom.window.DOMParser;
  globals.XMLSerializer = dom.window.XMLSerializer;
  globals.Node = dom.window.Node;
  globals.Element = dom.window.Element;

  const Blockly = (await import('blockly/core')).default ?? (await import('blockly/core'));
  const { setLocale } = await import('blockly/core');
  // 与 verify-project 同款用法；模块命名空间带 default，setLocale 只要 string 字典，这里显式窄化
  setLocale((await import('blockly/msg/en')) as unknown as { [key: string]: string });
  await import('blockly/blocks');
  await import('@/blocks');
  await import('@/generators/python');
  await import('@/generators/javascript');
  const { compatibility, inputCheck, loadContract, outputCheck } = await import('./ai-helper-contract');

  const workspace = new Blockly.Workspace() as unknown as WorkspaceLike;
  const contract = loadContract();

  const results = probe.cases.map((item) => {
    const source = workspace.newBlock(item.source);
    const target = workspace.newBlock(item.target);
    const inputConnection = target.getInput(item.targetInput)?.connection ?? null;
    const outputConnection = source.outputConnection;
    const expectedCheck = inputConnection?.getCheck() ?? null;
    const actualCheck = outputConnection?.getCheck() ?? null;

    let blocked = false;
    let message = '';
    if (!inputConnection) {
      blocked = true;
      message = `块 ${item.target} 没有值输入 ${item.targetInput}`;
    } else if (!outputConnection) {
      blocked = true;
      message = `块 ${item.source} 没有输出连接`;
    } else {
      try {
        inputConnection.connect(outputConnection);
        if (!inputConnection.isConnected()) {
          blocked = true;
          message = 'connect() 未抛错但连接未建立';
        }
      } catch (error) {
        blocked = true;
        message = errorMessage(error);
      }
    }
    const connected = inputConnection ? inputConnection.isConnected() : false;

    // 契约层的判定（与运行时结果分开记，二者不一致本身就是读数）
    const contractVerdict = compatibility(
      inputCheck(contract, item.target, item.targetInput),
      outputCheck(contract, item.source),
    );

    source.dispose();
    target.dispose();

    return {
      id: item.id,
      note: item.note,
      source: item.source,
      target: `${item.target}.${item.targetInput}`,
      sourceOutputCheck: actualCheck,
      targetInputCheck: expectedCheck,
      contractVerdict,
      connected,
      blocked,
      error: message,
      expect: item.expect,
      pass: item.expect === 'blocked' ? blocked : connected,
    };
  });

  const failures = results.filter((item) => !item.pass);
  const payload = {
    schemaVersion: 1,
    generatedBy: 'scripts/p4-connect-probe.ts',
    // 默认标准保持原产物形状；只有新标准才带 standard 字段。
    ...(standardId === 'sp800-38b-cmac' ? {} : { standard: standardId }),
    purpose: probe.purpose,
    cases: results,
    counts: {
      cases: results.length,
      blocked: results.filter((item) => item.blocked).length,
      allowed: results.filter((item) => item.connected).length,
      pass: results.filter((item) => item.pass).length,
      fail: failures.length,
    },
  };

  if (standardId !== 'sp800-38b-cmac') console.log(`PROBE standard=${standardId}`);
  for (const item of results) {
    console.log(`PROBE ${item.id.padEnd(14)} ${item.blocked ? 'BLOCKED' : 'CONNECTED'} ` +
      `src=${item.sourceOutputCheck?.join('|') ?? '-'} → ${item.target}=${item.targetInputCheck?.join('|') ?? '-'} ` +
      `contract=${item.contractVerdict} expect=${item.expect} ${item.pass ? 'PASS' : 'FAIL'}`);
    if (item.error) console.log(`       error: ${item.error}`);
  }
  console.log(`PROBE cases=${payload.counts.cases} blocked=${payload.counts.blocked} ` +
    `allowed=${payload.counts.allowed} pass=${payload.counts.pass} fail=${payload.counts.fail}`);

  if (outPath) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(resolve(process.cwd(), outPath), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`PROBE out=${outPath}`);
  }

  workspace.dispose();
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('FAILED:', error);
  process.exit(1);
});
