/*
 * C3.45 样本：memset 的定长填充。
 *
 * 覆盖五种形态：
 *   1. 整段清零（`memset(out, 0, N)`）
 *   2. 非零字节填充（`memset(out, 0xFF, HALF)`，unsigned char 上是 255）
 *   3. 目标带偏移（`memset(out + HALF, PAT, HALF)`）
 *   4. 有符号 8 位元素（`int8_t` 上的 0xFF 是 −1，不是 255）
 *   5. 局部数组作目标（C 里未初始化，块模型按全 0 初值 + memset 覆盖）
 */
#include <stdint.h>
#include <string.h>

#define N 8
#define HALF 4
#define PAT 0x5A

int clear_mark(uint8_t out[N]) {
  memset(out, 0, N);
  out[3] = 9;
  return out[0] + out[3] + out[N - 1];
}

int fill_ff(uint8_t out[N]) {
  memset(out, 0xFF, HALF);
  return out[0] + out[HALF - 1] + out[HALF];
}

int fill_off(uint8_t out[N]) {
  memset(out + HALF, PAT, HALF);
  return out[0] + out[HALF] + out[N - 1];
}

int fill_signed(int8_t out[N]) {
  memset(out, 0xFF, HALF);
  out[HALF] = 3;
  return out[0] + out[HALF - 1] + out[HALF];
}

int local_zero(const uint8_t a[N]) {
  uint8_t buf[N];
  memset(buf, 0, N);
  buf[0] = a[N - 1];
  return buf[0] + buf[1] + buf[N - 1];
}
