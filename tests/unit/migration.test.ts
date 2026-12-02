// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { describe, expect, it, vi } from 'vitest';

import { migrateJsonState, migrateXmlText } from '@/utils/migration';
import '@/blocks/sbox/sbox';
import '@/blocks/data/number';
import '@/blocks/ctrl/iterate';
import '@/generators/python';
import '@/generators/python/ctrl/iterate';
import { pythonGenerator } from 'blockly/python';

describe('workspace migration', () => {
  it('migrates legacy XML block names', () => {
    const xml = migrateXmlText(
      '<xml><block type="crypto_rotate_left"><field name="OP">ROR32</field></block></xml>',
    );

    expect(xml).toContain('type="bit_rotate_left"');
    expect(xml).toContain('<field name="OP">ROR32</field>');
  });

  it('migrates legacy array partition output modes and remains idempotent', () => {
    const xml = '<xml><block type="crypto_partition_to_array"><value name="TARGET"><block type="data_value"><field name="NUM">B</field></block></value></block><block type="arr_partition_to_array"><value name="TARGET"><block type="data_value"><field name="NUM">W</field></block></value></block></xml>';
    const migratedXml = migrateXmlText(xml);
    expect(migratedXml).toContain('type="arr_partition_to_array"');
    expect(migratedXml).toContain('<field name="MODE">BYTES</field>');
    expect(migratedXml).toContain('<field name="MODE">WORDS32</field>');
    expect(migrateXmlText(migratedXml)).toBe(migratedXml);

    const migrated = migrateJsonState({
      variables: [
        { id: 'byte-target', name: 'B' },
        { id: 'word-target', name: 'W' },
      ],
      blocks: { blocks: [
        {
          type: 'crypto_partition_to_array',
          inputs: { TARGET: { block: { type: 'data_value', fields: { NUM: 'Block' } } } },
        },
        {
          type: 'arr_partition_to_array',
          inputs: { TARGET: { block: { type: 'data_value', fields: { NUM: 'W' } } } },
        },
        { type: 'arr_partition_to_array', fields: { MODE: 'BYTES' } },
        {
          type: 'controls_if',
          inputs: {
            DO0: {
              block: {
                type: 'crypto_partition_to_array',
                inputs: { TARGET: { shadow: { type: 'data_value', fields: { NUM: 'B' } } } },
              },
            },
          },
        },
        {
          type: 'arr_partition_to_array',
          inputs: { TARGET: { block: { type: 'variables_get', fields: { VAR: { id: 'byte-target' } } } } },
        },
        {
          type: 'controls_if',
          inputs: {
            DO0: {
              block: {
                type: 'arr_partition_to_array',
                inputs: { TARGET: { block: { type: 'variables_get', fields: { VAR: { id: 'word-target' } } } } },
              },
            },
          },
        },
      ] },
    });
    const blocks = (migrated.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(blocks.slice(0, 3).map((block) => (block.fields as Record<string, unknown>).MODE))
      .toEqual(['BYTES', 'WORDS32', 'BYTES']);
    const nested = ((blocks[3].inputs as Record<string, { block: Record<string, unknown> }>).DO0.block);
    expect(nested.type).toBe('arr_partition_to_array');
    expect((nested.fields as Record<string, unknown>).MODE).toBe('BYTES');
    const nestedTarget = (nested.inputs as Record<string, { shadow: Record<string, unknown> }>).TARGET.shadow;
    expect(nestedTarget.type).toBe('data_value');
    expect((nestedTarget.fields as Record<string, unknown>).NUM).toBe('B');
    expect((blocks[4].fields as Record<string, unknown>).MODE).toBe('BYTES');
    const nestedVariablePartition = (blocks[5].inputs as Record<string, { block: Record<string, unknown> }>).DO0.block;
    expect((nestedVariablePartition.fields as Record<string, unknown>).MODE).toBe('WORDS32');
    expect(migrateJsonState(migrated)).toEqual(migrated);
  });

  it('migrates nested partition blocks without mistaking a child mode for its parent', () => {
    const xml = '<xml><block type="arr_partition_to_array"><value name="TARGET"><block type="data_value"><field name="NUM">W</field></block></value><next><block type="arr_partition_to_array"><field name="MODE">BYTES</field><value name="TARGET"><block type="data_value"><field name="NUM">B</field></block></value></block></next></block></xml>';
    const migrated = migrateXmlText(xml);
    expect(migrated.match(/<field name="MODE">/g)).toHaveLength(2);
    expect(migrated).toContain('<field name="MODE">WORDS32</field>');
    expect(migrated).toContain('<field name="MODE">BYTES</field>');
    expect(migrateXmlText(migrated)).toBe(migrated);
  });

  it('migrates partition XML when an attribute contains a greater-than sign', () => {
    const xml = '<xml><block id="x>y" type="crypto_partition_to_array"><value name="TARGET"><block type="data_value"><field name="NUM">W</field></block></value></block></xml>';
    const migrated = migrateXmlText(xml);
    expect(migrated).toContain('<field name="MODE">WORDS32</field>');
  });

  it('changes legacy type and field names without rewriting unrelated JSON or XML fields', () => {
    const state = migrateJsonState({
      blocks: { blocks: [
        { type: 'crypto_partition_to_array', fields: { MODE: 'BYTES' } },
        { type: 'text', fields: { TEXT: 'crypto_partition_to_array' } },
        { type: 'crypto_get_text', fields: { TEXT: 'legacy text' } },
      ] },
    });
    const blocks = (state.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(blocks.map((block) => block.type)).toEqual(['arr_partition_to_array', 'text', 'data_value']);
    expect(blocks[1].fields).toEqual({ TEXT: 'crypto_partition_to_array' });
    expect(blocks[2].fields).toEqual({ NUM: 'legacy text' });

    const xml = migrateXmlText('<xml><block type="crypto_get_text"><field name="TEXT">legacy</field></block><block type="text"><field name="TEXT">keep</field></block></xml>');
    expect(xml).toContain('<block type="data_value"><field name="NUM">legacy</field></block>');
    expect(xml).toContain('<block type="text"><field name="TEXT">keep</field></block>');
  });

  it('preserves block type strings that match inherited map properties', () => {
    const types = ['toString', 'constructor', 'hasOwnProperty'];
    const state = migrateJsonState({ blocks: { blocks: types.map((type) => ({ type })) } });
    const blocks = (state.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(blocks.map((block) => block.type)).toEqual(types);
    expect(JSON.parse(JSON.stringify(state)).blocks.blocks.map((block: { type: string }) => block.type)).toEqual(types);
  });

  it('imports and round-trips legacy S-box XML with either quote style', () => {
    const cases = [
      ["<xml><block type='crypto_sbox_16x16' id='sbox-single'><field name='S0A'>ff</field></block></xml>", 'sbox-single', 10, 'ff'],
      ['<xml><block type="crypto_sbox_16x16" id="sbox-double"><field name="S1F">0f</field></block></xml>', 'sbox-double', 31, '0f'],
      ['<xml><block id="sbox-reversed" type="crypto_sbox_16x16"><field name="SFF">a5</field></block></xml>', 'sbox-reversed', 255, 'a5'],
    ] as const;

    for (const [legacyXml, blockId, cellIndex, expected] of cases) {
      const workspace = new Blockly.Workspace();
      try {
        const migrated = migrateXmlText(legacyXml);
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(migrated), workspace);

        const block = workspace.getBlockById(blockId);
        if (!block) throw new Error(`migrated S-box ${blockId} did not load`);
        expect(block.type).toBe('sbox');
        const gridData = (block as unknown as { gridData: string[] }).gridData;
        expect(gridData).toHaveLength(256);
        expect(gridData[cellIndex]).toBe(expected);

        const exported = Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace));
        workspace.clear();
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(exported), workspace);
        const reloaded = workspace.getBlockById(blockId) as unknown as { gridData: string[] } | null;
        expect(reloaded?.gridData[cellIndex]).toBe(expected);
      } finally {
        workspace.dispose();
      }
    }
  });

  it('migrates a legacy JSON S-box into extraState', () => {
    const state = migrateJsonState({
      blocks: {
        blocks: [
          {
            type: 'crypto_sbox_8x8',
            id: 'sbox-1',
            fields: { S00: '0f', ROW: 8, COL: 8 },
          },
        ],
      },
    });
    const block = (state.blocks as { blocks: Array<Record<string, unknown>> })
      .blocks[0];

    expect(block.type).toBe('sbox');
    expect(block.fields).toEqual({ ROW: 8, COL: 8 });
    expect(block.extraState).toMatchObject({
      data: '0f',
      row: '8',
      col: '8',
    });
  });

  it('keeps indexed assignment blocks as ctrl_assign', () => {
    const state = migrateJsonState({
      blocks: {
        blocks: [
          {
            type: 'ctrl_assign',
            inputs: {
              LEFT: {
                block: { type: 'data_value', fields: { NUM: 1 } },
              },
              RIGHT: { block: { type: 'math_number', fields: { NUM: 2 } } },
            },
          },
        ],
      },
    });
    const block = (state.blocks as { blocks: Array<Record<string, unknown>> })
      .blocks[0];

    expect(block.type).toBe('ctrl_assign');
    expect(block.inputs).toHaveProperty('RIGHT');
  });

  it('ctrl_iterate 的 TIMES：字段 → 值输入（JSON），次数不丢且幂等', () => {
    const state = migrateJsonState({
      blocks: {
        blocks: [
          { type: 'ctrl_iterate', fields: { VAR: 'i', TIMES: '10' }, inputs: {} },
          { type: 'ctrl_iterate', fields: { VAR: 'j', TIMES: 3 } },
        ],
      },
    });
    const blocks = (state.blocks as { blocks: Array<Record<string, unknown>> }).blocks;
    expect(blocks[0].fields).toEqual({ VAR: 'i' });
    expect(blocks[0].inputs).toEqual({
      TIMES: { shadow: { type: 'data_value', fields: { NUM: '10' } } },
    });
    expect(blocks[1].fields).toEqual({ VAR: 'j' });
    expect(migrateJsonState(state)).toEqual(state);
  });

  it('ctrl_iterate 的 TIMES：字段 → 值输入（XML），次数不丢且幂等', () => {
    const xml = migrateXmlText(
      '<xml><block type="ctrl_iterate"><field name="VAR">i</field><field name="TIMES">10</field></block></xml>',
    );
    expect(xml).toContain(
      '<value name="TIMES"><shadow type="data_value"><field name="NUM">10</field></shadow></value>',
    );
    expect(xml).not.toContain('<field name="TIMES">');
    expect(migrateXmlText(xml)).toBe(xml);
  });

  it('迁移抛错时按原状态返回并留下警告（A1：不静默吞）', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const cyclic: Record<string, unknown> = { blocks: { blocks: [] } };
      cyclic.self = cyclic;
      expect(migrateJsonState(cyclic)).toBe(cyclic);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('json-migrate');
    } finally {
      warn.mockRestore();
    }
  });

  it('迁移后的旧工作区照旧生成 `range(10)`', () => {
    const state = migrateJsonState({
      blocks: { blocks: [{ type: 'ctrl_iterate', fields: { VAR: 'i', TIMES: '10' } }] },
    });
    const workspace = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(state, workspace);
      const code = pythonGenerator.workspaceToCode(workspace);
      expect(code).toContain('for i in range(10):');
    } finally {
      workspace.dispose();
    }
  });

  it('ccm_b0 / ccm_cbc_mac 的 TAGLEN：字段 → 值输入（XML），t 不丢且幂等', () => {
    const xml = migrateXmlText(
      '<xml><block type="ccm_b0"><field name="TAGLEN">4</field></block>' +
        '<block type="ccm_cbc_mac"><field name="TAGLEN">6</field></block></xml>',
    );
    expect(xml).toContain(
      '<value name="TAGLEN"><shadow type="data_value"><field name="NUM">4</field></shadow></value>',
    );
    expect(xml).toContain(
      '<value name="TAGLEN"><shadow type="data_value"><field name="NUM">6</field></shadow></value>',
    );
    expect(xml).not.toContain('<field name="TAGLEN">');
    expect(migrateXmlText(xml)).toBe(xml);
  });

  it('ccm_counter_block / ccm_ctr 的 TAGLEN 是死参数，迁移时直接删（XML）', () => {
    const xml = migrateXmlText(
      '<xml><block type="ccm_counter_block"><field name="NONCE">[]</field><field name="TAGLEN">4</field></block>' +
        '<block type="ccm_ctr"><field name="TAGLEN">4</field></block></xml>',
    );
    expect(xml).not.toContain('name="TAGLEN"');
    expect(migrateXmlText(xml)).toBe(xml);
  });

  it('嵌套 ccm 块：TAGLEN 只迁移本块直接子字段，XML 不被削断、已连接输入不丢', () => {
    // 旧工作区里 ccm_ctr 的输出（Bytes）与 ccm_b0 的输出（IntList）都能接进另一个 ccm 块，
    // 因此会出现嵌套。字段检索若命中子块，外层替换区间会与子块的重叠而削断 XML。
    const xml = migrateXmlText(
      '<xml>' +
        '<block type="ccm_cbc_mac" id="cm">' +
        '<value name="MSG"><block type="ccm_ctr" id="ct"><field name="TAGLEN">4</field></block></value>' +
        '<field name="TAGLEN">8</field>' +
        '</block>' +
        '<block type="ccm_b0" id="b0">' +
        '<value name="NONCE"><block type="ccm_b0" id="inner"><field name="TAGLEN">4</field></block></value>' +
        '<field name="TAGLEN">6</field>' +
        '</block>' +
        '</xml>',
    );

    const dom = new DOMParser().parseFromString(xml, 'text/xml');
    expect(dom.getElementsByTagName('parsererror')).toHaveLength(0);

    const directValue = (block: Element, name: string): Element | null => {
      const values = Array.from(block.children).filter((child) => child.tagName === 'value');
      return values.find((value) => value.getAttribute('name') === name) ?? null;
    };
    const shadowNumber = (block: Element, name: string): string | null => {
      const value = directValue(block, name);
      return value?.getElementsByTagName('field')[0]?.textContent ?? null;
    };

    const cbc = dom.querySelector('block[type="ccm_cbc_mac"]')!;
    expect(shadowNumber(cbc, 'TAGLEN')).toBe('8');
    expect(directValue(cbc, 'MSG')).not.toBeNull();
    expect(cbc.querySelector('block[type="ccm_ctr"]')!.getElementsByTagName('field')).toHaveLength(0);

    const outerB0 = dom.querySelector('block[id="b0"]')!;
    expect(shadowNumber(outerB0, 'TAGLEN')).toBe('6');
    expect(directValue(outerB0, 'NONCE')).not.toBeNull();
    expect(shadowNumber(outerB0.querySelector('block[id="inner"]')!, 'TAGLEN')).toBe('4');

    expect(migrateXmlText(xml)).toBe(xml);
  });

  it('ccm_b0 / ccm_cbc_mac 的 TAGLEN：JSON 字段 → data_value 影子输入（幂等）', () => {
    type Shadow = { shadow: { type: string; fields: { NUM: string } } };
    const tagNum = (block: Record<string, unknown>): string | undefined => {
      const inputs = block.inputs as Record<string, Shadow> | undefined;
      return inputs?.TAGLEN?.shadow.fields.NUM;
    };
    const state = migrateJsonState({
      blocks: {
        blocks: [
          { type: 'ccm_b0', fields: { TAGLEN: '4' } },
          { type: 'ccm_cbc_mac', fields: { TAGLEN: '6' } },
          { type: 'ccm_counter_block', fields: { TAGLEN: '4' } },
          { type: 'ccm_ctr', fields: { TAGLEN: '4' } },
          {
            type: 'ccm_b0',
            fields: { TAGLEN: '8' },
            inputs: { TAGLEN: { shadow: { type: 'data_value', fields: { NUM: '8' } } } },
          },
        ],
      },
    }) as { blocks: { blocks: Array<Record<string, unknown>> } };
    const [b0, cbc, counter, ctr, already] = state.blocks.blocks;
    expect((b0.fields as Record<string, unknown> | undefined)?.TAGLEN).toBeUndefined();
    expect(tagNum(b0)).toBe('4');
    expect((cbc.fields as Record<string, unknown> | undefined)?.TAGLEN).toBeUndefined();
    expect(tagNum(cbc)).toBe('6');
    expect((counter.fields as Record<string, unknown> | undefined)?.TAGLEN).toBeUndefined();
    expect(counter.inputs).toBeUndefined();
    expect((ctr.fields as Record<string, unknown> | undefined)?.TAGLEN).toBeUndefined();
    expect(already.inputs).toBeDefined();
    expect(tagNum(already)).toBe('8');
    expect(JSON.stringify(migrateJsonState(state))).toBe(JSON.stringify(state));
  });
});

describe('multi-param template migration (2026-12-01)', () => {
  it('adds PARAM_NAME_i / PARAM_TYPE_i to legacy single-param template instances', () => {
    const state = {
      blocks: {
        languageVersion: 0,
        blocks: [
          { type: 'proc_mode_ecb', fields: { FUNC_NAME: 'proc_mode_ecb', PARAM_NAME: 'data', PARAM_TYPE: 'bytes' } },
          { type: 'crypto_encrypt_func', fields: { FUNC_NAME: 'crypto_encrypt_func', PARAM_NAME: 'message', PARAM_TYPE: 'message' } },
        ],
      },
    };
    const migrated = migrateJsonState(state) as { blocks: { blocks: Array<Record<string, unknown>> } };
    const [mode, crypto] = migrated.blocks.blocks;
    const modeFields = mode.fields as Record<string, unknown>;
    expect(modeFields.PARAM_NAME_0).toBe('data');
    expect(modeFields.PARAM_TYPE_0).toBe('bytes');
    expect(modeFields.PARAM_NAME_1).toBe('key');
    expect(modeFields.PARAM_TYPE_1).toBe('bytes');
    expect(modeFields.PARAM_NAME).toBeUndefined();
    const cryptoFields = crypto.fields as Record<string, unknown>;
    expect(cryptoFields.PARAM_NAME_0).toBe('message');
    expect(cryptoFields.PARAM_NAME_1).toBe('key');
    // 幂等：再迁移一次不再变化
    expect(JSON.stringify(migrateJsonState(migrated))).toBe(JSON.stringify(migrated));
  });

  it('keeps MULTI_PARAM_TEMPLATE_PARAMS in sync with TEMPLATE_REGISTRY', async () => {
    const { MULTI_PARAM_TEMPLATE_PARAMS } = await import('@/utils/migration/json-migrate');
    const { TEMPLATE_REGISTRY } = await import('@/blocks/procedure/blocks/shared');
    for (const [type, params] of Object.entries(MULTI_PARAM_TEMPLATE_PARAMS)) {
      const registered = TEMPLATE_REGISTRY[type];
      expect(registered, `模板未注册: ${type}`).toBeTruthy();
      const registeredParams = registered.params
        ?? [{ name: registered.paramName, type: registered.paramType }];
      expect(registeredParams, `参数表漂移: ${type}`).toEqual(params);
    }
  });
});
