#include <stdio.h>
#include <stdint.h>
extern const uint8_t aes_sbox[16][16];
uint8_t pick(void); uint8_t pad(void); uint8_t cube(void); uint8_t excess(void); uint8_t redex(void);
int main(void) { printf("%u %u %u %u %u %u %u\n", aes_sbox[0][0], aes_sbox[15][15], pick(), pad(), cube(), excess(), redex()); return 0; }
