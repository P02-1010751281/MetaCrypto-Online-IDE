#include <stdio.h>
#include <stdint.h>

/* C3.30：32 位字节序加载 / 存储（循环 4 次与摊平 4 条两种写法）。 */
uint32_t l32_be(const uint8_t *p) { uint32_t v = 0; for (int i = 0; i < 4; i++) { v = (v << 8) | p[i]; } return v; }
uint32_t l32_le(const uint8_t *p) { uint32_t v = 0; for (int i = 0; i < 4; i++) { v |= (uint32_t)p[i] << (8 * i); } return v; }
void s32_be(uint8_t *p, uint32_t v) { for (int i = 0; i < 4; i++) { p[i] = (uint8_t)(v >> (8 * (3 - i))); } }
void s32_le(uint8_t *p, uint32_t v) { for (int i = 0; i < 4; i++) { p[i] = (uint8_t)(v >> (8 * i)); } }

uint32_t x32_be(const uint8_t *p) {
  uint32_t v = 0;
  v = (v << 8) | p[0];
  v = (v << 8) | p[1];
  v = (v << 8) | p[2];
  v = (v << 8) | p[3];
  return v;
}

uint32_t x32_le(const uint8_t *p) {
  uint32_t v = 0;
  v |= (uint32_t)p[0];
  v |= (uint32_t)p[1] << 8;
  v |= (uint32_t)p[2] << 16;
  v |= (uint32_t)p[3] << 24;
  return v;
}

void y32_be(uint8_t *p, uint32_t v) {
  p[0] = (uint8_t)(v >> 24);
  p[1] = (uint8_t)(v >> 16);
  p[2] = (uint8_t)(v >> 8);
  p[3] = (uint8_t)v;
}

void y32_le(uint8_t *p, uint32_t v) {
  p[0] = (uint8_t)v;
  p[1] = (uint8_t)(v >> 8);
  p[2] = (uint8_t)(v >> 16);
  p[3] = (uint8_t)(v >> 24);
}

uint32_t rt_be(void) { uint8_t b[4]; s32_be(b, 0x01234567u); return l32_be(b); }
uint32_t rt_le(void) { uint8_t c[4]; s32_le(c, 0x89abcdefu); return l32_le(c); }

static const uint8_t SRC4[4] = {0x01, 0x23, 0x45, 0x67};

int main(void) {
  uint8_t buf[4];
  printf("%u %u\n", l32_be(SRC4), l32_le(SRC4));
  s32_be(buf, 0x01234567u);
  printf("%d %d %d %d\n", buf[0], buf[1], buf[2], buf[3]);
  s32_le(buf, 0x89abcdefu);
  printf("%d %d %d %d\n", buf[0], buf[1], buf[2], buf[3]);
  printf("%u %u %u %u\n", x32_be(SRC4), x32_le(SRC4), rt_be(), rt_le());
  return 0;
}
