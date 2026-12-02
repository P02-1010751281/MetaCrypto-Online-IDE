/*
 * 切片 0 的「生成产物」对应物：与 demos/SHA256-Atomic-Hash.json 等价的 C 代码。
 *
 * demo 工作区只有三个块：
 *   data_value × 3  →  8 个状态字 + 字节 0x61 0x62 0x63
 *   hash_sha256_pad     →  填充
 *   hash_sha256_compress→  压缩
 * tests.json 登记的期望输出是 "abc" 的 SHA-256 摘要。
 *
 * 这段代码是手写的「生成器应当输出什么」，不是生成器输出。
 * 目的是先证明值模型可编译、可跑、与官方向量一致，再谈写生成器。
 */
#include <stdio.h>

#include "cc_rt.h"

int main(void) {
  cc_arena arena;
  cc_arena_init(&arena);

  /* data_value 块：8 个状态字（FIPS 180-4 §5.3.3 初值） */
  static const uint32_t IV[8] = {0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u,
                                 0xa54ff53au, 0x510e527fu, 0x9b05688cu,
                                 0x1f83d9abu, 0x5be0cd19u};
  static const uint8_t MSG[3] = {0x61u, 0x62u, 0x63u};

  cc_words v = cc_words_make(&arena, IV, 8);
  cc_bytes msg = cc_bytes_make(&arena, MSG, 3);

  cc_bytes padded = cc_sha256_pad(&arena, msg);
  cc_words digest = cc_sha256_compress(&arena, v, padded);

  for (size_t i = 0; i < digest.len; i++) printf("%08x", digest.ptr[i]);
  printf("\n");

  cc_arena_free(&arena);
  return 0;
}
