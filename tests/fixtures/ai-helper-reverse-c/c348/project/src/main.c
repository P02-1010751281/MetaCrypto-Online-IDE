/* C3.48 样本：目录导入的入口文件（`src/main.c`）。 */
#include "arith.h"

int main(void) {
  uint8_t a[4];
  uint8_t b[4] = {1, 2, 3, 4};
  u8 wide = 300;
  a[0] = 10;
  a[1] = 20;
  a[2] = 30;
  a[3] = 40;
  add_into(a, b);
  return dot(a, b) + take8(300) + wide;
}
