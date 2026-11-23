#include <stdio.h>

unsigned int deref_once(unsigned char *p);

int main(void) {
  unsigned char buf[2] = {7, 9};
  printf("%u %u\n", deref_once(buf), deref_once(buf + 1));
  return 0;
}
