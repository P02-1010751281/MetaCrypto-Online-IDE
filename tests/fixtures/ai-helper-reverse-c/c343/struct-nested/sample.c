/*
 * C3.43 样本：结构体数组 / 嵌套结构体 / 多字段结构体 / 取址与成员链。
 *
 * 覆盖七种形态：
 *   1. 单字段结构体（`poly`，C3.38 口径不变）
 *   2. 嵌套结构体（`polyvec { poly vec[K]; }`）
 *   3. 多字段结构体（`state_t { uint32_t s[2]; uint32_t pos; }`）
 *   4. 取址传参（`&pv.vec[i]`、`&st`）
 *   5. 结构体数组（`poly arr[K]`）
 *   6. 结构体数组形参（`poly a[K]`）
 *   7. 成员链（`pv.vec[i].c[j]`）
 */
#include <stdint.h>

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

void poly_set(poly *r, int v) {
  int i;
  for (i = 0; i < N; i++) r->c[i] = v + i;
}

void poly_inc(poly *r) {
  int i;
  for (i = 0; i < N; i++) r->c[i] = r->c[i] + 1;
}

void vec_inc(polyvec *p) {
  int i;
  for (i = 0; i < K; i++) poly_inc(&p->vec[i]);
}

int vec_sum(const polyvec *p) {
  int i, j, s = 0;
  for (i = 0; i < K; i++) {
    for (j = 0; j < N; j++) s += p->vec[i].c[j];
  }
  return s;
}

void st_init(state_t *st) {
  st->s[0] = 11;
  st->s[1] = 22;
  st->pos = 3;
}

int st_sum(state_t *st) {
  return (int)(st->s[0] + st->s[1]) + (int)st->pos;
}

void arr_fill(poly a[K]) {
  int i;
  for (i = 0; i < K; i++) poly_set(&a[i], i * 10);
}

int arr_sum(poly a[K]) {
  int i, j, s = 0;
  for (i = 0; i < K; i++) {
    for (j = 0; j < N; j++) s += a[i].c[j];
  }
  return s;
}
