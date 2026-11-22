/*
 * C3.40 切片样本：值位置的对象式表达式宏按整数常量求值后折成数字。
 *
 * `BUFLEN` / `HALF` / `SHIFT` / `MONT` 的宏体都是表达式（括号、算术、位移、负号），
 * 出现在循环边界、算术、数组下标与返回值里；`MASK` 是单个字面量（C3.2 的既有口径，
 * 原样换、保留十六进制写法）。两者分工就是本片的边界。
 */
#include <stdint.h>

#define N 8
#define ETA 3
#define BUFLEN (ETA * N / 4)
#define HALF (BUFLEN / 2)
#define SHIFT (1 << 4)
#define MONT (-1044)
#define MASK 0xFF

static uint8_t table[BUFLEN];

int fill(int x) {
  int sum = 0;
  for (int i = 0; i < BUFLEN; i++) {
    table[i] = (uint8_t)(x + i);
    sum += table[i];
  }
  return sum;
}

int mix(int x) {
  int acc = (x + SHIFT) & MASK;
  acc = acc + MONT;
  return acc + HALF;
}

int read_last(void) {
  return table[BUFLEN - 1];
}
