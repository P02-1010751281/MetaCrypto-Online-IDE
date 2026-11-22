#include <stdint.h>
#include <stdio.h>

int s8(int a) { return (int8_t)a; }
int s16(int a) { return (int16_t)a; }
int sc(int a) { return (char)a; }
int8_t d8(int a) { int8_t t = a + 1; return t; }
int8_t r8(int a) { return a + 1; }
int8_t c8(int8_t t) { t += 1; return t; }
int8_t w8(int64_t a) { return (int8_t)a; }
uint16_t u16(int a) { return (uint16_t)a; }

int main(void) {
  printf("%d %d %d %d %d %d %d %u\n",
         s8(200), s16(70000), sc(200), d8(200), r8(200), c8(127), w8(0x100000080LL),
         u16(70000));
  return 0;
}
