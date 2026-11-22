/* C3.46 样本的头文件：三个函数在 arith.c 里定义，main.c 只经它调用。 */
#ifndef ARITH_H
#define ARITH_H

#include <stdint.h>

void add_into(uint8_t a[4], const uint8_t b[4]);
int dot(const uint8_t a[4], const uint8_t b[4]);
uint8_t take8(uint8_t v);

#endif
