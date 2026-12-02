/*
 * 决定性实验：C 的 double 能否复现 Falcon SamplerZ 的 16 组 KAT。
 *
 * ── 这个实验要推翻什么 ──────────────────────────────────────
 * 上一轮我断言「C 侧若落成 double 会静默改变取样结果」，据此建议 C 后端拒绝浮点。
 * 那句没验证过。而 Python float、JS Number、C double **都是 IEEE 754 binary64**。
 * 若三者一致，「拒绝浮点」就不是彻底方案，而是回避：它把 1/61 的 demo 判死，
 * 却没解决根本问题（data_value 缺数值类型语义）。
 *
 * ── 方法 ──────────────────────────────────────────────────
 * 逐条复刻 src/generators/{python,javascript}/falcon/blocks.ts 的实现，输入取自
 * demos/procedures/ 那条 demo 的 16 组 (mu, sigma, randombytes)。
 * 常量由脚本从源码提取（_consts.json），不手工转录。
 *
 * ── 判据 ──────────────────────────────────────────────────
 * 16 组全部命中期望值 → 「浮点跨语言不等价」被推翻。
 * 任一组不符 → 我上一轮的说法成立，拒绝浮点有理。
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* ── 常量（RCDT 由脚本从生成代码提取，见 RESULTS 复现段）────────── */
#include "cc_wide.h"
#include "falcon_consts.h"

static const double LN2 = 0.6931471805599453;
static const double SIGMA_MIN = 1.277833697;
static const double SIGMA_MAX = 1.8205;

/* 字节流游标 */
typedef struct { const uint8_t *p; size_t len, pos; } Rng;
static int rng_next(Rng *r) {
  if (r->pos >= r->len) return -1;
  return r->p[r->pos++];
}

/*
 * approxExp：z 是 64 位有符号定点中间值。
 * Python/JS 用任意精度整数算 (z*y)>>63，C 里 64×64 会溢出。
 * 用 cc_wide.h 的 mulhi 以纯标准 C11 实现——**整数**问题，不是浮点问题。
 */
static int64_t approx_exp(double x, double ccs) {
  static const uint64_t COEF[13] = {
      0x00000004741183A3ULL, 0x00000036548CFC06ULL, 0x0000024FDCBF140AULL,
      0x0000171D939DE045ULL, 0x0000D00CF58F6F84ULL, 0x000680681CF796E3ULL,
      0x002D82D8305B0FEAULL, 0x011111110E066FD0ULL, 0x0555555555070F00ULL,
      0x155555555581FF00ULL, 0x400000000002B400ULL, 0x7FFFFFFFFFFF4800ULL,
      0x8000000000000000ULL};
  /* Python/JS 里 y 始终保持在 [0, 2^64) 的非负区（COEF[i] 与移位结果都是无符号语义），
   * 所以 y 必须按 uint64 回绕，不能用有符号 __int128 累积——中途变负会让
   * (z*y)>>63 的结果偏离。这是整数语义问题，不是浮点问题。 */
  uint64_t y = COEF[0];
  /* z 实测最多 63 位（|z| <= 2^63-1，见 RESULTS §4.4），int64_t 足够承载。
   * 真正需要 >64 位的是 (z*y)>>63 这个 64x64->高 64 位，用 cc_mulhi_u64
   * 以纯标准 C11 实现，不依赖 __int128。 */
  int64_t z = (int64_t)(x * 9223372036854775808.0);
  for (int i = 1; i < 13; i++) {
    /* Python/JS 里这里是无符号语义：(z*y)>>63 再与 COEF 相减后按 2^64 回绕。 */
    uint64_t prod = cc_mulhi_u64((uint64_t)z, y) >> 0; /* (z*y)>>64，见下 */
    /* 需要的是 >>63 而不是 >>64：把低位那一位补回来 */
    uint64_t lo = (uint64_t)z * y;             /* 低 64 位，自动回绕 */
    prod = (prod << 1) | (lo >> 63);
    y = (uint64_t)((uint64_t)COEF[i] - prod);
  }
  uint64_t zc = (uint64_t)((uint64_t)(int64_t)(ccs * 9223372036854775808.0) << 1);
  uint64_t hi = cc_mulhi_u64(zc, y);
  uint64_t lo2 = zc * y;
  return (int64_t)((hi << 1) | (lo2 >> 63));
}

/* berExp：从最高字节起逐字节比较，相等才继续消费 */
static int ber_exp(double x, double ccs, Rng *r, int *exhausted) {
  int64_t s = (int64_t)(x / LN2);
  double rr = x - (double)s * LN2;
  if (s > 63) s = 63;
  int64_t z = (approx_exp(rr, ccs) - 1) >> s;
  /* Python 的 range(56,-8,-8) 实际只到 0（不含 -8），共 8 轮。
   * 若写成 i>=-8 会多跑一轮，且 C 里 z >> -8 是未定义行为。 */
  for (int i = 56; i >= 0; i -= 8) {
    int b = rng_next(r);
    if (b < 0) { *exhausted = 1; return 0; }
    int w = b - (int)((z >> i) & 0xFF);
    if (w != 0) return w < 0;
  }
  return 0;
}

/* 返回 1=成功（结果在 *out），0=字节耗尽 */
static int sampler_z(double mu, double sigma, const uint8_t *rb, size_t rblen, int64_t *out) {
  if (!(sigma >= SIGMA_MIN && sigma <= SIGMA_MAX)) return 0;
  Rng r = {rb, rblen, 0};
  int64_t base = (int64_t)floor(mu); /* Python // 向下取整，负数也是 */
  double frac = mu - (double)base;
  double dss = 1.0 / (2.0 * sigma * sigma);
  double ccs = SIGMA_MIN / sigma;

  for (int iter = 0; iter < 1000; iter++) {
    /* UniformBits(72)：9 个字节装成 72 位无符号整数。
     * 必须能承载 72 位——RCDT[0] 有 72 位，用 uint64_t 会高位截断，
     * 导致 u 变小、z0 偏大、取样整体偏移（首版 0/16 就是这个原因）。
     * 这里用 {hi, lo} 两个 uint64_t，不依赖 __int128。 */
    cc_u128v u = {0, 0};
    for (int k = 0; k < 9; k++) {
      int b = rng_next(&r);
      if (b < 0) return 0;
      u.hi = (u.hi << 8) | (u.lo >> 56);
      u.lo = (u.lo << 8) | (uint64_t)b;
    }
    int64_t z0 = 0;
    for (int e = 0; e < 18; e++) {
      const cc_u128v *v = &FALCON_RCDT[e];
      if (u.hi < v->hi || (u.hi == v->hi && u.lo < v->lo)) z0++;
    }
    int b = rng_next(&r);
    if (b < 0) return 0;
    b &= 1;
    int64_t z = b + (2 * b - 1) * z0;
    double d = (double)z - frac;
    double x = d * d * dss - (double)(z0 * z0) * (1.0 / (2.0 * SIGMA_MAX * SIGMA_MAX));
    if (x < 0) x = 0.0;
    int exhausted = 0;
    if (ber_exp(x, ccs, &r, &exhausted)) {
      *out = z + base;
      return 1;
    }
    if (exhausted) return 0;
  }
  return 0;
}

/* ── 用例（由脚本从 demo 生成）──────────────────────────── */
#include "falcon_cases.h"

int main(void) {
  int pass = 0, n = 0;
  for (int i = 0; FALCON_CASES[i].mu != 0.0 || FALCON_CASES[i].rblen != 0; i++) {
    const FalconCase *c = &FALCON_CASES[i];
    int64_t got = 0;
    int ok = sampler_z(c->mu, c->sigma, c->rb, c->rblen, &got);
    int hit = ok && got == c->expect;
    if (hit) pass++;
    n++;
    printf("case %2d  mu=%23.16f sigma=%.16f  expect=%4d  got=%s%lld  %s\n",
           i + 1, c->mu, c->sigma, c->expect,
           ok ? "" : "FAIL(", (long long)got,
           hit ? "OK" : "MISMATCH");
  }
  printf("\n%d/%d\n", pass, n);
  return pass == n ? 0 : 1;
}
