# 哈希、XOF 与消息认证

填充、压缩、海绵与 HMAC：这一族最接近“从原语拼出完整接口”，也是理解块链的最佳起点。

## 本页覆盖的工作区

| 工作区 | 文件 |
|---|---|
| `SHA256-Atomic-Hash` | `demos/SHA256-Atomic-Hash.json` |
| `SHA224-Hash` | `demos/procedures/SHA224-Hash.json` |
| `SHA256-Hash` | `demos/procedures/SHA256-Hash.json` |
| `SHA384-Hash` | `demos/procedures/SHA384-Hash.json` |
| `SHA512-Hash` | `demos/procedures/SHA512-Hash.json` |
| `SHA3-Hash` | `demos/procedures/SHA3-Hash.json` |
| `SM3-Hash` | `demos/procedures/SM3-Hash.json` |
| `HMAC-SHA256` | `demos/procedures/HMAC-SHA256.json` |
| `Blake2b` | `demos/procedures/Blake2b.json` |

### SHA256-Atomic-Hash

- 证据类别：标准/官方用例
- 参数范围：SHA-256 单块（<512-bit 消息）
- 依据：NIST SHA-2 示例页（FIPS 180-4 A.2 引用）（SHA-256(abc)，pad→compress 链）
- 核对入口：`print(''.join(f'{w:08x}' for w in sha256_compress([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54…`
- 期望结果：`ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`

#### 拼装步骤

**顶层块（按工作区顺序）**

1. `hash_sha256_pad`（字节序列填充；字节值限 `0..255`，兼容严格 UTF-8 文本）
    - `INPUT` ←
      - 常量 `[0x61,0x62,0x63]`
2. `hash_sha256_compress`（输入 8 个 32-bit 链状态字和恰好 64-byte 消息块；内部扩展调度并执行 64 轮（FIPS 180-4 §6.2.2 步骤 1…）
    - `V` ←
      - 常量 `[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9…`
    - `W` ←
      - `hash_sha256_pad`（字节序列填充；字节值限 `0..255`，兼容严格 UTF-8 文本）
        - `INPUT` ←
          - 常量 `[0x61,0x62,0x63]`

### SHA224-Hash

- 证据类别：标准/官方用例
- 参数范围：SHA-224（全部字节导向用例）
- 依据：FIPS 180-4 定义的 SHA-224；测试来源为 NIST CAVP shabytetestvectors 的 SHA224ShortMsg + SHA224LongMsg 全量字节导向用例（CAVS 11.0）
- 核对入口：`import hashlib`
- 期望结果：`SHA224-OK`

#### 拼装步骤

**函数 `SHA224H(m: bytes)` 的返回值**

- `hash_sha224_hash`（SHA-224 一键哈希（FIPS 180-4：sha256 核 + SHA-224 IV，28 字节输出））
  - `MSG` ←
    - 变量 `m`

**该函数用到的算法块**：`hash_sha224_hash`

### SHA256-Hash

- 证据类别：标准/官方用例
- 参数范围：SHA-256（逐块 pad → schedule → compress；FIPS 180-4 A.1 单块 "abc" 与 A.2 448-bit 两块）
- 依据：FIPS 180-4 附录 A.2 指向的 NIST SHA-2 示例页（SHA-256(abc)）；另有 NIST CAVP SHA256ShortMsg 中单块（Len ≤ 440 bit）子集
- 核对入口：`print(bytes(SHA256_Hash(b'abc')).hex())`
- 期望结果：`ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad 248d6a61d20638b8e5c02693…`

#### 拼装步骤

**函数 `SHA256_Hash(message: message)` 的过程体（按顺序）**

1. `variables_set`：变量=lWii-`F3YH0^38CRI?33
    - `VALUE` ←
      - `hash_sha256_pad`（字节序列填充；字节值限 `0..255`，兼容严格 UTF-8 文本）
        - `INPUT` ←
          - 变量 `message`
2. `variables_set`：变量=}fj^3.D[X]a}w%Bw]s!]
    - `VALUE` ←
      - `data_block_count`
        - `X` ←
          - 变量 `lWii-`F3YH0^38CRI?33`
        - `SIZE` ←
          - 常量 `64`
3. `variables_set`：变量=L_|vAs6_P@6w[HCi|hjN
    - `VALUE` ←
      - `data_int_list_to_words32`
        - `INT_LIST` ←
          - 常量 `[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9…`
4. `ctrl_iterate`：变量=i
    - `TIMES` ←
      - 变量 `}fj^3.D[X]a}w%Bw]s!]`
    - `DO` ←
      - `variables_set`：变量=j)i5Yl8k^4rb$57zxowv
        - `VALUE` ←
          - `hash_sha256_schedule`
            - `BLOCK` ←
              - `data_bytes_slice`
                - …（更深层的输入见工作区）
      - `variables_set`：变量=L_|vAs6_P@6w[HCi|hjN
        - `VALUE` ←
          - `hash_sha256_compress_w`（FIPS 180-4 §6.2.2 步骤 2–4：给定已展开的 64 字调度，做初始化、64 轮与加回）
            - `V` ←
              - 变量 `L_|vAs6_P@6w[HCi|hjN`
            - `W` ←
              - 变量 `j)i5Yl8k^4rb$57zxowv`

**函数 `SHA256_Hash(message: message)` 的返回值**

- `hash_state_to_bytes`（状态字按大端串成摘要字节；字宽 32/64 bit 可选，字数由输入列表决定（SHA-1 为 5 字、SHA-224/256 为 8 字、SH…）：WORDBITS=32
  - `STATE` ←
    - 变量 `L_|vAs6_P@6w[HCi|hjN`

**该函数用到的算法块**：`ctrl_iterate` · `data_block_count` · `data_bytes_slice` · `data_int_list_to_words32` · `hash_sha256_compress_w` · `hash_sha256_pad` · `hash_sha256_schedule` · `math_arithmetic`

### SHA384-Hash

- 证据类别：标准/官方用例
- 参数范围：SHA-384（全部字节导向用例）
- 依据：FIPS 180-4 定义的 SHA-384；测试来源为 NIST CAVP shabytetestvectors 的 SHA384ShortMsg 全量字节导向用例（CAVS 11.0）
- 核对入口：`print(''.join('%02x' % b for b in SHA384_Hash(b'abc')))`
- 期望结果：`cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca13…`

#### 拼装步骤

**函数 `SHA384_Hash(msg: message)` 的返回值**

- `hash_sha512_hash`（独立 SHA-224/256/384/512 封装（SIZE 四档下拉）：内嵌 §5.3.4–§5.3.6 的 IV 与 §6.5–§6.7 …）：SIZE=384
  - `MSG` ←
    - 变量 `msg`

**该函数用到的算法块**：`hash_sha512_hash`

### SHA512-Hash

- 证据类别：标准/官方用例
- 参数范围：SHA-512（全部字节导向用例）
- 依据：FIPS 180-4 定义的 SHA-512；测试来源为 NIST CAVP shabytetestvectors 的 SHA512ShortMsg + SHA512LongMsg 全量字节导向用例（CAVS 11.0）
- 核对入口：`print(''.join('%02x' % b for b in SHA512_Hash(b'abc')))`
- 期望结果：`ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a…`

#### 拼装步骤

**函数 `SHA512_Hash(msg: message)` 的返回值**

- `hash_sha512_hash`（独立 SHA-224/256/384/512 封装（SIZE 四档下拉）：内嵌 §5.3.4–§5.3.6 的 IV 与 §6.5–§6.7 …）：SIZE=512
  - `MSG` ←
    - 变量 `msg`

**该函数用到的算法块**：`hash_sha512_hash`

### SHA3-Hash

- 证据类别：与独立实现交叉核对
- 参数范围：SHA3-256（1600-bit 状态、rate 1088）
- 依据：FIPS 202 定义的 SHA3-256（rate=1088、capacity=512）在 "abc" 上的期望值经 Python hashlib 独立复算一致；135 字节用例是项目固定回归。FIPS 202 正文不含附录向量，官方参数化数据须走 CAVP/ACVTS
- 核对入口：`print(''.join('%02x' % b for b in SHA3_Hash(b'abc')))`
- 期望结果：`3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532 fded8fd9d6551c601eeb3b7c…`

#### 拼装步骤

**函数 `SHA3_Hash(msg: message)` 的返回值**

- `sponge_squeeze`（海绵挤压）：RATE=1088
  - `STATE` ←
    - `sponge_absorb`（海绵吸收；输入长度须为 rate 字节整数倍，不对短尾块补零）：RATE=1088
      - `STATE` ←
        - `keccak_state_init`（为 Keccak-f 生成包含 25 个零 lane 的状态）
      - `BLOCK` ←
        - `sponge_pad`（pad10*1填充；字节值限 `0..255`，文本按严格 UTF-8 编码）：RATE=1088，SUFFIX=0x06
          - …（更深层的输入见工作区）
  - `OUTLEN` ←
    - 常量 `32`

**该函数用到的算法块**：`keccak_state_init` · `sponge_absorb` · `sponge_pad` · `sponge_squeeze`

### SM3-Hash

- 证据类别：标准/官方用例
- 参数范围：SM3-256
- 依据：GB/T 32905-2016 A.1 SM3("abc")
- 核对入口：`print(''.join(f'{x:08x}' for x in SM3_Hash('abc')))`
- 期望结果：`66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0`

#### 拼装步骤

**函数 `SM3_Hash(msg: message)` 的返回值**

- `hash_sm3_compress`（64 轮压缩函数；输入为状态 V 和填充后的块 W）
  - `V` ←
    - 常量 `[0x7380166f,0x4914b2b9,0x172442d7,0xda8a0600,0xa96f30bc,0x1…`
  - `W` ←
    - `hash_sm3_pad`（512-bit 分组填充，长度字段为 64-bit 大端；字节值限 `0..255`，兼容严格 UTF-8 文本）
      - `INPUT` ←
        - 变量 `msg`

**该函数用到的算法块**：`hash_sm3_compress` · `hash_sm3_pad`

### HMAC-SHA256

- 证据类别：标准/官方用例
- 参数范围：HMAC-SHA-256（CAVP [L=32] 全量；Tlen 覆盖用例给定值）
- 依据：HMAC 规范见 FIPS 198-1；测试来源为 NIST CAVP hmactestvectors 的 [L=32] 段（HMAC-SHA-256）全部 225 例（CAVS 11.0，按 Tlen 截断比较）
- 核对入口：`key = bytes([0x0b]*20)`
- 期望结果：`b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`

#### 拼装步骤

**函数 `HMAC_SHA256(key: bytes, msg: bytes)` 的返回值**

- `hash_hmac`（HMAC；SHA-256 对应 FIPS 198-1 的批准底层哈希范围，SM3-HMAC 是项目扩展，不是 NIST 批准选项）
  - `KEY` ←
    - 变量 `key`
  - `MSG` ←
    - 变量 `msg`

**该函数用到的算法块**：`hash_hmac`

### Blake2b

- 证据类别：与独立实现交叉核对
- 参数范围：BLAKE2b（输出 1–64 字节，unkeyed 与 keyed）
- 依据：与独立实现交叉复算：期望值取自 RFC 7693 附录 A 与官方 blake2b-kat.txt/blake2-kat.json，并由 CPython hashlib.blake2b 逐条复算确认（RFC 7693 未作为跟踪标准目录收录，故不登记为 official-vector）
- 核对入口：`msg = bytes.fromhex('616263')`
- 期望结果：`ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4…`

#### 拼装步骤

**函数 `Blake2b(msg: bytes, outlen: int, key: bytes)` 的返回值**

- `blake2b`（RFC 7693 BLAKE2b：未加密钥/加密钥两种模式，输出 1–64 字节；已核对 RFC 7693 附录 A 的 `abc`、官方 `…）
  - `MSG` ←
    - 变量 `msg`
  - `OUTLEN` ←
    - 变量 `outlen`
  - `KEY` ←
    - 变量 `key`

**该函数用到的算法块**：`blake2b`

