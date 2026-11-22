/* C3.48 样本：同目录头文件。`u8` 的宽度决定 main.c 里 300 的取值。 */
#ifndef ARITH_H
#define ARITH_H

#include <stdint.h>

typedef unsigned char u8;

void add_into(uint8_t a[4], const uint8_t b[4]);
int dot(const uint8_t a[4], const uint8_t b[4]);
uint8_t take8(uint8_t v);

#endif
