#include <stdint.h>

typedef float real;

/* 浮点字面量的几种写法：十进制小数、前导小数点、指数、十六进制浮点。 */
int literals(void) {
  double a = 2.5;
  double b = .5;
  double c = 1e3;
  double d = 1.5e-3f;
  double e = 0x1p3;
  return 0;
}

/* 浮点转换的几种写法：double / float / typedef 别名。 */
int casts(int x) {
  double d = (double)x;
  float f = (float)x;
  real r = (real)x;
  return (int)d + (int)f + (int)r;
}

int plain(int a, int b) {
  return a + b;
}
