#!/usr/bin/env python3
"""Build demos/procedures/CCM-Encrypt.json with CCM_Encrypt sunk to primitives.

用法：
    python3 scripts/build-demo-ccm.py            # 重写演示工作区
    python3 scripts/build-demo-ccm.py --check    # 只比对：与仓库文件的字节不一致时退出 1

为什么要有生成器：`CCM_Encrypt` 下沉后演示是十余个过程、只能靠脚本保持与
`src/blocks/deprecated.ts` 登记的替代链一致；`npm run demo:ccm:check`
（并入 `verify:all`）要求仓库文件与生成结果逐字节相同。

CCM-Encrypt (NIST SP 800-38C §6.1) as a procedures_defreturn composition:

    X = CBC-MAC_K(B0(t) ‖ A ‖ P)
    S0 = E_K(A_0)
    C = CTR_K(P)
    T = MSB_t(X ⊕ S0)
    return C ‖ T

`tagLen` 是值输入（SP 800-38C §5.1 的 t），因此同一张图覆盖附录 C 的
Example 1（t=4）、Example 2（t=6）与 Example 3（t=8）。
"""
import json
import sys
from pathlib import Path

FLAG = {}


def bid(name):
    """Deterministic readable block ids (demo files are reviewed by humans)."""
    FLAG[name] = FLAG.get(name, 0) + 1
    return f"ccm_{name}_{FLAG[name]:02d}"


# ── variable table ────────────────────────────────────────────────────────────
VARS = [
    ("key", "ccm_key"),
    ("nonce", "ccm_nonce"),
    ("aad", "ccm_aad"),
    ("msg", "ccm_msg"),
    ("ct", "ccm_ct"),
    ("tagLen", "ccm_tag_len"),
    ("msgLen", "ccm_msg_len"),
    ("aadLen", "ccm_aad_len"),
    ("i", "ccm_index"),
    ("x", "ccm_x"),
    ("a0", "ccm_a0"),
    ("s0", "ccm_s0"),
    ("masked", "ccm_masked"),
    ("tag", "ccm_tag"),
    ("bodyLen", "ccm_body_len"),
    ("body", "ccm_body"),
    ("plain", "ccm_plain"),
    ("t2", "ccm_t2"),
    ("out", "ccm_out"),
    ("b0", "ccm_b0_bytes_var"),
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


def negate(x, name="not"):
    return {"type": "logic_negate", "id": bid(name), "inputs": {"BOOL": {"block": x}}}


def byte_length(x, name="len"):
    return {"type": "data_byte_length", "id": bid(name), "inputs": {"X": {"block": x}}}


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


def to_bytes(x, name="to_bytes"):
    return {
        "type": "data_int_list_to_bytes",
        "id": bid(name),
        "inputs": {"INT_LIST": {"block": x}},
    }


def aes_encrypt(state, key, name="aes"):
    return {
        "type": "aes_encrypt_block",
        "id": bid(name),
        "inputs": {"STATE": {"block": state}, "KEY": {"block": key}},
    }


def pq_concat(a, b, name="pq_concat"):
    """字节拼接：判定步骤 02-s3/s6 点名的是 pq_byte_concat，不是 data_bytes_concat。"""
    return {
        "type": "pq_byte_concat",
        "id": bid(name),
        "inputs": {"A": {"block": a}, "B": {"block": b}},
    }


def zero_pad(data, size=16, name="pad_zero"):
    """零填充到 size 的整数倍（已对齐不补）——判定步骤 02-s3/s6 的第二步。"""
    return {
        "type": "pad_zero",
        "id": bid(name),
        "inputs": {"DATA": {"block": data}, "BLOCK_SIZE": {"block": value(size, "pad_size")}},
    }


def call(type_name, inputs, name=None):
    return {
        "type": type_name,
        "id": bid(name or type_name),
        "inputs": {key: {"block": expr} for key, expr in inputs.items()},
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


# ── procedure bodies ──────────────────────────────────────────────────────────
def ccm_encrypt_body():
    return chain(
        [
            set_var("x", call("ccm_cbc_mac", {
                "KEY": var("key"),
                "NONCE": var("nonce"),
                "AAD": var("aad"),
                "MSG": var("msg"),
                "TAGLEN": var("tagLen"),
            }, "cbc_mac"), "set_x"),
            set_var("a0", call("ccm_counter_block", {
                "NONCE": var("nonce"),
                "I": value(0, "zero_ctr"),
            }, "a0_block"), "set_a0"),
            set_var("s0", aes_encrypt(to_bytes(var("a0"), "a0_bytes"), var("key"), "aes_s0"),
                    "set_s0"),
            set_var("masked", bxor(var("x"), var("s0"), "xor_mask"), "set_masked"),
            set_var("tag", bslice(var("masked"), value(0, "tag_start"), var("tagLen"),
                                  "slice_tag"), "set_tag"),
            set_var("out", call("ccm_ctr", {
                "KEY": var("key"),
                "NONCE": var("nonce"),
                "MSG": var("msg"),
            }, "ctr"), "set_out"),
            set_var("out", concat(var("out"), var("tag"), "concat_out"), "set_out_tag"),
        ]
    )


def ccm_decrypt_body():
    return chain(
        [
            set_var("bodyLen", arith("MINUS", byte_length(var("ct"), "len_ct"),
                                     var("tagLen"), "body_len"), "set_body_len"),
            set_var("body", bslice(var("ct"), value(0, "body_start"), var("bodyLen"),
                                   "slice_body"), "set_body"),
            set_var("tag", bslice(var("ct"), var("bodyLen"), var("tagLen"), "slice_tag_in"),
                    "set_tag_in"),
            set_var("plain", call("ccm_ctr", {
                "KEY": var("key"),
                "NONCE": var("nonce"),
                "MSG": var("body"),
            }, "ctr_decrypt"), "set_plain"),
            # §6.2 步 7–10：CBC-MAC 的输入是解出的明文，不是密文段
            set_var("x", call("ccm_cbc_mac", {
                "KEY": var("key"),
                "NONCE": var("nonce"),
                "AAD": var("aad"),
                "MSG": var("plain"),
                "TAGLEN": var("tagLen"),
            }, "cbc_mac_verify"), "set_x_check"),
            set_var("a0", call("ccm_counter_block", {
                "NONCE": var("nonce"),
                "I": value(0, "zero_ctr_verify"),
            }, "a0_verify"), "set_a0_verify"),
            set_var("s0", aes_encrypt(to_bytes(var("a0"), "a0_bytes_verify"), var("key"),
                                      "aes_s0_verify"), "set_s0_verify"),
            set_var("masked", bxor(var("x"), var("s0"), "xor_mask_verify"),
                    "set_masked_verify"),
            set_var("t2", bslice(var("masked"), value(0, "tag_start_verify"), var("tagLen"),
                                 "slice_t2"), "set_t2"),
            if_then(negate(bytes_equal(var("t2"), var("tag"), "equal_tag")),
                    [abort("CCM tag mismatch")], "if_tag"),
        ]
    )


def ccm_format_body():
    """B = B0 ‖ Pad(prefix(a) ‖ A) ‖ Pad(P)：把判定步骤 02 的格式化链落到画布上。

    这是「pad_zero 真的在 CCM 链路里跑过」的证据：三段都用判定点名的块
    （ccm_b0 / ccm_aad_len_prefix / pq_byte_concat / pad_zero）拼出来，
    期望值由 Appendix A.2 的规则独立算出，并经 AES-CBC-MAC 复算得到附录 C 的标签。
    """
    return chain(
        [
            set_var("b0", to_bytes(call("ccm_b0", {
                "NONCE": var("nonce"),
                "MSGLEN": byte_length(to_bytes(var("msg"), "msg_len_bytes"), "len_msg"),
                "AADLEN": var("aadLen"),
                "TAGLEN": var("tagLen"),
            }, "fmt_b0"), "fmt_b0_bytes"), "set_fmt_b0"),
            set_var("body", pq_concat(
                to_bytes(call("ccm_aad_len_prefix", {"AADLEN": var("aadLen")}, "fmt_prefix"),
                         "fmt_prefix_bytes"),
                to_bytes(var("aad"), "fmt_aad_bytes"), "fmt_aad_concat"), "set_fmt_aad"),
            set_var("body", pq_concat(
                var("b0"),
                zero_pad(var("body"), 16, "fmt_pad_aad"), "fmt_b0_aad"), "set_fmt_b0_aad"),
            set_var("body", pq_concat(
                var("body"),
                zero_pad(to_bytes(var("msg"), "fmt_msg_bytes"), 16, "fmt_pad_msg"),
                "fmt_body_msg"), "set_fmt_body"),
        ]
    )


PROC_DEFS = [
    # 名称, 块 id, 形参（名称, 类型）, 返回表达式
    ("CCM_B0", "ccm_def_b0",
     [("nonce", "int_list"), ("msgLen", "number"), ("aadLen", "number"), ("tagLen", "number")],
     call("ccm_b0", {
         "NONCE": var("nonce"),
         "MSGLEN": var("msgLen"),
         "AADLEN": var("aadLen"),
         "TAGLEN": var("tagLen"),
     }, "b0")),
    ("CCM_AAD_PREFIX", "ccm_def_aad_prefix",
     [("aadLen", "number")],
     call("ccm_aad_len_prefix", {"AADLEN": var("aadLen")}, "aad_prefix")),
    ("CCM_COUNTER_BLOCK", "ccm_def_counter_block",
     [("nonce", "int_list"), ("i", "number")],
     call("ccm_counter_block", {"NONCE": var("nonce"), "I": var("i")}, "counter_block")),
    ("CCM_CBC_MAC", "ccm_def_cbc_mac",
     [("key", "bytes"), ("nonce", "int_list"), ("aad", "int_list"), ("msg", "bytes"),
      ("tagLen", "number")],
     call("ccm_cbc_mac", {
         "KEY": var("key"),
         "NONCE": var("nonce"),
         "AAD": var("aad"),
         "MSG": var("msg"),
         "TAGLEN": var("tagLen"),
     }, "cbc_mac_proc")),
    ("CCM_CTR", "ccm_def_ctr",
     [("key", "bytes"), ("nonce", "int_list"), ("msg", "bytes")],
     call("ccm_ctr", {"KEY": var("key"), "NONCE": var("nonce"), "MSG": var("msg")},
          "ctr_proc")),
]


def procedure(name, block_id, params, return_expr=None, stack=None, x=100, y=100):
    inputs = {}
    if stack is not None:
        inputs["STACK"] = {"block": stack}
    if return_expr is not None:
        inputs["RETURN"] = {"block": return_expr}
    return {
        "type": "procedures_defreturn",
        "id": block_id,
        "x": x,
        "y": y,
        "extraState": {
            "params": [
                {"name": param, "id": VID[param], "type": param_type}
                for param, param_type in params
            ]
        },
        "fields": {"NAME": name},
        "inputs": inputs,
    }


def render() -> str:
    defs = []
    y = 100
    for name, block_id, params, return_expr in PROC_DEFS:
        defs.append(procedure(name, block_id, params, return_expr=return_expr, x=100, y=y))
        y += 260

    defs.append(procedure(
        "CCM_Encrypt", "ccm_def_encrypt",
        [("key", "bytes"), ("nonce", "int_list"), ("aad", "int_list"), ("msg", "bytes"),
         ("tagLen", "number")],
        return_expr=var("out"), stack=ccm_encrypt_body(), x=100, y=y,
    ))
    y += 620
    defs.append(procedure(
        "CCM_Decrypt", "ccm_def_decrypt",
        [("key", "bytes"), ("nonce", "int_list"), ("aad", "int_list"), ("ct", "bytes"),
         ("tagLen", "number")],
        return_expr=var("plain"), stack=ccm_decrypt_body(), x=100, y=y,
    ))

    y += 620
    defs.append(procedure(
        "CCM_Format", "ccm_def_format",
        [("nonce", "int_list"), ("aad", "int_list"), ("aadLen", "number"),
         ("msg", "int_list"), ("tagLen", "number")],
        return_expr=var("body"), stack=ccm_format_body(), x=100, y=y,
    ))

    demo = {
        "blocks": {"languageVersion": 0, "blocks": defs},
        "variables": [{"name": name, "id": vid} for name, vid in VARS],
    }
    return json.dumps(demo, indent=2, ensure_ascii=False) + "\n"


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "demos/procedures/CCM-Encrypt.json"


def main(argv: list[str]) -> int:
    rendered = render()
    if "--check" in argv:
        current = OUT.read_text(encoding="utf-8")
        if current != rendered:
            print(
                f"STALE {OUT.relative_to(ROOT)}：请运行 python3 scripts/build-demo-ccm.py",
                file=sys.stderr,
            )
            return 1
        print(f"CCM_DEMO_CHECK ok {OUT.relative_to(ROOT)}")
        return 0
    OUT.write_text(rendered, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
