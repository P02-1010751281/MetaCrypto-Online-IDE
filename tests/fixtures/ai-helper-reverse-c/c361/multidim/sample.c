/* C3.61-d 多维数组：子集口径 `b[2][2]` 记 multi-dim-array；工作区入口按行主序摊平。 */
unsigned int dims_sum(void) {
  unsigned char b[2][2];
  b[0][0] = 1;
  b[0][1] = 2;
  b[1][0] = 3;
  b[1][1] = 4;
  return b[0][0] + b[0][1] + b[1][0] + b[1][1];
}
