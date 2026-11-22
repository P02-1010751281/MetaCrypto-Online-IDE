/* C3.44 的 gcc 对照驱动：与 Python 驱动逐项相同的一串读数。 */
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define N 8
#define HALF 4

void pack(uint8_t out[N], const uint8_t a[HALF], const uint8_t b[HALF]);
void split(const uint8_t src[N], uint8_t lo[HALF], uint8_t hi[HALF]);
void double_off(uint8_t dst[N], const uint8_t src[N]);
int local_copy(const uint8_t a[HALF], const uint8_t b[HALF]);
int checksum(const uint8_t buf[N]);

int main(void) {
  uint8_t a[HALF] = {1, 2, 3, 4};
  uint8_t b[HALF] = {5, 6, 7, 8};
  uint8_t out[N];
  uint8_t src[N] = {9, 10, 11, 12, 13, 14, 15, 16};
  uint8_t lo[HALF];
  uint8_t hi[HALF];
  uint8_t dst[N];

  pack(out, a, b);
  split(src, lo, hi);
  double_off(dst, src);

  printf("%d %d %d %d %d %d %d %d %d\n",
         out[0], out[HALF], checksum(out),
         lo[3], hi[0],
         dst[0], dst[HALF], checksum(dst),
         local_copy(a, b));
  return 0;
}
