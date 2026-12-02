# R10 变异记录：新断言能不能红（2026-12-02）

被测断言（`tests/unit/absence-cases.test.ts`，`why: satisfied` 支）：

1. 每条 `carrier` 落在点名算法的**担保范围**里（按查询写法收窄：precise 非空取 precise，否则退回整族）；
2. 被点名的功能词**逐个**都有 carrier 接住（语料里出现该 `syn`）。

变异方式（可复现）：直接改数据文件里对应样本的 `carrier`，跑
`npx vitest run tests/unit/absence-cases.test.ts`，记录红的那条与断言消息，然后把数据还原。

| 变异 | 结果 |
| --- | --- |
| `SHA-256 填充用哪个块` → `["hash_sha512_pad"]` | 红：`不在点名算法的担保范围里（按查询写法收窄后）` |
| `AES-CTR 计数器模式加密` → `["proc_mode_ctr"]` | 红，同一条消息 |
| `SM3 填充怎么填` → `["sm4_sbox"]` | 红，同一条消息 |
| `Falcon 采样用什么块` → `["falcon_sign"]` | **仍绿**（见下） |
| 还原 | 26 条全绿 |

## 第 4 条为什么仍绿（必须记住的边界）

`falcon_sign` 的语料里确实出现 `sampl`（tooltip 提到 Falcon 的采样器），因此它同时满足
「落在 falcon 族」「接住『采样』这个词」两条。这条断言是**文本级**的：块只要在自己的
标签/tooltip 里**提到**该功能词，就通过——它不区分「实现该功能」与「提到该功能」。

同一类现象在判据侧也成立：`Kyber 的 NTT` 之所以不报缺席，是因为 `pq_sample_ntt` 的
tooltip 同时出现 `kyber` 与 `ntt`（语义答案 `pq_ntt` 反而不在收窄后的担保集里，
见 `absence-cases.json` 该条 `note`）。两条一起说明：**这份集钉的是「判据能不能被这个名字接住」，
不是「这个块是不是该功能的实现」**；后者要另一层判据（候选修复见 RESULTS §216.6）。
