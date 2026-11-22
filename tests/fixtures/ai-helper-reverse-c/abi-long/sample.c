#include <stddef.h>
#include <stdint.h>

typedef unsigned long uword;
typedef size_t usize;

unsigned long ul_shift(unsigned long x) { return x >> 32; }
unsigned long ul_mask(unsigned long x) { return x & 0xFFFFFFFF00000000UL; }
uword alias_bump(uword x) { return x + 1; }

size_t count_to(size_t limit) {
  size_t acc = 0;
  size_t i = 0;
  for (i = 0; i < limit; i++) { acc = acc + i; }
  return acc;
}

size_t count_for(size_t n) {
  size_t acc = 0;
  for (size_t i = 0; i < n; i++) { acc = acc + i; }
  return acc;
}

long long ll_shift(long long s) { return s >> 1; }
long long ll_div(long long s) { long long two = 2; return s / two; }
long long ll_mod(long long s) { long long two = 2; return s % two; }

long mix_add(long a, unsigned int b) { return a + b; }
long l_div(long a, int b) { return a / b; }
unsigned long mix_unsigned(unsigned long a, long b) { return a + b; }

uintptr_t rt_wrap(uintptr_t p) { uintptr_t q = p + 1; return q - 1; }
uintptr_t rt_hi(uintptr_t p) { return p >> 32; }

usize count_step(usize n) { return n + 1; }
