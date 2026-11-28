/**
 * Falcon Verify 积木块定义 — Algorithm 16（Falcon Specification v1.2 §3.10.2）
 *
 * 依据原文：
 *   1. `c ← HashToPoint(r∥m, q, n)`
 *   2. `s2 ← Decompress(s, 8·sbytelen − 328)`
 *   3. `s2 = ⊥` 时拒绝（编码非法）
 *   4. `s1 ← c − s2·h mod q`，归一化到 `⌈−q/2⌉ … ⌊q/2⌋`
 *   5. `‖(s1, s2)‖² ≤ ⌊β²⌋` 时接受，否则拒绝
 *
 * 三处容易搞错的细节，都由原文点名：
 *   - 第 2 步的位长是 `8·sbytelen − 328`，即去掉 1 字节头与 40 字节 nonce r；
 *   - 第 4 步的乘法在 `Zq[x]/(x^n+1)` 里做，是 **negacyclic**（回绕项带负号），
 *     不是普通卷积；
 *   - 判据比较的是**范数平方**（原文明确说「为避免开方，可只用整数运算比较平方」）。
 *
 * 参数取值见 Table 3.3：`q = 12289`、`n = 512` 时 `⌊β²⌋ = 34034726`、`sbytelen = 666`；
 * `n = 1024` 时 `⌊β²⌋ = 70265242`、`sbytelen = 1280`。
 */
import { TYPE_BYTES, TYPE_INT_LIST, TYPE_NUMBER, TYPE_STRING } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_VERIFY_BLOCK_TYPES = ['falcon_verify'] as const;

export type FalconVerifyBlockType = (typeof FALCON_VERIFY_BLOCK_TYPES)[number];

// Verify (Algorithm 16)：取整个签名（1 字节头 + 40 字节 nonce + 压缩的 s），
// 与公钥 h 一起判定接受与否。返回 Boolean。
Blockly.Blocks['falcon_verify'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck([TYPE_STRING, TYPE_BYTES])
      .appendField('Falcon Verify(m =');
    this.appendValueInput('SIG')
      .setCheck(TYPE_BYTES)
      .appendField(', sig =');
    this.appendValueInput('PK')
      .setCheck(TYPE_INT_LIST)
      .appendField(', pk =');
    this.appendValueInput('BOUND')
      .setCheck(TYPE_NUMBER)
      .appendField(', ⌊β²⌋ =');
    this.appendValueInput('Q')
      .setCheck(TYPE_NUMBER)
      .appendField(', q =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, 'Boolean');
    this.setColour(230);
    this.setTooltip(
      'Falcon Verify: accept or reject per Falcon v1.2 Algorithm 16. Hashes r||m with HashToPoint, decompresses s from the sig tail, computes s1 = c - s2*h in Zq[x]/(x^n+1) and checks the squared norm of (s1, s2) against the bound. Returns false on any malformed encoding instead of throwing.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
