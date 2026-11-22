/* C3.54 样本：`sizeof(结构体)` 按 C 的存储布局折成字节数。
 *
 * 块模型里结构体是按字段顺序摊成的**一条列表**，没有填充槽：`sizeof(结构体)` 不能拿
 * 「摊平元素数 × 首字段宽度」顶替。`mixed` 就是反例——摊平是 4 个 `uint8_t` 元素（4），
 * C 的 sizeof 是 8（`b` 对齐到 4、结构体末尾再取整到 4）。
 *
 * `sponge` 再多一层：`s[3]` 24 字节 + `pos` 4 字节 = 28，末尾按 8 对齐取整成 32。
 */
#include <stdint.h>

typedef struct { int16_t c[4]; } poly;
typedef struct { uint64_t s[3]; unsigned int pos; } sponge;
typedef struct { uint8_t a[3]; uint32_t b; } mixed;
typedef struct { poly v[2]; } pair_poly;

/* 类型名：8 + 32 + 8 + 16 = 64。 */
int by_type(void) {
  return sizeof(poly) + sizeof(sponge) + sizeof(mixed) + sizeof(pair_poly);
}

/* 变量：每个变量一个结构体值，读数与按类型名取同一串。 */
int by_var(void) {
  poly p;
  sponge st;
  mixed m;
  pair_poly pv;
  return sizeof(p) + sizeof(st) + sizeof(m) + sizeof(pv);
}

/* 结构体数组：3 × 8 + 2 × 8 = 40。 */
int by_array(void) {
  poly a[3];
  mixed ms[2];
  return sizeof(a) + sizeof(ms);
}

/* 折出的常量参与实际计算：8 / 4 = 2，2 × 8 / 8 = 2，+ 8 / 8 = 3。 */
int fold_used(void) {
  poly p;
  int total = sizeof(p) / 4;
  return total * sizeof(poly) / 8 + sizeof(mixed) / 8;
}
