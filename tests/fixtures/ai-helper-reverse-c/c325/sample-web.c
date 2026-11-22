#include <stdint.h>

int s8(int a) { return (int8_t)a; }
int s16(int a) { return (int16_t)a; }
int sc(int a) { return (char)a; }
int8_t d8(int a) { int8_t t = a + 1; return t; }
int8_t r8(int a) { return a + 1; }
int8_t c8(int8_t t) { t += 1; return t; }
int8_t w8(int64_t a) { return (int8_t)a; }
uint16_t u16(int a) { return (uint16_t)a; }
