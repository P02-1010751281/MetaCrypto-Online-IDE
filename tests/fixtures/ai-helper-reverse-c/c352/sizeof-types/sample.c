/* C3.52 样本：`sizeof` 的操作数是多词类型名或 `typedef` 标量别名。
 *
 * 形状取自常见参考实现：长度计算里常写 `sizeof(unsigned int)`、`sizeof(unsigned long long int)`，
 * 或对 `typedef` 出来的标量别名（`uword` / `u8`）取 `sizeof`。修前这些在解析层被当成
 * 「`unsigned` 是变量名、`int` 是第二个 token」的语法错误，整条语句丢弃。
 *
 * 折出来的常量参与实际计算：循环边界、下标与返回值都用它，gcc 实编实跑与生成代码必须同值。
 */
#include <stdint.h>

typedef unsigned long uword;
typedef unsigned char u8;

/* 多词内建类型名：4 + 2 + 8 = 14。 */
int multiword(void) {
  return sizeof(unsigned int) + sizeof(short int) + sizeof(unsigned long long int);
}

/* 限定符 + 别名 + 单词：1 + 8 + 1 = 10。 */
int alias_and_qual(void) {
  return sizeof(const uint8_t) + sizeof(uword) + sizeof(u8);
}

/* 与既有三档混用，折出的常量当循环边界、下标与返回值：2 次循环；12；返回 10。 */
int mixed(uint8_t *out) {
  unsigned int w[2];
  int i;
  for (i = 0; i < sizeof(w) / sizeof(unsigned int); i++) out[i] = (uint8_t)(i + 1);
  out[2] = (uint8_t)(sizeof(unsigned int) + sizeof(uword));
  return sizeof(w) + sizeof(unsigned short);
}

/* 乘进返回值：8 * 2 + 1 * 3 = 19。 */
int scaled(void) {
  return sizeof(long int) * 2 + sizeof(unsigned char) * 3;
}
