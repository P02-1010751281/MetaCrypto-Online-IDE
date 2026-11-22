/* C3.40 对照：同一份 sample.c 用 gcc 实编实跑，打印一行读数。 */
#include <stdio.h>
#include <stdint.h>

#include "sample.c"

int main(void) {
  printf("%d ", fill(10));
  printf("%d ", mix(1000));
  printf("%d\n", read_last());
  return 0;
}
