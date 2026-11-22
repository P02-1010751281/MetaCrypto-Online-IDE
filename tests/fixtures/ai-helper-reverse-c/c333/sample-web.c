#include <stdio.h>
#include <stdint.h>

/* C3.33：16 位字节序加载 / 存储（循环 2 次与摊平 2 条两种写法）。 */
uint16_t l16_be(const uint8_t *p) { uint16_t v = 0; for (int i = 0; i < 2; i++) { v = (v << 8) | p[i]; } return v; }
uint16_t l16_le(const uint8_t *p) { uint16_t v = 0; for (int i = 0; i < 2; i++) { v |= (uint16_t)p[i] << (8 * i); } return v; }
void s16_be(uint8_t *p, uint16_t v) { for (int i = 0; i < 2; i++) { p[i] = (uint8_t)(v >> (8 * (1 - i))); } }
void s16_le(uint8_t *p, uint16_t v) { for (int i = 0; i < 2; i++) { p[i] = (uint8_t)(v >> (8 * i)); } }

uint16_t x16_be(const uint8_t *p) {
  uint16_t v = 0;
  v = (v << 8) | p[0];
  v = (v << 8) | p[1];
  return v;
}

uint16_t x16_le(const uint8_t *p) {
  uint16_t v = 0;
  v |= (uint16_t)p[0];
  v |= (uint16_t)p[1] << 8;
  return v;
}

void y16_be(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)v;
}

void y16_le(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)v;
  p[1] = (uint8_t)(v >> 8);
}

uint16_t rt_be(void) { uint8_t b[2]; s16_be(b, 0x1234u); return l16_be(b); }
uint16_t rt_le(void) { uint8_t c[2]; s16_le(c, 0xabcd); return l16_le(c); }
