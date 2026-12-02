#!/usr/bin/env python3
"""Build demos/procedures/XTS-Encrypt.json with XTS_Encrypt sunk to primitives.

用法：
    python3 scripts/build-demo-xts.py            # 重写演示工作区
    python3 scripts/build-demo-xts.py --check    # 只比对：与仓库文件的字节不一致时退出 1

为什么要有生成器：`XTS_Encrypt` 下沉后演示是 160 块、约 1700 行 JSON，手改既不可复核
也无法保证与 `src/blocks/deprecated.ts` 登记的替代链一致；生成器是唯一来源，
`npm run demo:xts:check`（并入 `verify:all`）要求仓库文件与生成结果逐字节相同。

XTS-Encrypt (SP 800-38E / IEEE 1619) as a procedures_defreturn composition:

    key = K1||K2 (32 bytes, K1 != K2), tweak = 16-byte data unit number,
    data unit = 16 bytes .. 16 MiB, ciphertext stealing on the tail.

Only registered primitive blocks are used (no xts_encrypt).
"""
import json
import sys
from pathlib import Path

FLAG = {}


def bid(name):
    """Deterministic readable block ids (demo files are reviewed by humans)."""
    FLAG[name] = FLAG.get(name, 0) + 1
    return f"xts_{name}_{FLAG[name]:02d}"


# ── variable table ────────────────────────────────────────────────────────────
VARS = [
    ("key", "key"),
    ("tweak", "tweak"),
    ("data", "data"),
    ("L", "L"),
    ("k1", "k1"),
    ("k2", "k2"),
    ("T", "T"),
    ("n", "n"),
    ("tail", "tail"),
    ("normal", "normal"),
    ("out", "out"),
    ("blk", "blk"),
    ("pp", "pp"),
    ("cc", "cc"),
    ("stolen", "stolen"),
    ("pp2", "pp2"),
    ("cc2", "cc2"),
    ("i", "i"),
]
VID = dict(VARS)


# ── expression builders ───────────────────────────────────────────────────────
def value(num, name="value"):
    return {"type": "data_value", "id": bid(name), "fields": {"NUM": str(num)}}


def var(name):
    return {"type": "variables_get", "id": bid("get"), "fields": {"VAR": {"id": VID[name]}}}


def arith(op, a, b, name="arith"):
    return {
        "type": "math_arithmetic",
        "id": bid(name),
        "fields": {"OP": op},
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def compare(op, a, b, name="cmp"):
    return {
        "type": "logic_compare",
        "id": bid(name),
        "fields": {"OP": op},
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def negate(x, name="not"):
    return {"type": "logic_negate", "id": bid(name), "inputs": {"BOOL": {"block": x}}}


def modulo(a, b, name="mod"):
    return {
        "type": "math_modulo",
        "id": bid(name),
        "inputs": {"DIVIDEND": {"block": a}, "DIVISOR": {"block": b}},
    }


def byte_length(x, name="len"):
    return {"type": "data_byte_length", "id": bid(name), "inputs": {"X": {"block": x}}}


def block_count(x, size, name="count"):
    return {
        "type": "data_block_count",
        "id": bid(name),
        "inputs": {"X": {"block": x}, "SIZE": {"block": size}},
    }


def bslice(x, start, length, name="slice"):
    return {
        "type": "data_bytes_slice",
        "id": bid(name),
        "inputs": {
            "X": {"block": x},
            "START": {"block": start},
            "LENGTH": {"block": length},
        },
    }


def concat(a, b, name="concat"):
    return {
        "type": "data_bytes_concat",
        "id": bid(name),
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def bxor(a, b, name="xor"):
    return {
        "type": "data_bytes_xor",
        "id": bid(name),
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def bytes_equal(a, b, name="equal"):
    return {
        "type": "data_bytes_equal",
        "id": bid(name),
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def to_int_list(x, name="to_il"):
    return {"type": "data_bytes_to_int_list", "id": bid(name), "inputs": {"BYTES": {"block": x}}}


def to_bytes(x, name="to_bytes"):
    return {
        "type": "data_int_list_to_bytes",
        "id": bid(name),
        "inputs": {"INT_LIST": {"block": x}},
    }


def tweak_mul(x, name="mul"):
    return {"type": "xts_tweak_mul", "id": bid(name), "inputs": {"TWEAK": {"block": x}}}


def aes_encrypt(state, key, name="aes"):
    return {
        "type": "aes_encrypt_block",
        "id": bid(name),
        "inputs": {"STATE": {"block": state}, "KEY": {"block": key}},
    }


# ── statement builders ────────────────────────────────────────────────────────
def chain(stmts):
    """Link statement blocks through `next`; returns the head block."""
    stmts = [s for s in stmts if s is not None]
    for left, right in zip(stmts, stmts[1:]):
        left["next"] = {"block": right}
    return stmts[0] if stmts else None


def set_var(name, expr, tag=None):
    return {
        "type": "variables_set",
        "id": bid(tag or f"set_{name}"),
        "fields": {"VAR": {"id": VID[name]}},
        "inputs": {"VALUE": {"block": expr}},
    }


def abort(message, tag="abort"):
    return {"type": "ctrl_abort", "id": bid(tag), "fields": {"MESSAGE": message}}


def if_then(cond, body, tag="if"):
    return {
        "type": "controls_if",
        "id": bid(tag),
        "inputs": {"IF0": {"block": cond}, "DO0": {"block": chain(body)}},
    }


def iterate(var_name, times, body, tag="loop"):
    return {
        "type": "ctrl_iterate",
        "id": bid(tag),
        "fields": {"VAR": var_name},
        "inputs": {"TIMES": {"block": times}, "DO": {"block": chain(body)}},
    }


# ── procedure body ────────────────────────────────────────────────────────────
TOO_SHORT = "XTS data unit must be 16 bytes to 16 MiB"
TOO_LONG = "XTS data unit must be 16 bytes to 16 MiB"
BAD_KEY = "XTS-AES-128 key must be 32 bytes (K1||K2)"
SAME_KEY = "XTS keys K1 and K2 must be distinct"
BAD_TWEAK = "XTS tweak must be 16 bytes"


def xts_body():
    return chain(
        [
            # ── 输入校验（与 xts_encrypt 的拒绝路径同序同文） ──────────────────
            set_var("L", byte_length(var("data"), "len_data")),
            if_then(compare("LT", var("L"), value(16)), [abort(TOO_SHORT, "abort_short")],
                    "if_short"),
            if_then(compare("GT", var("L"), value(16777216)),
                    [abort(TOO_LONG, "abort_long")], "if_long"),
            if_then(compare("NEQ", byte_length(var("key"), "len_key"), value(32)),
                    [abort(BAD_KEY, "abort_key")], "if_key"),
            set_var("k1", bslice(var("key"), value(0), value(16), "slice_k1"), "set_k1"),
            set_var("k2", bslice(var("key"), value(16), value(16), "slice_k2"), "set_k2"),
            if_then(bytes_equal(var("k1"), var("k2"), "equal_keys"),
                    [abort(SAME_KEY, "abort_same_key")], "if_same_key"),
            if_then(compare("NEQ", byte_length(var("tweak"), "len_tweak"), value(16)),
                    [abort(BAD_TWEAK, "abort_tweak")], "if_tweak"),
            # ── T = E_K2(tweak) ────────────────────────────────────────────────
            set_var(
                "T",
                aes_encrypt(to_bytes(var("tweak"), "tweak_bytes"), var("k2"), "aes_t"),
                "set_t",
            ),
            # ── 块划分：n = ⌈len/16⌉，tail = len % 16 ─────────────────────────
            set_var("n", block_count(var("data"), value(16), "count_blocks"), "set_n"),
            set_var("tail", modulo(var("L"), value(16), "mod_tail"), "set_tail"),
            set_var("normal", var("n"), "set_normal"),
            # tail > 0 时最后一整块要留给密文窃取，普通块少两块的差值：
            # n = full + 1 → normal = full − 1 = n − 2
            if_then(
                compare("NEQ", var("tail"), value(0), "cmp_tail"),
                [set_var("normal", arith("MINUS", var("n"), value(2), "normal_minus"),
                         "set_normal_ts")],
                "if_tail",
            ),
            set_var("out", value("[]"), "set_out"),
            # ── 普通块：C_i = E_K1(P_i ⊕ T) ⊕ T，T ← T·α ──────────────────────
            iterate(
                "i",
                var("normal"),
                [
                    set_var(
                        "blk",
                        bslice(var("data"), arith("MULTIPLY", var("i"), value(16), "off"),
                               value(16), "slice_blk"),
                        "set_blk",
                    ),
                    set_var("pp", bxor(var("blk"), var("T"), "xor_pp"), "set_pp"),
                    set_var("cc", aes_encrypt(var("pp"), var("k1"), "aes_block"), "set_cc"),
                    set_var("out", concat(var("out"), bxor(var("cc"), var("T"), "xor_c"),
                                          "concat_out"), "set_out_loop"),
                    set_var(
                        "T",
                        to_bytes(tweak_mul(to_int_list(var("T"), "t_to_il"), "mul_t"),
                                 "t_bytes"),
                        "set_t_loop",
                    ),
                ],
                "loop_blocks",
            ),
            # ── 密文窃取：最后整块 + 尾巴 ─────────────────────────────────────
            if_then(
                compare("NEQ", var("tail"), value(0), "cmp_tail_cts"),
                [
                    set_var(
                        "pp",
                        bxor(
                            bslice(var("data"),
                                   arith("MULTIPLY", var("normal"), value(16), "prev_off"),
                                   value(16), "slice_prev"),
                            var("T"),
                            "xor_prev",
                        ),
                        "set_pp_cts",
                    ),
                    set_var("cc", aes_encrypt(var("pp"), var("k1"), "aes_prev"), "set_cc_cts"),
                    set_var("stolen", bxor(var("cc"), var("T"), "xor_stolen"), "set_stolen"),
                    set_var(
                        "T",
                        to_bytes(tweak_mul(to_int_list(var("T"), "t_to_il_cts"), "mul_cts"),
                                 "t_bytes_cts"),
                        "set_t_cts",
                    ),
                    set_var(
                        "pp2",
                        concat(
                            bslice(var("data"),
                                   arith("MULTIPLY",
                                         arith("ADD", var("normal"), value(1), "next_off"),
                                         value(16), "start_off"),
                                   var("tail"), "slice_tail"),
                            bslice(var("stolen"), var("tail"),
                                   arith("MINUS", value(16), var("tail"), "rest_len"),
                                   "slice_stolen"),
                            "concat_pp2",
                        ),
                        "set_pp2",
                    ),
                    set_var(
                        "cc2",
                        aes_encrypt(bxor(var("pp2"), var("T"), "xor_pp2"), var("k1"), "aes_cts"),
                        "set_cc2",
                    ),
                    set_var(
                        "out",
                        concat(
                            concat(var("out"), bxor(var("cc2"), var("T"), "xor_c_cts"),
                                   "concat_out_cts"),
                            bslice(var("stolen"), value(0), var("tail"), "slice_head"),
                            "concat_stolen",
                        ),
                        "set_out_cts",
                    ),
                ],
                "if_cts",
            ),
        ]
    )


def xts_def():
    stmt = xts_body()
    return {
        "type": "procedures_defreturn",
        "id": "xts_def_encrypt",
        "x": 100,
        "y": 100,
        "extraState": {
            "params": [
                {"name": "key", "id": VID["key"], "type": "bytes"},
                {"name": "tweak", "id": VID["tweak"], "type": "int_list"},
                {"name": "data", "id": VID["data"], "type": "bytes"},
            ]
        },
        "fields": {"NAME": "XTS_Encrypt"},
        "inputs": {
            "STACK": {"block": stmt},
            "RETURN": {"block": var("out")},
        },
    }


def tweak_mul_def():
    """XTS_TWEAK_MUL() — 最高位进位样例（T = 0^120‖0x80 → 0x87‖0…0），与旧 demo 一致。"""
    return {
        "type": "procedures_defreturn",
        "id": "demo_xts_mul_def_2000",
        "x": 100,
        "y": 2200,
        "extraState": {"params": []},
        "fields": {"NAME": "XTS_TWEAK_MUL"},
        "inputs": {
            "RETURN": {
                "block": {
                    "type": "xts_tweak_mul",
                    "id": "demo_xts_mul_2001",
                    "inputs": {
                        "TWEAK": {
                            "block": {
                                "type": "data_value",
                                "id": "demo_xts_mul_tweak_2002",
                                "fields": {
                                    "NUM": "[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,"
                                           "0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x80]"
                                },
                            }
                        }
                    },
                }
            }
        },
    }


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "demos/procedures/XTS-Encrypt.json"


def render() -> str:
    demo = {
        "blocks": {"languageVersion": 0, "blocks": [xts_def(), tweak_mul_def()]},
        "variables": [{"name": name, "id": vid} for name, vid in VARS],
    }
    return json.dumps(demo, indent=2, ensure_ascii=False) + "\n"


def main(argv: list[str]) -> int:
    rendered = render()
    if "--check" in argv:
        current = OUT.read_text(encoding="utf-8")
        if current != rendered:
            print(f"STALE {OUT.relative_to(ROOT)}：请运行 python3 scripts/build-demo-xts.py", file=sys.stderr)
            return 1
        print(f"XTS_DEMO_CHECK ok {OUT.relative_to(ROOT)}")
        return 0
    OUT.write_text(rendered, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
