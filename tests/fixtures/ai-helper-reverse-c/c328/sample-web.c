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
