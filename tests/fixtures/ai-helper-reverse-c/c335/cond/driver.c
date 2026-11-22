#include <stdio.h>
int c1_while_one(void);
int c2_if_bit(void);
int c3_if_zero(void);
int c4_while_zero(void);
int c5_for_ever(void);
int c6_not_bit(void);
int c7_and_bit(void);
int c8_while_bit(void);
int c9_if_five(void);
int c10_for_empty_init(void);
int main(void) {
  printf("%d %d %d %d %d %d %d %d %d %d\n",
         c1_while_one(), c2_if_bit(), c3_if_zero(), c4_while_zero(), c5_for_ever(),
         c6_not_bit(), c7_and_bit(), c8_while_bit(), c9_if_five(), c10_for_empty_init());
  return 0;
}
