/**
 * 字节串运算块。
 *
 * - `data_bytes_xor`：A ⊕ B（等长逐字节异或）
 * - `data_bytes_concat`：A‖B（整串拼接）
 * - `data_bytes_slice`：从 START 起取 LENGTH 字节（越界截断）
 * - `data_bytes_pad`：右侧补 0x00 到 SIZE 字节（超长报错，不截断）
 * - `data_bytes_increment`：按大端无符号整数加一（16 字节计数器块推进）
 *
 * 为什么单独成块：SP 800-38B §6.2 的最后块掩码与 SP 800-38C 的标签掩码都是「两个 16 字节串异或」。
 * 画布上原本只有处理 32-bit Number 的 `bit_operation` / `bit_expr_infix`，都不吃 Bytes，
 * 这两步只能留在生成器闭包里（RESULTS §163 记录的缺口）。等长是硬条件：长度不同直接报错，
 * 不补零、不截断。
 *
 * 拼接 / 子串 / 右补零三个块服务于同一件事：把「按块迭代」的复合块（GCM、CCM、CMAC、XTS、
 * ECB/CBC/CTR 各模式）由基元搭出来。循环用 `ctrl_iterate`、块坐标用 `arr_slice` 都已有，
 * 但 Bytes 既不能 `push` 也不能相加，缺的正是这三步；否则整段循环只能留在生成器闭包里。
 * 「块数」⌈len/size⌉ 在 `measurement.ts`（按标准写法 n = ⌈len(M)/b⌉）。
 *
 * 校验口径统一：输入必须是字节序列（JS：Uint8Array/ArrayBuffer/数组；Python：bytes/bytearray/list/tuple），
 * 每个元素必须是 0..255 的整数值；长度参数必须是非负安全整数。越界一律报错，不静默补齐或截断。
 */

import * as Blockly from 'blockly/core';

import { TYPE_BOOLEAN, TYPE_BYTES, TYPE_NUMBER } from '@cc/constants/block-types';

export const BYTES_OP_BLOCK_TYPES = [
  'data_bytes_xor',
  'data_bytes_concat',
  'data_bytes_slice',
  'data_bytes_pad',
  'data_bytes_increment',
  'data_bytes_equal',
] as const;

export type BytesOpBlockType = (typeof BYTES_OP_BLOCK_TYPES)[number];

Blockly.Blocks['data_bytes_xor'] = {
  init: function() {
    this.appendValueInput('A')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_XOR || 'BytesXor(');
    this.appendValueInput('B')
      .setCheck(TYPE_BYTES)
      .appendField(', ');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_XOR_TOOLTIP ||
        '逐字节异或 A ⊕ B：两段 Bytes 必须等长，结果与输入等长；长度不等或元素越界一律报错，不补零、不截断'
    );
    this.setHelpUrl('');
  }
};

/**
 * 整串拼接。
 *
 * 为什么不用 `arr_append`：那是「往列表末尾追加一个元素」，元素域是 Number；把一整段 Bytes
 * 追加进去只会得到嵌套容器。拼接两个字节串是密文 / 标签 / 填充后消息的常规写法，因此单列一块。
 */
Blockly.Blocks['data_bytes_concat'] = {
  init: function() {
    this.appendValueInput('A')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_CONCAT || 'BytesConcat(');
    this.appendValueInput('B')
      .setCheck(TYPE_BYTES)
      .appendField(', ');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_CONCAT_TOOLTIP ||
        '按顺序拼接两段 Bytes：结果长度等于两段长度之和，内容为 A 后接 B；元素越界报错，不静默丢弃'
    );
    this.setHelpUrl('');
  }
};

/**
 * 子串取值。
 *
 * 与 `arr_slice` 的分工：那个对 IntList 取元素区间，这个是取**字节串的子串**并保持 Bytes 类型，
 * 因此能直接接 `data_bytes_xor` / 分组密码块，不必先转 IntList 再转回来。
 */
Blockly.Blocks['data_bytes_slice'] = {
  init: function() {
    this.appendValueInput('X')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_SLICE || 'BytesSlice(');
    this.appendValueInput('START')
      .setCheck(TYPE_NUMBER)
      .appendField(' start:');
    this.appendValueInput('LENGTH')
      .setCheck(TYPE_NUMBER)
      .appendField(' len:');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_SLICE_TOOLTIP ||
        '从 START 起取 LENGTH 个字节：START 与 LENGTH 须为非负安全整数，越界按剩余长度截断（START 超过长度得空串）；不做负索引'
    );
    this.setHelpUrl('');
  }
};

/**
 * 右补零。
 *
 * 用途是「把末块补齐到一个分组再送去加密」：CCM 的部分消息块补零、XTS 末块补齐后做密文窃取。
 * 只补不截——长度已经超过 SIZE 时报错，免得「先补零再截断」把超长输入悄悄吃掉。
 */
Blockly.Blocks['data_bytes_pad'] = {
  init: function() {
    this.appendValueInput('X')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_PAD || 'PadRight(');
    this.appendValueInput('SIZE')
      .setCheck(TYPE_NUMBER)
      .appendField(' size:');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_PAD_TOOLTIP ||
        '在右侧补 0x00 到 SIZE 字节：SIZE 须为安全整数，输入已超过 SIZE 时报错（不截断）；正好等长时原样返回'
    );
    this.setHelpUrl('');
  }
};

/**
 * 大端加一。
 *
 * 用途是计数器模式的分组推进：SP 800-38A §6.5 的计数器是 128 位大端整数，
 * 每次取密钥流前对整个块 +1（进位贯穿到最高字节）。`gcm_inc32` 只动最右 32 位，
 * 是 SP 800-38D 的专用约定，不能拿来冒充 38A 的计数器。
 */
Blockly.Blocks['data_bytes_increment'] = {
  init: function() {
    this.appendValueInput('X')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_INCREMENT || 'BytesIncrement(');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_INCREMENT_TOOLTIP ||
        '把整段字节当大端无符号整数加一（进位贯穿全串，最高字节溢出后回绕），结果与输入等长；空输入报错'
    );
    this.setHelpUrl('');
  }
};

/**
 * 字节串相等。
 *
 * 用途是失败路径：CCM 解密要判断「重算标签 == 随文标签」，XTS 要判断 K1 与 K2 是否相同。
 * 长度不等直接返回 false——两段长度不同的字节串本来就不相等；元素越界或非字节序列仍报错，
 * 避免把「传错类型」当成「内容不同」静默吞掉。
 */
Blockly.Blocks['data_bytes_equal'] = {
  init: function() {
    this.appendValueInput('A')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_EQUAL || 'BytesEqual(');
    this.appendValueInput('B')
      .setCheck(TYPE_BYTES)
      .appendField(', ');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BOOLEAN);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_EQUAL_TOOLTIP ||
        '两段字节逐字节比较：长度相同且每个字节都相同为 true；长度不等为 false（不报错），元素越界或非字节序列报错'
    );
    this.setHelpUrl('');
  }
};
