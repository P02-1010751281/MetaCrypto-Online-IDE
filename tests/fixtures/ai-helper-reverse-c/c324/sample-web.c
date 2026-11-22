#include <stdint.h>

typedef unsigned long uword;

uint8_t sub_byte(uint8_t x) { return (const uint8_t)((x << 1) ^ 0x1B); }
unsigned char add_key(unsigned char a, unsigned char b) { return (unsigned char)(a ^ b); }
uint16_t pack16(uint8_t hi, uint8_t lo) { return (unsigned short)((hi << 8) | lo); }
unsigned long mix_word(unsigned long w) { return (unsigned long)(w ^ (w >> 32)); }
long long widen(long long v) { return (long long)(v >> 3); }
uword alias_bump(uword x) { return (uword)(x + 2); }
uint8_t bump(uint8_t n) { return (uint8_t)(n + 1); }
