/*
 * C3.39 切片样本：数组长度写成整数常量表达式（宏 × 算术）。
 *
 * 覆盖四种声明位置（全局 / 形参 / 局部 / 长度查询）+ 一处写回调用方缓冲区。
 * `BUFLEN` 的宏体是表达式（`ETA * N / 4`），只出现在长度位置；`BL` 是字面量宏体，
 * 值位置也折成数字（C3.2 的既有口径）。两者分工就是本片的边界。
 */
#include <stdint.h>

#define N 8
#define ETA 3
#define BUFLEN (ETA * N / 4)
#define BL 6

static uint8_t gbuf[BUFLEN];

uint8_t pack_expr(uint8_t r[2 * N], int x) {
  r[0] = (uint8_t)x;
  r[1] = (uint8_t)(x + 1);
  r[15] = (uint8_t)(x + 15);
  return r[15];
}

int local_expr(int x) {
  uint8_t buf[BUFLEN];
  int sum = 0;
  for (int i = 0; i < BL; i++) {
    buf[i] = (uint8_t)(x + i);
    sum += buf[i];
  }
  return sum;
}

int write_back(int x) {
  uint8_t out[2 * N];
  for (int i = 0; i < 2 * N; i++) out[i] = 0;
  pack_expr(out, x);
  return out[1] + out[15];
}

int global_len(void) {
  gbuf[0] = 7;
  return BL + gbuf[0];
}
