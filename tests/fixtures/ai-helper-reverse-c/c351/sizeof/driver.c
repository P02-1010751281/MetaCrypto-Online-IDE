#include <stdio.h>

int array_name(void);
int scalar_name(void);
int type_name(void);
int fill(unsigned char *out);

int main(void) {
  unsigned char out[4];
  int r = fill(out);
  printf("%d %d %d %d %d %d %d\n", array_name(), scalar_name(), type_name(), out[0], out[1], out[2], r);
  return 0;
}
