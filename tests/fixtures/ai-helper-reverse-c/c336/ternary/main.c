#include <stdio.h>
int t1_bit(int x);
int t2_one(void);
int t3_zero(void);
int t4_var(int x);
int t5_not(int x);
int t6_chain(int n);
unsigned long long t7_wide(void);
int t8_shift(int x);
int main(void) {
  printf("%d %d %d %d %d %d %llu %d\n", t1_bit(3), t2_one(), t3_zero(), t4_var(0),
         t5_not(2), t6_chain(10), t7_wide(), t8_shift(2));
  return 0;
}
