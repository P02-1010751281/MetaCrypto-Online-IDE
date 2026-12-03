#!/usr/bin/env python3
"""从 Demo 生成 5 个分组模式模板的预填 state（proc_mode_ecb/cbc/ctr/gcm/ccm）。

与 hash 模板同一条路线：预填不是手写块图，而是 Demo 里的原子组合图。差别在于
Mode-ECB/CBC/CTR 的 Demo **没有参数**（data/key/iv/nonce 是过程内 data_value 常量），
本脚本做三件事把它们参数化：

  1. 删掉参数常量的 `variables_set`（data/key/iv/nonce），让同名变量由模板参数提供；
  2. 按 NIST SP 800-38A §5.2「输入须为分组长度正整数倍」去掉 Demo 的补零语句，
     把 `padded` 的引用改回 `data`，并在开头插两条守卫（空输入 / 非整块 → `ctrl_abort`）；
  3. 其余语句链、循环体、返回表达式逐字保留。

CTR 不做补零也无需整块守卫（§6.5 允许末块部分），只去掉参数常量。
GCM 的 Demo 本来就有 4 个参数，body/RETURN 原样使用（SP 800-38D §7.1）。
CCM 的 Demo 有 5 个参数（key/nonce/aad/msg/tagLen，SP 800-38C §5.1/§6.1），主过程
`CCM_Encrypt` 不含参数常量语句，body/RETURN 原样使用；demo 里的 B0/AAD 前缀等辅助过程
不被主过程调用，因此不进入模板。

用法：python3 scripts/build-mode-template-prefill.py  # 就地重写 mode-prefill.ts
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/blocks/procedure/mode-prefill.ts"

HEADER = '''/**
 * 分组模式模板预填（由 scripts/build-mode-template-prefill.py 从 Demo 生成，勿手改）
 *
 * 四个模板都不再预填已退役的复合块（mode_ecb_encrypt 等），而是预填 Demo 里的原子组合：
 *   ECB  SP 800-38A §6.1：C_i = CIPH_K(P_i)
 *   CBC  SP 800-38A §6.2：C_i = CIPH_K(P_i ⊕ C_{i-1})，C_0 = IV
 *   CTR  SP 800-38A §6.5：O_j = CIPH_K(T_j)，C_j = P_j ⊕ O_j
 *   GCM  SP 800-38D §7.1：H → J0 → GCTR → GHASH → T，返回 C‖T（t=128）
 *   CCM  SP 800-38C §6.1：CBC-MAC（B0 在块内构造）→ 掩码 S0 → CTR → 截断标签，返回 C‖T（t 由参数给定）
 *
 * ECB/CBC 按 §5.2「明文位数须为分组长度 b 的正整数倍」处理：不替调用方补零，
 * 空输入或非整块输入由 `ctrl_abort` 直接中止——填充是调用方的责任（pad_pkcs7 / pad_zero），
 * 不属于 SP 800-38A 正文定义的模式运算。
 */
'''


def load_demo(name: str, index: int = 0) -> tuple[dict, dict[str, str]]:
    data = json.loads((ROOT / "demos/procedures" / name).read_text(encoding="utf-8"))
    id2name = {item["id"]: item["name"] for item in (data.get("variables") or [])}
    return data["blocks"]["blocks"][index], id2name


def load_proc(name: str, proc_name: str) -> tuple[dict, dict[str, str]]:
    """按过程名取 Demo 里的某个 procedures_defreturn。

    CCM Demo 有 8 个过程，模板只取主过程 `CCM_Encrypt`；按顶层数组下标取会在 Demo
    增删辅助过程时静默拿到别的过程，所以按 NAME 字段取。
    """
    data = json.loads((ROOT / "demos/procedures" / name).read_text(encoding="utf-8"))
    id2name = {item["id"]: item["name"] for item in (data.get("variables") or [])}
    for block in data["blocks"]["blocks"]:
        if (block.get("fields") or {}).get("NAME") == proc_name:
            return block, id2name
    raise SystemExit(f"{name}: 未找到过程 {proc_name}")


def var_name(field) -> str | None:
    if isinstance(field, dict):
        return field.get("name")
    return field


def convert(node: dict, id2name: dict[str, str], rename: dict[str, str]) -> dict:
    """Demo 节点 → 序列化 state：变量引用改成「id=名字」，可选改名，丢 id。"""
    out: dict = {"type": node["type"]}
    fields = {}
    for key, value in (node.get("fields") or {}).items():
        if key == "VAR" and isinstance(value, dict):
            name = id2name.get(value.get("id"), value.get("name"))
            name = rename.get(name, name)
            fields[key] = {"id": name, "name": name}
        else:
            fields[key] = value
    if fields:
        out["fields"] = fields
    inputs = {}
    for name, value in (node.get("inputs") or {}).items():
        entry: dict = {}
        if "block" in value:
            entry["block"] = convert(value["block"], id2name, rename)
        elif "shadow" in value:
            entry["shadow"] = convert(value["shadow"], id2name, rename)
        inputs[name] = entry
    if inputs:
        out["inputs"] = inputs
    if "next" in node:
        out["next"] = {"block": convert(node["next"]["block"], id2name, rename)}
    return out


def statements(proc: dict) -> list[dict]:
    out = []
    node = (proc.get("inputs") or {}).get("STACK", {}).get("block")
    while node:
        out.append(node)
        node = (node.get("next") or {}).get("block")
    return out


def assigned_name(statement: dict, id2name: dict[str, str]) -> str | None:
    """语句赋值的变量名：Demo 的 VAR 字段只带 id，必须查 variables 清单。"""
    if statement.get("type") != "variables_set":
        return None
    field = (statement.get("fields") or {}).get("VAR")
    if isinstance(field, dict):
        return id2name.get(field.get("id"))
    return field


def var_get(name: str) -> dict:
    return {"type": "variables_get", "fields": {"VAR": {"id": name, "name": name}}}


def num(value: str) -> dict:
    return {"type": "math_number", "fields": {"NUM": str(value)}}


def abort(message: str) -> dict:
    return {"type": "ctrl_abort", "fields": {"MESSAGE": message}}


def guard(condition: dict, message: str) -> dict:
    return {
        "type": "controls_if",
        "inputs": {"IF0": {"block": condition}, "DO0": {"block": abort(message)}},
    }


def length_of(name: str) -> dict:
    return {"type": "data_byte_length", "inputs": {"X": {"block": var_get(name)}}}


def compare_not_equal(left: dict, right: dict) -> dict:
    return {
        "type": "logic_compare",
        "fields": {"OP": "NEQ"},
        "inputs": {"A": {"block": left}, "B": {"block": right}},
    }


def compare_equal(left: dict, right: dict) -> dict:
    return {
        "type": "logic_compare",
        "fields": {"OP": "EQ"},
        "inputs": {"A": {"block": left}, "B": {"block": right}},
    }


def module_not_zero(name: str, size: int) -> dict:
    return compare_not_equal(
        {"type": "math_modulo", "inputs": {"DIVIDEND": {"block": length_of(name)}, "DIVISOR": {"block": num(size)}}},
        num("0"),
    )


ECB_EMPTY = "ECB: input must be a positive whole number of 16-byte blocks (NIST SP 800-38A §5.2)"
ECB_ALIGN = "ECB: input length must be a multiple of 16 bytes (NIST SP 800-38A §5.2)"
CBC_EMPTY = "CBC: input must be a positive whole number of 16-byte blocks (NIST SP 800-38A §5.2)"
CBC_ALIGN = "CBC: input length must be a multiple of 16 bytes (NIST SP 800-38A §5.2)"
ENC_EMPTY = "encrypt: input must be a positive whole number of 16-byte blocks (NIST SP 800-38A §5.2)"
ENC_ALIGN = "encrypt: input length must be a multiple of 16 bytes (NIST SP 800-38A §5.2)"
DEC_EMPTY = "decrypt: input must be a positive whole number of 16-byte blocks (NIST SP 800-38A §5.2)"
DEC_ALIGN = "decrypt: input length must be a multiple of 16 bytes (NIST SP 800-38A §5.2)"


def build_chain(proc: dict, id2name: dict[str, str], drop_vars: set[str],
                rename: dict[str, str], guards: list[dict]) -> dict:
    """丢掉参数常量语句与补零语句，其余语句链照 Demo 保留，最后把守卫接到链首。"""
    kept: list[dict] = []
    for statement in statements(proc):
        var = assigned_name(statement, id2name)
        if var in drop_vars:
            continue
        kept.append(convert(statement, id2name, rename))
    chain: list[dict] = list(guards)
    chain.extend(kept)
    for index in range(len(chain) - 1):
        chain[index]["next"] = {"block": chain[index + 1]}
    return chain[0]


def build_mode(name: str, param_vars: set[str], drop_padded: bool, guards: list[dict]) -> dict:
    proc, id2name = load_demo(f"{name}.json")
    rename = {"padded": "data"} if drop_padded else {}
    drop = set(param_vars) | ({"padded"} if drop_padded else set())
    return build_chain(proc, id2name, drop, rename, guards)


def assert_quote_free(value) -> None:
    """state 里的字符串值不得含引号——单引号改写依赖这一点。"""
    if isinstance(value, str):
        assert '"' not in value and "'" not in value, f"字符串含引号: {value}"
    elif isinstance(value, dict):
        for key, item in value.items():
            assert_quote_free(key)
            assert_quote_free(item)
    elif isinstance(value, list):
        for item in value:
            assert_quote_free(item)


def main() -> None:
    ecb = build_mode(
        "Mode-ECB", {"data", "key"}, True,
        [
            guard(compare_equal(length_of("data"), num("0")), ECB_EMPTY),
            guard(module_not_zero("data", 16), ECB_ALIGN),
        ],
    )
    cbc = build_mode(
        "Mode-CBC", {"data", "key", "iv"}, True,
        [
            guard(compare_equal(length_of("data"), num("0")), CBC_EMPTY),
            guard(module_not_zero("data", 16), CBC_ALIGN),
        ],
    )
    ctr = build_mode("Mode-CTR", {"data", "key", "nonce"}, False, [])

    # 通用加/解密模板：同一份 Mode-ECB Demo 的两个过程（ECB / ECB_DECRYPT），
    # 把 data 常量换成模板参数 message / ciphertext。
    enc_proc, enc_vars = load_demo("Mode-ECB.json", 0)
    dec_proc, dec_vars = load_demo("Mode-ECB.json", 1)
    crypto_encrypt = build_chain(
        enc_proc, enc_vars, {"data", "key", "padded"},
        {"padded": "message", "data": "message"},
        [
            guard(compare_equal(length_of("message"), num("0")), ENC_EMPTY),
            guard(module_not_zero("message", 16), ENC_ALIGN),
        ],
    )
    crypto_decrypt = build_chain(
        dec_proc, dec_vars, {"data", "key"}, {"data": "ciphertext"},
        [
            guard(compare_equal(length_of("ciphertext"), num("0")), DEC_EMPTY),
            guard(module_not_zero("ciphertext", 16), DEC_ALIGN),
        ],
    )

    gcm_proc, gcm_vars = load_demo("GCM-Encrypt.json")
    gcm_body = convert((gcm_proc["inputs"])["STACK"]["block"], gcm_vars, {})
    gcm_return = convert((gcm_proc["inputs"])["RETURN"]["block"], gcm_vars, {})

    # CCM（SP 800-38C §6.1）：主过程 CCM_Encrypt 的原子组合——CBC-MAC（B0 在块内）→ 掩码 S0 → CTR → C‖T。
    # 参数由模板提供（key/nonce/aad/msg/tagLen），主过程里没有参数常量语句，因此 body/RETURN 原样搬运。
    ccm_proc, ccm_vars = load_proc("CCM-Encrypt.json", "CCM_Encrypt")
    ccm_params = {p["name"] for p in (ccm_proc.get("extraState") or {}).get("params") or []}
    shadowed = ccm_params & {assigned_name(s, ccm_vars) for s in statements(ccm_proc)}
    if shadowed:
        raise SystemExit(f"CCM_Encrypt 里出现参数常量赋值，模板参数会被覆盖: {sorted(shadowed)}")
    ccm_body = convert((ccm_proc["inputs"])["STACK"]["block"], ccm_vars, {})
    ccm_return = convert((ccm_proc["inputs"])["RETURN"]["block"], ccm_vars, {})

    acc_return = var_get("acc")
    states = [
        ("MODE_ECB_BODY_STATE", ecb),
        ("MODE_ECB_RETURN_STATE", acc_return),
        ("MODE_CBC_BODY_STATE", cbc),
        ("MODE_CBC_RETURN_STATE", acc_return),
        ("MODE_CTR_BODY_STATE", ctr),
        ("MODE_CTR_RETURN_STATE", acc_return),
        ("MODE_GCM_BODY_STATE", gcm_body),
        ("MODE_GCM_RETURN_STATE", gcm_return),
        ("MODE_CCM_BODY_STATE", ccm_body),
        ("MODE_CCM_RETURN_STATE", ccm_return),
        ("CRYPTO_ENCRYPT_BODY_STATE", crypto_encrypt),
        ("CRYPTO_ENCRYPT_RETURN_STATE", acc_return),
        ("CRYPTO_DECRYPT_BODY_STATE", crypto_decrypt),
        ("CRYPTO_DECRYPT_RETURN_STATE", acc_return),
    ]
    lines = [HEADER]
    for const, state in states:
        assert_quote_free(state)
        payload = json.dumps(state, ensure_ascii=False, separators=(", ", ": "))
        lines.append(f"export const {const}: unknown = {payload.replace(chr(34), chr(39))};\n")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
