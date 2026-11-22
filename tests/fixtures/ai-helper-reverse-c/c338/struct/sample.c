/*
 * C3.38 切片样本：单字段数组结构体的成员访问。
 *
 * 覆盖六种形态：
 *   1. 指针形参读成员     `a->coeffs[i]`
 *   2. 指针形参写成员     `r->coeffs[i] = v`
 *   3. 局部结构体读写     `poly t; t.coeffs[i]`
 *   4. 成员自更新         `r->coeffs[i] = r->coeffs[i] + 1`
 *   5. 成员求和           `s = s + a->coeffs[i]`
 *   6. 全局结构体         `g.coeffs[i]`
 *
 * 字段长度用对象式宏（`POLY_N`），成员写入的窄化（`int` → `int16_t`）也在这里出现。
 */
#include <stdint.h>

#define POLY_N 4

typedef struct {
  int16_t coeffs[POLY_N];
} poly;

poly g;

void poly_zero(poly *r) {
  int i;
  for (i = 0; i < POLY_N; i++) {
    r->coeffs[i] = 0;
  }
}

int poly_get(const poly *a, int i) {
  return a->coeffs[i];
}

void poly_set(poly *r, int i, int v) {
  r->coeffs[i] = v;
}

void poly_scale(poly *r, int f) {
  int i;
  for (i = 0; i < POLY_N; i++) {
    r->coeffs[i] = r->coeffs[i] * f;
  }
}

int poly_local_roundtrip(int v) {
  poly t;
  int i;
  for (i = 0; i < POLY_N; i++) {
    t.coeffs[i] = v + i;
  }
  return t.coeffs[0] + t.coeffs[POLY_N - 1];
}

void poly_inc(poly *r) {
  int i;
  for (i = 0; i < POLY_N; i++) {
    r->coeffs[i] = r->coeffs[i] + 1;
  }
}

int poly_sum(const poly *a) {
  int i;
  int s = 0;
  for (i = 0; i < POLY_N; i++) {
    s = s + a->coeffs[i];
  }
  return s;
}

void global_zero(void) {
  g.coeffs[0] = 0;
  g.coeffs[1] = 7;
}

int global_sum(void) {
  return g.coeffs[0] + g.coeffs[1];
}
