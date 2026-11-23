#include <stdio.h>

static unsigned int seen;

void addr_note(unsigned char *p) {
  seen = *p;
}

void addr_pass(unsigned char value);

int main(void) {
  addr_pass(42);
  printf("%u\n", seen);
  return 0;
}
