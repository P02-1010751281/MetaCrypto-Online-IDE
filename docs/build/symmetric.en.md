# Symmetric ciphers and modes

Block ciphers, modes, and authenticated encryption: assemble round/mode chains from primitives, then compose them with interface or mode blocks.

## Workspaces on this page

| Workspace | File |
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

- Evidence class: project fixed regression (not an official vector)
- Basis: 四个原子轮原语按工作区顺序原地修改共享状态，固定值 4807…c59f；非官方附录向量（source text in Chinese）
- Check: `print(''.join(f'{b:02x}' for b in i))`
- Expected result: `4807f3cfdcc929d006f1297cdb24c59f`

#### Assembly steps

**Top-level blocks (workspace order)**

1. `variables_set`: variable=b28a4a7f346e44968c2b
    - `VALUE` ←
      - constant `[0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xb…`
2. `variables_set`: variable=ccd1658163e44eb6b76a
    - `VALUE` ←
      - constant `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `aes_sub_bytes` (S-box substitution, 16 bytes)
    - `STATE` ←
      - variable `b28a4a7f346e44968c2b`
4. `aes_shift_rows` (row cyclic left shift)
    - `STATE` ←
      - variable `b28a4a7f346e44968c2b`
5. `aes_mix_columns` (GF(2⁸) mix columns)
    - `STATE` ←
      - variable `b28a4a7f346e44968c2b`
6. `aes_add_round_key` (⊕ round key)
    - `STATE` ←
      - variable `b28a4a7f346e44968c2b`
    - `ROUND_KEY` ←
      - variable `ccd1658163e44eb6b76a`

### Procedure-AES-Round

- Evidence class: project fixed regression (not an official vector)
- Basis: 显式值连接轮函数的固定输入回归 4807…c59f；非官方附录向量（source text in Chinese）
- Check: `state = [0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xbb,0xcc,0xdd,0xee,0xff]`
- Expected result: `4807f3cfdcc929d006f1297cdb24c59f`

#### Assembly steps

**Return value of `AES_Round(state: int_list, round_key: int_list)`**

- `aes_add_round_key` (⊕ round key)
  - `STATE` ←
    - `aes_mix_columns` (GF(2⁸) mix columns)
      - `STATE` ←
        - `aes_shift_rows` (row cyclic left shift)
          - … (deeper inputs live in the workspace)
  - `ROUND_KEY` ←
    - variable `round_key`

**Algorithm blocks used by this function**: `aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes`

### AES-Round

- Evidence class: project fixed regression (not an official vector)
- Basis: 正常轮 + 末轮（去 MixColumns）固定输入回归；不声称为官方完整加密向量（source text in Chinese）
- Check: `state = [0x00,0x11,0x22,0x33,0x44,0x55,0x66,0x77,0x88,0x99,0xaa,0xbb,0xcc,0xdd,0xee,0xff]`
- Expected result: `4807f3cfdcc929d006f1297cdb24c59f`

#### Assembly steps

**Return value of `AES_Round(state: int_list, round_key: int_list)`**

- `aes_add_round_key` (⊕ round key)
  - `STATE` ←
    - `aes_mix_columns` (GF(2⁸) mix columns)
      - `STATE` ←
        - `aes_shift_rows` (row cyclic left shift)
          - … (deeper inputs live in the workspace)
  - `ROUND_KEY` ←
    - variable `round_key`

**Algorithm blocks used by this function**: `aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes`

### AES-LastRound

- Evidence class: project fixed regression (not an official vector)
- Basis: 末轮固定输入回归；不声称为官方完整加密向量（source text in Chinese）
- Check: `state = [0x63,0x53,0xe0,0x8c,0x09,0x60,0xd1,0x04,0xcd,0xb7,0xd1,0x0c,0x0c,0x5c,0x4e,0x7d]`
- Expected result: `2bc4c757c8470aed5c75ed3a488e3258`

#### Assembly steps

**Return value of `AES_LastRound(state: int_list, round_key: int_list)`**

- `aes_add_round_key` (⊕ round key)
  - `STATE` ←
    - `aes_shift_rows` (row cyclic left shift)
      - `STATE` ←
        - `aes_sub_bytes` (S-box substitution, 16 bytes)
          - … (deeper inputs live in the workspace)
  - `ROUND_KEY` ←
    - variable `round_key`

**Algorithm blocks used by this function**: `aes_add_round_key` · `aes_shift_rows` · `aes_sub_bytes`

### SM4-Atomic-Round

- Evidence class: standards or official cases
- Parameter scope: SM4-128 单轮（source text in Chinese）
- Basis: GB/T 32907-2016 附录 A 首轮输出 27fad345（source text in Chinese）
- Check: `print(''.join(f'{b:02x}' for b in n))`
- Expected result: `27fad345`

#### Assembly steps

**Top-level blocks (workspace order)**

1. `variables_set`: variable=965fcadff19d47b5bc51
    - `VALUE` ←
      - constant `[0x01,0x23,0x45,0x67]`
2. `variables_set`: variable=a42334adadb043aa9e1c
    - `VALUE` ←
      - constant `[0x89,0xab,0xcd,0xef]`
3. `variables_set`: variable=ca96b6e148a546aeafff
    - `VALUE` ←
      - constant `[0xfe,0xdc,0xba,0x98]`
4. `variables_set`: variable=b17ec8c7bfcd419ba802
    - `VALUE` ←
      - constant `[0x76,0x54,0x32,0x10]`
5. `variables_set`: variable=0f6389d6271a43f58da1
    - `VALUE` ←
      - `sm4_round_func` (round function F(X0,X1,X2,X3,rk))
        - `X0` ←
          - variable `965fcadff19d47b5bc51`
        - `X1` ←
          - variable `a42334adadb043aa9e1c`
        - `X2` ←
          - variable `ca96b6e148a546aeafff`
        - `X3` ←
          - variable `b17ec8c7bfcd419ba802`
        - `RK` ←
          - constant `0xF12186F9`

### Procedure-SM4-Round

- Evidence class: standards or official cases
- Parameter scope: SM4-128 轮函数（source text in Chinese）
- Basis: GB/T 32907-2016 附录 A 首轮输出 27FAD345（source text in Chinese）
- Check: `state_0 = [0x01,0x23,0x45,0x67]`
- Expected result: `27fad345`

#### Assembly steps

**Return value of `SM4_Round(state_0: int_list, state_1: int_list, state_2: int_list, state_3: int_list, rk: int)`**

- `sm4_round_func` (round function F(X0,X1,X2,X3,rk))
  - `X0` ←
    - variable `state_0`
  - `X1` ←
    - variable `state_1`
  - `X2` ←
    - variable `state_2`
  - `X3` ←
    - variable `state_3`
  - `RK` ←
    - variable `rk`

**Algorithm blocks used by this function**: `sm4_round_func`

### SM4-Round

- Evidence class: standards or official cases
- Parameter scope: SM4-128 轮函数（首轮密钥 0xf12186f9）（source text in Chinese）
- Basis: GB/T 32907-2016 附录 A 首轮输出 27FAD345（仅此轮向量）（source text in Chinese）
- Check: `state_0 = [0x01,0x23,0x45,0x67]`
- Expected result: `27fad345`

#### Assembly steps

**Return value of `SM4_Round(state_0: int_list, state_1: int_list, state_2: int_list, state_3: int_list, rk: int)`**

- `sm4_round_func` (round function F(X0,X1,X2,X3,rk))
  - `X0` ←
    - variable `state_0`
  - `X1` ←
    - variable `state_1`
  - `X2` ←
    - variable `state_2`
  - `X3` ←
    - variable `state_3`
  - `RK` ←
    - variable `rk`

**Algorithm blocks used by this function**: `sm4_round_func`

### SM4-Sbox

- Evidence class: standards or official cases
- Parameter scope: SM4-128 字节代换表（source text in Chinese）
- Basis: GB/T 32907-2016 附录 A（S(0x01)=0x90）（source text in Chinese）
- Check: `print(SM4_Sbox(1))`
- Expected result: `144`

#### Assembly steps

**Return value of `SM4_Sbox(x: int)`**

- `sm4_sbox` (GB/T 32907-2016 byte S-box lookup; input is an integer from 0 to 255)
  - `INPUT` ←
    - variable `x`

**Algorithm blocks used by this function**: `sm4_sbox`

### Mode-ECB

- Evidence class: standards or official cases
- Parameter scope: AES-128 ECB（单块；CAVP KAT 全例）（source text in Chinese）
- Basis: FIPS 197 附录 C.1（AES-128 ECB）；并逐例核对 NIST CAVP AESVS KAT 的 128-bit ECB 四文件（ECBGFSbox/ECBKeySbox/ECBVarKey/ECBVarTxt）（source text in Chinese）
- Check: `print(bytes(ECB()).hex())`
- Expected result: `3ad77bb40d7a3660a89ecaf32466ef97`

#### Assembly steps

**Body of `ECB()` (in order)**

1. `variables_set`: variable=S525K)!BpXv`$:@Q1=6x
    - `VALUE` ←
      - constant `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`: variable=lTc_#qE-ZOlR7kGQ@[7Y
    - `VALUE` ←
      - constant `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`: variable=t{j,gR5X*6`W!XZA)gtQ
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - number `16`
4. `variables_set`: variable=;tf2(*}DQXIEk?/d2lE{
    - `VALUE` ←
      - `data_bytes_pad`
        - `X` ←
          - variable `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - `math_arithmetic`: OP=MULTIPLY
            - `A` ←
              - variable `t{j,gR5X*6`W!XZA)gtQ`
            - `B` ←
              - number `16`
5. `variables_set`: variable=)[K8G=;NoG:jpg^K]0/u
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `;tf2(*}DQXIEk?/d2lE{`
        - `START` ←
          - number `0`
        - `LENGTH` ←
          - number `0`
6. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - variable `t{j,gR5X*6`W!XZA)gtQ`
    - `DO` ←
      - `variables_set`: variable=)[K8G=;NoG:jpg^K]0/u
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - variable `)[K8G=;NoG:jpg^K]0/u`
            - `B` ←
              - `aes_encrypt_block`
                - … (deeper inputs live in the workspace)

**Return value of `ECB()`**

- variable `)[K8G=;NoG:jpg^K]0/u`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `math_arithmetic`

**Body of `ECB_DECRYPT()` (in order)**

1. `variables_set`: variable=S525K)!BpXv`$:@Q1=6x
    - `VALUE` ←
      - constant `[0x3a,0xd7,0x7b,0xb4,0x0d,0x7a,0x36,0x60,0xa8,0x9e,0xca,0xf…`
2. `variables_set`: variable=lTc_#qE-ZOlR7kGQ@[7Y
    - `VALUE` ←
      - constant `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`: variable=t{j,gR5X*6`W!XZA)gtQ
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `S525K)!BpXv`$:@Q1=6x`
        - `SIZE` ←
          - number `16`
4. `variables_set`: variable=)[K8G=;NoG:jpg^K]0/u
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `S525K)!BpXv`$:@Q1=6x`
        - `START` ←
          - number `0`
        - `LENGTH` ←
          - number `0`
5. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - variable `t{j,gR5X*6`W!XZA)gtQ`
    - `DO` ←
      - `variables_set`: variable=)[K8G=;NoG:jpg^K]0/u
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - variable `)[K8G=;NoG:jpg^K]0/u`
            - `B` ←
              - `aes_decrypt_block`
                - … (deeper inputs live in the workspace)

**Return value of `ECB_DECRYPT()`**

- variable `)[K8G=;NoG:jpg^K]0/u`

**Algorithm blocks used by this function**: `aes_decrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_slice` · `math_arithmetic`

### Mode-CBC

- Evidence class: standards or official cases
- Parameter scope: AES-128 CBC（16B key/IV）
- Basis: SP 800-38A F.2.1 CBC-AES128.Encrypt
- Check: `print(bytes(CBC()).hex())`
- Expected result: `7649abac8119b246cee98e9b12e9197d`

#### Assembly steps

**Body of `CBC()` (in order)**

1. `variables_set`: variable=Vhk:U3!@e:E9V+%EH|A~
    - `VALUE` ←
      - constant `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`: variable=c*f(V%sc1$,hB*6HBl5X
    - `VALUE` ←
      - constant `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`: variable=4GK?fgqLk0QGdEi#Vj!T
    - `VALUE` ←
      - constant `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
4. `variables_set`: variable=MAnOrAqic_H)/yx)[(!n
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `Vhk:U3!@e:E9V+%EH|A~`
        - `SIZE` ←
          - number `16`
5. `variables_set`: variable=|U:er|Xntalx)wESx+6;
    - `VALUE` ←
      - `data_bytes_pad`
        - `X` ←
          - variable `Vhk:U3!@e:E9V+%EH|A~`
        - `SIZE` ←
          - `math_arithmetic`: OP=MULTIPLY
            - `A` ←
              - variable `MAnOrAqic_H)/yx)[(!n`
            - `B` ←
              - number `16`
6. `variables_set`: variable=+B`1yXlVntL`0%@r3Mvs
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `|U:er|Xntalx)wESx+6;`
        - `START` ←
          - number `0`
        - `LENGTH` ←
          - number `0`
7. `variables_set`: variable=Np)!c68INj#O=q.Ug-jw
    - `VALUE` ←
      - variable `4GK?fgqLk0QGdEi#Vj!T`
8. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - variable `MAnOrAqic_H)/yx)[(!n`
    - `DO` ←
      - `variables_set`: variable=w~sIL,vGwBGjAuVP.wk=
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - … (deeper inputs live in the workspace)
            - `KEY` ←
              - variable `c*f(V%sc1$,hB*6HBl5X`
      - `variables_set`: variable=+B`1yXlVntL`0%@r3Mvs
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - variable `+B`1yXlVntL`0%@r3Mvs`
            - `B` ←
              - variable `w~sIL,vGwBGjAuVP.wk=`
      - `variables_set`: variable=Np)!c68INj#O=q.Ug-jw
        - `VALUE` ←
          - variable `w~sIL,vGwBGjAuVP.wk=`

**Return value of `CBC()`**

- variable `+B`1yXlVntL`0%@r3Mvs`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `data_bytes_xor` · `math_arithmetic`

### Mode-CTR

- Evidence class: standards or official cases
- Parameter scope: AES-128 CTR（16B key、16B 初始计数器块）（source text in Chinese）
- Basis: SP 800-38A F.5.1 CTR-AES128.Encrypt
- Check: `print(bytes(CTR()).hex())`
- Expected result: `874d6191b620e3261bef6864990db6ce`

#### Assembly steps

**Body of `CTR()` (in order)**

1. `variables_set`: variable=@xD06mCkKU7yh]?-18#x
    - `VALUE` ←
      - constant `[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x1…`
2. `variables_set`: variable=S8h{JCb1IIv)|EDRyV))
    - `VALUE` ←
      - constant `[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x8…`
3. `variables_set`: variable=_QGMRoaee(GN!Z~@xiyX
    - `VALUE` ←
      - constant `[0xf0,0xf1,0xf2,0xf3,0xf4,0xf5,0xf6,0xf7,0xf8,0xf9,0xfa,0xf…`
4. `variables_set`: variable=w%:7?B7fu$:w4VL_#(Sx
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `@xD06mCkKU7yh]?-18#x`
        - `SIZE` ←
          - number `16`
5. `variables_set`: variable=/VOv`p]`;Z6}8boQo.b^
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `@xD06mCkKU7yh]?-18#x`
        - `START` ←
          - number `0`
        - `LENGTH` ←
          - number `0`
6. `variables_set`: variable=]1ZJIhC{KwL}/0S2htPn
    - `VALUE` ←
      - variable `_QGMRoaee(GN!Z~@xiyX`
7. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - variable `w%:7?B7fu$:w4VL_#(Sx`
    - `DO` ←
      - `variables_set`: variable=#SU)3dz([$[H6/@,Psc5
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - variable `]1ZJIhC{KwL}/0S2htPn`
            - `KEY` ←
              - variable `S8h{JCb1IIv)|EDRyV))`
      - `variables_set`: variable=Mr^=meXmhoEi_ogcl]Mj
        - `VALUE` ←
          - `data_bytes_slice`
            - `X` ←
              - variable `@xD06mCkKU7yh]?-18#x`
            - `START` ←
              - `math_arithmetic`: OP=MULTIPLY
                - … (deeper inputs live in the workspace)
            - `LENGTH` ←
              - number `16`
      - `variables_set`: variable=/VOv`p]`;Z6}8boQo.b^
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - variable `/VOv`p]`;Z6}8boQo.b^`
            - `B` ←
              - `data_bytes_xor`
                - … (deeper inputs live in the workspace)
      - `variables_set`: variable=]1ZJIhC{KwL}/0S2htPn
        - `VALUE` ←
          - `data_bytes_increment`
            - `X` ←
              - variable `]1ZJIhC{KwL}/0S2htPn`

**Return value of `CTR()`**

- variable `/VOv`p]`;Z6}8boQo.b^`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_increment` · `data_bytes_slice` · `data_bytes_xor` · `math_arithmetic`

### GCM-Encrypt

- Evidence class: standards or official cases
- Parameter scope: AES-128 GCM；96-bit IV、tagLen=128（ACVP tgId=1 全 15 例）；项目另有 120-bit IV/AAD 变体（source text in Chinese）
- Basis: 算法定义见 NIST SP 800-38D；测试来源为 NIST ACVP AES-GCM 官方用例（tgId=1，encrypt、tagLen=128、96-bit IV，15 例，含 tcId；这 15 例均为空明文）。注意：SP 800-38D 正文与附录不含测试用例表，TC 编号属 GCM 规范（McGrew…（source text in Chinese）
- Check: `key = bytes.fromhex('feffe9928665731c6d6a8f9467308308')`
- Expected result: `42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aa…`

#### Assembly steps

**Body of `GCM_Encrypt(key: bytes, iv: int_list, aad: int_list, msg: bytes)` (in order)**

1. `variables_set`: variable=IAuJPyQ#t-=xTO~[K+%]
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - constant `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`
        - `KEY` ←
          - variable `key`
2. `variables_set`: variable=1agBIymr{G~?:c%`ThUG
    - `VALUE` ←
      - `gcm_j0` (J0 derivation (§7.1 Step 1): a 96-bit IV becomes iv‖0³¹‖1; other length…)
        - `H` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - variable `IAuJPyQ#t-=xTO~[K+%]`
        - `IV` ←
          - variable `iv`
3. `variables_set`: variable=@gx%zEz`7H2@V9K)aR*3
    - `VALUE` ←
      - `gcm_gctr` (GCTR_K(ICB, X) (Algorithm 3): AES-128 counter mode, same function for b…)
        - `KEY` ←
          - variable `key`
        - `ICB` ←
          - `gcm_inc32` (inc32 (§6.2): increments only the low 32 bits modulo 2³² and leaves the…)
            - `X` ←
              - variable `1agBIymr{G~?:c%`ThUG`
        - `X` ←
          - variable `msg`
4. `variables_set`: variable=d1eK!~nc?[C0-[.b:l*/
    - `VALUE` ←
      - `gcm_ghash` (GHASH_H(A, C) (Algorithm 2): 16-byte block chaining plus a 64-bit lengt…)
        - `H` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - variable `IAuJPyQ#t-=xTO~[K+%]`
        - `A` ←
          - variable `aad`
        - `C` ←
          - `data_bytes_to_int_list`
            - `BYTES` ←
              - variable `@gx%zEz`7H2@V9K)aR*3`

**Return value of `GCM_Encrypt(key: bytes, iv: int_list, aad: int_list, msg: bytes)`**

- `data_bytes_concat`
  - `A` ←
    - variable `@gx%zEz`7H2@V9K)aR*3`
  - `B` ←
    - `gcm_gctr` (GCTR_K(ICB, X) (Algorithm 3): AES-128 counter mode, same function for b…)
      - `KEY` ←
        - variable `key`
      - `ICB` ←
        - variable `1agBIymr{G~?:c%`ThUG`
      - `X` ←
        - `data_int_list_to_bytes`
          - … (deeper inputs live in the workspace)

**Algorithm blocks used by this function**: `aes_encrypt_block` · `data_bytes_to_int_list` · `gcm_gctr` · `gcm_ghash` · `gcm_inc32` · `gcm_j0`

### CCM-Encrypt

- Evidence class: standards or official cases
- Parameter scope: AES-128 CCM：Example 1（N=7B、A=8B、P=4B、Tlen=4）、Example 2（N=8B、A=16B、P=16B、Tlen=6）、Example 3（N=12B、A=20B、P=24B、Tlen=8）；原语过程用 Example 1 参数；解密过程用 Example 1 参数（Tlen=…（source text in Chinese）
- Basis: SP 800-38C 附录 C Example 1、Example 2、Example 3；同工作区的 CCM_B0 / CCM_AAD_PREFIX / CCM_COUNTER_BLOCK / CCM_CBC_MAC / CCM_CTR 过程按 Example 1 参数逐块核对 B0、AAD 长度前缀、计数器块、C…（source text in Chinese）
- Check: `KEY = [0x40,0x41,0x42,0x43,0x44,0x45,0x46,0x47,0x48,0x49,0x4a,0x4b,0x4c,0x4d,0x4e,0x4f]`
- Expected result: `e3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951 7162015b4dac255d d2a1f0e…`

#### Assembly steps

**Return value of `CCM_B0(nonce: int_list, msgLen: number, aadLen: number, tagLen: number)`**

- `ccm_b0` (CCM B0 block (SP 800-38C §A.2): flags ‖ nonce ‖ message length; tagLen …)
  - `NONCE` ←
    - variable `nonce`
  - `MSGLEN` ←
    - variable `msgLen`
  - `AADLEN` ←
    - variable `aadLen`
  - `TAGLEN` ←
    - variable `tagLen`

**Algorithm blocks used by this function**: `ccm_b0`

**Return value of `CCM_AAD_PREFIX(aadLen: number)`**

- `ccm_aad_len_prefix` (CCM AAD length encoding (SP 800-38C §A.2.2): two big-endian bytes below…)
  - `AADLEN` ←
    - variable `aadLen`

**Algorithm blocks used by this function**: `ccm_aad_len_prefix`

**Return value of `CCM_COUNTER_BLOCK(nonce: int_list, i: number)`**

- `ccm_counter_block` (CCM counter block A_i (§A.3): flags(=L−1) ‖ nonce ‖ i (L-byte big-endia…)
  - `NONCE` ←
    - variable `nonce`
  - `I` ←
    - variable `i`

**Algorithm blocks used by this function**: `ccm_counter_block`

**Return value of `CCM_CBC_MAC(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)`**

- `ccm_cbc_mac` (CCM CBC-MAC (§A.2): whole-string CBC-MAC over B0‖length-coded AAD‖plain…)
  - `KEY` ←
    - variable `key`
  - `NONCE` ←
    - variable `nonce`
  - `AAD` ←
    - variable `aad`
  - `MSG` ←
    - variable `msg`
  - `TAGLEN` ←
    - variable `tagLen`

**Algorithm blocks used by this function**: `ccm_cbc_mac`

**Return value of `CCM_CTR(key: bytes, nonce: int_list, msg: bytes)`**

- `ccm_ctr` (CCM counter mode (§A.3): ciphertext only, no tag; carries no tagLen)
  - `KEY` ←
    - variable `key`
  - `NONCE` ←
    - variable `nonce`
  - `MSG` ←
    - variable `msg`

**Algorithm blocks used by this function**: `ccm_ctr`

**Body of `CCM_Encrypt(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)` (in order)**

1. `variables_set`: variable=ccm_x
    - `VALUE` ←
      - `ccm_cbc_mac` (CCM CBC-MAC (§A.2): whole-string CBC-MAC over B0‖length-coded AAD‖plain…)
        - `KEY` ←
          - variable `key`
        - `NONCE` ←
          - variable `nonce`
        - `AAD` ←
          - variable `aad`
        - `MSG` ←
          - variable `msg`
        - `TAGLEN` ←
          - variable `tagLen`
2. `variables_set`: variable=ccm_a0
    - `VALUE` ←
      - `ccm_counter_block` (CCM counter block A_i (§A.3): flags(=L−1) ‖ nonce ‖ i (L-byte big-endia…)
        - `NONCE` ←
          - variable `nonce`
        - `I` ←
          - constant `0`
3. `variables_set`: variable=ccm_s0
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - variable `ccm_a0`
        - `KEY` ←
          - variable `key`
4. `variables_set`: variable=ccm_masked
    - `VALUE` ←
      - `data_bytes_xor`
        - `A` ←
          - variable `ccm_x`
        - `B` ←
          - variable `ccm_s0`
5. `variables_set`: variable=ccm_tag
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `ccm_masked`
        - `START` ←
          - constant `0`
        - `LENGTH` ←
          - variable `tagLen`
6. `variables_set`: variable=ccm_out (×2 of the same block)
    - `VALUE` ←
      - `ccm_ctr` (CCM counter mode (§A.3): ciphertext only, no tag; carries no tagLen)
        - `KEY` ←
          - variable `key`
        - `NONCE` ←
          - variable `nonce`
        - `MSG` ←
          - variable `msg`

**Return value of `CCM_Encrypt(key: bytes, nonce: int_list, aad: int_list, msg: bytes, tagLen: number)`**

- variable `ccm_out`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `ccm_cbc_mac` · `ccm_counter_block` · `ccm_ctr` · `data_bytes_concat` · `data_bytes_slice` · `data_bytes_xor` · `data_int_list_to_bytes`

**Body of `CCM_Decrypt(key: bytes, nonce: int_list, aad: int_list, ct: bytes, tagLen: number)` (in order)**

1. `variables_set`: variable=ccm_body_len
    - `VALUE` ←
      - `math_arithmetic`: OP=MINUS
        - `A` ←
          - `data_byte_length`
            - `X` ←
              - variable `ct`
        - `B` ←
          - variable `tagLen`
2. `variables_set`: variable=ccm_body
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `ct`
        - `START` ←
          - constant `0`
        - `LENGTH` ←
          - variable `ccm_body_len`
3. `variables_set`: variable=ccm_tag
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `ct`
        - `START` ←
          - variable `ccm_body_len`
        - `LENGTH` ←
          - variable `tagLen`
4. `variables_set`: variable=ccm_plain
    - `VALUE` ←
      - `ccm_ctr` (CCM counter mode (§A.3): ciphertext only, no tag; carries no tagLen)
        - `KEY` ←
          - variable `key`
        - `NONCE` ←
          - variable `nonce`
        - `MSG` ←
          - variable `ccm_body`
5. `variables_set`: variable=ccm_x
    - `VALUE` ←
      - `ccm_cbc_mac` (CCM CBC-MAC (§A.2): whole-string CBC-MAC over B0‖length-coded AAD‖plain…)
        - `KEY` ←
          - variable `key`
        - `NONCE` ←
          - variable `nonce`
        - `AAD` ←
          - variable `aad`
        - `MSG` ←
          - variable `ccm_plain`
        - `TAGLEN` ←
          - variable `tagLen`
6. `variables_set`: variable=ccm_a0
    - `VALUE` ←
      - `ccm_counter_block` (CCM counter block A_i (§A.3): flags(=L−1) ‖ nonce ‖ i (L-byte big-endia…)
        - `NONCE` ←
          - variable `nonce`
        - `I` ←
          - constant `0`
7. `variables_set`: variable=ccm_s0
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - variable `ccm_a0`
        - `KEY` ←
          - variable `key`
8. `variables_set`: variable=ccm_masked
    - `VALUE` ←
      - `data_bytes_xor`
        - `A` ←
          - variable `ccm_x`
        - `B` ←
          - variable `ccm_s0`
9. `variables_set`: variable=ccm_t2
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `ccm_masked`
        - `START` ←
          - constant `0`
        - `LENGTH` ←
          - variable `tagLen`
10. `controls_if`
    - `IF0` ←
      - `logic_negate`
        - `BOOL` ←
          - `data_bytes_equal`
            - `A` ←
              - variable `ccm_t2`
            - `B` ←
              - variable `ccm_tag`
    - `DO0` ←
      - `ctrl_abort`: MESSAGE=CCM tag mismatch

**Return value of `CCM_Decrypt(key: bytes, nonce: int_list, aad: int_list, ct: bytes, tagLen: number)`**

- variable `ccm_plain`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `ccm_cbc_mac` · `ccm_counter_block` · `ccm_ctr` · `controls_if` · `ctrl_abort` · `data_byte_length` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_xor` · `data_int_list_to_bytes` · `logic_negate` · `math_arithmetic`

**Body of `CCM_Format(nonce: int_list, aad: int_list, aadLen: number, msg: int_list, tagLen: number)` (in order)**

1. `variables_set`: variable=ccm_b0_bytes_var
    - `VALUE` ←
      - `data_int_list_to_bytes`
        - `INT_LIST` ←
          - `ccm_b0` (CCM B0 block (SP 800-38C §A.2): flags ‖ nonce ‖ message length; tagLen …)
            - `NONCE` ←
              - variable `nonce`
            - `MSGLEN` ←
              - `data_byte_length`
                - … (deeper inputs live in the workspace)
            - `AADLEN` ←
              - variable `aadLen`
            - `TAGLEN` ←
              - variable `tagLen`
2. `variables_set`: variable=ccm_body (×3 of the same block)
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `ccm_aad_len_prefix` (CCM AAD length encoding (SP 800-38C §A.2.2): two big-endian bytes below…)
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - variable `aad`

**Return value of `CCM_Format(nonce: int_list, aad: int_list, aadLen: number, msg: int_list, tagLen: number)`**

- variable `ccm_body`

**Algorithm blocks used by this function**: `ccm_aad_len_prefix` · `ccm_b0` · `data_byte_length` · `data_int_list_to_bytes` · `pad_zero` · `pq_byte_concat`

### CMAC-AES

- Evidence class: standards or official cases
- Parameter scope: AES-128（16 字节密钥，128-bit 标签；子密钥 K1‖K2）（source text in Chinese）
- Basis: RFC 4493 §4 Example vectors（AES-128 CMAC：0/16/40/64 字节消息；同节子密钥 L→K1→K2 的 K1‖K2 与 NIST SP 800-38B §6.1 对应）；与 NIST SP 800-38B §6.2 的 CMAC 语义对应（source text in Chinese）
- Check: `key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')`
- Expected result: `bb1d6929e95937287fa37d129b756746 070a16b46b4d4144f79bdd9dd04a287c dfa66747de9ae63030ca326…`

#### Assembly steps

**Body of `CMAC_AES(key: bytes, msg: bytes)` (in order)**

1. `variables_set`: variable=bNHZ{ueu4Tl5*:b6vMGD
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `msg`
        - `SIZE` ←
          - constant `16`
2. `controls_if`
    - `IF0` ←
      - `logic_compare`: OP=EQ
        - `A` ←
          - variable `bNHZ{ueu4Tl5*:b6vMGD`
        - `B` ←
          - constant `0`
    - `DO0` ←
      - `variables_set`: variable=bNHZ{ueu4Tl5*:b6vMGD
        - `VALUE` ←
          - constant `1`
3. `variables_set`: variable=6g.jTpzOZ]gMBuY0SilU
    - `VALUE` ←
      - `cmac_subkeys` (CMAC subkeys K1‖K2 (§6.1, AES-128): 32-byte output)
        - `KEY` ←
          - variable `key`
4. `variables_set`: variable=tD%,4mi|o#yy?dYlWLsc
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `6g.jTpzOZ]gMBuY0SilU`
        - `START` ←
          - constant `0`
        - `LENGTH` ←
          - constant `16`
5. `variables_set`: variable=@|[*,JBWFUJ;P6Cns{^y
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `6g.jTpzOZ]gMBuY0SilU`
        - `START` ←
          - constant `16`
        - `LENGTH` ←
          - constant `16`
6. `variables_set`: variable=u$NFk$cC55~fQy^.4mZ%
    - `VALUE` ←
      - `cmac_last_mask` (CMAC last-block mask (§6.2 steps 2–4): full block ⊕ K1; empty/incomplet…)
        - `LAST` ←
          - `data_bytes_slice`
            - `X` ←
              - variable `msg`
            - `START` ←
              - `math_arithmetic`: OP=MULTIPLY
                - … (deeper inputs live in the workspace)
            - `LENGTH` ←
              - constant `16`
        - `K1` ←
          - variable `tD%,4mi|o#yy?dYlWLsc`
        - `K2` ←
          - variable `@|[*,JBWFUJ;P6Cns{^y`
7. `variables_set`: variable=|QFlG*yCa%obEu+p3s4$
    - `VALUE` ←
      - constant `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`
8. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - `math_arithmetic`: OP=MINUS
        - `A` ←
          - variable `bNHZ{ueu4Tl5*:b6vMGD`
        - `B` ←
          - constant `1`
    - `DO` ←
      - `variables_set`: variable=|QFlG*yCa%obEu+p3s4$
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - … (deeper inputs live in the workspace)
            - `KEY` ←
              - variable `key`

**Return value of `CMAC_AES(key: bytes, msg: bytes)`**

- `aes_encrypt_block`
  - `STATE` ←
    - `data_bytes_xor`
      - `A` ←
        - variable `|QFlG*yCa%obEu+p3s4$`
      - `B` ←
        - variable `u$NFk$cC55~fQy^.4mZ%`
  - `KEY` ←
    - variable `key`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `cmac_last_mask` · `cmac_subkeys` · `controls_if` · `ctrl_iterate` · `data_block_count` · `data_bytes_slice` · `data_bytes_xor` · `logic_compare` · `math_arithmetic`

**Return value of `CMAC_SUBKEYS(subkey: bytes)`**

- `cmac_subkeys` (CMAC subkeys K1‖K2 (§6.1, AES-128): 32-byte output)
  - `KEY` ←
    - variable `subkey`

**Algorithm blocks used by this function**: `cmac_subkeys`

### XTS-Encrypt

- Evidence class: cross-checked with an independent implementation
- Parameter scope: AES-128 XTS（32B key 拆两半、16B tweak、支持密文窃取）（source text in Chinese）
- Basis: IEEE 1619-2007 经典向量（key=00..1f、tweak=00000000000000000102030405060708、64 字节数据单元）；16 字节整块与 17/31/47 字节密文窃取路径的输出由 `cryptography` 的 XTS 模式独立复算一致（`tests/unit/demo-…（source text in Chinese）
- Check: `print(''.join(f'{x:02x}' for x in XTS_Encrypt(list(range(32)), [0]*8+[1,2,3,4,5,6,7,8], l…`
- Expected result: `76cbc38d4c92206b50338462cbc8795a74f66940f3300ce2aeb061b81dd5cc7233ecdaf43dc3db2f2a8d7a6e0…`

#### Assembly steps

**Body of `XTS_Encrypt(key: bytes, tweak: int_list, data: bytes)` (in order)**

1. `variables_set`: variable=L
    - `VALUE` ←
      - `data_byte_length`
        - `X` ←
          - variable `data`
2. `controls_if` (×3 of the same block)
    - `IF0` ←
      - `logic_compare`: OP=LT
        - `A` ←
          - variable `L`
        - `B` ←
          - constant `16`
    - `DO0` ←
      - `ctrl_abort`: MESSAGE=XTS data unit must be 16 bytes to 16 MiB
5. `variables_set`: variable=k1
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `key`
        - `START` ←
          - constant `0`
        - `LENGTH` ←
          - constant `16`
6. `variables_set`: variable=k2
    - `VALUE` ←
      - `data_bytes_slice`
        - `X` ←
          - variable `key`
        - `START` ←
          - constant `16`
        - `LENGTH` ←
          - constant `16`
7. `controls_if` (×2 of the same block)
    - `IF0` ←
      - `data_bytes_equal`
        - `A` ←
          - variable `k1`
        - `B` ←
          - variable `k2`
    - `DO0` ←
      - `ctrl_abort`: MESSAGE=XTS keys K1 and K2 must be distinct
9. `variables_set`: variable=T
    - `VALUE` ←
      - `aes_encrypt_block`
        - `STATE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - variable `tweak`
        - `KEY` ←
          - variable `k2`
10. `variables_set`: variable=n
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - variable `data`
        - `SIZE` ←
          - constant `16`
11. `variables_set`: variable=tail
    - `VALUE` ←
      - `math_modulo`
        - `DIVIDEND` ←
          - variable `L`
        - `DIVISOR` ←
          - constant `16`
12. `variables_set`: variable=normal
    - `VALUE` ←
      - variable `n`
13. `controls_if`
    - `IF0` ←
      - `logic_compare`: OP=NEQ
        - `A` ←
          - variable `tail`
        - `B` ←
          - constant `0`
    - `DO0` ←
      - `variables_set`: variable=normal
        - `VALUE` ←
          - `math_arithmetic`: OP=MINUS
            - `A` ←
              - variable `n`
            - `B` ←
              - constant `2`
14. `variables_set`: variable=out
    - `VALUE` ←
      - constant `[]`
15. `ctrl_iterate`: variable=i
    - `TIMES` ←
      - variable `normal`
    - `DO` ←
      - `variables_set`: variable=blk
        - `VALUE` ←
          - `data_bytes_slice`
            - `X` ←
              - variable `data`
            - `START` ←
              - `math_arithmetic`: OP=MULTIPLY
                - … (deeper inputs live in the workspace)
            - `LENGTH` ←
              - constant `16`
      - `variables_set`: variable=pp
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - variable `blk`
            - `B` ←
              - variable `T`
      - `variables_set`: variable=cc
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - variable `pp`
            - `KEY` ←
              - variable `k1`
      - `variables_set`: variable=out
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - variable `out`
            - `B` ←
              - `data_bytes_xor`
                - … (deeper inputs live in the workspace)
      - `variables_set`: variable=T
        - `VALUE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `xts_tweak_mul` (XTS tweak ×α (SP 800-38E / IEEE 1619): little-endian one-bit shift, XOR…)
                - … (deeper inputs live in the workspace)
16. `controls_if`
    - `IF0` ←
      - `logic_compare`: OP=NEQ
        - `A` ←
          - variable `tail`
        - `B` ←
          - constant `0`
    - `DO0` ←
      - `variables_set`: variable=pp
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - `data_bytes_slice`
                - … (deeper inputs live in the workspace)
            - `B` ←
              - variable `T`
      - `variables_set`: variable=cc
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - variable `pp`
            - `KEY` ←
              - variable `k1`
      - `variables_set`: variable=stolen
        - `VALUE` ←
          - `data_bytes_xor`
            - `A` ←
              - variable `cc`
            - `B` ←
              - variable `T`
      - `variables_set`: variable=T
        - `VALUE` ←
          - `data_int_list_to_bytes`
            - `INT_LIST` ←
              - `xts_tweak_mul` (XTS tweak ×α (SP 800-38E / IEEE 1619): little-endian one-bit shift, XOR…)
                - … (deeper inputs live in the workspace)
      - `variables_set`: variable=pp2
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - `data_bytes_slice`
                - … (deeper inputs live in the workspace)
            - `B` ←
              - `data_bytes_slice`
                - … (deeper inputs live in the workspace)
      - `variables_set`: variable=cc2
        - `VALUE` ←
          - `aes_encrypt_block`
            - `STATE` ←
              - `data_bytes_xor`
                - … (deeper inputs live in the workspace)
            - `KEY` ←
              - variable `k1`
      - `variables_set`: variable=out
        - `VALUE` ←
          - `data_bytes_concat`
            - `A` ←
              - `data_bytes_concat`
                - … (deeper inputs live in the workspace)
            - `B` ←
              - `data_bytes_slice`
                - … (deeper inputs live in the workspace)

**Return value of `XTS_Encrypt(key: bytes, tweak: int_list, data: bytes)`**

- variable `out`

**Algorithm blocks used by this function**: `aes_encrypt_block` · `controls_if` · `ctrl_abort` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_to_int_list` · `data_bytes_xor` · `data_int_list_to_bytes` · `logic_compare` · `math_arithmetic` · `math_modulo` · `xts_tweak_mul`

**Return value of `XTS_TWEAK_MUL()`**

- `xts_tweak_mul` (XTS tweak ×α (SP 800-38E / IEEE 1619): little-endian one-bit shift, XOR…)
  - `TWEAK` ←
    - constant `[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x0…`

**Algorithm blocks used by this function**: `xts_tweak_mul`

### ASCON

- Evidence class: standards or official cases
- Parameter scope: Ascon-AEAD128（固定样例）；Hash256/XOF128/CXOF128（ACVP 字节对齐用例，outLen ≤ 4096 字节子集）（source text in Chinese）
- Basis: NIST SP 800-232 Ascon AEAD128 文档示例（固定样例）；Hash256/XOF128/CXOF128 另对齐 NIST ACVP 官方用例（ACVP-Ascon-*-SP800-232，字节对齐子集，含 tgId/tcId）（source text in Chinese）
- Check: `print(''.join(f'{x:02x}' for x in Ascon_Encrypt()))`
- Expected result: `96107d8a29a7529a7941bdc7df1fe3c6c7ea70d7986e7b59cd0d357239f5d25bf5 4f9c278211bec9316bf68f…`

#### Assembly steps

**Return value of `Ascon_Encrypt()`**

- `ascon_encrypt`
  - `KEY` ←
    - constant `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
  - `NONCE` ←
    - constant `[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1a,0x1…`
  - `AD` ←
    - constant `[0x30]`
  - `MSG` ←
    - constant `[0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2a,0x2…`

**Algorithm blocks used by this function**: `ascon_encrypt`

### ASCON-Extended

- Evidence class: project fixed regression (not an official vector)
- Basis: 扩展固定样例与错误标签/参数拒绝；非完整 KAT（source text in Chinese）
- Check: `print(''.join(f'{x:02x}' for x in Ascon_Hash256_Empty()))`
- Expected result: `0b3be5850f2f6b98caf29f8fdea89b64a1fa70aa249b8f839bd53baa304d92b2 473d5e6164f58b39dfd84aac…`

#### Assembly steps

**Return value of `Ascon_Hash256_Empty()`**

- `ascon_hash256`
  - `MSG` ←
    - constant `[]`

**Algorithm blocks used by this function**: `ascon_hash256`

**Return value of `Ascon_XOF128_Empty()`**

- `ascon_xof128`
  - `MSG` ←
    - constant `[]`
  - `LEN` ←
    - constant `32`

**Algorithm blocks used by this function**: `ascon_xof128`

**Return value of `Ascon_CXOF128_ABC()`**

- `ascon_cxof128`
  - `MSG` ←
    - constant `[]`
  - `CUSTOM` ←
    - constant `[0x61,0x62,0x63]`
  - `LEN` ←
    - constant `32`

**Algorithm blocks used by this function**: `ascon_cxof128`

**Return value of `Ascon_Decrypt_Empty()`**

- `ascon_decrypt`
  - `KEY` ←
    - constant `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
  - `NONCE` ←
    - constant `[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1a,0x1…`
  - `AD` ←
    - constant `[]`
  - `CT` ←
    - constant `[0x4f,0x9c,0x27,0x82,0x11,0xbe,0xc9,0x31,0x6b,0xf6,0x8f,0x4…`

**Algorithm blocks used by this function**: `ascon_decrypt`

### AES-Whole

- Evidence class: standards or official cases
- Parameter scope: AES-128（128 位密钥、10 轮）（source text in Chinese）
- Basis: FIPS 197 附录 A.1（密钥扩展 w[0..43] 全 44 字）与附录 B（明文 3243f6a8…0734 的单分组密文）；解密为同一示例的反向核对（source text in Chinese）
- Check: `key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')`
- Expected result: `2b7e151628aed2a6abf7158809cf4f3ca0fafe1788542cb123a339392a6c7605f2c295f27a96b9435935807a7…`

#### Assembly steps

**Return value of `AES_WholeKey(k: bytes)`**

- `aes_key_expand`
  - `KEY` ←
    - variable `k`

**Algorithm blocks used by this function**: `aes_key_expand`

**Return value of `AES_Whole(s: bytes, k: bytes)`**

- `aes_encrypt_block`
  - `STATE` ←
    - variable `s`
  - `KEY` ←
    - variable `k`

**Algorithm blocks used by this function**: `aes_encrypt_block`

**Return value of `AES_WholeDec(c: bytes, k: bytes)`**

- `aes_decrypt_block`
  - `STATE` ←
    - variable `c`
  - `KEY` ←
    - variable `k`

**Algorithm blocks used by this function**: `aes_decrypt_block`

### SM4-Whole

- Evidence class: standards or official cases
- Parameter scope: SM4-128（128 位密钥、32 轮）（source text in Chinese）
- Basis: GB/T 32907-2016 附录 A.1 示例（密钥扩展 rk[0]=f12186f9 … rk[31]=9124a012，密文 681edf34…36e4246）与 A.1 迭代链第 2 步；全零输入另有项目固定回归（OpenSSL/gmssl 交叉核对）（source text in Chinese）
- Check: `key = bytes.fromhex('0123456789abcdeffedcba9876543210')`
- Expected result: `f12186f941662b615a6ab19a7ba92077367360f4776a0c61b6bb89b324763151a520307cb7584dbdc30753ed7…`

#### Assembly steps

**Return value of `SM4_WholeKey(k: bytes)`**

- `sm4_key_expand`
  - `KEY` ←
    - variable `k`

**Algorithm blocks used by this function**: `sm4_key_expand`

**Return value of `SM4_WholeEnc(s: bytes, k: bytes)`**

- `sm4_encrypt_block`
  - `STATE` ←
    - variable `s`
  - `KEY` ←
    - variable `k`

**Algorithm blocks used by this function**: `sm4_encrypt_block`

### Ascon-Permute

- Evidence class: project fixed regression (not an official vector)
- Parameter scope: Ascon-p（320 位状态，12/8 轮）（source text in Chinese）
- Basis: 项目固定回归：全零状态 p^12/p^8、p^12 的自复合与 0x00..0x27 状态的 p^12，由按 SP 800-232 轮函数独立复算的参考实现逐字节核对；标准未公布该置换的输出向量，因此不登记为官方向量（source text in Chinese）
- Check: `z = [0]*40`
- Expected result: `08b1ebcfe57aea78f760b51385fb9b9b501ad1033ef837698c17c1f2363fe53fc912ef4d8e645d04 30a81a72…`

#### Assembly steps

**Return value of `AsconPermute(s: bytes, rounds: int)`**

- `ascon_permute`
  - `STATE` ←
    - variable `s`
  - `ROUNDS` ←
    - variable `rounds`

**Algorithm blocks used by this function**: `ascon_permute`

