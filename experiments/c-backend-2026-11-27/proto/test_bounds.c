/*
 * 切片 0 的边界对照：验证 cc_sha256_pad 的长度语义，而不只是「abc 这一条碰巧对」。
 *
 * FIPS 180-4 §5.1.1 的填充边界：
 *   len % 64 == 55  → 恰好补满一个块（+9 字节落在同一块）
 *   len % 64 == 56  → 必须多占一个块（消息 + 0x80 + 8 字节长度 > 64）
 *   len == 0        → 仍产生一个完整块
 * 这三处是「长度从哪来」最容易写错的地方。
 */
#include <stdio.h>
#include <string.h>

#include "cc_rt.h"

static const uint32_t IV[8] = {0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u,
                               0xa54ff53au, 0x510e527fu, 0x9b05688cu,
                               0x1f83d9abu, 0x5be0cd19u};

static void hash(cc_arena *a, const uint8_t *msg, size_t len, uint32_t out[8]) {
  cc_bytes m = cc_bytes_make(a, msg, len);
  cc_words v = cc_words_make(a, IV, 8);
  cc_bytes padded = cc_sha256_pad(a, m);
  /* 分块压缩：pad 后的长度一定是 64 的倍数 */
  size_t nblocks = padded.len / 64u;
  cc_words state = v;
  for (size_t i = 0; i < nblocks; i++) {
    cc_bytes one;
    one.ptr = padded.ptr + i * 64u;
    one.len = 64u;
    state = cc_sha256_compress(a, state, one);
  }
  for (int i = 0; i < 8; i++) out[i] = state.ptr[i];
}

static void print_hash(const char *label, const uint32_t h[8]) {
  printf("%s ", label);
  for (int i = 0; i < 8; i++) printf("%08x", h[i]);
  printf("\n");
}

int main(void) {
  cc_arena arena;
  cc_arena_init(&arena);

  uint32_t h[8];

  /* FIPS 180-4 附录 B.1: "abc" */
  hash(&arena, (const uint8_t *)"abc", 3, h);
  print_hash("abc                ", h);

  /* FIPS 180-4 附录 B.2: 56 字节，len%64==56 → 两个块 */
  const char *b2 =
      "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
  hash(&arena, (const uint8_t *)b2, strlen(b2), h);
  print_hash("56-byte (B.2)      ", h);

  /* 55 字节：len%64==55，恰好补满一块 */
  char b55[56];
  memset(b55, 'a', 55);
  b55[55] = '\0';
  hash(&arena, (const uint8_t *)b55, 55, h);
  print_hash("55-byte            ", h);

  /* 空消息 */
  hash(&arena, (const uint8_t *)"", 0, h);
  print_hash("empty              ", h);

  /* 64 字节：正好一块，pad 后两块 */
  char b64[65];
  memset(b64, 'a', 64);
  b64[64] = '\0';
  hash(&arena, (const uint8_t *)b64, 64, h);
  print_hash("64-byte            ", h);

  cc_arena_free(&arena);
  return 0;
}
