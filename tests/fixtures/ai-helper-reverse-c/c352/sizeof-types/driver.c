#include <stdio.h>

int multiword(void);
int alias_and_qual(void);
int mixed(unsigned char *out);
int scaled(void);

int main(void) {
  unsigned char out[3] = {0, 0, 0};
  int r;
  printf("%d %d ", multiword(), alias_and_qual());
  r = mixed(out);
  printf("%d %d %d %d ", out[0], out[1], out[2], r);
  printf("%d\n", scaled());
  return 0;
}
