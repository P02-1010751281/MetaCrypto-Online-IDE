暂缓发布。

Q1 成立。cmp 仅证该图同序同码。SHA-256 填充现收跨域 Uint8Array，也把 Uint16Array([256]) 截为零，DataView 输出空。BigInt 视图仍拒。先放 ECDSA，Python HMAC 列表由拒转收。sha256.ts:14、hmac.ts:5

Q2 成立。XOF 在前、输入135个零字节时，Merkle 叶由 4a6c… 变 e690…。SLH 的 R 同边界也与 Python 分歧。块提示应标旧填充及迁移。hashbased.ts:21、slh-xmss.ts:102

Q3 成立。块固定 p/a。旧图自定义 ecc_point_mul()，合法 ECDH 从 Gx 变 TypeError。需消除重名。python/ecc/weierstrass.ts:46

Q4 成立。五参合理，七档标签对拍，5被拒。主图无辅助调用，MAC内含B0/AAD。13B nonce配65536B明文，JS返回65540B，Python拒绝。CCM-Encrypt.json:410、mode-prefill.ts:32、javascript/ccm/blocks.ts:34

Q5 不成立。CCM 模板可在画布换接MAC、CTR、截断，单端点转调仅省接线。verify-templates.ts:963

Q6 成立。CMAC-SM4 单块 JS/Py 各增31%/51%，与SM4加密共图则153→111、151→118行。RESULTS.md:15458

有阻塞项（Q1 非字节视图、Q2 兼容说明、Q3 重名、Q4 长度越界）
