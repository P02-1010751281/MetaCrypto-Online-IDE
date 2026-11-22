#include <stdint.h>

typedef unsigned long uword;

unsigned long ul_cast(unsigned long x) { return (unsigned long)(x >> 32); }
unsigned long ul_word(unsigned long x) { return (unsigned long int)(x + 1); }
long long ll_cast(long long s) { return (long long)(s >> 1); }
unsigned char uc_cast(int a) { return (unsigned char)a; }
unsigned short us_cast(int a) { return (unsigned short)a; }
uint8_t cq_cast(uint8_t x) { return (const uint8_t)(x + 1); }
uword alias_cast(uword x) { return (uword)(x + 2); }
unsigned int ui_cast(unsigned int x) { return (unsigned int)(x + 1); }
unsigned int usi_cast(unsigned int x) { return (unsigned short int)(x + 1); }
