# 后量子密码（格基与共享构件）

ML-KEM 的封装链完全由原语拼出；ML-DSA 的签名接口是单块，底层原语另有示例；Falcon 采样给出 Algorithm 15 的单块示例，结果可与规格 Table 3.2 的 16 组向量逐条比对；Falcon-1024 验签用一个参考实现签出的签名演示 Algorithm 16 的接受与篡改拒绝。

## 本页覆盖的工作区

| 工作区 | 文件 |
|---|---|
| `ML-KEM-Atomic` | `demos/ML-KEM-Atomic.json` |
| `ML-KEM-Encaps` | `demos/procedures/ML-KEM-Encaps.json` |
| `ML-DSA-NTT` | `demos/procedures/ML-DSA-NTT.json` |
| `ML-DSA-Primitives` | `demos/procedures/ML-DSA-Primitives.json` |
| `ML-DSA-Sign` | `demos/procedures/ML-DSA-Sign.json` |
| `Falcon-SamplerZ` | `demos/procedures/Falcon-SamplerZ.json` |
| `Falcon-1024-Verify` | `demos/procedures/Falcon-1024-Verify.json` |
| `Falcon-FullChain` | `demos/procedures/Falcon-FullChain.json` |

### ML-KEM-Atomic

- 证据类别：代数或结构性质
- 依据：CBD 采样与 NTT 冲激响应性质；pq_mat_vec_mul 为非标准标量教学辅助
- 核对入口：`print(','.join(str(x) for x in sample_poly_cbd_eta2(list(range(128)), q=3329)[:4]))`
- 期望结果：`0,0,1,0 NTT_IMPULSE_OK 2566,870,1565,1884 5,11`

#### 拼装步骤

**顶层块（按工作区顺序）**

1. `data_value`：NUM=[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x0…
2. `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
    - `SEED` ←
      - 常量 `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
3. `pq_ntt`（固定 256 系数：q=3329 为 ML-KEM，q=8380417 为 ML-DSA，q=12289 为 256 点循环 NTT 教学分支）：MODULUS=3329，DEGREE=256
    - `INPUT` ←
      - 常量 `[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,…`
4. `pq_sample_ntt`（q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对…）：MODULUS=3329
    - `SEED` ←
      - 常量 `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
5. `variables_set`：变量=scalarMatVecResult
    - `VALUE` ←
      - `pq_mat_vec_mul`（标量模矩阵×向量教学辅助；不是多项式环矩阵运算）：MODULUS=3329
        - `MATRIX` ←
          - 常量 `[0x01,0x02,0x03,0x04]`
        - `VEC` ←
          - 常量 `[0x01,0x02]`

### ML-KEM-Encaps

- 证据类别：项目固定回归（非官方向量）
- 参数范围：ML-KEM-512（encapsulation；输出 c‖K）
- 依据：本工作区登记的输入/期望值是项目固定回归，不取自 ACVP；同一实现在 tests/unit/mlkem-acvp-official-vectors.test.ts 中用 NIST ACVP ML-KEM-encapDecap-FIPS203 internalProjection testGroup tgId=1（M…
- 核对入口：`print(bytes(ML_KEM_Encaps(bytes.fromhex('3b7899078bb3ca44bb31d6a8f8532706ac7bb4c122ef129d…`
- 期望结果：`b757c7d5a7ccb660b81cfd9684941d52c162c2b6a2370bae19fdd391d3879c224cfe70c44aaa3adc9141a4d7a…`

#### 拼装步骤

**函数 `ML_KEM_Encaps(ek: bytes, m: bytes)` 的过程体（按顺序）**

1. `variables_set`：变量=H
    - `VALUE` ←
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
2. `variables_set`：变量=G
    - `VALUE` ←
      - `sponge_squeeze`（海绵挤压）：RATE=576
        - `STATE` ←
          - `sponge_absorb`（海绵吸收；输入长度须为 rate 字节整数倍，不对短尾块补零）：RATE=576
            - `STATE` ←
              - `keccak_state_init`（为 Keccak-f 生成包含 25 个零 lane 的状态）
            - `BLOCK` ←
              - `sponge_pad`（pad10*1填充；字节值限 `0..255`，文本按严格 UTF-8 编码）：RATE=576，SUFFIX=0x06
                - …（更深层的输入见工作区）
        - `OUTLEN` ←
          - 常量 `64`
3. `variables_set`：变量=Kp
    - `VALUE` ←
      - `pq_bytes_slice`（取 `[start, end)` 区间）
        - `INPUT` ←
          - `sponge_squeeze`（海绵挤压）：RATE=576
            - `STATE` ←
              - `sponge_absorb`（海绵吸收；输入长度须为 rate 字节整数倍，不对短尾块补零）：RATE=576
                - …（更深层的输入见工作区）
            - `OUTLEN` ←
              - 常量 `64`
        - `START` ←
          - 常量 `0`
        - `END` ←
          - 常量 `32`
4. `variables_set`：变量=r
    - `VALUE` ←
      - `pq_bytes_slice`（取 `[start, end)` 区间）
        - `INPUT` ←
          - `sponge_squeeze`（海绵挤压）：RATE=576
            - `STATE` ←
              - `sponge_absorb`（海绵吸收；输入长度须为 rate 字节整数倍，不对短尾块补零）：RATE=576
                - …（更深层的输入见工作区）
            - `OUTLEN` ←
              - 常量 `64`
        - `START` ←
          - 常量 `32`
        - `END` ←
          - 常量 `64`
5. `variables_set`：变量=rho
    - `VALUE` ←
      - `pq_bytes_slice`（取 `[start, end)` 区间）
        - `INPUT` ←
          - 变量 `ek`
        - `START` ←
          - 常量 `768`
        - `END` ←
          - 常量 `800`
6. `variables_set`：变量=t0
    - `VALUE` ←
      - `pq_byte_decode`（Alg 6）：BITS=12
        - `INPUT` ←
          - `pq_bytes_slice`（取 `[start, end)` 区间）
            - `INPUT` ←
              - 变量 `ek`
            - `START` ←
              - 常量 `0`
            - `END` ←
              - 常量 `384`
7. `variables_set`：变量=t1
    - `VALUE` ←
      - `pq_byte_decode`（Alg 6）：BITS=12
        - `INPUT` ←
          - `pq_bytes_slice`（取 `[start, end)` 区间）
            - `INPUT` ←
              - 变量 `ek`
            - `START` ←
              - 常量 `384`
            - `END` ←
              - 常量 `768`
8. `variables_set`：变量=A00
    - `VALUE` ←
      - `pq_sample_ntt`（q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对…）：MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
            - `SEED` ←
              - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `0`
9. `variables_set`：变量=A01
    - `VALUE` ←
      - `pq_sample_ntt`（q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对…）：MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
            - `SEED` ←
              - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `0`
10. `variables_set`：变量=A10
    - `VALUE` ←
      - `pq_sample_ntt`（q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对…）：MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
            - `SEED` ←
              - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `1`
11. `variables_set`：变量=A11
    - `VALUE` ←
      - `pq_sample_ntt`（q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对…）：MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
            - `SEED` ←
              - `pq_seed_with_nonce`（把单字节 nonce 拼到 seed 之后）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `1`
12. `variables_set`：变量=s0
    - `VALUE` ←
      - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=3，MODULUS=3329
        - `SEED` ←
          - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice`（取 `[start, end)` 区间）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `0`
            - `OUTLEN` ←
              - 常量 `192`
13. `variables_set`：变量=s1
    - `VALUE` ←
      - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=3，MODULUS=3329
        - `SEED` ←
          - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice`（取 `[start, end)` 区间）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `1`
            - `OUTLEN` ←
              - 常量 `192`
14. `variables_set`：变量=e1_0
    - `VALUE` ←
      - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice`（取 `[start, end)` 区间）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `2`
            - `OUTLEN` ←
              - 常量 `128`
15. `variables_set`：变量=e1_1
    - `VALUE` ←
      - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice`（取 `[start, end)` 区间）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `3`
            - `OUTLEN` ←
              - 常量 `128`
16. `variables_set`：变量=e2
    - `VALUE` ←
      - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice`（取 `[start, end)` 区间）
                - …（更深层的输入见工作区）
            - `NONCE` ←
              - 常量 `4`
            - `OUTLEN` ←
              - 常量 `128`
17. `variables_set`：变量=sh0
    - `VALUE` ←
      - `pq_ntt`（固定 256 系数：q=3329 为 ML-KEM，q=8380417 为 ML-DSA，q=12289 为 256 点循环 NTT 教学分支）：MODULUS=3329，DEGREE=256
        - `INPUT` ←
          - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=3，MODULUS=3329
            - `SEED` ←
              - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
                - …（更深层的输入见工作区）
18. `variables_set`：变量=sh1
    - `VALUE` ←
      - `pq_ntt`（固定 256 系数：q=3329 为 ML-KEM，q=8380417 为 ML-DSA，q=12289 为 256 点循环 NTT 教学分支）：MODULUS=3329，DEGREE=256
        - `INPUT` ←
          - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=3，MODULUS=3329
            - `SEED` ←
              - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
                - …（更深层的输入见工作区）
19. `variables_set`：变量=u0
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_intt`（逆变换；`n=256` 且输入 256 系数；q=12289 分支与教学 NTT 互逆）：MODULUS=3329，DEGREE=256
            - `INPUT` ←
              - `pq_poly_add`
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
            - `SEED` ←
              - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
                - …（更深层的输入见工作区）
20. `variables_set`：变量=u1
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_intt`（逆变换；`n=256` 且输入 256 系数；q=12289 分支与教学 NTT 互逆）：MODULUS=3329，DEGREE=256
            - `INPUT` ←
              - `pq_poly_add`
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
            - `SEED` ←
              - `pq_prf`（`SHAKE(seed‖nonce-byte)`；seed 同样仅支持字节对齐数据，nonce 为 `0..255`。仅 32-byte se…）：ALGO=SHAKE256
                - …（更深层的输入见工作区）
21. `variables_set`：变量=v
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_poly_add`
            - `A` ←
              - `pq_intt`（逆变换；`n=256` 且输入 256 系数；q=12289 分支与教学 NTT 互逆）：MODULUS=3329，DEGREE=256
                - …（更深层的输入见工作区）
            - `B` ←
              - `pq_sample_poly_cbd`（q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合）：ETA=2，MODULUS=3329
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_decompress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=1，MODULUS=3329
            - `INPUT` ←
              - `pq_byte_decode`（Alg 6）：BITS=1
                - …（更深层的输入见工作区）
22. `variables_set`：变量=mu
    - `VALUE` ←
      - `pq_decompress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=1，MODULUS=3329
        - `INPUT` ←
          - `pq_byte_decode`（Alg 6）：BITS=1
            - `INPUT` ←
              - 变量 `m`
23. `variables_set`：变量=c1a
    - `VALUE` ←
      - `pq_byte_encode`（Alg 5）：BITS=10
        - `INPUT` ←
          - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=10，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - …（更深层的输入见工作区）
24. `variables_set`：变量=c1b
    - `VALUE` ←
      - `pq_byte_encode`（Alg 5）：BITS=10
        - `INPUT` ←
          - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=10，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - …（更深层的输入见工作区）
25. `variables_set`：变量=c1
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_encode`（Alg 5）：BITS=10
            - `INPUT` ←
              - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=10，MODULUS=3329
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_byte_encode`（Alg 5）：BITS=10
            - `INPUT` ←
              - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=10，MODULUS=3329
                - …（更深层的输入见工作区）
26. `variables_set`：变量=c2
    - `VALUE` ←
      - `pq_byte_encode`（Alg 5）：BITS=4
        - `INPUT` ←
          - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=4，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - …（更深层的输入见工作区）
27. `variables_set`：变量=c
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_concat`
            - `A` ←
              - `pq_byte_encode`（Alg 5）：BITS=10
                - …（更深层的输入见工作区）
            - `B` ←
              - `pq_byte_encode`（Alg 5）：BITS=10
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_byte_encode`（Alg 5）：BITS=4
            - `INPUT` ←
              - `pq_compress`（§4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展）：BITS=4，MODULUS=3329
                - …（更深层的输入见工作区）
28. `variables_set`：变量=ret
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_concat`
            - `A` ←
              - `pq_byte_concat`
                - …（更深层的输入见工作区）
            - `B` ←
              - `pq_byte_encode`（Alg 5）：BITS=4
                - …（更深层的输入见工作区）
        - `B` ←
          - `pq_bytes_slice`（取 `[start, end)` 区间）
            - `INPUT` ←
              - `sponge_squeeze`（海绵挤压）：RATE=576
                - …（更深层的输入见工作区）
            - `START` ←
              - 常量 `0`
            - `END` ←
              - 常量 `32`

**函数 `ML_KEM_Encaps(ek: bytes, m: bytes)` 的返回值**

- 变量 `ret`

**该函数用到的算法块**：`keccak_state_init` · `pq_byte_concat` · `pq_byte_decode` · `pq_byte_encode` · `pq_bytes_slice` · `pq_compress` · `pq_decompress` · `pq_intt` · `pq_ntt` · `pq_ntt_mul` · `pq_poly_add` · `pq_prf` · `pq_sample_ntt` · `pq_sample_poly_cbd` · `pq_seed_with_nonce` · `sponge_absorb` · `sponge_pad` · `sponge_squeeze`

### ML-DSA-NTT

- 证据类别：代数或结构性质
- 依据：FIPS 204 Alg 41/42/45 定义下的往返与环乘同态性质；不是官方 NTT KAT 集
- 核对入口：`Q = 8380417`
- 期望结果：`ML-DSA-NTT-OK`

#### 拼装步骤

**函数 `NTT1(p: int_list)` 的返回值**

- `pq_ntt`（固定 256 系数：q=3329 为 ML-KEM，q=8380417 为 ML-DSA，q=12289 为 256 点循环 NTT 教学分支）：MODULUS=8380417，DEGREE=256
  - `INPUT` ←
    - 变量 `p`

**该函数用到的算法块**：`pq_ntt`

**函数 `INTT1(p: int_list)` 的返回值**

- `pq_intt`（逆变换；`n=256` 且输入 256 系数；q=12289 分支与教学 NTT 互逆）：MODULUS=8380417，DEGREE=256
  - `INPUT` ←
    - 变量 `p`

**该函数用到的算法块**：`pq_intt`

**函数 `MUL1(a: int_list, b: int_list)` 的返回值**

- `pq_ntt_mul`（两输入均需 256 项；q=3329 half-NTT，q=8380417 逐点乘）：MODULUS=8380417
  - `A` ←
    - 变量 `a`
  - `B` ←
    - 变量 `b`

**该函数用到的算法块**：`pq_ntt_mul`

### ML-DSA-Primitives

- 证据类别：代数或结构性质
- 依据：P2R 可逆、UseHint(MakeHint) 定理、InBall 计数（FIPS 204 定义）
- 核对入口：`Q = 8380417`
- 期望结果：`MLDSA_PRIMS_OK`

#### 拼装步骤

**函数 `P2R_High(r: int_list)` 的返回值**

- `pq_power2round`（`Power2Round_d`，输入为 256 个 `[0,q)` 系数（q=8380417），d=13 固定；输出 r1 或 r0 向量（F…）：PART=r1
  - `INPUT` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_power2round`

**函数 `P2R_Low(r: int_list)` 的返回值**

- `pq_power2round`（`Power2Round_d`，输入为 256 个 `[0,q)` 系数（q=8380417），d=13 固定；输出 r1 或 r0 向量（F…）：PART=r0
  - `INPUT` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_power2round`

**函数 `Dec_High(r: int_list)` 的返回值**

- `pq_decompose`（输入为 256 个 `[0,q)` 系数（q=8380417）；`Decompose` 固定 γ₂=95232，输出 r1 或 r0 向量（A…）：PART=r1
  - `INPUT` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_decompose`

**函数 `Dec_Low(r: int_list)` 的返回值**

- `pq_decompose`（输入为 256 个 `[0,q)` 系数（q=8380417）；`Decompose` 固定 γ₂=95232，输出 r1 或 r0 向量（A…）：PART=r0
  - `INPUT` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_decompose`

**函数 `Make_Hint(z: int_list, r: int_list)` 的返回值**

- `pq_make_hint`（输入两个 256 项 `[0,q)` 系数向量（q=8380417）；逐项计算 0/1 hint（Algorithm 39））
  - `Z` ←
    - 变量 `z`
  - `R` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_make_hint`

**函数 `Use_Hint(h: int_list, r: int_list)` 的返回值**

- `pq_use_hint`（输入 256 项 0/1 hint 向量和 256 项 `[0,q)` 系数向量（q=8380417），逐项重建高位部分（Algorithm …）
  - `H` ←
    - 变量 `h`
  - `R` ←
    - 变量 `r`

**该函数用到的算法块**：`pq_use_hint`

**函数 `In_Ball(seed: bytes)` 的返回值**

- `pq_sample_in_ball`（输入 32 字节 seed；`SampleInBall`，固定 ML-DSA-44 的 τ=39（FIPS 204 Alg 29））
  - `SEED` ←
    - 变量 `seed`

**该函数用到的算法块**：`pq_sample_in_ball`

### ML-DSA-Sign

- 证据类别：标准/官方用例
- 参数范围：ML-DSA-44（确定性签名，rnd=0，空上下文）
- 依据：NIST ACVP ML-DSA-sigGen-FIPS204 internalProjection：ML-DSA-44、hashAlg=none 且空 context 的确定性用例，tgId=1 的 tcId 5、8（共 2 例）
- 核对入口：`print(''.join(f'{x:02x}' for x in MLDSA_Sign()))`
- 期望结果：`dd36ebcc94cd8834e17132b10458e43557357c09a5b855592ecb412bc27480f212c4105527cd9919ab9d2bcc2…`

#### 拼装步骤

**函数 `MLDSA_Sign()` 的返回值**

- `mldsa_sign`
  - `SECRET_KEY` ←
    - 常量 `[0x9c,0xe7,0xae,0x44,0xa9,0xa0,0xac,0xc0,0x57,0x23,0xf4,0xa…`
  - `MESSAGE` ←
    - 常量 `[0x66,0x18,0x80,0x71,0x9b,0x09,0x18,0x35,0x46,0x63,0x3a,0xf…`

**该函数用到的算法块**：`mldsa_sign`

**函数 `MLDSA_Verify()` 的返回值**

- `mldsa_verify`
  - `PUBLIC_KEY` ←
    - 常量 `[0x9c,0xe7,0xae,0x44,0xa9,0xa0,0xac,0xc0,0x57,0x23,0xf4,0xa…`
  - `MESSAGE` ←
    - 常量 `[0x66,0x18,0x80,0x71,0x9b,0x09,0x18,0x35,0x46,0x63,0x3a,0xf…`
  - `SIGNATURE` ←
    - 常量 `[0xdd,0x36,0xeb,0xcc,0x94,0xcd,0x88,0x34,0xe1,0x71,0x32,0xb…`

**该函数用到的算法块**：`mldsa_verify`

### Falcon-SamplerZ

- 证据类别：标准/官方用例
- 参数范围：σmin = 1.277833697；16 组向量的 σ′ ∈ [1.6955, 1.7038]（Falcon-512 参数集区间）
- 依据：Falcon 提交版规格 v1.2 §3.5 Table 3.2（FIPS 206/FN-DSA 候选规格，16 组 SamplerZ 已知答案向量）
- 核对入口：`want = [-92, -8, -20, -12, 8, -30, -10, -41, -61, -46, -34, -44, -23, -40, -22, -50]`
- 期望结果：`FALCON_SAMPLERZ 16/16`

#### 拼装步骤

**函数 `SamplerZ01()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-91.90471153063714`
  - `SIGMA` ←
    - 常量 `1.7037990414754918`
  - `RANDOMBYTES` ←
    - 常量 `[0x0f,0xc5,0x44,0x2f,0xf0,0x43,0xd6,0x6e,0x91,0xd1,0xea,0xc…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ02()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-8.322564895434937`
  - `SIGMA` ←
    - 常量 `1.7037990414754918`
  - `RANDOMBYTES` ←
    - 常量 `[0xf4,0xda,0x0f,0x8d,0x84,0x44,0xd1,0xa7,0x72,0x65,0xc2,0xe…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ03()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-19.096516109216804`
  - `SIGMA` ←
    - 常量 `1.7035823083824078`
  - `RANDOMBYTES` ←
    - 常量 `[0xdb,0x47,0xf6,0xd7,0xfb,0x9b,0x19,0xf2,0x5c,0x36,0xd6,0xb…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ04()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-11.335543982423326`
  - `SIGMA` ←
    - 常量 `1.7035823083824078`
  - `RANDOMBYTES` ←
    - 常量 `[0xae,0x41,0xb4,0xf5,0x20,0x96,0x65,0xc7,0x4d,0x00,0xdc,0xc…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ05()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `7.9386734193997555`
  - `SIGMA` ←
    - 常量 `1.6984647769450156`
  - `RANDOMBYTES` ←
    - 常量 `[0x31,0x05,0x41,0x66,0xc1,0x01,0x27,0x80,0xc6,0x03,0xae,0x9…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ06()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-28.990850086867255`
  - `SIGMA` ←
    - 常量 `1.6984647769450156`
  - `RANDOMBYTES` ←
    - 常量 `[0x73,0x7e,0x9d,0x68,0xa5,0x0a,0x06,0xdb,0xbc,0x64,0x77]`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ07()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-9.071257914091655`
  - `SIGMA` ←
    - 常量 `1.6980782114808988`
  - `RANDOMBYTES` ←
    - 常量 `[0xa9,0x8d,0xdd,0x14,0xbf,0x0b,0xf2,0x20,0x61,0xd6,0x32]`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ08()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-43.88754568839566`
  - `SIGMA` ←
    - 常量 `1.6980782114808988`
  - `RANDOMBYTES` ←
    - 常量 `[0x3c,0xbf,0x68,0x18,0xa6,0x8f,0x7a,0xb9,0x99,0x15,0x14]`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ09()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-58.17435547946095`
  - `SIGMA` ←
    - 常量 `1.7010983419195522`
  - `RANDOMBYTES` ←
    - 常量 `[0x6f,0x86,0x33,0xf5,0xbf,0xa5,0xd2,0x68,0x48,0x66,0x8e,0x3…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ10()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-43.58664906684732`
  - `SIGMA` ←
    - 常量 `1.7010983419195522`
  - `RANDOMBYTES` ←
    - 常量 `[0x27,0x2b,0xc6,0xc2,0x5f,0x5c,0x5e,0xe5,0x3f,0x83,0xc4,0x3…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ11()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-34.70565203313315`
  - `SIGMA` ←
    - 常量 `1.7009387219711465`
  - `RANDOMBYTES` ←
    - 常量 `[0x45,0x44,0x3c,0x59,0x57,0x4c,0x2c,0x3b,0x07,0xe2,0xe1,0xd…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ12()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-44.36009577368896`
  - `SIGMA` ←
    - 常量 `1.7009387219711465`
  - `RANDOMBYTES` ←
    - 常量 `[0x6a,0xc1,0x16,0xed,0x60,0xc2,0x58,0xe2,0xcb,0xae,0xab,0x7…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ13()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-21.783037079346236`
  - `SIGMA` ←
    - 常量 `1.6958406126012802`
  - `RANDOMBYTES` ←
    - 常量 `[0x68,0x16,0x3b,0xc1,0xe2,0xcb,0xf3,0xe1,0x8e,0x74,0x26]`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ14()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-39.68827784633828`
  - `SIGMA` ←
    - 常量 `1.6958406126012802`
  - `RANDOMBYTES` ←
    - 常量 `[0xd6,0xa1,0xb5,0x1d,0x76,0x22,0x2a,0x70,0x5a,0x02,0x59]`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ15()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-18.488607061056847`
  - `SIGMA` ←
    - 常量 `1.6955259305261838`
  - `RANDOMBYTES` ←
    - 常量 `[0xf0,0x52,0x3b,0xfa,0xa8,0xa3,0x94,0xbf,0x4e,0xa5,0xc1,0x0…`

**该函数用到的算法块**：`falcon_samplerz`

**函数 `SamplerZ16()` 的返回值**

- `falcon_samplerz`（Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与…）
  - `MU` ←
    - 常量 `-48.39610939101591`
  - `SIGMA` ←
    - 常量 `1.6955259305261838`
  - `RANDOMBYTES` ←
    - 常量 `[0x87,0xbd,0x87,0xe6,0x33,0x74,0xce,0xe6,0x21,0x27,0xfc,0x6…`

**该函数用到的算法块**：`falcon_samplerz`

### Falcon-1024-Verify

- 证据类别：与独立实现交叉核对
- 参数范围：Falcon-1024（n = 1024、q = 12289、⌊β²⌋ = 70265242）；签名由参考实现产出，不是官方向量集
- 依据：algorand/falcon 参考实现（官方实现派生，本机 clang 编译）在 Falcon-1024 参数集下签出的 1265 字节压缩签名，由本项目 falcon_verify 验签接受；同一签名末字节翻转一位后拒绝。夹具与重出工具见 tests/fixtures/falcon-reference/
- 核对入口：`good = bytes([58,82,197,252,10,79,183,51,128,145,31,101,103,199,101,97,229,199,86,242,219…`
- 期望结果：`ACCEPT TAMPER_REJECTED`

#### 拼装步骤

**函数 `Falcon1024Verify(sig: bytes)` 的返回值**

- `falcon_verify`（Algorithm 16 `Verify`：`HashToPoint(r‖m)` 得 `c`，从签名尾部解出 `s2`，在 `Zq[x]/(x…）
  - `MSG` ←
    - 常量 `"falcon interop message"`
  - `SIG` ←
    - 变量 `sig`
  - `PK` ←
    - 常量 `[2051,491,5094,5178,10290,928,2662,8182,6533,2519,6811,1948…`
  - `BOUND` ←
    - 常量 `70265242`
  - `Q` ←
    - 常量 `12289`
  - `N` ←
    - 常量 `1024`

**该函数用到的算法块**：`falcon_verify`

### Falcon-FullChain

- 证据类别：项目固定回归（非官方向量）
- 参数范围：n = 4（教学度数）、q = 12289、σ ≈ 169.126、⌊β²⌋ = 1000000、slen = 512；签名 105 字节
- 依据：项目固定回归：同一 SHAKE-256 种子经 pq_xof 展开成随机流，n=4 教学度数上跑 Keygen → Gram → ffLDL → Sign → Verify，双语言均为 VERIFY_OK 且翻转签名末字节后被拒。参数（n=4、⌊β²⌋=1e6、slen=512）不是 Table 3.3 的标准参数集…
- 核对入口：`k4 = FalconKey4()`
- 期望结果：`VERIFY_OK TAMPER_REJECTED`

#### 拼装步骤

**函数 `FalconKey4()` 的返回值**

- `falcon_keygen`（h]` 共 5n 个任意精度整数）
  - `N` ←
    - 常量 `4`
  - `Q` ←
    - 常量 `12289`
  - `STREAM` ←
    - `falcon_stream_new`（把字节包成**游标为 0 的可变流**，供多个采样块顺序消费。这是基础设施块，不对应规范条目：`ffSampling` 一次要调 `Sampl…）
      - `DATA` ←
        - `pq_xof`（SHAKE128/256 XOF；仅支持字节对齐输入；字符串按 UTF-8 编码、数组元素须为数值上等于 `0..255` 整数的字节；`ou…）
          - …（更深层的输入见工作区）

**该函数用到的算法块**：`falcon_keygen` · `falcon_stream_new` · `pq_xof`

**函数 `FalconGram4(sk: int_list)` 的返回值**

- `falcon_gram`（G11]` 共 6n 个 double；系数超 2^53 抛错）
  - `SK` ←
    - 变量 `sk`
  - `N` ←
    - 常量 `4`

**该函数用到的算法块**：`falcon_gram`

**函数 `FalconTree4(g00: int_list, g10: int_list, g11: int_list)` 的返回值**

- `falcon_ffldl`（Algorithm 9 `ﬀLDL⋆`：递归 LDL 分解建树，先序展平 `n·(2·log₂n + 1)` 个 double；内部节点携带 …）
  - `G00` ←
    - 变量 `g00`
  - `G10` ←
    - 变量 `g10`
  - `G11` ←
    - 变量 `g11`

**该函数用到的算法块**：`falcon_ffldl`

**函数 `FalconSign4(sk: int_list, tree: int_list)` 的返回值**

- `falcon_sign`
  - `MSG` ←
    - 常量 `"falcon full chain demo"`
  - `SK` ←
    - 变量 `sk`
  - `TREE` ←
    - 变量 `tree`
  - `SIGMA` ←
    - 常量 `169.12636271781224`
  - `BOUND` ←
    - 常量 `1000000`
  - `SLEN` ←
    - 常量 `512`
  - `Q` ←
    - 常量 `12289`
  - `N` ←
    - 常量 `4`
  - `STREAM` ←
    - `falcon_stream_new`（把字节包成**游标为 0 的可变流**，供多个采样块顺序消费。这是基础设施块，不对应规范条目：`ffSampling` 一次要调 `Sampl…）
      - `DATA` ←
        - `pq_xof`（SHAKE128/256 XOF；仅支持字节对齐输入；字符串按 UTF-8 编码、数组元素须为数值上等于 `0..255` 整数的字节；`ou…）
          - …（更深层的输入见工作区）

**该函数用到的算法块**：`falcon_sign` · `falcon_stream_new` · `pq_xof`

**函数 `FalconVerify4(pk: int_list, sig: bytes)` 的返回值**

- `falcon_verify`（Algorithm 16 `Verify`：`HashToPoint(r‖m)` 得 `c`，从签名尾部解出 `s2`，在 `Zq[x]/(x…）
  - `MSG` ←
    - 常量 `"falcon full chain demo"`
  - `SIG` ←
    - 变量 `sig`
  - `PK` ←
    - 变量 `pk`
  - `BOUND` ←
    - 常量 `1000000`
  - `Q` ←
    - 常量 `12289`
  - `N` ←
    - 常量 `4`

**该函数用到的算法块**：`falcon_verify`

