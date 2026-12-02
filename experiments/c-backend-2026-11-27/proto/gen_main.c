/* 由 C 后端原型生成器输出 */
#include <stdio.h>
#include "cc_rt.h"

int main(void) {
  cc_arena arena;
  cc_arena_init(&arena);

  cc_words digest = cc_sha256_compress(&arena, cc_words_make(&arena, (const uint32_t[]){0x6a09e667u,0xbb67ae85u,0x3c6ef372u,0xa54ff53au,0x510e527fu,0x9b05688cu,0x1f83d9abu,0x5be0cd19u}, 8), cc_sha256_pad(&arena, cc_bytes_make(&arena, (const uint8_t[]){0x61u,0x62u,0x63u}, 3)));

  for (size_t i = 0; i < digest.len; i++) printf("%08x", digest.ptr[i]);
  printf("\n");

  cc_arena_free(&arena);
  return 0;
}
