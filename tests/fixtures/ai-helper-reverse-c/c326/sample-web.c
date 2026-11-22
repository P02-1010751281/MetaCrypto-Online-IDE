#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

int c8(int a) { return (_Bool)a; }
int cb(int a) { return (bool)a; }
int d8(int a) { _Bool b = a; return b; }
int l8(void) { _Bool b = 5; return b; }
int a8(int a) { _Bool b; b = a; return b; }
int k8(int a) { _Bool b = 0; b += a; return b; }
int n8(int a) { _Bool b = 1; b++; return b; }
int m8(int a) { _Bool b = 1; b--; return b; }
int t8(int a) { _Bool b = a ? 3 : 7; return b; }
int q8(int a) { _Bool b = a < 3; return b; }
int w8(long long a) { _Bool b = a; return b; }
int v8(int a) { _Bool v[2]; v[0] = a; return v[0]; }
int p8(_Bool b) { return b; }

