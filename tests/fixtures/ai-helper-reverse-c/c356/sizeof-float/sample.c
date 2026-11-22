/* C3.56 样本：`sizeof` 的浮点宽度（float 4 / double 8）与含浮点字段的结构体布局。
 *
 * 这两个宽度只服务 `sizeof` 折出的字节数：C 线不承接浮点运算，生成的代码里不会出现浮点值。
 * 布局按 C 的自然对齐：`fmix` 是 4 + 3 字节、末尾按 4 取整 = 8；`dmix` 是 8 + 1、按 8 取整
 * = 16；`dmix2` 先放 1 字节、`d` 对齐到 8 → 8 + 8 = 16；`farr` 是 3 × 4 = 12。
 */
#include <stdint.h>

typedef struct { float f; uint8_t c[3]; } fmix;
typedef struct { double d; uint8_t c; } dmix;
typedef struct { uint8_t c; double d; } dmix2;
typedef struct { float f[3]; } farr;

/* 类型名：8 + 16 + 16 + 12 = 52。 */
int by_type(void) {
  return sizeof(fmix) + sizeof(dmix) + sizeof(dmix2) + sizeof(farr);
}

/* 变量：与按类型名取同一串读数。 */
int by_var(void) {
  fmix m;
  dmix d;
  dmix2 d2;
  farr a;
  return sizeof(m) + sizeof(d) + sizeof(d2) + sizeof(a);
}

/* 标量类型名与 typedef 别名：4 + 8 + 4 + 8 = 24。 */
typedef float real;

int by_scalar(void) {
  return sizeof(float) + sizeof(double) + sizeof(real) + sizeof(uint64_t);
}

/* 折出的常量参与计算：8 / 4 = 2，2 × 16 / 8 = 4，+ 4 / 4 = 1 → 5。 */
int fold_used(void) {
  fmix m;
  int total = sizeof(m) / 4;
  return total * sizeof(dmix) / 8 + sizeof(float) / 4;
}
