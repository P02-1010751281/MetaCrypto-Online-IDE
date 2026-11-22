/* C3.48 样本：被另一个目录的 main.c 调用的函数。 */
#include "arith.h"

void add_into(uint8_t a[4], const uint8_t b[4]) {
  int i;
  for (i = 0; i < 4; i++) a[i] = a[i] + b[i];
}

int dot(const uint8_t a[4], const uint8_t b[4]) {
  int i, s = 0;
  for (i = 0; i < 4; i++) s += a[i] * b[i];
  return s;
}

uint8_t take8(uint8_t v) {
  return v + 1;
}
