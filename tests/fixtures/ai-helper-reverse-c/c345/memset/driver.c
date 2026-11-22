/* C3.45 的 gcc 对照驱动：与 Python 驱动逐项相同的一串读数。 */
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define N 8
#define HALF 4
#define PAT 0x5A

int clear_mark(uint8_t out[N]);
int fill_ff(uint8_t out[N]);
int fill_off(uint8_t out[N]);
int fill_signed(int8_t out[N]);
int local_zero(const uint8_t a[N]);

static void show(const char *label, const uint8_t *arr) {
  printf(" %s=", label);
  for (int i = 0; i < N; i++) printf("%d%s", arr[i], i + 1 == N ? "" : ",");
}

int main(void) {
  uint8_t a[N] = {1, 2, 3, 4, 5, 6, 7, 8};
  int8_t s[N] = {1, 2, 3, 4, 5, 6, 7, 8};
  uint8_t o[N];

  memcpy(o, a, N);
  printf("%d", clear_mark(o));
  show("clear", o);

  memcpy(o, a, N);
  printf(" %d", fill_ff(o));
  show("ff", o);

  memcpy(o, a, N);
  printf(" %d", fill_off(o));
  show("off", o);

  printf(" %d", fill_signed(s));
  printf(" signed=%d,%d,%d,%d,%d", s[0], s[3], s[4], s[5], s[7]);

  printf(" %d", local_zero(a));
  printf("\n");
  return 0;
}
