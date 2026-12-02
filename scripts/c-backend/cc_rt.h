/*
 * C 后端值模型原型（切片 0：SHA-256 官方向量）
 *
 * 目的：验证「Blockly → C」能不能在不伪造语义的前提下落地。三个待验问题：
 *   1. 变长 Bytes / IntList 的长度从哪来；
 *   2. 表达式块的产物生命周期怎么管（C 没有 GC）；
 *   3. 256 bit 以内整数能否用原生类型表达，不引 bignum。
 *
 * 值模型：
 *   - Bytes / IntList 都降到「头 + 数据」：cc_bytes{ptr,len}、cc_words{ptr,len}。
 *   - 内存只走 arena：每次生成代码入口开一个 cc_arena，块函数从 arena 取，
 *     函数结束统一释放。表达式块因此**不得**返回指向栈的指针。
 *   - 长度随值走，不在块契约里猜。
 *
 * 这不是产品代码，只用于验证语义可行性。
 */
#ifndef CC_RT_H
#define CC_RT_H

#include <stddef.h>
#include <stdint.h>
#include <string.h>

/* ── arena ───────────────────────────────────────────────── */

typedef struct cc_arena_block {
  struct cc_arena_block *next;
  size_t used;
  size_t cap;
  unsigned char data[];
} cc_arena_block;

typedef struct {
  cc_arena_block *head;
} cc_arena;

void cc_arena_init(cc_arena *a);
void *cc_alloc(cc_arena *a, size_t n);
void cc_arena_free(cc_arena *a);

/* ── 值类型 ──────────────────────────────────────────────── */

/** Blockly `Bytes`：字节序列，长度随值走。 */
typedef struct {
  uint8_t *ptr;
  size_t len;
} cc_bytes;

/** Blockly `IntList`：此处仅用于 8×uint32 的状态字；长度随值走。 */
typedef struct {
  uint32_t *ptr;
  size_t len;
} cc_words;

/**
 * Blockly `IntList` 的通用容器：有符号 32-bit。
 *
 * 为什么和 `cc_words` 分开而不是共用：`IntList` 在 C 里没有单一存储类。`hash_sha256_compress`
 * 的 V 槽位要 8 个状态字并依赖 `>>` 位运算，必须 `uint32_t`；而 `lll_reduce` 这类块的输出
 * 实测含负数（`[3,1,0,1,2,5,0,1,7] → [-1,-1,2,4,2,-2,9,6,1]`），必须 `int32_t`。
 * 容器类型由接收槽位的期望形状决定，不用一个「够用就好」的类去冒充两种语义。
 */
typedef struct {
  int32_t *ptr;
  size_t len;
} cc_ints;

cc_bytes cc_bytes_make(cc_arena *a, const uint8_t *src, size_t len);
cc_words cc_words_make(cc_arena *a, const uint32_t *src, size_t len);
cc_ints cc_ints_make(cc_arena *a, const int32_t *src, size_t len);

/** 失败统一走这里：C 侧不静默截断、不返回部分结果。 */
void cc_fail(const char *msg);

/* ── SHA-256（FIPS 180-4）切片用到的两个函数 ──────────────── */

/**
 * FIPS 180-4 §5.1.1：填充。
 *
 * 输入按 Bytes 语义接受任意长度，输出长度是 64 的倍数。
 * Python/JS 生成器里这段是内嵌闭包；C 侧同样内嵌成静态函数。
 */
cc_bytes cc_sha256_pad(cc_arena *a, cc_bytes msg);

/**
 * FIPS 180-4 §6.2.2：压缩函数。
 *
 * `v` 是 8 个 32-bit 状态字，`block` 是填充后的 512-bit 块（64 字节）。
 * 返回新的 8 个状态字。参数不合法时 cc_fail，不返回部分结果。
 */
cc_words cc_sha256_compress(cc_arena *a, cc_words v, cc_bytes block);

#endif /* CC_RT_H */
