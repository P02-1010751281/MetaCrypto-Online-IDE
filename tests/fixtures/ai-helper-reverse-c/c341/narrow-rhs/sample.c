/*
 * C3.41 切片样本：窄类型赋值转换的右值是变量、下标、调用或越界字面量。
 *
 * C 里「赋值到窄类型」永远发生一次转换：无符号按取模（`300` → `44`），有符号按 gcc 的
 * 「取低位 + 符号扩展」（`200` → `-56`）。修前块模型只在右值是算术表达式 / 三元 / 位取反时
 * 补掩码，右值是变量、下标、调用或字面量时原样赋值——值越界后生成代码与 gcc 不同。
 */
#include <stdint.h>

static uint8_t raw[2];

/* 1) 变量右值：int → uint8_t（取模）。 */
int from_var(int x) {
  uint8_t a = x;
  int sum = 0;
  sum = sum + a;
  return sum;
}

/* 2) 变量右值：int → int16_t（gcc 的取低位 + 符号扩展）。 */
int from_var16(int z) {
  int16_t b = z;
  return b;
}

/* 3) 下标右值：uint8_t 元素 → int8_t（200 按 int8_t 读是 -56）。 */
int from_index(void) {
  raw[0] = 200;
  int8_t s = raw[0];
  return s;
}

/* 4) 调用右值：int 函数结果 → uint16_t（70000 → 4464）。 */
int wide_value(void) {
  return 70000;
}

int from_call(void) {
  uint16_t c = wide_value();
  return c;
}

/* 5) 返回口：int 形参 → uint8_t 返回类型。 */
uint8_t give_back(int x) {
  return x;
}

/* 6) 越界字面量：uint8_t 初值 300 → 44。 */
int from_literal(void) {
  uint8_t d = 300;
  return d;
}
