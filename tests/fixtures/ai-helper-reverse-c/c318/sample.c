#include <stdint.h>

void put(uint8_t *dst, uint8_t v) {
  dst[0] = v;
}

uint8_t run(void) {
  uint8_t buf[4] = {1, 2, 3, 4};
  uint8_t *p = buf;
  p[1] = 9;
  return buf[1];
}

uint8_t viaParam(void) {
  uint8_t b[2] = {0, 0};
  uint8_t *q = b;
  put(q, 5);
  return b[0];
}

uint8_t wide(void) {
  uint8_t w[2] = {0, 0};
  uint8_t *r = w;
  r[0] = 200 + 100;
  return w[0];
}

uint8_t pick(void) {
  uint8_t f[4] = {1, 2, 3, 4};
  uint8_t *fp = f;
  fp[1] = 7;
  return f[0] * 10 + f[1];
}
