# 对称密码与工作模式

分组密码、工作模式与认证加密：先按标准轮/模式拼出链，再用接口块或模式块做组合。

## 本页覆盖的工作区

| 工作区 | 文件 |
|---|---|
| `AES-Atomic-Round` | `demos/AES-Atomic-Round.json` |
| `Procedure-AES-Round` | `demos/Procedure-AES-Round.json` |
| `AES-Round` | `demos/procedures/AES-Round.json` |
| `AES-LastRound` | `demos/procedures/AES-LastRound.json` |
| `SM4-Atomic-Round` | `demos/SM4-Atomic-Round.json` |
| `Procedure-SM4-Round` | `demos/Procedure-SM4-Round.json` |
| `SM4-Round` | `demos/procedures/SM4-Round.json` |
| `SM4-Sbox` | `demos/procedures/SM4-Sbox.json` |
| `Mode-ECB` | `demos/procedures/Mode-ECB.json` |
| `Mode-CBC` | `demos/procedures/Mode-CBC.json` |
| `Mode-CTR` | `demos/procedures/Mode-CTR.json` |
| `GCM-Encrypt` | `demos/procedures/GCM-Encrypt.json` |
| `CCM-Encrypt` | `demos/procedures/CCM-Encrypt.json` |
| `CMAC-AES` | `demos/procedures/CMAC-AES.json` |
| `XTS-Encrypt` | `demos/procedures/XTS-Encrypt.json` |
| `ASCON` | `demos/procedures/ASCON.json` |
| `ASCON-Extended` | `demos/procedures/ASCON-Extended.json` |
| `AES-Whole` | `demos/procedures/AES-Whole.json` |
| `SM4-Whole` | `demos/procedures/SM4-Whole.json` |
| `Ascon-Permute` | `demos/procedures/Ascon-Permute.json` |

### AES-Atomic-Round

- 证据类别：项目固定回归（非官方向量）
- 依据：四个原子轮原语按工作区顺序原地修改共享状态，固定值 4807…c59f；非官方附录向量
- 核对入口：`print(''.join(f'{b:02x}' for b in i))`
- 期望结果：`4807f3cfdcc929d006f1297cdb24c59f`

#### 拼装步骤

**顶层块（按工作区顺序）**

1. `variables_set`：变量=b28a4a7f346e44968c2b
    - `VALUE` ←
      - 常量 `[0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xb…`
2. `variables_set`：变量=ccd1658163e44eb6b76a
    - `VALUE` ←
      - 常量 `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `aes_sub_bytes`（S-box替换16字节）
    - `STATE` ←
      - 变量 `b28a4a7f346e44968c2b`
4. `aes_shift_rows`（行循环左移）
    - `STATE` ←
      - 变量 `b28a4a7f346e44968c2b`
5. `aes_mix_columns`（GF(2⁸)列混合）
    - `STATE` ←
      - 变量 `b28a4a7f346e44968c2b`
6. `aes_add_round_key`（⊕轮密钥）
    - `STATE` ←
      - 变量 `b28a4a7f346e44968c2b`
    - `ROUND_KEY` ←
      - 变量 `ccd1658163e44eb6b76a`

### Procedure-AES-Round

- 证据类别：项目固定回归（非官方向量）
- 依据：显式值连接轮函数的固定输入回归 4807…c59f；非官方附录向量
- 核对入口：`state = [0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xbb,0xcc,0xdd,0xee,0xff]`
- 期望结果：`4807f3cfdcc929d006f1297cdb24c59f`

#### 拼装步骤

**函数 `AES_Round(state: int_list, round_key: int_list)` 的返回值**

- `aes_add_round_key`（⊕轮密钥）
  - `STATE` ←
    - `aes_mix_columns`（GF(2⁸)列混合）
      - `STATE` ←
        - `aes_shift_rows`（行循环左移）
          - …（更深层的输入见工作区）
  - `ROUND_KEY` ←
    - 变量 `round_key`

**该函数用到的算法块**：`aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes`

### AES-Round

- 证据类别：项目固定回归（非官方向量）
- 依据：正常轮 + 末轮（去 MixColumns）固定输入回归；不声称为官方完整加密向量
- 核对入口：`state = [0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xbb,0xcc,0xdd,0xee,0xff]`
- 期望结果：`4807f3cfdcc929d006f1297cdb24c59f`

#### 拼装步骤

**函数 `AES_Round(state: int_list, round_key: int_list)` 的返回值**

- `aes_add_round_key`（⊕轮密钥）
  - `STATE` ←
    - `aes_mix_columns`（GF(2⁸)列混合）
      - `STATE` ←
        - `aes_shift_rows`（行循环左移）
          - …（更深层的输入见工作区）
  - `ROUND_KEY` ←
    - 变量 `round_key`

**该函数用到的算法块**：`aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes`

### AES-LastRound

- 证据类别：项目固定回归（非官方向量）
- 依据：末轮固定输入回归；不声称为官方完整加密向量
- 核对入口：`state = [0x63,0x53,0xe0,0x8c,0x09,0x60,0xd1,0x04,0xcd,0xb7,0xd1,0x0c,0x0c,0x5c,0x4e,0x7d]`
- 期望结果：`2bc4c757c8470aed5c75ed3a488e3258`

#### 拼装步骤

**函数 `AES_LastRound(state: int_list, round_key: int_list)` 的返回值**

- `aes_add_round_key`（⊕轮密钥）
  - `STATE` ←
    - `aes_shift_rows`（行循环左移）
      - `STATE` ←
        - `aes_sub_bytes`（S-box替换16字节）
          - …（更深层的输入见工作区）
  - `ROUND_KEY` ←
    - 变量 `round_key`

**该函数用到的算法块**：`aes_add_round_key` · `aes_shift_rows` · `aes_sub_bytes`

### SM4-Atomic-Round

- 证据类别：标准/官方用例
- 参数范围：SM4-128 单轮
- 依据：GB/T 32907-2016 附录 A 首轮输出 27fad345
- 核对入口：`print(''.join(f'{b:02x}' for b in n))`
- 期望结果：`27fad345`

#### 拼装步骤

**顶层块（按工作区顺序）**

1. `variables_set`：变量=965fcadff19d47b5bc51
    - `VALUE` ←
      - 常量 `[0x01,0x23,0x45,0x67]`
2. `variables_set`：变量=a42334adadb043aa9e1c
    - `VALUE` ←
      - 常量 `[0x89,0xab,0xcd,0xef]`
3. `variables_set`：变量=ca96b6e148a546aeafff
    - `VALUE` ←
      - 常量 `[0xfe,0xdc,0xba,0x98]`
4. `variables_set`：变量=b17ec8c7bfcd419ba802
    - `VALUE` ←
      - 常量 `[0x76,0x54,0x32,0x10]`
5. `variables_set`：变量=0f6389d6271a43f58da1
    - `VALUE` ←
      - `sm4_round_func`（轮函数 F(X0,X1,X2,X3,rk)）
        - `X0` ←
          - 变量 `965fcadff19d47b5bc51`
        - `X1` ←
          - 变量 `a42334adadb043aa9e1c`
        - `X2` ←
          - 变量 `ca96b6e148a546aeafff`
        - `X3` ←
          - 变量 `b17ec8c7bfcd419ba802`
        - `RK` ←
          - 常量 `0xF12186F9`

### Procedure-SM4-Round

- 证据类别：标准/官方用例
- 参数范围：SM4-128 轮函数
- 依据：GB/T 32907-2016 附录 A 首轮输出 27FAD345
- 核对入口：`state_0 = [0x01,0x23,0x45,0x67]`
- 期望结果：`27fad345`

#### 拼装步骤

**函数 `SM4_Round(state_0: int_list, state_1: int_list, state_2: int_list, state_3: int_list, rk: int)` 的返回值**

- `sm4_round_func`（轮函数 F(X0,X1,X2,X3,rk)）
  - `X0` ←
    - 变量 `state_0`
  - `X1` ←
    - 变量 `state_1`
  - `X2` ←
    - 变量 `state_2`
  - `X3` ←
    - 变量 `state_3`
  - `RK` ←
    - 变量 `rk`

**该函数用到的算法块**：`sm4_round_func`

### SM4-Round

- 证据类别：标准/官方用例
- 参数范围：SM4-128 轮函数（首轮密钥 0xf12186f9）
- 依据：GB/T 32907-2016 附录 A 首轮输出 27FAD345（仅此轮向量）
- 核对入口：`state_0 = [0x01,0x23,0x45,0x67]`
- 期望结果：`27fad345`

#### 拼装步骤

**函数 `SM4_Round(state_0: int_list, state_1: int_list, state_2: int_list, state_3: int_list, rk: int)` 的返回值**

- `sm4_round_func`（轮函数 F(X0,X1,X2,X3,rk)）
  - `X0` ←
    - 变量 `state_0`
  - `X1` ←
    - 变量 `state_1`
  - `X2` ←
    - 变量 `state_2`
  - `X3` ←
    - 变量 `state_3`
  - `RK` ←
    - 变量 `rk`

**该函数用到的算法块**：`sm4_round_func`

### SM4-Sbox

- 证据类别：标准/官方用例
- 参数范围：SM4-128 字节代换表
- 依据：GB/T 32907-2016 附录 A（S(0x01)=0x90）
- 核对入口：`print(SM4_Sbox(1))`
- 期望结果：`144`

#### 拼装步骤

**函数 `SM4_Sbox(x: int)` 的返回值**

- `sm4_sbox`（GB/T 32907-2016 字节 S 盒查表；输入限 0–255 整数）
  - `INPUT` ←
    - 变量 `x`

**该函数用到的算法块**：`sm4_sbox`

### Mode-ECB

- 证据类别：标准/官方用例
- 参数范围：AES-128 ECB（单块；CAVP KAT 全例）
- 依据：FIPS 197 附录 C.1（AES-128 ECB）；并逐例核对 NIST CAVP AESVS KAT 的 128-bit ECB 四文件（ECBGFSbox/ECBKeySbox/ECBVarKey/ECBVarTxt）
- 核对入口：`print(bytes(ECB()).hex())`
- 期望结果：`3ad77bb40d7a3660a89ecaf32466ef97`

#### 拼装步骤

**函数 `ECB()` 的过程体（按顺序）**

1. `variables_set`：变量=S525K)!BpXv`$:@Q1=6x
    - `VALUE` ←
      - 常量 `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`：变量=lTc_#qE-ZOlR7kGQ@[7Y
    - `VALUE` ←
      - 常量 `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`：变量=t{j,gR5X*6`W!XZA)gtQ
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - 数字 `16`
4. `variables_set`：变量=;tf2(*}DQXIEk?/d2lE{
    - `VALUE` ←
      - `data_bytes_pad`
        - `X` ←
          - 变量 `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - `math_arithmetic`：OP=MULTIPLY
            - `A` ←
              - 变量 `t{j,gR5X*6`W!XZA)gtQ`
            - `B` ←
              - 数字 `16`
5. `variables_set`：变量=)[K8G=;NoG:jpg^K]0/u
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `;tf2(*}DQXIEk?/d2lE{`
        - `START` ←
          - 数字 `0`
        - `LENGTH` ←
          - 数字 `0`
6. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `t{j,gR5X*6`W!XZA)gtQ`
    - `DO` ←
      - `variables_set`：变量=)[K8G=;NoG:jpg^K]0/u
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - 变量 `)[K8G=;NoG:jpg^K]0/u`
            - `B` ←
              - `aes_encrypt_block`
                - …（更深层的输入见工作区）

**函数 `ECB()` 的返回值**

- 变量 `)[K8G=;NoG:jpg^K]0/u`

**该函数用到的算法块**：`aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `math_arithmetic`

**函数 `ECB_DECRYPT()` 的过程体（按顺序）**

1. `variables_set`：变量=S525K)!BpXv`$:@Q1=6x
    - `VALUE` ←
      - 常量 `[0x3a,0xd7,0x7b,0xb4,0x0d,0x7a,0x36,0x60,0xa8,0x9e,0xca,0xf…`
2. `variables_set`：变量=lTc_#qE-ZOlR7kGQ@[7Y
    - `VALUE` ←
      - 常量 `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`：变量=t{j,gR5X*6`W!XZA)gtQ
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - 数字 `16`
4. `variables_set`：变量=)[K8G=;NoG:jpg^K]0/u
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `S525K)!BpXv`$:@Q1=6x`
        - `START` ←
          - 数字 `0`
        - `LENGTH` ←
          - 数字 `0`
5. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `t{j,gR5X*6`W!XZA)gtQ`
    - `DO` ←
      - `variables_set`：变量=)[K8G=;NoG:jpg^K]0/u
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - 变量 `)[K8G=;NoG:jpg^K]0/u`
            - `B` ←
              - `aes_decrypt_block`
                - …（更深层的输入见工作区）

**函数 `ECB_DECRYPT()` 的返回值**

- 变量 `)[K8G=;NoG:jpg^K]0/u`

**该函数用到的算法块**：`aes_decrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_slice` · `math_arithmetic`

### Mode-CBC

- 证据类别：标准/官方用例
- 参数范围：AES-128 CBC（16B key/IV）
- 依据：SP 800-38A F.2.1 CBC-AES128.Encrypt
- 核对入口：`print(bytes(CBC()).hex())`
- 期望结果：`7649abac8119b246cee98e9b12e9197d`

#### 拼装步骤

**函数 `CBC()` 的过程体（按顺序）**

1. `variables_set`：变量=Vhk:U3!@e:E9V+%EH|A~
    - `VALUE` ←
      - 常量 `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`：变量=c*f(V%sc1$,hB*6HBl5X
    - `VALUE` ←
      - 常量 `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`：变量=4GK?fgqLk0QGdEi#Vj!T
    - `VALUE` ←
      - 常量 `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
4. `variables_set`：变量=MAnOrAqic_H)/yx)[(!n
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `Vhk:U3!@e:E9V+%EH|A~`
        - `SIZE` ←
          - 数字 `16`
5. `variables_set`：变量=|U:er|Xntalx)wESx+6;
    - `VALUE` ←
      - `data_bytes_pad`
        - `X` ←
          - 变量 `Vhk:U3!@e:E9V+%EH|A~`
        - `SIZE` ←
          - `math_arithmetic`：OP=MULTIPLY
            - `A` ←
              - 变量 `MAnOrAqic_H)/yx)[(!n`
            - `B` ←
              - 数字 `16`
6. `variables_set`：变量=+B`1yXlVntL`0%@r3Mvs
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `|U:er|Xntalx)wESx+6;`
        - `START` ←
          - 数字 `0`
        - `LENGTH` ←
          - 数字 `0`
7. `variables_set`：变量=Np)!c68INj#O=q.Ug-jw
    - `VALUE` ←
      - 变量 `4GK?fgqLk0QGdEi#Vj!T`
8. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `MAnOrAqic_H)/yx)[(!n`
    - `DO` ←
      - `variables_set`：变量=w~sIL,vGwBGjAuVP.wk=
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - …（更深层的输入见工作区）
            - `KEY` ←
              - 变量 `c*f(V%sc1$,hB*6HBl5X`
      - `variables_set`：变量=+B`1yXlVntL`0%@r3Mvs
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - 变量 `+B`1yXlVntL`0%@r3Mvs`
            - `B` ←
              - 变量 `w~sIL,vGwBGjAuVP.wk=`
      - `variables_set`：变量=Np)!c68INj#O=q.Ug-jw
        - `VALUE` ←
          - 变量 `w~sIL,vGwBGjAuVP.wk=`

**函数 `CBC()` 的返回值**

- 变量 `+B`1yXlVntL`0%@r3Mvs`

**该函数用到的算法块**：`aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `data_bytes_xor` · `math_arithmetic`

### Mode-CTR

- 证据类别：标准/官方用例
- 参数范围：AES-128 CTR（16B key、16B 初始计数器块）
- 依据：SP 800-38A F.5.1 CTR-AES128.Encrypt
- 核对入口：`print(bytes(CTR()).hex())`
- 期望结果：`874d6191b620e3261bef6864990db6ce`

#### 拼装步骤

**函数 `CTR()` 的过程体（按顺序）**

1. `variables_set`：变量=@xD06mCkKU7yh]?-18#x
    - `VALUE` ←
      - 常量 `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`：变量=S8h{JCb1IIv)|EDRyV))
    - `VALUE` ←
      - 常量 `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`：变量=_QGMRoaee(GN!Z~@xiyX
    - `VALUE` ←
      - 常量 `[0xf0,0xf1,0xf2,0xf3,0xf4,0xf5,0xf6,0xf7,0xf8,0xf9,0xfa,0xf…`
4. `variables_set`：变量=w%:7?B7fu$:w4VL_#(Sx
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `@xD06mCkKU7yh]?-18#x`
        - `SIZE` ←
          - 数字 `16`
5. `variables_set`：变量=/VOv`p]`;Z6}8boQo.b^
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `@xD06mCkKU7yh]?-18#x`
        - `START` ←
          - 数字 `0`
        - `LENGTH` ←
          - 数字 `0`
6. `variables_set`：变量=]1ZJIhC{KwL}/0S2htPn
    - `VALUE` ←
      - 变量 `_QGMRoaee(GN!Z~@xiyX`
7. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `w%:7?B7fu$:w4VL_#(Sx`
    - `DO` ←
      - `variables_set`：变量=#SU)3dz([$[H6/@,Psc5
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - 变量 `]1ZJIhC{KwL}/0S2htPn`
            - `KEY` ←
              - 变量 `S8h{JCb1IIv)|EDRyV))`
      - `variables_set`：变量=Mr^=meXmhoEi_ogcl]Mj
        - `VALUE` ←
          - `data_bytes_slice`
            - `X` ←
              - 变量 `@xD06mCkKU7yh]?-18#x`
            - `START` ←
              - `math_arithmetic`：OP=MULTIPLY
                - …（更深层的输入见工作区）
            - `LENGTH` ←
              - 数字 `16`
      - `variables_set`：变量=/VOv`p]`;Z6}8boQo.b^
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - 变量 `/VOv`p]`;Z6}8boQo.b^`
            - `B` ←
              - `data_bytes_xor`
                - …（更深层的输入见工作区）
      - `variables_set`：变量=]1ZJIhC{KwL}/0S2htPn
        - `VALUE` ←
          - `data_bytes_increment`
            - `X` ←
              - 变量 `]1ZJIhC{KwL}/0S2htPn`

**函数 `CTR()` 的返回值**

- 变量 `/VOv`p]`;Z6}8boQo.b^`

**该函数用到的算法块**：`aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_increment` · `data_bytes_slice` · `data_bytes_xor` · `math_arithmetic`

### GCM-Encrypt

- 证据类别：标准/官方用例
- 参数范围：AES-128 GCM；96-bit IV、tagLen=128（ACVP tgId=1 全 15 例）；项目另有 120-bit IV/AAD 变体
- 依据：算法定义见 NIST SP 800-38D；测试来源为 NIST ACVP AES-GCM 官方用例（tgId=1，encrypt、tagLen=128、96-bit IV，15 例，含 tcId；这 15 例均为空明文）。注意：SP 800-38D 正文与附录不含测试用例表，TC 编号属 GCM 规范（McGrew…
- 核对入口：`key = bytes.fromhex('feffe9928665731c6d6a8f9467308308')`
- 期望结果：`42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aa…`

#### 拼装步骤

**函数 `GCM_Encrypt(key: bytes, iv: int_list, aad: int_list, msg: bytes)` 的过程体（按顺序）**

1. `variables_set`：变量=IAuJPyQ#t-=xTO~[K+%]
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - 常量 `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`
        - `KEY` ←
          - 变量 `key`
2. `variables_set`：变量=1agBIymr{G~?:c%`ThUG
    - `VALUE` ←
      - `gcm_j0`（J0 派生 (§7.1 Step 1)：96 位 IV 拼 0³¹‖1，其它长度用 GHASH_H({}, IV)）
        - `H` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - 变量 `IAuJPyQ#t-=xTO~[K+%]`
        - `IV` ←
          - 变量 `iv`
3. `variables_set`：变量=@gx%zEz`7H2@V9K)aR*3
    - `VALUE` ←
      - `gcm_gctr`（GCTR_K(ICB, X) (Algorithm 3)：AES-128 计数器模式，加解密同一函数，ICB 由调用方派生）
        - `KEY` ←
          - 变量 `key`
        - `ICB` ←
          - `gcm_inc32`（inc32 (§6.2)：只对最右 32 位模 2³² 加一，高位不动）
            - `X` ←
              - 变量 `1agBIymr{G~?:c%`ThUG`
        - `X` ←
          - 变量 `msg`
4. `variables_set`：变量=d1eK!~nc?[C0-[.b:l*/
    - `VALUE` ←
      - `gcm_ghash`（GHASH_H(A, C) (Algorithm 2)：16 字节分块 + 64 位长度块的多项式哈希，输出 16 字节散列）
        - `H` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - 变量 `IAuJPyQ#t-=xTO~[K+%]`
        - `A` ←
          - 变量 `aad`
        - `C` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - 变量 `@gx%zEz`7H2@V9K)aR*3`

**函数 `GCM_Encrypt(key: bytes, iv: int_list, aad: int_list, msg: bytes)` 的返回值**

- `data_bytes_concat`
  - `A` ←
    - 变量 `@gx%zEz`7H2@V9K)aR*3`
  - `B` ←
    - `gcm_gctr`（GCTR_K(ICB, X) (Algorithm 3)：AES-128 计数器模式，加解密同一函数，ICB 由调用方派生）
      - `KEY` ←
        - 变量 `key`
      - `ICB` ←
        - 变量 `1agBIymr{G~?:c%`ThUG`
      - `X` ←
        - `data_int_list_to_bytes`
          - …（更深层的输入见工作区）

**该函数用到的算法块**：`aes_encrypt_block` · `data_bytes_to_int_list` · `gcm_gctr` · `gcm_ghash` · `gcm_inc32` · `gcm_j0`

### CCM-Encrypt

- 证据类别：标准/官方用例
- 参数范围：AES-128 CCM：Example 1（N=7B、A=8B、P=4B、Tlen=4）、Example 2（N=8B、A=16B、P=16B、Tlen=6）、Example 3（N=12B、A=20B、P=24B、Tlen=8）；原语过程用 Example 1 参数；解密过程用 Example 1 参数（Tlen=…
- 依据：SP 800-38C 附录 C Example 1、Example 2、Example 3；同工作区的 CCM_B0 / CCM_AAD_PREFIX / CCM_COUNTER_BLOCK / CCM_CBC_MAC / CCM_CTR 过程按 Example 1 参数逐块核对 B0、AAD 长度前缀、计数器块、C…
- 核对入口：`KEY = [0x40,0x41,0x42,0x43,0x44,0x45,0x46,0x47,0x48,0x49,0x4a,0x4b,0x4c,0x4d,0x4e,0x4f]`
- 期望结果：`e3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951 7162015b4dac255d d2a1f0e…`

#### 拼装步骤

**函数 `CCM_B0(nonce: int_list, msgLen: number, aadLen: number, tagLen: number)` 的返回值**

- `ccm_b0`（CCM 首块 B0 (SP 800-38C §A.2)：flags ‖ nonce ‖ 明文长度；tagLen 为**值输入**（§5.1 的…）
  - `NONCE` ←
    - 变量 `nonce`
  - `MSGLEN` ←
    - 变量 `msgLen`
  - `AADLEN` ←
    - 变量 `aadLen`
  - `TAGLEN` ←
    - 变量 `tagLen`

**该函数用到的算法块**：`ccm_b0`

**函数 `CCM_AAD_PREFIX(aadLen: number)` 的返回值**

- `ccm_aad_len_prefix`（CCM AAD 长度编码 (SP 800-38C §A.2.2)：< 0xFF00 用 2 字节大端，否则 0xFFFE ‖ 4 字节大端）
  - `AADLEN` ←
    - 变量 `aadLen`

**该函数用到的算法块**：`ccm_aad_len_prefix`

**函数 `CCM_COUNTER_BLOCK(nonce: int_list, i: number)` 的返回值**

- `ccm_counter_block`（CCM 计数器块 A_i (§A.3)：flags(=L−1) ‖ nonce ‖ i（L 字节大端）；不携带 tagLen（§A.3 的 f…）
  - `NONCE` ←
    - 变量 `nonce`
  - `I` ←
    - 变量 `i`

**该函数用到的算法块**：`ccm_counter_block`

**函数 `CCM_CBC_MAC(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)` 的返回值**

- `ccm_cbc_mac`（CCM CBC-MAC (§A.2)：对 B0‖长度编码 AAD‖明文（分段零填充）整串做 CBC-MAC，输出 16 字节；tagLen 为…）
  - `KEY` ←
    - 变量 `key`
  - `NONCE` ←
    - 变量 `nonce`
  - `AAD` ←
    - 变量 `aad`
  - `MSG` ←
    - 变量 `msg`
  - `TAGLEN` ←
    - 变量 `tagLen`

**该函数用到的算法块**：`ccm_cbc_mac`

**函数 `CCM_CTR(key: bytes, nonce: int_list, msg: bytes)` 的返回值**

- `ccm_ctr`（CCM 计数器模式 (§A.3)：只输出密文，不含标签；不携带 tagLen）
  - `KEY` ←
    - 变量 `key`
  - `NONCE` ←
    - 变量 `nonce`
  - `MSG` ←
    - 变量 `msg`

**该函数用到的算法块**：`ccm_ctr`

**函数 `CCM_Encrypt(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)` 的过程体（按顺序）**

1. `variables_set`：变量=ccm_x
    - `VALUE` ←
      - `ccm_cbc_mac`（CCM CBC-MAC (§A.2)：对 B0‖长度编码 AAD‖明文（分段零填充）整串做 CBC-MAC，输出 16 字节；tagLen 为…）
        - `KEY` ←
          - 变量 `key`
        - `NONCE` ←
          - 变量 `nonce`
        - `AAD` ←
          - 变量 `aad`
        - `MSG` ←
          - 变量 `msg`
        - `TAGLEN` ←
          - 变量 `tagLen`
2. `variables_set`：变量=ccm_a0
    - `VALUE` ←
      - `ccm_counter_block`（CCM 计数器块 A_i (§A.3)：flags(=L−1) ‖ nonce ‖ i（L 字节大端）；不携带 tagLen（§A.3 的 f…）
        - `NONCE` ←
          - 变量 `nonce`
        - `I` ←
          - 常量 `0`
3. `variables_set`：变量=ccm_s0
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - 变量 `ccm_a0`
        - `KEY` ←
          - 变量 `key`
4. `variables_set`：变量=ccm_masked
    - `VALUE` ←
      - `data_bytes_xor`
        - `A` ←
          - 变量 `ccm_x`
        - `B` ←
          - 变量 `ccm_s0`
5. `variables_set`：变量=ccm_tag
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `ccm_masked`
        - `START` ←
          - 常量 `0`
        - `LENGTH` ←
          - 变量 `tagLen`
6. `variables_set`：变量=ccm_out（同类块 ×2）
    - `VALUE` ←
      - `ccm_ctr`（CCM 计数器模式 (§A.3)：只输出密文，不含标签；不携带 tagLen）
        - `KEY` ←
          - 变量 `key`
        - `NONCE` ←
          - 变量 `nonce`
        - `MSG` ←
          - 变量 `msg`

**函数 `CCM_Encrypt(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)` 的返回值**

- 变量 `ccm_out`

**该函数用到的算法块**：`aes_encrypt_block` · `ccm_cbc_mac` · `ccm_counter_block` · `ccm_ctr` · `data_bytes_concat` · `data_bytes_slice` · `data_bytes_xor` · `data_int_list_to_bytes`

**函数 `CCM_Decrypt(key: bytes, nonce: int_list, aad: int_list, ct: bytes, tagLen: number)` 的过程体（按顺序）**

1. `variables_set`：变量=ccm_body_len
    - `VALUE` ←
      - `math_arithmetic`：OP=MINUS
        - `A` ←
          - `data_byte_length`
            - `X` ←
              - 变量 `ct`
        - `B` ←
          - 变量 `tagLen`
2. `variables_set`：变量=ccm_body
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `ct`
        - `START` ←
          - 常量 `0`
        - `LENGTH` ←
          - 变量 `ccm_body_len`
3. `variables_set`：变量=ccm_tag
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `ct`
        - `START` ←
          - 变量 `ccm_body_len`
        - `LENGTH` ←
          - 变量 `tagLen`
4. `variables_set`：变量=ccm_plain
    - `VALUE` ←
      - `ccm_ctr`（CCM 计数器模式 (§A.3)：只输出密文，不含标签；不携带 tagLen）
        - `KEY` ←
          - 变量 `key`
        - `NONCE` ←
          - 变量 `nonce`
        - `MSG` ←
          - 变量 `ccm_body`
5. `variables_set`：变量=ccm_x
    - `VALUE` ←
      - `ccm_cbc_mac`（CCM CBC-MAC (§A.2)：对 B0‖长度编码 AAD‖明文（分段零填充）整串做 CBC-MAC，输出 16 字节；tagLen 为…）
        - `KEY` ←
          - 变量 `key`
        - `NONCE` ←
          - 变量 `nonce`
        - `AAD` ←
          - 变量 `aad`
        - `MSG` ←
          - 变量 `ccm_plain`
        - `TAGLEN` ←
          - 变量 `tagLen`
6. `variables_set`：变量=ccm_a0
    - `VALUE` ←
      - `ccm_counter_block`（CCM 计数器块 A_i (§A.3)：flags(=L−1) ‖ nonce ‖ i（L 字节大端）；不携带 tagLen（§A.3 的 f…）
        - `NONCE` ←
          - 变量 `nonce`
        - `I` ←
          - 常量 `0`
7. `variables_set`：变量=ccm_s0
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - 变量 `ccm_a0`
        - `KEY` ←
          - 变量 `key`
8. `variables_set`：变量=ccm_masked
    - `VALUE` ←
      - `data_bytes_xor`
        - `A` ←
          - 变量 `ccm_x`
        - `B` ←
          - 变量 `ccm_s0`
9. `variables_set`：变量=ccm_t2
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `ccm_masked`
        - `START` ←
          - 常量 `0`
        - `LENGTH` ←
          - 变量 `tagLen`
10. `controls_if`
    - `IF0` ←
      - `logic_negate`
        - `BOOL` ←
          - `data_bytes_equal`
            - `A` ←
              - 变量 `ccm_t2`
            - `B` ←
              - 变量 `ccm_tag`
    - `DO0` ←
      - `ctrl_abort`：MESSAGE=CCM tag mismatch

**函数 `CCM_Decrypt(key: bytes, nonce: int_list, aad: int_list, ct: bytes, tagLen: number)` 的返回值**

- 变量 `ccm_plain`

**该函数用到的算法块**：`aes_encrypt_block` · `ccm_cbc_mac` · `ccm_counter_block` · `ccm_ctr` · `controls_if` · `ctrl_abort` · `data_byte_length` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_xor` · `data_int_list_to_bytes` · `logic_negate` · `math_arithmetic`

**函数 `CCM_Format(nonce: int_list, aad: int_list, aadLen: number, msg: int_list, tagLen: number)` 的过程体（按顺序）**

1. `variables_set`：变量=ccm_b0_bytes_var
    - `VALUE` ←
      - `data_int_list_to_bytes`
        - `INT_LIST` ←
          - `ccm_b0`（CCM 首块 B0 (SP 800-38C §A.2)：flags ‖ nonce ‖ 明文长度；tagLen 为**值输入**（§5.1 的…）
            - `NONCE` ←
              - 变量 `nonce`
            - `MSGLEN` ←
              - `data_byte_length`
                - …（更深层的输入见工作区）
            - `AADLEN` ←
              - 变量 `aadLen`
            - `TAGLEN` ←
              - 变量 `tagLen`
2. `variables_set`：变量=ccm_body（同类块 ×3）
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `ccm_aad_len_prefix`（CCM AAD 长度编码 (SP 800-38C §A.2.2)：< 0xFF00 用 2 字节大端，否则 0xFFFE ‖ 4 字节大端）
                - …（更深层的输入见工作区）
        - `B` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - 变量 `aad`

**函数 `CCM_Format(nonce: int_list, aad: int_list, aadLen: number, msg: int_list, tagLen: number)` 的返回值**

- 变量 `ccm_body`

**该函数用到的算法块**：`ccm_aad_len_prefix` · `ccm_b0` · `data_byte_length` · `data_int_list_to_bytes` · `pad_zero` · `pq_byte_concat`

### CMAC-AES

- 证据类别：标准/官方用例
- 参数范围：AES-128（16 字节密钥，128-bit 标签；子密钥 K1‖K2）
- 依据：RFC 4493 §4 Example vectors（AES-128 CMAC：0/16/40/64 字节消息；同节子密钥 L→K1→K2 的 K1‖K2 与 NIST SP 800-38B §6.1 对应）；与 NIST SP 800-38B §6.2 的 CMAC 语义对应
- 核对入口：`key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')`
- 期望结果：`bb1d6929e95937287fa37d129b756746 070a16b46b4d4144f79bdd9dd04a287c dfa66747de9ae63030ca326…`

#### 拼装步骤

**函数 `CMAC_AES(key: bytes, msg: bytes)` 的过程体（按顺序）**

1. `variables_set`：变量=bNHZ{ueu4Tl5*:b6vMGD
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `msg`
        - `SIZE` ←
          - 常量 `16`
2. `controls_if`
    - `IF0` ←
      - `logic_compare`：OP=EQ
        - `A` ←
          - 变量 `bNHZ{ueu4Tl5*:b6vMGD`
        - `B` ←
          - 常量 `0`
    - `DO0` ←
      - `variables_set`：变量=bNHZ{ueu4Tl5*:b6vMGD
        - `VALUE` ←
          - 常量 `1`
3. `variables_set`：变量=6g.jTpzOZ]gMBuY0SilU
    - `VALUE` ←
      - `cmac_subkeys`（CMAC 子密钥 K1‖K2 (§6.1, AES-128)：输出 32 字节）
        - `KEY` ←
          - 变量 `key`
4. `variables_set`：变量=tD%,4mi|o#yy?dYlWLsc
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `6g.jTpzOZ]gMBuY0SilU`
        - `START` ←
          - 常量 `0`
        - `LENGTH` ←
          - 常量 `16`
5. `variables_set`：变量=@|[*,JBWFUJ;P6Cns{^y
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `6g.jTpzOZ]gMBuY0SilU`
        - `START` ←
          - 常量 `16`
        - `LENGTH` ←
          - 常量 `16`
6. `variables_set`：变量=u$NFk$cC55~fQy^.4mZ%
    - `VALUE` ←
      - `cmac_last_mask`（CMAC 最后块掩码 (§6.2 步骤 2–4)：整块 ⊕ K1；空/不完整块补 10^j 后 ⊕ K2）
        - `LAST` ←
          - `data_bytes_slice`
            - `X` ←
              - 变量 `msg`
            - `START` ←
              - `math_arithmetic`：OP=MULTIPLY
                - …（更深层的输入见工作区）
            - `LENGTH` ←
              - 常量 `16`
        - `K1` ←
          - 变量 `tD%,4mi|o#yy?dYlWLsc`
        - `K2` ←
          - 变量 `@|[*,JBWFUJ;P6Cns{^y`
7. `variables_set`：变量=|QFlG*yCa%obEu+p3s4$
    - `VALUE` ←
      - 常量 `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`
8. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - `math_arithmetic`：OP=MINUS
        - `A` ←
          - 变量 `bNHZ{ueu4Tl5*:b6vMGD`
        - `B` ←
          - 常量 `1`
    - `DO` ←
      - `variables_set`：变量=|QFlG*yCa%obEu+p3s4$
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - …（更深层的输入见工作区）
            - `KEY` ←
              - 变量 `key`

**函数 `CMAC_AES(key: bytes, msg: bytes)` 的返回值**

- `aes_encrypt_block`
  - `STATE` ←
    - `data_bytes_xor`
      - `A` ←
        - 变量 `|QFlG*yCa%obEu+p3s4$`
      - `B` ←
        - 变量 `u$NFk$cC55~fQy^.4mZ%`
  - `KEY` ←
    - 变量 `key`

**该函数用到的算法块**：`aes_encrypt_block` · `cmac_last_mask` · `cmac_subkeys` · `controls_if` · `ctrl_iterate` · `data_block_count` · `data_bytes_slice` · `data_bytes_xor` · `logic_compare` · `math_arithmetic`

**函数 `CMAC_SUBKEYS(subkey: bytes)` 的返回值**

- `cmac_subkeys`（CMAC 子密钥 K1‖K2 (§6.1, AES-128)：输出 32 字节）
  - `KEY` ←
    - 变量 `subkey`

**该函数用到的算法块**：`cmac_subkeys`

### XTS-Encrypt

- 证据类别：与独立实现交叉核对
- 参数范围：AES-128 XTS（32B key 拆两半、16B tweak、支持密文窃取）
- 依据：IEEE 1619-2007 经典向量（key=00..1f、tweak=00000000000000000102030405060708、64 字节数据单元）；16 字节整块与 17/31/47 字节密文窃取路径的输出由 `cryptography` 的 XTS 模式独立复算一致（`tests/unit/demo-…
- 核对入口：`print(''.join(f'{x:02x}' for x in XTS_Encrypt(list(range(32)), [0]*8+[1,2,3,4,5,6,7,8], l…`
- 期望结果：`76cbc38d4c92206b50338462cbc8795a74f66940f3300ce2aeb061b81dd5cc7233ecdaf43dc3db2f2a8d7a6e0…`

#### 拼装步骤

**函数 `XTS_Encrypt(key: bytes, tweak: int_list, data: bytes)` 的过程体（按顺序）**

1. `variables_set`：变量=L
    - `VALUE` ←
      - `data_byte_length`
        - `X` ←
          - 变量 `data`
2. `controls_if`（同类块 ×3）
    - `IF0` ←
      - `logic_compare`：OP=LT
        - `A` ←
          - 变量 `L`
        - `B` ←
          - 常量 `16`
    - `DO0` ←
      - `ctrl_abort`：MESSAGE=XTS data unit must be 16 bytes to 16 MiB
5. `variables_set`：变量=k1
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `key`
        - `START` ←
          - 常量 `0`
        - `LENGTH` ←
          - 常量 `16`
6. `variables_set`：变量=k2
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - 变量 `key`
        - `START` ←
          - 常量 `16`
        - `LENGTH` ←
          - 常量 `16`
7. `controls_if`（同类块 ×2）
    - `IF0` ←
      - `data_bytes_equal`
        - `A` ←
          - 变量 `k1`
        - `B` ←
          - 变量 `k2`
    - `DO0` ←
      - `ctrl_abort`：MESSAGE=XTS keys K1 and K2 must be distinct
9. `variables_set`：变量=T
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - 变量 `tweak`
        - `KEY` ←
          - 变量 `k2`
10. `variables_set`：变量=n
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `data`
        - `SIZE` ←
          - 常量 `16`
11. `variables_set`：变量=tail
    - `VALUE` ←
      - `math_modulo`
        - `DIVIDEND` ←
          - 变量 `L`
        - `DIVISOR` ←
          - 常量 `16`
12. `variables_set`：变量=normal
    - `VALUE` ←
      - 变量 `n`
13. `controls_if`
    - `IF0` ←
      - `logic_compare`：OP=NEQ
        - `A` ←
          - 变量 `tail`
        - `B` ←
          - 常量 `0`
    - `DO0` ←
      - `variables_set`：变量=normal
        - `VALUE` ←
          - `math_arithmetic`：OP=MINUS
            - `A` ←
              - 变量 `n`
            - `B` ←
              - 常量 `2`
14. `variables_set`：变量=out
    - `VALUE` ←
      - 常量 `[]`
15. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `normal`
    - `DO` ←
      - `variables_set`：变量=blk
        - `VALUE` ←
          - `data_bytes_slice`
            - `X` ←
              - 变量 `data`
            - `START` ←
              - `math_arithmetic`：OP=MULTIPLY
                - …（更深层的输入见工作区）
            - `LENGTH` ←
              - 常量 `16`
      - `variables_set`：变量=pp
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - 变量 `blk`
            - `B` ←
              - 变量 `T`
      - `variables_set`：变量=cc
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - 变量 `pp`
            - `KEY` ←
              - 变量 `k1`
      - `variables_set`：变量=out
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - 变量 `out`
            - `B` ←
              - `data_bytes_xor`
                - …（更深层的输入见工作区）
      - `variables_set`：变量=T
        - `VALUE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `xts_tweak_mul`（XTS tweak ×α (SP 800-38E / IEEE 1619)：小端左移一位，字节 15 进位时异或 0x87 进字节 0）
                - …（更深层的输入见工作区）
16. `controls_if`
    - `IF0` ←
      - `logic_compare`：OP=NEQ
        - `A` ←
          - 变量 `tail`
        - `B` ←
          - 常量 `0`
    - `DO0` ←
      - `variables_set`：变量=pp
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - `data_bytes_slice`
                - …（更深层的输入见工作区）
            - `B` ←
              - 变量 `T`
      - `variables_set`：变量=cc
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - 变量 `pp`
            - `KEY` ←
              - 变量 `k1`
      - `variables_set`：变量=stolen
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - 变量 `cc`
            - `B` ←
              - 变量 `T`
      - `variables_set`：变量=T
        - `VALUE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `xts_tweak_mul`（XTS tweak ×α (SP 800-38E / IEEE 1619)：小端左移一位，字节 15 进位时异或 0x87 进字节 0）
                - …（更深层的输入见工作区）
      - `variables_set`：变量=pp2
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - `data_bytes_slice`
                - …（更深层的输入见工作区）
            - `B` ←
              - `data_bytes_slice`
                - …（更深层的输入见工作区）
      - `variables_set`：变量=cc2
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - …（更深层的输入见工作区）
            - `KEY` ←
              - 变量 `k1`
      - `variables_set`：变量=out
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - `data_bytes_concat`
                - …（更深层的输入见工作区）
            - `B` ←
              - `data_bytes_slice`
                - …（更深层的输入见工作区）

**函数 `XTS_Encrypt(key: bytes, tweak: int_list, data: bytes)` 的返回值**

- 变量 `out`

**该函数用到的算法块**：`aes_encrypt_block` · `controls_if` · `ctrl_abort` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_to_int_list` · `data_bytes_xor` · `data_int_list_to_bytes` · `logic_compare` · `math_arithmetic` · `math_modulo` · `xts_tweak_mul`

**函数 `XTS_TWEAK_MUL()` 的返回值**

- `xts_tweak_mul`（XTS tweak ×α (SP 800-38E / IEEE 1619)：小端左移一位，字节 15 进位时异或 0x87 进字节 0）
  - `TWEAK` ←
    - 常量 `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`

**该函数用到的算法块**：`xts_tweak_mul`

### ASCON

- 证据类别：标准/官方用例
- 参数范围：Ascon-AEAD128（固定样例）；Hash256/XOF128/CXOF128（ACVP 字节对齐用例，outLen ≤ 4096 字节子集）
- 依据：NIST SP 800-232 Ascon AEAD128 文档示例（固定样例）；Hash256/XOF128/CXOF128 另对齐 NIST ACVP 官方用例（ACVP-Ascon-*-SP800-232，字节对齐子集，含 tgId/tcId）
- 核对入口：`print(''.join(f'{x:02x}' for x in Ascon_Encrypt()))`
- 期望结果：`96107d8a29a7529a7941bdc7df1fe3c6c7ea70d7986e7b59cd0d357239f5d25bf5 4f9c278211bec9316bf68f…`

#### 拼装步骤

**函数 `Ascon_Encrypt()` 的返回值**

- `ascon_encrypt`
  - `KEY` ←
    - 常量 `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
  - `NONCE` ←
    - 常量 `[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1a,0x1…`
  - `AD` ←
    - 常量 `[0x30]`
  - `MSG` ←
    - 常量 `[0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2a,0x2…`

**该函数用到的算法块**：`ascon_encrypt`

### ASCON-Extended

- 证据类别：项目固定回归（非官方向量）
- 依据：扩展固定样例与错误标签/参数拒绝；非完整 KAT
- 核对入口：`print(''.join(f'{x:02x}' for x in Ascon_Hash256_Empty()))`
- 期望结果：`0b3be5850f2f6b98caf29f8fdea89b64a1fa70aa249b8f839bd53baa304d92b2 473d5e6164f58b39dfd84aac…`

#### 拼装步骤

**函数 `Ascon_Hash256_Empty()` 的返回值**

- `ascon_hash256`
  - `MSG` ←
    - 常量 `[]`

**该函数用到的算法块**：`ascon_hash256`

**函数 `Ascon_XOF128_Empty()` 的返回值**

- `ascon_xof128`
  - `MSG` ←
    - 常量 `[]`
  - `LEN` ←
    - 常量 `32`

**该函数用到的算法块**：`ascon_xof128`

**函数 `Ascon_CXOF128_ABC()` 的返回值**

- `ascon_cxof128`
  - `MSG` ←
    - 常量 `[]`
  - `CUSTOM` ←
    - 常量 `[0x61,0x62,0x63]`
  - `LEN` ←
    - 常量 `32`

**该函数用到的算法块**：`ascon_cxof128`

**函数 `Ascon_Decrypt_Empty()` 的返回值**

- `ascon_decrypt`
  - `KEY` ←
    - 常量 `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
  - `NONCE` ←
    - 常量 `[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1a,0x1…`
  - `AD` ←
    - 常量 `[]`
  - `CT` ←
    - 常量 `[0x4f,0x9c,0x27,0x82,0x11,0xbe,0xc9,0x31,0x6b,0xf6,0x8f,0x4…`

**该函数用到的算法块**：`ascon_decrypt`

### AES-Whole

- 证据类别：标准/官方用例
- 参数范围：AES-128（128 位密钥、10 轮）
- 依据：FIPS 197 附录 A.1（密钥扩展 w[0..43] 全 44 字）与附录 B（明文 3243f6a8…0734 的单分组密文）；解密为同一示例的反向核对
- 核对入口：`key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')`
- 期望结果：`2b7e151628aed2a6abf7158809cf4f3ca0fafe1788542cb123a339392a6c7605f2c295f27a96b9435935807a7…`

#### 拼装步骤

**函数 `AES_WholeKey(k: bytes)` 的返回值**

- `aes_key_expand`
  - `KEY` ←
    - 变量 `k`

**该函数用到的算法块**：`aes_key_expand`

**函数 `AES_Whole(s: bytes, k: bytes)` 的返回值**

- `aes_encrypt_block`
  - `STATE` ←
    - 变量 `s`
  - `KEY` ←
    - 变量 `k`

**该函数用到的算法块**：`aes_encrypt_block`

**函数 `AES_WholeDec(c: bytes, k: bytes)` 的返回值**

- `aes_decrypt_block`
  - `STATE` ←
    - 变量 `c`
  - `KEY` ←
    - 变量 `k`

**该函数用到的算法块**：`aes_decrypt_block`

### SM4-Whole

- 证据类别：标准/官方用例
- 参数范围：SM4-128（128 位密钥、32 轮）
- 依据：GB/T 32907-2016 附录 A.1 示例（密钥扩展 rk[0]=f12186f9 … rk[31]=9124a012，密文 681edf34…36e4246）与 A.1 迭代链第 2 步；全零输入另有项目固定回归（OpenSSL/gmssl 交叉核对）
- 核对入口：`key = bytes.fromhex('0123456789abcdeffedcba9876543210')`
- 期望结果：`f12186f941662b615a6ab19a7ba92077367360f4776a0c61b6bb89b324763151a520307cb7584dbdc30753ed7…`

#### 拼装步骤

**函数 `SM4_WholeKey(k: bytes)` 的返回值**

- `sm4_key_expand`
  - `KEY` ←
    - 变量 `k`

**该函数用到的算法块**：`sm4_key_expand`

**函数 `SM4_WholeEnc(s: bytes, k: bytes)` 的返回值**

- `sm4_encrypt_block`
  - `STATE` ←
    - 变量 `s`
  - `KEY` ←
    - 变量 `k`

**该函数用到的算法块**：`sm4_encrypt_block`

### Ascon-Permute

- 证据类别：项目固定回归（非官方向量）
- 参数范围：Ascon-p（320 位状态，12/8 轮）
- 依据：项目固定回归：全零状态 p^12/p^8、p^12 的自复合与 0x00..0x27 状态的 p^12，由按 SP 800-232 轮函数独立复算的参考实现逐字节核对；标准未公布该置换的输出向量，因此不登记为官方向量
- 核对入口：`z = [0]*40`
- 期望结果：`08b1ebcfe57aea78f760b51385fb9b9b501ad1033ef837698c17c1f2363fe53fc912ef4d8e645d04 30a81a72…`

#### 拼装步骤

**函数 `AsconPermute(s: bytes, rounds: int)` 的返回值**

- `ascon_permute`
  - `STATE` ←
    - 变量 `s`
  - `ROUNDS` ←
    - 变量 `rounds`

**该函数用到的算法块**：`ascon_permute`

