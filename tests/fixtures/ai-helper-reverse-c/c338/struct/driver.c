/* C3.38 样本的 gcc 驱动：把成员读写的读数打成一行（直接包含样本，避免重复定义 g）。 */
#include <stdio.h>
#include "sample.c"

int main(void) {
  poly p;
  int i;

  poly_zero(&p);
  for (i = 0; i < POLY_N; i++) {
    p.coeffs[i] = i * 2;
  }
  printf("%d ", poly_get(&p, 2));

  poly_set(&p, 1, 100);
  printf("%d ", poly_get(&p, 1));

  for (i = 0; i < POLY_N; i++) {
    p.coeffs[i] = (i + 1) * 100;
  }
  poly_scale(&p, 200);
  printf("%d ", poly_get(&p, 2));

  printf("%d ", poly_local_roundtrip(5));

  poly_zero(&p);
  poly_inc(&p);
  printf("%d ", poly_sum(&p));

  for (i = 0; i < POLY_N; i++) {
    p.coeffs[i] = (i + 1) * 10;
  }
  printf("%d ", poly_sum(&p));

  global_zero();
  printf("%d", global_sum());
  printf("\n");
  return 0;
}
