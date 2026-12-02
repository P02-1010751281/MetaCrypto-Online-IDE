#!/usr/bin/env python3
"""从 Demo 工作区生成 hash 类模板的预填 state（proc_sha256_hash / proc_sm3_hash）。

模板不再是「一个 padding 块」的壳：SHA-256 与 SM3 的模板预填直接取自
`demos/procedures/SHA256-Hash.json` 与 `demos/procedures/SM3-Hash.json` 的
procedure 本体，因此模板拖出后与已登记的原子组合工作区同构。

转换规则（只改引用方式，不改结构）：
  * 丢掉 block id —— 注入时由 Blockly 重新分配，避免与工作区内既有 id 冲突；
  * 变量引用 `VAR: {id}` 改写成 `VAR: {id: 名字, name: 名字}`——模板预填按名字建变量
    （与 `encaps-prefill.ts` 同一约定），Demo 里的随机 id 不可复用；
  * 参数变量按 `--param-remap` 改名，让模板自己的参数名（如 `msg`）接管 Demo 的参数
    （如 `message`）；
  * 其余 type / fields / inputs / next 原样保留。

用法：python3 scripts/build-hash-template-prefill.py  # 就地重写 hash-prefill.ts
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/blocks/procedure/hash-prefill.ts"

HEADER = '''/**
 * SHA-256 / SM3 模板预填（由 scripts/build-hash-template-prefill.py 从 Demo 生成，勿手改）
 *
 * 这两个模板以前只预填一个 padding 块，名为 Hash 却返回填充后的消息。现在预填的是
 * `demos/procedures/SHA256-Hash.json` 与 `demos/procedures/SM3-Hash.json` 的同一张原子组合图：
 *   SHA-256：pad → 分块计数 → IV(WORDS32) → 逐块 {schedule → compress} → hash_state_to_bytes
 *   SM3：compress(V=IV, W=pad(msg))——该压缩块内部完成扩展与 64 轮
 * 结构取自 Demo、不是新写的算法；模板检查用已知答案驱动（"abc" 的摘要）验证，而不只是冒烟。
 */
'''


def assert_quote_free(value) -> None:
    """模板 state 里的字符串值不得含引号——否则单引号改写会破坏字面量。"""
    if isinstance(value, str):
        assert '"' not in value and "'" not in value, f"字符串含引号: {value}"
    elif isinstance(value, dict):
        for key, item in value.items():
            assert_quote_free(key)
            assert_quote_free(item)
    elif isinstance(value, list):
        for item in value:
            assert_quote_free(item)


def convert_input(value: dict, id2name: dict[str, str], remap: dict[str, str]) -> dict:
    out: dict = {}
    if "block" in value:
        # 有真实块时丢掉影子块：连接的输入会替换影子，留着会让「预填块集合」计数不一致
        out["block"] = convert(value["block"], id2name, remap)
    elif "shadow" in value:
        out["shadow"] = convert(value["shadow"], id2name, remap)
    return out


def convert(node: dict, id2name: dict[str, str], remap: dict[str, str]) -> dict:
    out: dict = {}
    if "type" in node:
        out["type"] = node["type"]
    fields = {}
    for key, value in (node.get("fields") or {}).items():
        if key == "VAR":
            if isinstance(value, dict):
                # 变量引用（variables_get/set）：Demo 里是随机 id，改写成 id=名字 的引用形式。
                # 没有 variables 清单的 Demo（SM3）只有参数 id，直接按 id 改名。
                name = id2name.get(value["id"]) or value.get("name") or value["id"]
                name = remap.get(name, name)
                fields[key] = {"id": name, "name": name}
            else:
                # 纯文本变量名（如 ctrl_iterate 的 VAR 是 FieldTextInput）：保持字符串
                fields[key] = remap.get(str(value), str(value))
        else:
            fields[key] = value
    if fields:
        out["fields"] = fields
    inputs = {name: convert_input(value, id2name, remap) for name, value in (node.get("inputs") or {}).items()}
    if inputs:
        out["inputs"] = inputs
    if "next" in node:
        out["next"] = {"block": convert(node["next"]["block"], id2name, remap)}
    if "extraState" in node:
        out["extraState"] = node["extraState"]
    return out


def load_demo(name: str) -> tuple[dict, dict[str, str]]:
    data = json.loads((ROOT / "demos/procedures" / name).read_text(encoding="utf-8"))
    id2name = {item["id"]: item["name"] for item in data.get("variables") or []}
    procedure = data["blocks"]["blocks"][0]
    return procedure, id2name


def main() -> None:
    sha_proc, sha_vars = load_demo("SHA256-Hash.json")
    sm3_proc, sm3_vars = load_demo("SM3-Hash.json")

    sha_body = convert(
        sha_proc["inputs"]["STACK"]["block"], sha_vars, {"message": "msg"}
    )
    sha_return = convert(
        sha_proc["inputs"]["RETURN"]["block"], sha_vars, {"message": "msg"}
    )
    # SM3 Demo 的 RETURN 直接是 compress(V=IV, W=pad(msg))；参数名两者都叫 msg。
    # SM3 Demo 没有 variables 清单，参数只有 id `param_msg`；模板参数名是 `msg`。
    sm3_return = convert(sm3_proc["inputs"]["RETURN"]["block"], sm3_vars, {"param_msg": "msg"})

    blocks = [
        ("SHA256_HASH_BODY_STATE", sha_body),
        ("SHA256_HASH_RETURN_STATE", sha_return),
        ("SM3_HASH_RETURN_STATE", sm3_return),
    ]
    lines = [HEADER]
    for const, state in blocks:
        payload = json.dumps(state, ensure_ascii=False, separators=(", ", ": "))
        # ESLint `quotes: single`：字符串值里没有引号字符时，JSON 的每个双引号都是分隔符，
        # 直接换成单引号即可；一旦出现引号就报错，避免生成被转义污染的源码。
        assert_quote_free(state)
        payload = payload.replace('"', "'")
        lines.append(f"export const {const}: unknown = {payload};\n")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
