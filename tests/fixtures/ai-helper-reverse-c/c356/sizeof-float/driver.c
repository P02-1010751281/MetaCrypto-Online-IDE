#include <stdio.h>
int by_type(void);
int by_var(void);
int by_scalar(void);
int fold_used(void);
int main(void) {
  printf("%d %d %d %d\n", by_type(), by_var(), by_scalar(), fold_used());
  return 0;
}
