#include <stdio.h>

/* C3.27：比较 / 逻辑结果落进 int 值语境的各处（C 里它们是 0/1 的 int）。 */
int c1(int a, int b) { return a < b; }
int c2(int a) { return a < 3 && a > 0; }
int c3(int a) { return !a; }
int c4(int a) { int x = a < 3; return x; }
int c5(int a) { int x; x = 0; x = a < 3; return x; }
int c6(int a) { int v[2]; v[0] = a < 3; return v[0]; }
int c7(int a) { int x = (a < 3) + 2; return x; }
int c8(int a) { int x = (a < 3) & 1; return x; }
int c9(int a, int b) { return a ? (b < 3) : (b > 3); }
int c10(int a) { int x = 1; if (a < 3) x = 2; return x; }
int c11(int a) { int x = 0; while (a < 3) { x = x + 1; a = a + 1; } return x; }
int c12(int a) { return (a < 3) == 1; }
int id(int v) { return v; }
int c13(int a) { return id(a < 3); }
int c14(long long a) { return a < 3; }
int c15(int a, int b) { return a == b; }

int main(void) {
  printf("%d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n",
         c1(1, 2), c1(2, 1), c1(2, 2),
         c2(1), c2(9), c2(0),
         c3(0), c3(5),
         c4(1), c4(9),
         c5(1), c5(9),
         c6(1), c6(9),
         c7(1), c7(9),
         c8(1), c8(9),
         c9(1, 1), c9(0, 9), c9(0, 1),
         c10(1), c10(9),
         c11(3),
         c12(1), c12(9),
         c13(1), c13(9),
         c14(1), c14(9),
         c15(4, 4));
  return 0;
}
