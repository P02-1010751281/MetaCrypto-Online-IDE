/* C3.41 差分驱动：把 sample.c 的六处窄化赋值逐个打出来。 */
#include <stdio.h>

int from_var(int x);
int from_var16(int z);
int from_index(void);
int from_call(void);
#include <stdint.h>
uint8_t give_back(int x);
int from_literal(void);

int main(void) {
  printf("%d %d %d %d %d %d\n",
         from_var(300),
         from_var16(40000),
         from_index(),
         from_call(),
         give_back(300),
         from_literal());
  return 0;
}
