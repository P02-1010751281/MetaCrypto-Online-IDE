#include <stdio.h>
#include <stdint.h>

/* C3.28：手写的 64 位字节序加载 / 存储循环（BE / LE、带偏移、往返）。 */
uint64_t load64_be(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | p[i]; } return v; }
uint64_t load64_le(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v |= (uint64_t)p[i] << (8 * i); } return v; }
void store64_be(uint8_t *p, uint64_t v) { for (int i = 0; i < 8; i++) { p[i] = (uint8_t)(v >> (8 * (7 - i))); } }
void store64_le(uint8_t *p, uint64_t v) { for (int i = 0; i < 8; i++) { p[i] = (uint8_t)(v >> (8 * i)); } }
uint64_t load64_be_at(const uint8_t *p, int off) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | (uint64_t)p[off + i]; } return v; }
void store64_le_at(uint8_t *p, int off, uint64_t v) { for (int i = 0; i < 8; i++) { p[i + off] = (uint8_t)(v >> (8 * i)); } }
int roundtrip(void) { uint8_t b[8]; store64_be(b, 0x0123456789abcdefULL); return load64_be(b) == 0x0123456789abcdefULL; }

static const uint8_t SRC[8] = {0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0};

int main(void) {
  uint8_t buf[8];
  printf("%llu %llu\n", (unsigned long long)load64_be(SRC), (unsigned long long)load64_le(SRC));
  store64_be(buf, 0x0123456789abcdefULL);
  printf("%d %d %d %d %d %d %d %d\n", buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7]);
  store64_le(buf, 0x0102030405060708ULL);
  printf("%d %d %d %d %d %d %d %d\n", buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7]);
  printf("%llu\n", (unsigned long long)load64_be_at(SRC, 0));
  store64_le_at(buf, 0, 0xf0debc9a78563412ULL);
  printf("%d %d %d %d %d %d %d %d\n", buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7]);
  printf("%d\n", roundtrip());
  return 0;
}
