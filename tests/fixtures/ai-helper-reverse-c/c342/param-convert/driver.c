#include <stdint.h>
#include <stdio.h>

int from_literal(void);
int from_var(int y);
int in_range(void);
int to16(int y);
int to_signed(int y);
int same_type(uint8_t v);
int widening(uint8_t v);
int to32(int y);
int from_buffer(uint8_t *p);

int main(void) {
  uint8_t buf[4] = {1, 2, 3, 4};
  printf("%d %d %d %d %d %d %d %d %d\n",
         from_literal(), from_var(300), in_range(), to16(70000),
         to_signed(200), same_type(200), widening(200), to32(-1),
         from_buffer(buf));
  return 0;
}
