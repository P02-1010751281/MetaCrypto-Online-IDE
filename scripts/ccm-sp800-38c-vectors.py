#!/usr/bin/env python3
"""独立复算 NIST SP 800-38C 附录 C 的 Example 1/2/3，核对 CCM 模板断言用的期望值。

为什么不直接用标准附录的数字：模板断言里的 hex 一旦手抄就可能抄错，而错误的期望值
在双生成器差分里会同时"通过"两次（两边都错成一样）。这个脚本用 pycryptodome 的
`AES.MODE_CCM`（与项目生成器完全不同的实现）独立算出 C||T，再与附录 C 的登记值比对：
两者都对上，才说明期望值既不是手抄错、也不是生成器的自证。

用法（系统 python3 若没有 pycryptodome，用 backend venv）：
    python3 scripts/ccm-sp800-38c-vectors.py
    /path/to/backend/.venv/bin/python scripts/ccm-sp800-38c-vectors.py

退出码 0 = 三个例子与附录一致；1 = 有任一不符。
"""

from __future__ import annotations

import sys

from Crypto.Cipher import AES

# NIST SP 800-38C 附录 C：三个例子共用同一把 AES-128 密钥
KEY = bytes.fromhex('404142434445464748494a4b4c4d4e4f')

# (例子, nonce, aad, 明文, 标签字节数, 附录 C 登记的 C‖T)
EXAMPLES = [
    (
        'Example 1',
        bytes.fromhex('10111213141516'),
        bytes.fromhex('0001020304050607'),
        bytes.fromhex('20212223'),
        4,
        '7162015b4dac255d',
    ),
    (
        'Example 2',
        bytes.fromhex('1011121314151617'),
        bytes.fromhex('000102030405060708090a0b0c0d0e0f'),
        bytes.fromhex('202122232425262728292a2b2c2d2e2f'),
        6,
        'd2a1f0e051ea5f62081a7792073d593d1fc64fbfaccd',
    ),
    (
        'Example 3',
        bytes.fromhex('101112131415161718191a1b'),
        bytes.fromhex('000102030405060708090a0b0c0d0e0f10111213'),
        bytes.fromhex('202122232425262728292a2b2c2d2e2f3031323334353637'),
        8,
        'e3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951',
    ),
]


def ccm_encrypt(nonce: bytes, aad: bytes, plaintext: bytes, tag_len: int) -> bytes:
    cipher = AES.new(KEY, AES.MODE_CCM, nonce=nonce, mac_len=tag_len)
    cipher.update(aad)
    return cipher.encrypt(plaintext) + cipher.digest()


def main() -> int:
    failures = 0
    print(f'pycryptodome AES.MODE_CCM，python {sys.version.split()[0]}')
    for name, nonce, aad, plaintext, tag_len, expected in EXAMPLES:
        actual = ccm_encrypt(nonce, aad, plaintext, tag_len).hex()
        ok = actual == expected
        failures += 0 if ok else 1
        print(f'{name}: nonce={len(nonce)}B aad={len(aad)}B msg={len(plaintext)}B t={tag_len}B')
        print(f'  附录 C  {expected}')
        print(f'  复算值  {actual}  {"一致" if ok else "不一致"}')
    if failures:
        print(f'FAIL: {failures} 个例子与附录不一致')
        return 1
    print('OK: 三个例子全部与附录 C 一致')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
