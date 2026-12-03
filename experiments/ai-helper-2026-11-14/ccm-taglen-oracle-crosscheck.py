#!/usr/bin/env python3
"""CCM 标签长度期望值的跨实现复算（RESULTS §225.2 / §226.5 的可复现形式）。

单测 `tests/unit/ccm-template-tag-length.test.ts` 的期望值由 Node 的 OpenSSL（aes-128-ccm）现算。
本脚本用 Python 的 pycryptodome（独立 C 实现）算同一批输入，并与 node:crypto 的结果逐字节比对，
把记录里「另用 pycryptodome 复算过」这句话变成一条可重跑的命令。

用法：python3 experiments/ai-helper-2026-11-14/ccm-taglen-oracle-crosscheck.py
退出码：0 = 两个实现逐字节一致；1 = 有差异或环境缺失。

注意：脚本只做外部实现互相校验，不运行仓库生成器；生成器的正确性由单测负责。
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys

from Crypto.Cipher import AES

# SP 800-38C 附录 C.1：用来校准 oracle 路径本身
C1 = {
    "key": "404142434445464748494a4b4c4d4e4f",
    "nonce": "10111213141516",
    "aad": "0001020304050607",
    "msg": "20212223",
    "taglen": 4,
    "expected": "7162015b4dac255d",
}

# 与单测同值：8 字节 nonce（L = 7）、16 字节 AAD、16 字节明文
CASE = {
    "key": "404142434445464748494a4b4c4d4e4f",
    "nonce": "1011121314151617",
    "aad": "000102030405060708090a0b0c0d0e0f",
    "msg": "202122232425262728292a2b2c2d2e2f",
}
TAG_LENGTHS = (4, 6, 8, 10, 12, 14, 16)


def ccm_pycryptodome(key: str, nonce: str, aad: str, msg: str, tag_len: int) -> str:
    cipher = AES.new(bytes.fromhex(key), AES.MODE_CCM, nonce=bytes.fromhex(nonce), mac_len=tag_len)
    cipher.update(bytes.fromhex(aad))
    ciphertext = cipher.encrypt(bytes.fromhex(msg))
    return (ciphertext + cipher.digest()).hex()


NODE_DRIVER = """
const { createCipheriv } = require('node:crypto');
const [key, nonce, aad, msg, tagLen] = process.argv.slice(1);
const cipher = createCipheriv('aes-128-ccm', Buffer.from(key, 'hex'), Buffer.from(nonce, 'hex'), {
  authTagLength: Number(tagLen),
});
cipher.setAAD(Buffer.from(aad, 'hex'), { plaintextLength: Buffer.from(msg, 'hex').length });
const ct = Buffer.concat([cipher.update(Buffer.from(msg, 'hex')), cipher.final()]);
process.stdout.write(Buffer.concat([ct, cipher.getAuthTag()]).toString('hex'));
"""


def ccm_node(key: str, nonce: str, aad: str, msg: str, tag_len: int) -> str:
    out = subprocess.run(
        ["node", "-e", NODE_DRIVER, key, nonce, aad, msg, str(tag_len)],
        check=True,
        capture_output=True,
        text=True,
    )
    return out.stdout.strip()


def main() -> int:
    if shutil.which("node") is None:
        print("node 不在 PATH，无法比对 node:crypto", file=sys.stderr)
        return 1

    failures = 0

    got = ccm_pycryptodome(C1["key"], C1["nonce"], C1["aad"], C1["msg"], C1["taglen"])
    ok = got == C1["expected"]
    failures += 0 if ok else 1
    print(f"[校准] SP 800-38C C.1 Tlen=4  {'OK' if ok else 'FAIL'}  {got}")

    rows = []
    for tag_len in TAG_LENGTHS:
        py = ccm_pycryptodome(CASE["key"], CASE["nonce"], CASE["aad"], CASE["msg"], tag_len)
        js = ccm_node(CASE["key"], CASE["nonce"], CASE["aad"], CASE["msg"], tag_len)
        same = py == js
        failures += 0 if same else 1
        rows.append({"tagLen": tag_len, "pycryptodome": py, "node_crypto": js, "same": same})
        print(f"[Tlen={tag_len:>2}] {'一致' if same else '不一致'}  {py}")

    print(json.dumps({"c1_calibration": got, "rows": rows}, ensure_ascii=False))
    print("CROSSCHECK", "OK" if failures == 0 else f"FAIL({failures})")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
