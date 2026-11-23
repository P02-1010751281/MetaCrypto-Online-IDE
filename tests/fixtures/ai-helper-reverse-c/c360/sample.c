/* C3.60：带符号 / 带后缀的浮点宏体按原文展开，各产生一条 float-literal。
 * 未受影响的整数函数 plain 用于 gcc 与生成代码的差分。 */
#define NEG -2.5
#define POS +2.5
#define F 2.5f
#define E 1e3
#define N 5
#define BIG 123456789012345

double negated(void) {
  return NEG;
}

double positive(void) {
  return POS;
}

double suffixed(void) {
  return F;
}

double exponent(void) {
  return E;
}

int five(void) {
  return N;
}

int plain(int a, int b) {
  return a + b;
}
