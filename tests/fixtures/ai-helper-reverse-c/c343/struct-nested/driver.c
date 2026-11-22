/* C3.43 的 gcc 对照驱动：与 Python 驱动逐项相同的一串读数。 */
#include <stdint.h>
#include <stdio.h>

#define K 2
#define N 4

typedef struct {
  int16_t c[N];
} poly;

typedef struct {
  poly vec[K];
} polyvec;

typedef struct {
  uint32_t s[2];
  uint32_t pos;
} state_t;

void poly_set(poly *r, int v);
void poly_inc(poly *r);
void vec_inc(polyvec *p);
int vec_sum(const polyvec *p);
void st_init(state_t *st);
int st_sum(state_t *st);
void arr_fill(poly a[K]);
int arr_sum(poly a[K]);

int main(void) {
  polyvec pv;
  state_t st;
  poly arr[K];
  int i;

  for (i = 0; i < K; i++) poly_set(&pv.vec[i], i * 10);
  vec_inc(&pv);
  st_init(&st);
  arr_fill(arr);

  printf("%d %d %d %d %d\n", vec_sum(&pv), st_sum(&st), arr_sum(arr), (int)pv.vec[1].c[2], (int)arr[1].c[3]);
  return 0;
}
