# fixture 清单：旧版生成代码

**不要手改本目录的 `.py`。**它们由 `experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh`
从固定提交重新生成；改动后跑该脚本并同步本表。

- 来源提交：`26c3a0816fe28d087d097d975c7b362a2205c6f8`（`b0d691c~1`，去重前）
- 生成方式：该 worktree 内用 `pythonGenerator.workspaceToCode` 跑对应 demo
- 重生成校验：`LEGACY_OUT_DIR=/tmp/cc-regen bash …/regenerate.sh`，再与本目录逐文件比 sha256

| 文件 | 字节 | sha256 | 来源 demo |
| --- | ---: | --- | --- |
| `ECDH.py` | 1808 | `96bf6c4aaad7b3d6a0e7abdc495d2e135ea14766f0df667c0ec0b158f33be9fe` | `demos/procedures/ECDH.json` |
| `ECDSA.py` | 4807 | `5d9a76249408f330d3762bf2565c7eee071066f06a431694a7e1213eb5d2476e` | `demos/procedures/ECDSA.json` |
| `Falcon-1024-Verify.py` | 9831 | `622857bf823cee05efbe2953350213543024afdfe05e76a845f5aa9ccef60c95` | `demos/procedures/Falcon-1024-Verify.json` |
| `Falcon-FullChain.py` | 51404 | `879689d89621ef90bfbe0fd6df9bb80e784d453782f2af69bdb418a04730339e` | `demos/procedures/Falcon-FullChain.json` |
| `Falcon-SamplerZ.py` | 7070 | `e5fdf01eeffa60632a70616a525cd99ec21965744126a004138631ce8d5f0566` | `demos/procedures/Falcon-SamplerZ.json` |

消费者：`tests/unit/ai-helper-reverse-legacy-closures.test.ts`。
