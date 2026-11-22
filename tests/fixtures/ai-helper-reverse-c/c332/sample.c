#include <stdint.h>

int scale(int x, uint8_t b, int16_t s) { return x * 2 + b + s; }
uint32_t mask(uint32_t a) { return a & 0xFF; }
uint64_t widen(uint32_t a, int32_t b) { uint64_t x = a; uint64_t y = b; return x + y; }
int truth(_Bool b) { return b; }

void fill(uint8_t *p, uint8_t s[4]) { p[0] = s[0]; }
void flat(uint8_t m[2][3], uint8_t k) { m[0][1] = k; }
int anylen(
  int n,
  uint8_t a[],
  uint8_t b[n][2]
) { return n; }

int main(void) {
  uint8_t buf[4] = {1, 2, 3, 4};
  fill(buf, buf);
  flat(buf, 7);
  anylen(3, buf, buf);
  return scale(5, 200, -3) + mask(0x1234) + truth(5);
}
