# fixture 清单：GB/T 15852.1-2020 附录 B 算法 5（CMAC）示例值

**本目录不是标准正文，是第三方转录的摘录。**采信边界见
`docs/standards/gbt15852-mac/README.md` 的「状态」一节。

- 标准：GB/T 15852.1-2020《信息技术 安全技术 消息鉴别码 第1部分：采用分组密码的机制》
- 对应国际标准：ISO/IEC 9797-1:2011（国标为采标版本）
- 官方记录：https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=2C2CF7FD11D1AA8C666C0E49A2186CBE
- 正文可获取性：官方页面明示「由于涉及版权保护问题，本系统暂不提供在线阅读服务」，本地无原件
- 摘录来源：https://github.com/yaoyuanyylyy/CMacTest 的 `src/test/java/org/yy/mac/YMacTest.java`
  中 `TestData4.testData4`（`test_GBT15852_2020` 用例自称对照附录 B）

## 摘录内容（仅为算法 5 / 填充 4 的两条，其余算法未摘）

| 项 | 值 |
| --- | --- |
| 密钥 K | `0123456789ABCDEFFEDCBA9876543210`（同 GB/T 32907-2016 附录 A.1） |
| 消息 1 | `This is the test message for mac`（32 字节，UTF-8） |
| 消息 1 MAC（Tlen=64） | `692C437100F3B5EE` |
| 消息 2 | `This is the test message `（25 字节，含结尾空格） |
| 消息 2 MAC（Tlen=64） | `4738A6C760B280FC` |

## 复核（本轮实测，两条独立路径）

| 路径 | 消息 1 全 128 位 | 消息 2 全 128 位 |
| --- | --- | --- |
| OpenSSL 4.1.0 `openssl mac -cipher SM4-CBC ... CMAC` | `692C437100F3B5EE2B8ABCEF373D990C` | `4738A6C760B280FC0C8A8AF3886E9F5D` |
| 纯 Python 实现（不经 OpenSSL，见 `experiments/ai-helper-2026-11-14/sm4-cmac-independent-check.py`） | 同上 | 同上 |

两条路径的前 8 字节都等于上表附录值。**该一致性只证明「本实现与这份转录相符」**，
不能证明转录本身忠实于标准原件。

消费者：`tests/unit/cmac-block-contract.test.ts` 的
`matches GB/T 15852.1-2020 Annex B algorithm 5 ...` 两条用例。
