/**
 * 标准→工作区面板：已降格块的替代提示（`standards-step-labels.ts`）。
 *
 * 面板只显示块 ID，而降格后的块已经不在工具箱里——不给替代演示，读者会去找一个
 * 不存在的块。这里守两件事：降格身份能映射到演示短名；活动块与拼错的名字都不产生提示。
 */
import { describe, expect, it } from 'vitest';

import { sunkBlockNotes } from '@/components/ai-helper/standards-step-labels';

describe('已降格块的替代提示', () => {
  it('降格身份给出替代演示短名', () => {
    expect(sunkBlockNotes(['mode_cbc_encrypt'])).toEqual([{ block: 'mode_cbc_encrypt', demo: 'Mode-CBC' }]);
    expect(sunkBlockNotes(['ccm_encrypt'])).toEqual([{ block: 'ccm_encrypt', demo: 'CCM-Encrypt' }]);
    expect(sunkBlockNotes(['cmac_mac'])).toEqual([{ block: 'cmac_mac', demo: 'CMAC-AES' }]);
  });

  it('只报降格的那些，活动块保持静默', () => {
    expect(
      sunkBlockNotes(['ccm_cbc_mac', 'ccm_encrypt', 'data_bytes_concat']),
    ).toEqual([{ block: 'ccm_encrypt', demo: 'CCM-Encrypt' }]);
    expect(sunkBlockNotes(['aes_encrypt_block', 'data_bytes_xor'])).toEqual([]);
  });

  it('拼错的名字不会被当成降格身份', () => {
    expect(sunkBlockNotes(['mode_cbc_encryp'])).toEqual([]);
    expect(sunkBlockNotes([])).toEqual([]);
  });
});