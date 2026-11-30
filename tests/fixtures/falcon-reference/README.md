# Falcon 参考实现的互操作夹具

由 `algorand/falcon`（官方实现派生，本机 clang 编译）生成，用于证明两件事：

1. 官方实现签出的名字**能被本项目的 `falcon_verify` 接受**（跨实现互验）；
2. 用官方实现生成的密钥材料，本项目签出的签名**能被官方 `falcon_verify` 接受**
   （这一步需要编译参考实现，无法在 CI 里跑，结论记录在 `docs/standards/falcon-v1.2/10-sign.md`）。

生成方式（参考实现里另写了一个打印夹具的小程序）：

```text
falcon_keygen_make(&rng, logn, sk, len, pk, len, tmp, len)      // seed = 48 字节全 0，首字节 = 1
falcon_sign_dyn(&rng, sig, &sig_len, FALCON_SIG_COMPRESSED, sk, sk_len,
                "falcon interop message", 22, tmp, len)
falcon_verify(sig, sig_len, FALCON_SIG_COMPRESSED, pk, pk_len, msg, 22, tmp, len)   // rc = 0
```

夹具字段：`logn` / `n` / `msg`（消息原文）/ `f` `g` `F` `G`（私钥系数）/ `h`（公钥系数）/
`pk`（官方 897 或 1793 字节公钥编码）/ `sig`（官方签名，压缩格式，653 或 1265 字节）。

## 工具（`tools/`）

两个小 C 程序，用来重出夹具与复核「本项目的签名被官方实现接受」：

```bash
# 在参考实现源码目录里（algorand/falcon，clang 或 gcc）
clang -O2 -I. tools/interop_key.c codec.o common.o falcon.o fft.o fpr.o keygen.o \
      rng.o shake.o sign.o vrfy.o -lm -o interop_key
clang -O2 -I. tools/interop_verify.c codec.o common.o falcon.o fft.o fpr.o keygen.o \
      rng.o shake.o sign.o vrfy.o -lm -o interop_verify

./interop_key 9 1   > reference-512.json     # n=512；参数是 logn 与 seed
./interop_key 10 1  > reference-1024.json    # n=1024

# 复核本项目的签名（sig 为十六进制，pk 取自夹具）
./interop_verify 9 "$PK_HEX" "$OUR_SIG_HEX" "falcon interop message"
```

`interop_key` 生成密钥、用官方 `falcon_sign_dyn` 签名、再用官方 `falcon_verify` 自检，
然后把 `f,g,F,G,h`、公钥编码与签名一并打印成 JSON。
`interop_verify` 只调 `falcon_verify`，`rc=0` 表示接受。

参考实现若有 `FALCON_FPNATIVE` / `FALCON_FPEMU` 之分，两者都可用于本复核；
夹具生成时用的是 `FALCON_FPNATIVE=1`、`FALCON_FPEMU=0`（`config.h` 里改）。
