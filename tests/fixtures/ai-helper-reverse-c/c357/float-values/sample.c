/* C3.57 样本：浮点值不在子集。
 *
 * 凡是出现 `float` / `double` 的**承载对象**声明都会被逐条诊断（变量、形参、返回类型、含浮点
 * 字段的结构体变量），但没有浮点参与的整数函数照常落块、生成、实跑，读数与 gcc 相同。浮点
 * 字面量 `2.5` 报一条 `float-literal`，不再被当成结构体成员访问、也不再连带一条语法错误。
 */
#include <stdint.h>

typedef struct { float re; float im; } complex_f;

/* 三个浮点承载对象 + 一段纯整数运算：gcc 与生成代码逐值相同（7）。 */
int checksum(int a, int b) {
  float unused_f;
  double unused_d;
  complex_f z;
  int s = a + b;
  return s;
}

/* 浮点形参与浮点返回类型：C 按浮点传值 / 返回，块模型只有 32 位整数。 */
double gain(float step) {
  return 1;
}

/* 浮点字面量：块模型里没有小数，返回表达式按子集外丢弃。 */
int scaled(void) {
  return 2.5;
}
