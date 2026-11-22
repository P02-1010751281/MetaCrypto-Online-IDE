#include <stdint.h>

uint64_t shift32(uint64_t x) { return x >> 32; }
uint64_t wrap_add(uint64_t x) { return x + 1; }
uint64_t mask_low(uint64_t x) { uint64_t m = 0xFFFFFFFFFFFFFFFFULL; return x & m; }
int64_t signed_shift(int64_t s) { return s >> 1; }
int64_t signed_div(int64_t s) { int64_t two = 2; return s / two; }
int64_t signed_mod(int64_t s) { int64_t two = 2; return s % two; }
uint64_t widen(uint32_t a, int32_t b) { uint64_t x = a; uint64_t y = b; return x + y; }
uint32_t low32(uint64_t v) { return (uint32_t)(v >> 12); }
uint64_t bump(uint64_t x) { x += 3; return x; }
uint64_t count_to(uint64_t limit) { uint64_t acc = 0; uint64_t i = 0; for (i = 0; i < limit; i++) { acc = acc + i; } return acc; }
uint64_t literal64(void) { return 0xFFFFFFFFFFFFFFFFULL; }
int64_t neg(void) { return -8; }
uint64_t step(uint64_t x) { x++; return x; }
uint64_t pick(uint64_t x) { uint64_t ok = 0; if (x > 100) { ok = 1; } return ok; }
uint64_t inv(uint64_t x) { return ~x; }
int64_t is_neg(int64_t s) { return s < 0; }
uint64_t truthy(uint64_t x) { uint64_t ok = 0; if (x) { ok = 7; } return ok; }
uint64_t both(uint64_t a, uint64_t b) { uint64_t ok = 0; if (a && b) { ok = 3; } return ok; }
uint64_t negate(uint64_t x) { uint64_t ok = 0; if (!x) { ok = 5; } return ok; }
uint64_t store_neg(void) { uint64_t w[2]; w[0] = -1; return w[0]; }
uint64_t store_add(void) { uint64_t w[1]; w[0] = 0; w[0] += 3; return w[0]; }
uint8_t shadow_buf(void) { uint8_t buf[4]; buf[0] = 1; return buf[0]; }
uint64_t shadow_scalar(uint64_t buf) { return buf >> 1; }
