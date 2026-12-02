# 设计裁决：`data_value` 数值语义、标签细分与期望类型传播

日期：2026-11-27
范围：只写决策与依据，不改任何源码。C 可行性已由 `RESULTS.md` 关闭，本文只讨论设计代价。

## 1. 这份文档裁决什么

C 后端已证明可做（纯标准 C11、零外部库、零扩展，见 `RESULTS.md` §4.4）。但切片暴露的三处设计缺口必须先在**语言无关层**解决，否则第三个生成器只能靠猜：

1. `data_value` 该不该有显式数值种类（决策 1）；
2. `IntList` 一个标签同时承载多种容器，要不要拆（决策 2）；
3. 期望类型由谁向下传、怎么做到对现有 1032 处 `valueToCode` 零影响（决策 3）。

三项都有明确推荐，不留「进一步研究」。

## 2. 事实基线

### 2.1 代码证据

| 事实 | 位置 | 说明 |
|---|---|---|
| `data_value` 块定义：只有一个 `NUM` 文本字段，输出 `null` | `src/blocks/data/number.ts:19-31`（`:23` appendField NUM，`:24` `setOutput(true, null)`） | 无任何种类/类型子字段 |
| 块注释明说原样透传 | `src/blocks/data/number.ts:1-6` | 「接受任意文本值……生成器原样透传，不做数值转换和引号包裹」 |
| Python 生成器原样透传 | `src/generators/python/index.ts:52-62`，关键行 `:61` `return [raw, Order.ATOMIC];` | 只有 `parseFloat` 能逐字还原时才走数字分支（`:56-60`） |
| JS 生成器原样透传 | `src/generators/javascript/index.ts:52-61`，关键行 `:61` 同上 | 与 Python 逐行同构，仅 Order 枚举名不同（`:58`） |
| 类型常量清单 | `src/constants/block-types.ts:14-53` | `TYPE_BYTES` `TYPE_INT_LIST` `TYPE_SBOX` `TYPE_BITS` `TYPE_NUMBER` `TYPE_U64` `TYPE_I64` `TYPE_STRING` `TYPE_BOOLEAN` `TYPE_ARRAY` 共 10 个 |
| 类型映射表只有 7 个键 | `src/constants/block-types.ts:86-146` | 缺 `TYPE_STRING` `TYPE_BOOLEAN` `TYPE_ARRAY` |
| 变量系统只认 3 个类型 | `src/constants/block-types.ts:58` | `CRYPTO_VARIABLE_TYPES = [TYPE_BYTES, TYPE_INT_LIST, TYPE_SBOX]` |
| SHA-256 的 `V`/`W` 都是 `setCheck(null)` | `src/blocks/hash/sha256.ts:77-78` | 输出口是 `TYPE_INT_LIST`（`:80`） |
| SHA-512 的 `V` 是 `IntList`、`W` 是 `null` | `src/blocks/sha512/blocks.ts:41`、`:43` | 与 SHA-256 正好相反，说明 null 是随手写的而非设计 |
| NTT 蝶形三个输入全部 `null` | `src/blocks/numtheory/ntt.ts:154-158`（`A` `B` `ZETA`） | 域内操作数，标签信息全无 |
| LLL 的 `BASIS` 是 `IntList`，生成代码做**有符号**运算 | 块 `src/blocks/numtheory/multivariate.ts:114-115`；生成器 `src/generators/python/numtheory/multivariate.ts:72` `b[k][c] -= q * b[j][c]` | 同一个 `IntList` 标签下有负系数 |
| 生成器里读端口标签只有 6 处，其中 2 处是注释 | `src/generators/python/bit/expression.ts:10`、`:14`；`src/generators/javascript/bit/expression.ts:7`、`:11`；`src/generators/python/procedure/blocks.ts:73`；`src/generators/javascript/procedure/blocks.ts:69` | 全部用于 U64 判别，没有一处做通用类型检查 |
| 旧块类型迁移表 | `src/utils/migration/block-map.ts:1-41` | `math_number`/`crypto_number`/`crypto_get_text` 都映射到 `data_value` |
| 工作区加载失败会回滚 | `src/utils/workspace/serialization.ts:349`（load）、`:355-376`（catch 后恢复 `previousState`） | 加载失败 = 用户看到错误、工作区回到加载前 |
| `demos/tests.json` 登记 61 条 | `node -e "console.log(Object.keys(require('./demos/tests.json')).length)"` → `61` | 与 61 个 demo 工作区一一对应（`scripts/verify-demos.mjs:15` 把 `tests.json`/`evidence.json` 排除在 demo 之外） |
| 契约里 `data_value` 无输出标签、无输入 | `docs/blocks/BLOCK-IO-CONTRACT.json:2351-2367` | `outputCheck: null` |
| 契约里 `hash_sha256_compress` 的 V/W 标签是 `null` | `docs/blocks/BLOCK-IO-CONTRACT.json:4021-4046` | 契约忠实反映了 `setCheck(null)` |
| 已有的字面量形态推断器（只用于 AI Helper 类型检查） | `src/services/ai-helper/literal-shape.ts:35-53` | 已能把整数/浮点/数组/字符串分类，但对浮点数组返回 `null`「不猜」 |
| 原型生成器已经用第三参传形状 | `experiments/c-backend-2026-11-27/proto/cgen-proto.mjs:82`（`valueToCode(block, inputName, expectedShape)`）、`:106-107`（`V` 传 `WORDS`、`W` 传 `BYTES`） | 这就是决策 3 要落地的机制 |
| 原型的两个容器 | `experiments/c-backend-2026-11-27/proto/cc_rt.h:52-60`（`cc_bytes`/`cc_words`）、`:69` `cc_sha256_pad`、`:77` `cc_sha256_compress` | `cc_words` 固定 `uint32_t*`，没有 64 位与有符号变体 |
| Blockly 的 `valueToCode` 第三参必须是数字 | `node_modules/blockly/blockly_compressed.js`（`valueToCode(a,b,c){if(isNaN(c))throw TypeError(...)`；`blockly/core/generator.d.ts:155` 签名 `valueToCode(block, name, outerOrder: number): string`） | 形状**不能**塞进第三参，只能加第四参或换入口 |

### 2.2 实测命令与结果

```bash
# 638 处 data_value，分布在 35 个 demo 文件
$ grep -o '"type": *"data_value"' demos/*.json demos/procedures/*.json | wc -l
638
$ grep -l '"type": *"data_value"' demos/*.json demos/procedures/*.json | wc -l
35

# 形态分布（脚本按 JSON 解析后逐块取值，词法分类）
纯整数 455 / 数组字面量 133 / 浮点 32 / 字符串 17 / 纯十六进制标量 1
```

形态分布用这段脚本得到（`experiments` 下一律不落脚本，命令留档）：

```bash
$ python3 - <<'EOF'
import json, glob, os, re
from collections import Counter
files=[f for f in sorted(glob.glob('demos/*.json'))+sorted(glob.glob('demos/procedures/*.json'))
       if os.path.basename(f) not in ('tests.json','evidence.json')]
vals=[]
def walk(o):
    if isinstance(o,dict):
        if o.get('type')=='data_value': vals.append((o.get('fields') or {}).get('NUM'))
        for v in o.values(): walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
for f in files: walk(json.load(open(f)))
def cls(v):
    s=(v or '').strip()
    if re.fullmatch(r'-?\d+',s): return 'int'
    if re.fullmatch(r'0[xX][0-9a-fA-F]+',s): return 'hex'
    if s.startswith('[') and s.endswith(']'): return 'array'
    if len(s)>=2 and s[0]==s[-1] and s[0] in '"\'' : return 'string'
    try: float(s); return 'float'
    except Exception: return 'expr'
print(len(vals), Counter(cls(v) for v in vals))
EOF
638 Counter({'int': 455, 'array': 133, 'float': 32, 'string': 17, 'hex': 1})
```

其余计数：

```bash
$ grep -rn 'setCheck(null)' src/blocks/ | wc -l          # 85
$ grep -rl 'setCheck(null)' src/blocks/ | wc -l          # 27 个文件
$ grep -rn 'valueToCode(' src/generators/python/ | wc -l # 515
$ grep -rn 'valueToCode(' src/generators/javascript/ | wc -l # 517
$ grep -rn 'setCheck(' src/blocks/ | wc -l               # 509
$ grep -rn 'setOutput(true' src/blocks/ | wc -l          # 216
```

85 处 `setCheck(null)` 按连接种类拆：**82 处在值输入上、3 处在语句输入上**（`src/blocks/ctrl/iterate.ts:30`、`src/blocks/ctrl/range.ts:36`、`src/blocks/procedure/blocks/template-blocks.ts:59`；语句连接不参与类型检查，见决策 3）。值输入这 82 处分布在 **27 个文件的 52 个块**上。

638 处 `data_value` 落在什么标签的槽里（把 demo 的父子配对与 `src/blocks` 的 `setCheck` 对齐后统计）：

| 落点槽标签 | 处数 |
|---|---:|
| `TYPE_NUMBER` | 266 |
| `setCheck(null)`（无标签） | 227 |
| `TYPE_BYTES` | 100 |
| `TYPE_INT_LIST` | 27 |
| `TYPE_STRING` | 11 |
| 无契约（`variables_set` 的 `VALUE`、游离块） | 7 |
| **合计** | **638** |

`IntList` 的规模（`TYPE_INT_LIST` 出现在块定义里即计入）：

```bash
# 输出 IntList 的块 73 个；接受 IntList 输入的块 84 个；并集 103 个，涉及 41 个文件
```

### 2.3 三条只能在实测里看清的约束

三条都用一个临时探针脚本跑出来，脚本是只读的（加载工作区、读字段），不进产品代码。落盘位置 `./.tmp-probe/`，跑完删除；下面是可直接复制的等价写法，在仓库根目录执行。

**（a）加载工作区时 Blockly 强制执行连接检查，标签收紧会让旧工程直接打不开。**

```bash
$ cat > .tmp-probe/t_jsonconnect.mjs <<'EOF'
import * as Blockly from 'blockly';
const ws = new Blockly.Workspace();
Blockly.Blocks['a'] = { init() { this.appendValueInput('V').setCheck('Words32'); this.setOutput(true, 'Bytes'); } };
Blockly.Blocks['b'] = { init() { this.setOutput(true, 'Bytes'); } };
try {
  Blockly.serialization.workspaces.load({ blocks: { blocks: [
    { type: 'a', id: 'A', inputs: { V: { block: { type: 'b', id: 'B' } } } },
  ]}}, ws);
  console.log('loaded; A.V target =', ws.getBlockById('A')?.getInputTargetBlock('V')?.type ?? 'null');
} catch (e) { console.log('THROW:', e.constructor.name, '-', e.message); }
EOF
$ node .tmp-probe/t_jsonconnect.mjs
THROW: le - The block "b" block (id="B") could not connect its output connection
to its parent, because: Connection checks failed. Output Connection of "b" block
(id="B") expected Bytes, found Words32
```

配套证据：`src/utils/workspace/serialization.ts:355-376` 捕获这个异常后把工作区恢复成加载前状态并返回 `false`。**所以「把 `setCheck(null)` 收紧成具体标签」不是界面提示变红，而是旧工作区加载失败。** 这条直接决定了决策 2 只能「加标签、不移除标签」。

**（b）块级字段缺失会自动取默认值，未知字段只告警不报错。**

```bash
$ cat > .tmp-probe/t_field_default.mjs <<'EOF'
import * as Blockly from 'blockly';
import 'blockly/blocks';
const ws = new Blockly.Workspace();
Blockly.Blocks['probe'] = { init() {
  this.appendDummyInput()
    .appendField(new Blockly.FieldTextInput('DEF'), 'A')
    .appendField(new Blockly.FieldDropdown([['x','x'],['y','y']]), 'K');
  this.setOutput(true, null);
}};
// 旧 JSON：只有 A，没有后来新增的 K
Blockly.serialization.blocks.append({ type: 'probe', fields: { A: 'fromOld' } }, ws);
const b = ws.getTopBlocks(false)[0];
console.log('A =', b.getFieldValue('A'), '| K =', b.getFieldValue('K'));
// 反向：state 里有块上不存在的字段
Blockly.serialization.blocks.append({ type: 'probe', fields: { A: 'v', GHOST: 'z' } }, ws);
console.log('unknown-field case ok, blocks =', ws.getTopBlocks(false).length);
EOF
$ node .tmp-probe/t_field_default.mjs
A = fromOld | K = x
Ignoring non-existant field GHOST in block probe
unknown-field case ok, blocks = 2
```

给 `data_value` 加子字段**不需要迁移旧 JSON**：老工程加载后新字段自动落到初值（上面 `K = x` 就是初值）。这是决策 1 选 B 的关键前提。

**（c）删除块类型会让旧工程打不开，且加载中断会留下半截工作区。**

```bash
$ cat > .tmp-probe/t_legacy_block.mjs <<'EOF'
import * as Blockly from 'blockly';
const ws = new Blockly.Workspace();
try {
  Blockly.serialization.workspaces.load(
    { blocks: { blocks: [{ type: 'data_value_legacy_gone', fields: { NUM: '1' } }] } }, ws);
} catch (e) { console.log('THROW:', e.constructor.name, '-', e.message); }
EOF
$ node .tmp-probe/t_legacy_block.mjs
THROW: TypeError - Invalid block definition for type: data_value_legacy_gone

$ cat > .tmp-probe/t_partial.mjs <<'EOF'
import * as Blockly from 'blockly';
const ws = new Blockly.Workspace();
Blockly.Blocks['okblock'] = { init() { this.appendDummyInput(); this.setPreviousStatement(true); this.setNextStatement(true); } };
try {
  Blockly.serialization.workspaces.load({ blocks: { blocks: [
    { type: 'okblock', id: 'a', next: { block: { type: 'gone_block', id: 'b' } } },
  ]}}, ws);
} catch (e) { console.log('THROW:', e.constructor.name, '-', e.message); }
console.log('blocks created before throw:', ws.getAllBlocks(false).map(b => b.type));
EOF
$ node .tmp-probe/t_partial.mjs
THROW: TypeError - Invalid block definition for type: gone_block
blocks created before throw: [ 'okblock' ]
```

这是决策 1 否决选项 C 的硬证据：删块不只是「旧 JSON 读不进」，而是**读到一半抛错**，已创建的那部分块留在工作区里。`serialization.ts:355-376` 的恢复逻辑会再清一次，但用户那次操作已经失败了。

### 2.4 当前的类型自洽基线（可复跑）

```bash
$ node dist-verify/ai-helper-typecheck.js check
TYPECHECK demos=61 pairs=1285 ok=1136 mismatch=0 unknown=149 unknown_rate=11.6% \
  var_inferred=36 var_conflicts=0 returns_inferred=144 param_unmapped=5 call_args=0
TYPECHECK_UNKNOWN_TOP variables_get:149
```

`mismatch=0` 表示现有 61 个 demo 里没有可证的类型冲突——但 `unknown=149`（11.6%）全部来自 `variables_get`，`data_value` 的未知在这一版已被 `literal-shape.ts` 消掉。**注意：这条基线只证明「配对不相容会报出来」，不证明生成代码正确**，生成器不读标签。

## 3. 决策 1：`data_value` 要不要数值类型子字段

### 选项对比

| | A. 保持透传，C 侧启发式猜 | B. 加 `valueKind` 下拉子字段 | C. 拆成多块，废弃 `data_value` |
|---|---|---|---|
| 需迁移的已有用法 | 0 | 0（字段缺省取默认值，实测见 §2.3b） | **638 处、35 个 demo 文件** |
| 旧 demo JSON 能否读 | 能 | 能（默认值兜底） | **不能**，`Invalid block definition` 抛 `TypeError`（§2.3c） |
| 受影响 demo 数 | 0 | 0 | 35 个含 `data_value` 的 demo，加上所有用户已保存工程 |
| JS/Python 生成器改动 | 0 行 | 0 行（两处生成器不读该字段） | 两处生成器各改 1 个 `forBlock` 键，且要加迁移映射 |
| 迁移路径 | 无 | 无 | `block-map.ts` 加 5-6 条映射 + `json-migrate.ts` 补字段搬运；`data_int` 还要新写块、编辑器、网格视图 |
| 61 个 demo 回归 | 全绿 | 全绿（预期） | 全红，直到 638 处全部改写 |
| C 侧能不能表达「这是浮点」 | **不能**（只能猜） | 能 | 能 |
| 用户输入任意表达式时 | 生成期报错，报错点在 C 生成器内部 | 界面可先提示，报错点前置 | 表达式根本无处可填 |

### 关键事实

**A 的启发式目前 638/638 全覆盖。** 用只读字面量文本、不看槽位的词法分类器跑一遍：

```
638 Counter({'int': 455, 'array': 133, 'float': 32, 'string': 17, 'hex': 1})
无法分类: 0
```

所以「A 今天会红」是假的。**A 的问题是它只覆盖 demo，不覆盖用户。** `data_value` 的契约是「任意文本」，用户填 `(a+b)` 或 `0x1.8p3` 时 A 没有别的地方可表达，只能等 C 生成器在深层报一句错——而 JS/Python 会原样透传并把代码交给运行期。三语言行为不对等。

**B 的现实收益比想象小，但不能省。** 真正需要显式标注的只有两类：

- **整数 vs 浮点**：C 的整型字面量与 `double` 字面量语法不同（`1` 与 `1.0`），且整数宽度决定要不要 `uint64_t`。现在 32 处浮点全部来自一个 demo，靠词法能猜对；用户输入的 `1e10` 也能猜对，但 `7/2` 这种表达式在 C 里必须明确。
- **字符串 vs 字节**：17 处字符串喂给了 `Bytes` 槽（6 个 demo），Python/JS 靠运行期隐式转换；C 里必须生成 `cc_bytes_make(..., (const uint8_t*)"...", n)`，不能靠猜。

**C 的代价被低估了一个量级。** 它不只是「638 处改一遍」：删掉 `data_value` 之后，`block-map.ts:1-41` 里 `math_number`、`crypto_number`、`crypto_get_text` 三条迁移映射全部悬空；`json-migrate.ts:73`、`template-prefill.ts:311` 这两处代码直接合成 `data_value` 影子块的地方要改；`src/services/ai-helper/reverse/parser.ts:103` 和 `reverse/ast/expr-blocks.ts:50` 两处反解析出口也要改；还有 **75 个测试文件、162 处**引用。而且旧 JSON 打不开这条是硬伤（§2.3c），教学工具里用户保存的工程比 demo 更重要。

### 推荐：B，但按「默认值兜底、零迁移」的方式做

具体形态：

- `data_value` 增加一个 `FieldDropdown`，字段名 `KIND`，选项 `auto`（默认）/ `int` / `float` / `array` / `expr` / `string`。
- 默认值就是 `auto`，**语义等于今天的原样透传**。所以旧 JSON、`verify-demo.ts:88` 直接 `Blockly.serialization.workspaces.load` 的路径、以及所有测试夹具全部不受影响（实测：缺字段取默认值，§2.3b）。
- C 生成器：`KIND !== 'auto'` 时按标注生成；`auto` 时回落到词法分类器（复用 `src/services/ai-helper/literal-shape.ts:35-53` 的同一套正则，避免第二份真值）。
- JS/Python 生成器：**一行不改**。它们只在 `parseFloat` 能逐字还原时走数字分支（`python/index.ts:56-60`、`javascript/index.ts:56-60`），`KIND` 与这条判据无关。

### 波及面

| 项 | 数字 | 出处 |
|---|---|---|
| 需改的块定义 | 1 个文件、1 个块（加一个字段） | `src/blocks/data/number.ts:19-31` |
| 需改的 C 生成器 | 新增 1 个分支（尚未存在） | 无 |
| JS/Python 生成器改动 | 0 行 | `python/index.ts:52-62`、`javascript/index.ts:52-61` |
| 迁移旧 JSON | 0 处 | §2.3b 实测 |
| 受影响 demo | 0 个 | 638 处全部落在 `auto` 默认值 |
| 需改的测试 | 0 个（断言只读 `NUM`，不读 `KIND`） | `grep -rn "data_value" tests/ \| wc -l` → 162 |
| 61 个 demo 回归 | 预期全绿 | 判据见 §6 步骤 3 |

### 不做会怎样

C 后端对 `data_value` 的支持只能达到「demo 能过」：词法分类器覆盖 638/638，但用户一旦输入表达式或非常规数字写法，C 生成器就在深层抛错，而 JS/Python 照旧出代码。三语言的 `data_value` 语义从此分叉，且这个分叉在块契约（`docs/blocks/BLOCK-IO-CONTRACT.json:2351-2367`）里看不出来——契约里 `data_value` 只有一个 `NUM` 字段、`outputCheck: null`。

## 4. 决策 2：标签细分与 C 容器映射

### 现状量化

`IntList` 现在至少承载 6 种互不兼容的元素域。按块定义里出现的判据词分类（`MODULUS` 字段 → 模 q 系数；`64-bit`/`SHA-512`/`U64` → 64 位字；`SHA-256`/`Keccak`/`GCM` → 32 位字；`AES`/`SM4`/`bytes` → 字节域；`GF(2)`/`bin_mat`/`ham_` → 位向量；其余 → 通用）：

| 元素域 | 块数 | 涉及文件 | 例子 |
|---|---:|---:|---|
| 字节域列表（每元素 0..255） | 31 | 14 | `aes_sub_bytes`、`ccm_b0`、`ascon_encrypt` |
| 32 位字 / 状态字 | 20 | 8 | `hash_sha256_compress`、`gcm_inc32`、`keccak_state_init` |
| 通用整数列表（元素域不定） | 17 | 9 | `arr_append`、`arr_slice`、`data_int_list` |
| GF(2) 位向量（每元素 0/1） | 14 | 3 | `gf2_poly_mul`、`bin_mat_mul`、`syndrome_calc` |
| 模 q 系数 | 13 | 8 | `pq_ntt`、`pq_poly_add`、`pq_ntt_mul` |
| 64 位字 | 8 | 5 | `hash_sha512_compress`、`u64_load`、`gcm_ghash` |
| **合计** | **103** | **41** | |

同一个 `[0x61,0x62,0x63]` 落进不同槽的实测证据：长度为 8 的数组在 demo 里落在 `TYPE_BYTES` 槽 7 次、`TYPE_INT_LIST` 槽 2 次、`null` 槽 3 次、无契约 1 次。**长度和字面量形态都不足以判定容器，只有槽位标签能。**

### 推荐标签集合

原则：**只新增、只加宽，不移除任何已有标签。** 依据是 §2.3a——移除标签 = 旧工程加载失败。

| 标签 | 状态 | 谁在用 |
|---|---|---|
| `Bytes` | 复用（`TYPE_BYTES`） | 91 个 `setOutput`、162 个 `setCheck` |
| `IntList` | **保留，语义收窄为「元素域未声明的整数列表」** | 73 输出 / 84 输入 |
| `Words32` | **新增** | 20 个 32 位字块 |
| `Words64` | **新增** | 8 个 64 位字块 |
| `Coeff` | **新增** | 13 个模 q 系数块 |
| `Bits` | 复用（`TYPE_BITS`，现在只有 1 个块用） | `data_bits_to_bytes` / `data_bytes_to_bits` |
| `Number` | 复用（`TYPE_NUMBER`） | 26 个 `setOutput`、96 个 `setCheck` |
| `U64` / `I64` | 复用（`TYPE_U64`/`TYPE_I64`） | 仅 `src/blocks/int64/blocks.ts:336`、`:355` |

`SBox`（1 处）、`String`（输出 5 处、输入 26 处）、`Boolean`（输出 8 处、无输入槽）、`Array`（原生列表桥接）不在本次改动范围。

### 标签 → C 容器映射表

| 标签 | C 类型 | 长度来源 | 谁分配 | 备注 |
|---|---|---|---|---|
| `Bytes` | `cc_bytes{uint8_t*, size_t}` | 随值走 | 生产者（arena） | 与原型 `cc_rt.h:52-56` 一致 |
| `Words32` | `cc_words{uint32_t*, size_t}` | 随值走 | 生产者（arena） | 与原型 `cc_rt.h:57-60` 一致 |
| `Words64` | `cc_qwords{uint64_t*, size_t}` **（原型未定义，需新增）** | 随值走 | 生产者 | SHA-512 / Keccak-1600 lane / `u64_load` |
| `Coeff` | `cc_i32{int32_t*, size_t}` **（原型未定义，需新增）** | 随值走 | 生产者 | 见下方符号论证 |
| `Bits` | `cc_bytes`（每元素 0/1，压缩到 1 bit 是后续优化） | 随值走 | 生产者 | 先不复用 `cc_words`，避免元素域混用 |
| `IntList` | `cc_i64{int64_t*, size_t}` **（原型未定义，需新增）** | 随值走 | 生产者 | 元素域未声明时的保守容器：64 位有符号能装下 32 位字、系数、LLL 的负值 |
| `Number` | `int64_t` 或 `double` | 不适用（标量） | 栈 | 由决策 1 的 `KIND` 或槽位标签决定 |
| `U64` / `I64` | `uint64_t` / `int64_t` | 不适用 | 栈 | 已有 `TYPE_U64`/`TYPE_I64` |
| `SBox` | `const uint8_t*`（256 项静态表） | 固定 256 | 静态 | 不在本次改动 |

**`Coeff` 为什么用有符号。** ML-KEM 的系数恒非负（`pq_poly_sub` 生成 `((a%q)-(b%q))%q`，见 `src/generators/python/postquantum/helpers.ts:55`），但同一个 `IntList` 标签下的 `lll_reduce` 做的是 `b[k][c] -= q * b[j][c]`（`src/generators/python/numtheory/multivariate.ts:72`），中间值必然为负。用 `int32_t` 装 `Coeff` 能同时容纳「非负模 q 残余」与「有符号格基系数」，避免第三、第四个容器；而 `Words32` 用 `uint32_t` 是因为位运算（`>>`、`~`）在无符号下才有定义行为。这两条不同的理由正是**一个标签装不下两种语义**的直接证明。

### 对 JS/Python 有没有影响

**没有。** 三条理由：

1. 两个生成器里读端口标签的代码只有 6 处，其中 2 处是注释（§2.1）。没有任何一处按标签分派生成。
2. 新标签只是 `setCheck`/`setOutput` 的字符串。`TYPE_MAP`（`src/constants/block-types.ts:86-146`）只被 `getTypeCoercion()`（`:153-167`）使用，全仓调用方是 AI Helper 的转换路径，与代码生成无关。
3. 风险在一个地方：把 `setCheck(TYPE_INT_LIST)` 改成 `setCheck(TYPE_COEFF)` 是**删标签**。按 §2.3a，任何旧工程里把 `IntList` 生产者接进该槽都会加载失败。所以迁移方式必须是 `setCheck([TYPE_COEFF, TYPE_INT_LIST])` 这种**并列**形式，等旧工程自然淘汰后再单独一轮收紧。

现在全仓 `setCheck([...])` 数组形式是 **0 处**（`grep -rn 'setCheck(\[' src/blocks/ | wc -l` → `0`），但 Blockly 原生支持数组，且 `src/blocks/list-bridge.ts:58` 已经在用 `connection.setCheck(widenCheck(check))` 产出数组——这条路是通的。

### 波及面

| 项 | 数字 | 出处 |
|---|---|---|
| 需改标签的块 | **86 个**（103 个 IntList 相关块减去 17 个通用块） | 上文分类表 |
| 涉及文件 | **33 个** | 同上 |
| 具体编辑点 | 至少 86 处 `setOutput` + 125 处 `setCheck(TYPE_INT_LIST)`，合计 **211 处** | `grep -rn 'setCheck(TYPE_INT_LIST)' src/blocks/ \| wc -l` → `125`；`setOutput(true, TYPE_INT_LIST)` → `73` |
| 契约再生成 | 1 次 `block-io:write`，`contract:check` 会跟着变 | `docs/blocks/BLOCK-IO-CONTRACT.json` 258 条 |
| JS/Python 生成器改动 | 0 行 | 见上 |
| 测试改动 | 未实测。`tests/` 里断言 `TYPE_INT_LIST` 的用例数没测——`grep -rn 'TYPE_INT_LIST' tests/ \| wc -l` 未跑 | 见 §7 |
| 61 个 demo 回归 | 预期全绿，前提是只加不移 | 判据见 §6 步骤 2 |

### 不做会怎样

C 生成器拿到 `IntList` 只能落成一种容器。落 `cc_words{uint32_t*}` → SHA-512 的 64 位字装不下（`hash_sha512_compress` 的 `V` 是 `IntList`，元素是 64 位）；落 `cc_i64{int64_t*}` → `aes_sub_bytes` 做 `sbox[s[i]]` 索引时多一次窄化，且 `keccak_f` 的 `mask = (1 << lane_bits) - 1`（`src/generators/python/hash/helpers.ts:41`）在 64 位 lane 上会与 `int64_t` 的符号位冲突。**这不是「精度略差」，是三种语义挤一个容器后必然有一类算错。** RESULTS.md §5 已经把「标签细分可与 C 后端解耦」判为不成立。

## 5. 决策 3：期望类型反向传播

### 机制该放在哪

三个候选位置，逐个排除：

| 位置 | 可行性 | 判断 |
|---|---|---|
| `setCheck` / `setOutput`（块定义侧） | 已在用，但只约束「谁能连谁」，不产出形状 | **不够**。它能拦住非法连接，但生成器仍不知道 `V` 要 8 个 `uint32_t` 还是 64 字节 |
| `valueToCode` 第三参 | **不行**。第三参是 `Order`，核心实现 `if(isNaN(c))throw TypeError`（`blockly_compressed.js`），类型声明是 `outerOrder: number`（`blockly/core/generator.d.ts:155`） | 硬约束，形状必须另设参数或另设入口 |
| 全新的 verify 层 | 会与生成器并行判断，两套真值 | 反对。类型判断会漂移 |
| **生成器侧（推荐）** | 生成器递归下降时天然知道「我正在填哪个块的哪个输入」 | 采用 |

### 推荐做法：不改 `valueToCode` 签名，加一个同级 `expectShape()`

C 生成器里加：

```ts
// 只读端口自己声明的标签，不碰 valueToCode 的签名
private expectShape(block: Block, inputName: string): Shape | null {
  const checks = block.getInput(inputName)?.connection?.getCheck();
  return checks?.[0] ? shapeOfTag(checks[0]) : null;   // 'Words32' → Words32
}

private valueToCode(block: Block, inputName: string, order: number): string {
  return super.valueToCode(block, inputName, order);   // 与 JS/Python 完全一致
}
```

值块的生成器（`data_value` 等）从生成器实例上读当前期望形状（下行传参，或用一个 `this.currentShape` 栈）。

这么做的三个好处：

1. **对现有 1032 处 `valueToCode` 零影响。** `grep -rn 'valueToCode(' src/generators/ | wc -l` → `1032`（Python 515 + JS 517）。这是两个独立 `CodeGenerator` 实例（`pythonGenerator` / `javascriptGenerator`），C 生成器是第三个实例，它的 `expectShape` 不被前两个调用。
2. **不需要改 Blockly 的类型声明。** 覆写 `valueToCode` 时加可选第四参在 TypeScript 里是合法的（实测：`.tmp-probe/override.ts` 用 `npx tsc --noEmit --ignoreConfig` 编译，`rc=0`），但既然端口本身就带标签，就不用改签名。
3. **形状与标签单一真值。** 形状直接从 `getCheck()` 读，不新增第二份映射表。

原型的第三参写法（`cgen-proto.mjs:82`）作为**原型**是对的——它证明了「值块必须知道期望」。产品化时把形状来源从「调用方硬编码」换成「端口标签」，语义更强且不会忘写。

### 85 处 `setCheck(null)`：哪些必须收紧

判断标准只有一条：**这个输入的容器形状，能不能从块自身的字段推出来？**

- **能推出 → 必须收紧。** 块的 `MODULUS`/`DEGREE`/`BITS`/`WIDTH` 字段已经决定了元素域，`null` 只是历史遗留。
- **推不出 → 可以保留 `null`。** 输入的合法形状依赖运行时数据（变量、过程返回值），静态无法判定；收紧只会造出假拒绝。
- **语句输入 → 不适用。** 3 处语句输入的 `setCheck(null)` 与值类型无关（`src/blocks/ctrl/iterate.ts:30`、`src/blocks/ctrl/range.ts:36`、`src/blocks/procedure/blocks/template-blocks.ts:59`），不影响 C。

按这条标准，82 处值输入 `null` 的分流：

| 类别 | 处数 | 代表 | 处理 |
|---|---:|---|---|
| **必须收紧** | 31 | `hash_sha256_compress.W`（64 字节 → `Bytes`）、`hash_sha256_compress.V`（8 字 → `Words32`）、`hash_sm3_compress.V/W/WP`、`sponge_absorb.STATE`、`keccak_f.STATE`、`sq_bytes_slice.START/END`（`Number`）、`pq_seed_with_nonce.NONCE`（`Number`）、`pq_ntt_butterfly.A/B`（`Coeff`）、`nt_mod_inverse.D/E/PHI`（`Number`） | 块字段已定域，直接写标签 |
| **可保留 `null`** | 26 | `ecc_add.value1/2/3`、`ecc_multiply.value1/2`、`sbox_sub.INPUT_VAR`、`arr_partition_to_array.TARGET`、`crypto_return.VALUE`、`hash_sha256_pad.INPUT`、`hash_sha256_pad_text.INPUT`、`hash_sha224_hash.MSG` | 形状取决于接到什么（点、变量、任意 Bytes 来源）；`hash_256_pad.INPUT` 尤其如此——它同时接受 `data_value` 的数组字面量与 `variables_get` |
| **先保留，等决策 1 落地** | 25 | `lgc_operation.B/C`、`lgc_compound.B/C`、`lgc_not.VALUE1/2`、`slh_adrs_full.*`、`data_bit_length.X`、`data_byte_length.X`、`hash_sha256_schedule.BLOCK`、`hash_sha512_schedule.BLOCK`、`hash_sha1_schedule.BLOCK`、`bit_rotate_*.Output`、`ctrl_assign.LEFT/RIGHT` | 位运算与测量块对 `Number` 与容器都接受，收紧需要先确定「位运算作用在标量还是整表」这一语义问题，超出本文范围 |

（31/26/25 是本文按上述规则对 82 处的划分，**分派结果可复核但归类是判断，不是实测**；82 这个总数是实测：`grep -rn 'setCheck(null)' src/blocks/ | wc -l` → 85，减去 3 处语句输入。）

**收紧的动作必须是「并列」而非「替换」**（§2.3a）。

### 不做会怎样（具体例子）

`hash_sha256_compress` 的 `V` 要 8 个 `uint32_t`、`W` 要 64 字节，两者的 `setCheck` 都是 `null`（`src/blocks/hash/sha256.ts:77-78`）。同一段 `[0x61,0x62,0x63]` 落进 `W` 是 `cc_bytes`、落进 `V` 是 `cc_words`。

不做期望传播，C 生成器只有两条路：

1. **按字面量形态猜长度**：长度 8 → `cc_words`，长度 3 → `cc_bytes`。那么 `[0x00,0x01,...,0x07]`（8 字节）落进 `W` 会被当成 8 个 `uint32_t`，`cc_sha256_pad` 收到 `len=8` 的 `cc_words`，编译期类型就不对；如果强行转换，生成的是 32 字节消息块而不是 8 字节。
2. **按第一个标签猜**：两个槽都是 `null`，猜不出来，只能固定成一种。固定成 `cc_words` 后 `cc_sha256_pad` 无法接受任何 `data_value` 直接喂入。

实测这条歧义在 demo 里就有 12 处、分布在 6 个 demo（`AES-Atomic-Round`、`ML-KEM-Atomic`、`SM4-Atomic-Round`、`SHA256-Atomic-Hash`、`procedures/SHA256-Hash`、`procedures/SM3-Hash`）。原型之所以能过 SHA-256，是因为 `cgen-proto.mjs:106-107` 把 `V`/`W` 的形状**硬编码**在生成器里；一旦到第二、第三个算法（SHA-512 的 `V` 是 64 位字、`W` 是 `null`，与 SHA-256 恰好相反），硬编码立刻失效。

## 6. 推荐的实施顺序

顺序依据：先做**零破坏、可独立验证**的一步，再动标签，最后才动用户可见的块定义。

### 步骤 1：C 生成器的 `expectShape()` + 形状栈（先于一切）

**为什么先做**：它不碰 `src/` 下任何产品代码（C 生成器是新增文件），可以在实验目录里先跑通；它也是决策 2 的**验收工具**——只有它能证明「新标签到容器的映射确实生效」。

**验收判据**：
- `node experiments/c-backend-2026-11-27/proto/cgen-proto.mjs demos/SHA256-Atomic-Hash.json` 输出与现有 `gen_main.c` 逐字相同（现在 rc=0，摘要 `ba7816bf...15ad` 与 `demos/tests.json` 一致）；
- 阴性对照仍 rc=1 且报错点名原值（`data_value 在 C 后端只接受数字数组字面量，收到: -91.90471153063714`）；
- 把 `V` 临时改成 `Bytes`，生成代码应变成 `cc_bytes_make(..., 8)`——这一条证明形状真的从端口来、而不是硬编码。

### 步骤 2：标签加宽（决策 2），只加不移

**为什么第二**：它是决策 3 的输入。没有 `Words32`，`expectShape()` 读到的永远是 `IntList`，读不出容器。

**验收判据**：
- `npm run verify:demos` → 61/61 通过（当前基线 61 条登记、`scripts/verify-demos.mjs:29` 会先校验登记表与文件一一对应）；
- `node dist-verify/ai-helper-typecheck.js check` → `pairs` 只增不减、`mismatch` 仍为 `0`。当前基线 `pairs=1285 ok=1136 mismatch=0 unknown=149`；加标签后 `unknown` 应下降、`mismatch` 必须仍为 0，若 `mismatch` 上升说明加宽方向错了；
- 61 个 demo 的 JSON **一个字节都不改**（`git diff --stat demos/` 应只剩 `tests.json` 的既有改动，与本步无关）；
- `npm run contract:check` 通过，且 `docs/blocks/BLOCK-IO-CONTRACT.json` 的差异只出现在 `check` 字段（不含 `inputs`/`fields` 结构变化）。

### 步骤 3：`data_value` 的 `KIND`（决策 1）

**为什么最后**：它改的是用户可见的块定义，风险最高。放在最后，前两步已经把「C 侧不需要猜形状」这件事解决了，`KIND` 只需负责「整数/浮点/字符串」这三类与容器无关的区分。

**验收判据**：
- 61 个 demo 的 JSON 不改，加载后 `KIND` 全为 `auto`（复跑 §2.3b 的探针验证默认值生效）；
- `npm run verify:demos` 仍 61/61；
- JS/Python 生成器产物逐字不变：对 `demos/SHA256-Atomic-Hash.json` 与 `demos/procedures/CCM-Encrypt.json` 分别导出改动前后的生成代码，`diff` 为空；
- 单元测试全绿（`npm run test` 或仓库等价门禁）。

### 不建议的顺序

不要先做步骤 3（`KIND`）。在没有 `expectShape()` 之前，`KIND` 只能告诉 C「这是数组」，不能告诉它「这是 8 个 uint32 还是 8 个字节」，做了也不会让 C 前进，反而新增一个用户可见字段却解决不了核心问题。

## 7. 这份文档没覆盖什么

1. **改测试的规模未实测。** `tests/` 里 75 个文件、162 处引用 `data_value`，但「其中多少会因为标签收紧而红」没测。`grep -rn 'TYPE_INT_LIST' tests/` 没跑。
2. **82 处 `setCheck(null)` 的 31/26/25 分派是判断，不是实测。** 总数 82 实测，类目划分按「能否从块字段推出形状」这一条标准人工分派，可以逐条复核但没有脚本。
3. **`cc_qwords`/`cc_i32`/`cc_i64` 三个新容器没有编译验证。** 原型只有 `cc_bytes` 与 `cc_words`（`cc_rt.h:52-60`）。符号语义的判断依据是生成器源码（`multivariate.ts:72` 的负值、`helpers.ts:41` 的 mask），没有跑过 C 编译。
4. **`Bits` 到 `cc_bytes` 的映射没有验证。** 只有 1 个块用 `TYPE_BITS`（`src/blocks/post-quantum/basic/encoding.ts:36`），没有 demo 覆盖，也没测过把 0/1 序列压成 bit 的收益。
5. **没有评估 Blockly 变量系统的类型标注。** `CRYPTO_VARIABLE_TYPES` 只有 3 项（`block-types.ts:58`）；变量能否承载 `Words32` 这类新标签，这次没查。这会直接影响 `variables_get` 在 C 侧的容器推导——而当前 `unknown=149` 全部来自 `variables_get`。
6. **没有量化「全量 C 后端」的总工作量。** 本文只裁三个前置设计问题。263 个 `forBlock` 里有多少需要新容器，没算。
7. **没有讨论 C 侧的 arena 生命周期与表达式嵌套的交互。** 原型已经用 arena 解决（`cc_rt.h:24-45`），但多返回值、`for` 循环体内的临时对象等场景没测。
8. **`data_int_list` 与 `data_value` 的关系没裁决。** `data_int_list`（`src/blocks/data/int-list.ts`）已经把数组从文本字段里搬出来存成单元格数组，但 **61 个 demo 里 0 处使用**（`grep -o '"type": *"data_int_list"' demos/*.json demos/procedures/*.json | wc -l` → `0`）。它是不是决策 1 选项 C 的既有半成品，本文没有展开。
9. **没有核对 `metacrypt_server` 侧的影响。** 块定义与生成器按 `sync-to-metacrypt.sh` 单向同步到 metacrypt_server，标签改动会连带过去。影响面未测。
