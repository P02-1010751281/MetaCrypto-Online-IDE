#include <stdio.h>
#include <stdint.h>

/* C3.29：把 64 位字节序读取 / 写入摊平成 8 条连续赋值（BE / LE、两种 LE 加载写法、往返）。 */
uint64_t xload_be(const uint8_t *p) {
  uint64_t v = 0;
  v = (v << 8) | p[0];
  v = (v << 8) | p[1];
  v = (v << 8) | p[2];
  v = (v << 8) | (uint64_t)p[3];
  v = (v << 8) | p[4];
  v = (v << 8) | p[5];
  v = (v << 8) | p[6];
  v = (v << 8) | p[7];
  return v;
}

uint64_t xload_le(const uint8_t *p) {
  uint64_t v = 0;
  v |= (uint64_t)p[0];
  v |= (uint64_t)p[1] << 8;
  v |= (uint64_t)p[2] << 16;
  v |= (uint64_t)p[3] << 24;
  v |= (uint64_t)p[4] << 32;
  v |= (uint64_t)p[5] << 40;
  v |= (uint64_t)p[6] << 48;
  v |= (uint64_t)p[7] << 56;
  return v;
}

uint64_t xload_le_alt(const uint8_t *p) {
  uint64_t v = 0;
  v = v | ((uint64_t)p[0] << 0);
  v = v | ((uint64_t)p[1] << 8);
  v = v | ((uint64_t)p[2] << 16);
  v = v | ((uint64_t)p[3] << 24);
  v = v | ((uint64_t)p[4] << 32);
  v = v | ((uint64_t)p[5] << 40);
  v = v | ((uint64_t)p[6] << 48);
  v = v | ((uint64_t)p[7] << 56);
  return v;
}

void xstore_be(uint8_t *p, uint64_t v) {
  p[0] = (uint8_t)(v >> 56);
  p[1] = (uint8_t)(v >> 48);
  p[2] = (uint8_t)(v >> 40);
  p[3] = (uint8_t)(v >> 32);
  p[4] = (uint8_t)(v >> 24);
  p[5] = (uint8_t)(v >> 16);
  p[6] = (uint8_t)(v >> 8);
  p[7] = (uint8_t)v;
}

void xstore_le(uint8_t *p, uint64_t v) {
  p[0] = (uint8_t)v;
  p[1] = (uint8_t)(v >> 8);
  p[2] = (uint8_t)(v >> (8 * 2));
  p[3] = (uint8_t)(v >> 24);
  p[4] = (uint8_t)(v >> 32);
  p[5] = (uint8_t)(v >> 40);
  p[6] = (uint8_t)(v >> 48);
  p[7] = (uint8_t)(v >> 56);
}

uint64_t be_roundtrip(void) {
  uint8_t b[8];
  xstore_be(b, 0x0123456789abcdefULL);
  return xload_be(b);
}

uint64_t le_roundtrip(void) {
  uint8_t c[8];
  xstore_le(c, 0xf0debc9a78563412ULL);
  return xload_le(c);
}

static const uint8_t SRC[8] = {0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0};

int main(void) {
  uint8_t buf[8];
  printf("%llu %llu %llu\n", (unsigned long long)xload_be(SRC), (unsigned long long)xload_le(SRC), (unsigned long long)xload_le_alt(SRC));
  xstore_be(buf, 0x0123456789abcdefULL);
  printf("%d %d %d %d %d %d %d %d\n", buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7]);
  xstore_le(buf, 0x0102030405060708ULL);
  printf("%d %d %d %d %d %d %d %d\n", buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7]);
  printf("%llu %llu\n", (unsigned long long)be_roundtrip(), (unsigned long long)le_roundtrip());
  return 0;
}
