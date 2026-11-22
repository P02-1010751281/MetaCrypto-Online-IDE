/* C3.39 对照：同一份 sample.c 用 gcc 实编实跑，打印一行读数。 */
#include <stdio.h>
#include <stdint.h>

#include "sample.c"

int main(void) {
  uint8_t buf[16];
  for (int i = 0; i < 16; i++) buf[i] = 0;
  printf("%d ", pack_expr(buf, 200));
  printf("%d ", buf[1]);
  printf("%d ", local_expr(250));
  printf("%d ", write_back(240));
  printf("%d\n", global_len());
  return 0;
}
