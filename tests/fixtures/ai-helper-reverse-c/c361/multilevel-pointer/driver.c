#include <stdio.h>

void write_through(unsigned char **pp, unsigned char value);

int main(void) {
  unsigned char inner = 0;
  unsigned char *p = &inner;
  write_through(&p, 53);
  printf("%u\n", (unsigned)inner);
  return 0;
}
