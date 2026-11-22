/* C3.46 样本：只经头文件调用另一翻译单元的函数（单文件看全是「没有定义」）。 */
#include "arith.h"

int run(void) {
  uint8_t a[4];
  uint8_t b[4] = {1, 2, 3, 4};
  a[0] = 10;
  a[1] = 20;
  a[2] = 30;
  a[3] = 40;
  add_into(a, b);
  return dot(a, b) + take8(300);
}
