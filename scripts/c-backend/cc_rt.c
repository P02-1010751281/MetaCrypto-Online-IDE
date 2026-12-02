/*
 * C 后端原型运行时实现（切片 0：SHA-256）。
 * 见 cc_rt.h 的设计说明。这里是「生成器会把这段内嵌进产物」的对应物。
 */
#include "cc_rt.h"

#include <stdio.h>
#include <stdlib.h>

/* ── arena ───────────────────────────────────────────────── */

#define CC_ARENA_BLOCK (1u << 16)

void cc_arena_init(cc_arena *a) { a->head = NULL; }

void *cc_alloc(cc_arena *a, size_t n) {
  if (n == 0) n = 1;
  /* 8 字节对齐，避免 uint32_t / uint64_t 落在非对齐地址上。 */
  n = (n + 7u) & ~(size_t)7u;
  cc_arena_block *b = a->head;
  if (b == NULL || b->cap - b->used < n) {
    size_t cap = n > CC_ARENA_BLOCK ? n : CC_ARENA_BLOCK;
    cc_arena_block *nb = (cc_arena_block *)malloc(sizeof(cc_arena_block) + cap);
    if (nb == NULL) cc_fail("arena allocation failed");
    nb->next = a->head;
    nb->used = 0;
    nb->cap = cap;
    a->head = nb;
    b = nb;
  }
  void *p = b->data + b->used;
  b->used += n;
  return p;
}

void cc_arena_free(cc_arena *a) {
  cc_arena_block *b = a->head;
  while (b != NULL) {
    cc_arena_block *next = b->next;
    free(b);
    b = next;
  }
  a->head = NULL;
}

/* ── 值构造 ──────────────────────────────────────────────── */

cc_bytes cc_bytes_make(cc_arena *a, const uint8_t *src, size_t len) {
  cc_bytes out;
  out.ptr = (uint8_t *)cc_alloc(a, len ? len : 1);
  out.len = len;
  if (len != 0 && src != NULL) memcpy(out.ptr, src, len);
  return out;
}

cc_words cc_words_make(cc_arena *a, const uint32_t *src, size_t len) {
  cc_words out;
  out.ptr = (uint32_t *)cc_alloc(a, (len ? len : 1) * sizeof(uint32_t));
  out.len = len;
  if (len != 0 && src != NULL) memcpy(out.ptr, src, len * sizeof(uint32_t));
  return out;
}

cc_ints cc_ints_make(cc_arena *a, const int32_t *src, size_t len) {
  cc_ints out;
  out.ptr = (int32_t *)cc_alloc(a, (len ? len : 1) * sizeof(int32_t));
  out.len = len;
  if (len != 0 && src != NULL) memcpy(out.ptr, src, len * sizeof(int32_t));
  return out;
}

void cc_fail(const char *msg) {
  fprintf(stderr, "crypto block error: %s\n", msg);
  exit(1);
}

/* ── SHA-256 常量（FIPS 180-4 §4.2.2）────────────────────── */

static const uint32_t CC_SHA256_K[64] = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u,
    0x923f82a4u, 0xab1c5ed5u, 0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u,
    0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u, 0xe49b69c1u, 0xefbe4786u,
    0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u,
    0x06ca6351u, 0x14292967u, 0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u,
    0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u, 0xa2bfe8a1u, 0xa81a664bu,
    0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au,
    0x5b9cca4fu, 0x682e6ff3u, 0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u,
    0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u};

static uint32_t cc_rotr32(uint32_t x, unsigned n) {
  return (x >> n) | (x << (32u - n));
}

/* FIPS 180-4 §5.1.1 填充：先补 0x80，再补零到 448 mod 512，最后 8 字节大端长度。 */
cc_bytes cc_sha256_pad(cc_arena *a, cc_bytes msg) {
  size_t bitlen = msg.len * 8u;
  /* 目标长度：最小 k 使 (len + 1 + k + 8) % 64 == 0 */
  size_t pad_len = 64u - ((msg.len + 9u) % 64u);
  if (pad_len == 64u) pad_len = 0;
  size_t total = msg.len + 1u + pad_len + 8u;
  uint8_t *buf = (uint8_t *)cc_alloc(a, total);
  memcpy(buf, msg.ptr, msg.len);
  buf[msg.len] = 0x80u;
  memset(buf + msg.len + 1u, 0, pad_len);
  for (int i = 0; i < 8; i++) {
    buf[total - 1u - (size_t)i] = (uint8_t)((bitlen >> (8u * (unsigned)i)) & 0xFFu);
  }
  cc_bytes out;
  out.ptr = buf;
  out.len = total;
  return out;
}

/* FIPS 180-4 §6.2.2 压缩函数。 */
cc_words cc_sha256_compress(cc_arena *a, cc_words v, cc_bytes block) {
  if (v.len != 8) cc_fail("SHA-256 compression state must contain 8 words");
  if (block.len != 64) cc_fail("SHA-256 compression block must contain 64 bytes");

  uint32_t w[64];
  for (int j = 0; j < 16; j++) {
    w[j] = ((uint32_t)block.ptr[4 * j] << 24) |
           ((uint32_t)block.ptr[4 * j + 1] << 16) |
           ((uint32_t)block.ptr[4 * j + 2] << 8) |
           (uint32_t)block.ptr[4 * j + 3];
  }
  for (int j = 16; j < 64; j++) {
    uint32_t s0 = cc_rotr32(w[j - 15], 7) ^ cc_rotr32(w[j - 15], 18) ^ (w[j - 15] >> 3);
    uint32_t s1 = cc_rotr32(w[j - 2], 17) ^ cc_rotr32(w[j - 2], 19) ^ (w[j - 2] >> 10);
    w[j] = w[j - 16] + s0 + w[j - 7] + s1;
  }

  uint32_t h[8];
  for (int i = 0; i < 8; i++) h[i] = v.ptr[i];

  for (int i = 0; i < 64; i++) {
    uint32_t s1 = cc_rotr32(h[4], 6) ^ cc_rotr32(h[4], 11) ^ cc_rotr32(h[4], 25);
    uint32_t ch = (h[4] & h[5]) ^ ((~h[4]) & h[6]);
    uint32_t t1 = h[7] + s1 + ch + CC_SHA256_K[i] + w[i];
    uint32_t s0 = cc_rotr32(h[0], 2) ^ cc_rotr32(h[0], 13) ^ cc_rotr32(h[0], 22);
    uint32_t maj = (h[0] & h[1]) ^ (h[0] & h[2]) ^ (h[1] & h[2]);
    uint32_t t2 = s0 + maj;
    h[7] = h[6];
    h[6] = h[5];
    h[5] = h[4];
    h[4] = h[3] + t1;
    h[3] = h[2];
    h[2] = h[1];
    h[1] = h[0];
    h[0] = t1 + t2;
  }

  uint32_t out[8];
  for (int i = 0; i < 8; i++) out[i] = h[i] + v.ptr[i];
  return cc_words_make(a, out, 8);
}
