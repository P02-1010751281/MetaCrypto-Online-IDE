/* C3.36 三元条件位置：八种条件形态。自撰样本，非第三方参考实现。 */
int t1_bit(int x) { return (x & 1) ? 5 : 6; }
int t2_one(void) { return 1 ? 7 : 8; }
int t3_zero(void) { return 0 ? 7 : 8; }
int t4_var(int x) { return x ? 9 : 10; }
int t5_not(int x) { return !(x & 1) ? 11 : 12; }
int t6_chain(int n) { return n < 8 ? 1 : (n < 16) ? 2 : 3; }
unsigned long long t7_wide(void) {
  unsigned long long v = 4294967296ULL;
  return v ? 13 : 14;
}
int t8_shift(int x) { return (x >> 1) ? 15 : 16; }
