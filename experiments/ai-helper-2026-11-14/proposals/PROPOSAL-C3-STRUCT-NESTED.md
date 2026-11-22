# PROPOSAL-C3-STRUCT-NESTED：单字段结构体的嵌套摊平与取址承接

> 状态：已裁定并落地（2026-11-21：1 认嵌套 / 2 同片 / 3 一块做）｜落地记录 RESULTS §126、切片表 C3.43
> 性质：裁定提案（选项对比 + 逐项待定 + 可复跑向量），裁定前不改源码。

## 0. 结论

推荐方案 C：**字段类型本身是已登记单字段数组结构体时，摊平成嵌套列表**（`polyvec` → `[[…], …]`），
`&x` / `&x.f[i]` / `&x.f[i].g[j]` 统一承接为「传同一个列表对象」。

不改块类型、不改双生成器；改动集中在解析层摊平规则、IR 的嵌套下标限制、成员链的元素类型推进。

## 1. 现状取证

### 1.1 C3.38 现口径

- [parser-spec.ts:65-70](../../../src/services/ai-helper/reverse/c/parser-spec.ts)：`typedef struct { int16_t coeffs[N]; } poly;`
  登记为 `StructAlias { field, elemType, dims, line }`，摊平成**一维** `list[int16_t]`。
- [parser.ts:312-351](../../../src/services/ai-helper/reverse/c/parser.ts)：`structMemberAccess` 把 `v.c` / `p->c`
  摊平成承载它的列表本身（`ntt(p->c)` 传同一个列表对象）；**明确不支持对成员取址或指针算术**。
- [types.ts:427-443](../../../src/services/ai-helper/reverse/c/types.ts)：`VarInfo.structName` 只记结构体名，
  不记「元素是哪个结构体」——这是链式成员 `v.f[i].g[j]` 当前断掉的根因。

### 1.2 两处硬阻断

- [parser.ts:123-136](../../../src/services/ai-helper/reverse/c/parser.ts)：`&` 一律记 `不支持指针运算 &`
  （只有多维缓冲区的 `*` 被承接）。
- [ir-expr.ts:396-413](../../../src/services/ai-helper/reverse/c/ir-expr.ts)：嵌套下标 `a[i][j]` 记
  `nested-index`（「块模型只有定长一维列表」）。

### 1.3 实测（本机，2026-11-21，`.gate-logs/c340/kyber/ref/`）

| 形态 | `indcpa.c` | `polyvec.c` |
|---|---|---|
| 整结构体 / 整变量取址（`&skpv`、`&v`、`&pkpv`） | 49 | 4 |
| 成员取址（`&x.vec[i]`） | 5 | 8 |
| 数组元素取址（`&a[i]`） | 2 | 0 |
| 链式成员（`x.vec[i].coeffs[j]`） | 2 | 4 |

单文件解析诊断：`indcpa.c` 32 条 `&`、7 条成员访问；`polyvec.c` 15 条——函数签名 `polyvec *r`
先因类型名不可见而整段跳过，`&` 还没轮到。

## 2. 方案对比

| 方案 | 语义 | 代价 | 结论 |
|---|---|---|---|
| **A 一维 + 复制切片**（`x[i*N:(i+1)*N]`） | 错：`polyvec_ntt` 写子列表，写回丢失 | 低 | 否决 |
| **B 一维 + 视图对象**（memoryview / 认 list+offset） | 对 | 要新视图概念，落块与生成器都要改 | 否决 |
| **C 嵌套列表**（`[[…], …]`，引用语义天然成立） | 对 | 解析层 + IR 一处限制 + 成员链推进 | **推荐** |
| **D 维持现状** | 继续诊断 | 0 | 否决（这是最大的一堆阻断） |

## 3. 方案 C 的映射规则

| C 构造 | 摊平后 | 说明 |
|---|---|---|
| `struct S { T f[N]; }; S x;`（T 非结构体） | `x` 是 `list[T]` | 与 C3.38 现口径一致，不变 |
| `struct V { S f[K]; }; V v;` | `v` 是 `list[list[T]]` | 新增：字段类型是已登记结构体 |
| `v.f[i]` | `v[i]` | 一层，返回内层列表 |
| `v.f[i].g[j]` | `v[i][j]` | 链式，嵌套下标 |
| `&v` | `v` | 传同一个列表对象 |
| `&v.f[i]` | `v[i]` | 同上 |
| `&v.f[i].g[j]` | `v[i][j]` | 同上 |
| `&a[i]`（`S a[K]` 的元素） | `a[i]` | 同上 |

边界：越界按诊断，不静默；多字段结构体（`keccak_state`）不在本片。

## 3.1 用户操作面（Blockly）

- **块类型不变**：成员读写本来就落成原生 `lists_getIndex` / `lists_setIndex`（C3.38 已如此），B1 只是把它套第二层。
- **比今天的二维摊平更直观**：`a[i*W+j]` 是一个下标块 + 乘法算术，用户要懂行主序；`v[i][j]` 是两个下标块，读作「第 i 个多项式的第 j 个系数」，与 C 原文同构。
- **变化范围很小**：只有 6 处链式成员（polyvec 4、indcpa 2）变成两层；调用点 `&v.f[i]` 是一层；函数体内形参仍是平列表 `r[j]`，与今天一致。
- **初值**：`polyvec` 变量是嵌套列表（`lists_create_with` 套 `lists_create_with`），可在变量名标注 `polyvec[K][N]`。
- **编辑限制**：Blockly 没有「子列表视图」块，改内层列表只能整体替换；这是编辑列表的通用限制，不是 B1 新增。
- **结论**：对用户不是更难，反而少一层「自己乘偏移」的认知负担。

## 4. 影响面

| 文件 | 改动 |
|---|---|
| `parser-spec.ts` | `StructAlias` 增 `elemStruct?: string`（字段类型是已登记结构体时） |
| `parser-base.ts` / `types.ts` | 成员链推进所需的最小元素类型信息 |
| `parser.ts` | `structMemberAccess` 支持链式；`parseUnary` 承接 `&`（三种形态） |
| `ir-expr.ts` | 允许「基是列表元素」的嵌套下标（限已摊平结构体链），其余仍 `nested-index` |
| `ir-decl.ts` / `init-values.ts` | 嵌套初值（`[[0]*N for _ in range(K)]`） |
| 测试 | `struct-single-array` 保持；新增嵌套 fixture；Kyber 读数更新 |
| 文档 | `AI-HELPER.md` / `.en.md` 覆盖句同改 |

## 5. 可复跑向量

1. **最小样本**：`struct S { uint16_t c[4]; }; struct V { S v[2]; }; void g(S *p); void f(V *p){ g(&p->v[1]); }`
   —— gcc 实跑对照，生成代码逐值相同。
2. **Kyber `polyvec.c` 单文件**：期望 `&` 诊断 8→0、函数签名可解析、`polyvec_ntt` 落块。
3. **Kyber `indcpa.c` 单文件**：`&` 32→仅剩 `keccak_state` 相关（4 处）、成员访问 7→2。
4. **合并单元**：`poly+reduce+ntt+cbd` 与 `indcpa+poly+polyvec+reduce+ntt+cbd` 的块数 / 诊断数。
5. **回归**：AES `jia` / `yi` / `kokke` 读数不变（C3.38 一维口径不动）。

## 6. 待裁定

1. **认不认嵌套摊平**（推荐 C，否决 A/B）。
2. **链式成员是否同片**：`v.f[i].g[j]` 共 6 处（polyvec 4、indcpa 2）；不同片则 `polyvec_compress/decompress` 仍断。
3. **`keccak_state` 多字段是否紧随**：4 处 `&state` + 7 条成员访问，属下一案（按字段拆 vs 按偏移摊平）。

## 7. 不做

- 不改块类型、不改双生成器。
- 不做指针算术（`p + 8*i`）——另一案。
- 不建模越界检查（按诊断）。
