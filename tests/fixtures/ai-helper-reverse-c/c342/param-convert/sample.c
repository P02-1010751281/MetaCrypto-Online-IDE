/*
 * C3.42 切片样本：实参到窄形参的转换补在实参上。
 *
 * C 里 `f(x)` 的实参按形参的声明类型转换一次（`uint8_t` 取模、`int8_t` 取低位再符号扩展），
 * 修前块模型只在赋值 / 返回口做这件事，调用点的实参原样传进去——`take8(300)` 在 gcc 里
 * 进函数时已经是 44，生成代码里仍是 300。
 */
#include <stdint.h>

static int take8(uint8_t x) { return x; }
static int take16(uint16_t x) { return x; }
static int take_signed(int8_t x) { return x; }
static int take_int(int x) { return x; }
static int take_buf(const uint8_t b[4]) { return b[0] + b[3]; }

int from_literal(void) { return take8(300); }
int from_var(int y) { return take8(y); }
int in_range(void) { return take8(7); }
int to16(int y) { return take16(y); }
int to_signed(int y) { return take_signed(y); }
int same_type(uint8_t v) { return take8(v); }
int widening(uint8_t v) { return take16(v); }
int to32(int y) { return take_int(y); }
int from_buffer(uint8_t *p) { return take_buf(p); }
