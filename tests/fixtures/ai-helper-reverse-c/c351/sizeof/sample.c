/* C3.51 样本：`sizeof` 按静态已知宽度折叠。
 *
 * 四处形状取自 Kyber `ref/`（`poly.c` 两处 `prf(buf, sizeof(buf), seed, nonce)`、
 * `symmetric-shake.c` 两处 `sizeof(extseed)` / `sizeof(extkey)`），另加标量名与类型名两档。
 * 折出来的常量参与实际计算，gcc 实编实跑与生成代码必须同值。
 */
#include <stdint.h>

typedef unsigned char u8;

/* 数组名：元素数 × 元素宽度。128 + 16 + 3 = 147。 */
int array_name(void) {
  uint8_t buf[128];
  uint32_t w[4];
  u8 tiny[3];
  return sizeof(buf) + sizeof(w) + sizeof(tiny);
}

/* 标量名：声明类型宽度。1 + 2 + 4 + 8 = 15。 */
int scalar_name(void) {
  uint8_t a;
  int16_t b;
  uint32_t c;
  uint64_t d;
  return sizeof(a) + sizeof(b) + sizeof(c) + sizeof(d);
}

/* 类型名（单 token）：1 + 2 + 4 + 8 = 15。 */
int type_name(void) {
  return sizeof(uint8_t) + sizeof(uint16_t) + sizeof(uint32_t) + sizeof(uint64_t);
}

/* 折出的常量参与实际计算：循环边界、下标与返回值都用它。 */
int fill(uint8_t *out) {
  uint8_t buf[8];
  int i;
  for (i = 0; i < sizeof(buf); i++) buf[i] = (uint8_t)(i + 1);
  out[0] = buf[0];
  out[1] = buf[7];
  out[2] = (uint8_t)sizeof(buf);
  return sizeof(buf) * 3;
}
