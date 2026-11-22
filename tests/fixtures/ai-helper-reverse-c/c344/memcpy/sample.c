/*
 * C3.44 样本：memcpy 的定长字节拷贝。
 *
 * 覆盖五种形态：
 *   1. 目标整段（`memcpy(out, a, HALF)`）
 *   2. 目标带字面量偏移（`memcpy(out + HALF, b, HALF)`）
 *   3. 源带字面量偏移（`memcpy(hi, src + HALF, HALF)`）
 *   4. 两侧都带偏移（`memcpy(dst + HALF, src + HALF, HALF)`）
 *   5. 局部数组作目标（C 里未初始化，块模型按全 0 初值 + 循环覆盖）
 */
#include <stdint.h>
#include <string.h>

#define N 8
#define HALF 4

void pack(uint8_t out[N], const uint8_t a[HALF], const uint8_t b[HALF]) {
  memcpy(out, a, HALF);
  memcpy(out + HALF, b, HALF);
}

void split(const uint8_t src[N], uint8_t lo[HALF], uint8_t hi[HALF]) {
  memcpy(lo, src, HALF);
  memcpy(hi, src + HALF, HALF);
}

void double_off(uint8_t dst[N], const uint8_t src[N]) {
  memcpy(dst + HALF, src + HALF, HALF);
  memcpy(dst, src, HALF);
}

int local_copy(const uint8_t a[HALF], const uint8_t b[HALF]) {
  uint8_t buf[N];
  memcpy(buf, a, HALF);
  memcpy(buf + HALF, b, HALF);
  return buf[0] + buf[HALF];
}

int checksum(const uint8_t buf[N]) {
  int i, s = 0;
  for (i = 0; i < N; i++) s += buf[i];
  return s;
}
