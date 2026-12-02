/*
 * cc_mulhi_u64 的正确性验证。
 *
 * 判据不能是「看起来对」：用随机与边界样本，与 __int128 独立算出的结果逐位比对。
 * 注意：__int128 只出现在这个**测试**里作为参照，产品路径不用它。
 */
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>

#include "cc_wide.h"

/* 参照实现：用 __int128（仅测试用） */
static uint64_t ref_mulhi(uint64_t a, uint64_t b) {
  return (uint64_t)(((unsigned __int128)a * (unsigned __int128)b) >> 64);
}

static uint64_t rng_state = 0x9E3779B97F4A7C15ULL;
static uint64_t rng(void) {
  rng_state ^= rng_state << 13;
  rng_state ^= rng_state >> 7;
  rng_state ^= rng_state << 17;
  return rng_state;
}

int main(void) {
  long fails = 0, n = 0;
  uint64_t edge[] = {0, 1, 2, 0xFFFFFFFFULL, 0x100000000ULL, 0x7FFFFFFFULL,
                     0x80000000ULL, 0xFFFFFFFFFFFFFFFFULL, 0x8000000000000000ULL,
                     0x7FFFFFFFFFFFFFFFULL};
  int ne = (int)(sizeof(edge) / sizeof(edge[0]));

  /* 边界两两组合 */
  for (int i = 0; i < ne; i++) {
    for (int j = 0; j < ne; j++) {
      uint64_t got = cc_mulhi_u64(edge[i], edge[j]);
      uint64_t want = ref_mulhi(edge[i], edge[j]);
      n++;
      if (got != want) {
        if (fails < 5) printf("edge fail %016llx * %016llx: got %016llx want %016llx\n",
                              (unsigned long long)edge[i], (unsigned long long)edge[j],
                              (unsigned long long)got, (unsigned long long)want);
        fails++;
      }
    }
  }

  /* 随机 200 万组 */
  for (long k = 0; k < 2000000; k++) {
    uint64_t a = rng(), b = rng();
    uint64_t got = cc_mulhi_u64(a, b);
    uint64_t want = ref_mulhi(a, b);
    n++;
    if (got != want) {
      if (fails < 5) printf("rand fail %016llx * %016llx: got %016llx want %016llx\n",
                            (unsigned long long)a, (unsigned long long)b,
                            (unsigned long long)got, (unsigned long long)want);
      fails++;
    }
  }

  /* 高位全 1 的对抗样本 */
  for (long k = 0; k < 200000; k++) {
    uint64_t a = rng() | 0xFFFFFFFF00000000ULL;
    uint64_t b = rng() | 0xFFFFFFFF00000000ULL;
    uint64_t got = cc_mulhi_u64(a, b);
    uint64_t want = ref_mulhi(a, b);
    n++;
    if (got != want) fails++;
  }

  printf("cc_mulhi_u64: %ld 组，失败 %ld\n", n, fails);
  return fails == 0 ? 0 : 1;
}
