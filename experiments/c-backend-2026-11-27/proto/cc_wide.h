/*
 * 纯标准 C11 的 128 位需求替身 —— 不依赖 __int128。
 *
 * 为什么需要：Falcon 的 approxExp 要算 (z*y)>>63，其中 z*y 是 64×64 位积，
 * 只取高 64 位。这是「mulhi」，不是通用大整数。上一版用 __int128 实现，
 * 而 __int128 是 GCC/Clang 扩展：-Wpedantic 下告警，MSVC 根本没有。
 *
 * 关键观察（实测得出，见 RESULTS §4.4）：
 *   1. z 最多 63 位（|z| <= 2^63-1），y 始终非负且 < 2^64；
 *   2. 因此 z*y < 2^127，且只需要无符号语义下的高 64 位；
 *   3. 把 64 位乘数拆成 32 位两半，用 32×32→64 的精确积拼回高 128 位，
 *      全程只用 uint64_t，无溢出、无扩展。
 *
 * 这不是「自己写 bignum」，只是一个 mulhi 原语，约 30 行。
 */
#ifndef CC_WIDE_H
#define CC_WIDE_H

#include <stdint.h>

/** 64×64→128 无符号乘，返回高 64 位。纯标准 C11。 */
static inline uint64_t cc_mulhi_u64(uint64_t a, uint64_t b) {
  uint64_t a_lo = a & 0xFFFFFFFFULL, a_hi = a >> 32;
  uint64_t b_lo = b & 0xFFFFFFFFULL, b_hi = b >> 32;

  /* 四个 32×32→64 的部分积，均不溢出 */
  uint64_t p0 = a_lo * b_lo;              /* bits 0..63   */
  uint64_t p1 = a_lo * b_hi;              /* bits 32..95  */
  uint64_t p2 = a_hi * b_lo;              /* bits 32..95  */
  uint64_t p3 = a_hi * b_hi;              /* bits 64..127 */

  /*
   * 高 64 位 = p3 + (p1 的高 32 位) + (p2 的高 32 位) + 进位
   * 先处理 p1+p2 的低 32 位之和可能进到高 32 位的那一位。
   */
  uint64_t mid = (p0 >> 32) + (p1 & 0xFFFFFFFFULL) + (p2 & 0xFFFFFFFFULL);
  uint64_t carry = mid >> 32;             /* 0..2 */
  return p3 + (p1 >> 32) + (p2 >> 32) + carry;
}

/** 有符号版本的 mulhi：按无符号算后按符号修正。 */
static inline int64_t cc_mulhi_i64(int64_t a, int64_t b) {
  /* 结果需要的只是高位；负数按二补码转为无符号处理后再修正 */
  uint64_t ua = (uint64_t)a, ub = (uint64_t)b;
  uint64_t hi = cc_mulhi_u64(ua, ub);
  /* 若 a<0，则 a*b 的无符号积 = 2^64*|a|*b ... 修正项：-(b) 的高位 */
  if (a < 0) hi -= ub;
  if (b < 0) hi -= ua;
  return (int64_t)hi;
}

#endif /* CC_WIDE_H */
