/**
 * 缺席判定（absence）用的两张索引侧词表。
 *
 * 与 `search-terms.ts` 的分工：那份是**查询侧**扩展（把中文口语意图映射成索引里真实存在的
 * 英文词元，参与打分）；这里不参与打分，只回答「库里有没有接住这条查询点名的算法与功能」。
 *
 * 两张表都是**人工维护的索引侧领域知识**，不是从索引自动推导出来的。实测过自动推导
 * （去掉算法名与问句外壳后拿剩余中文段去做子串/二元组匹配），在 20 条样本上是
 * TP=3 FP=1 FN=1，比手工表的 TP=4 FP=0 TN=24 FN=0 差——原因是中文口语与块标签之间
 * 没有可机器发现的稳定映射。
 *
 * 维护纪律：
 * - 只写「怎么在索引里找到它」，不写块名枚举。
 * - 每条带 `expectInIndex`：声明该词在索引里**应当**有没有承载块。这不是文档而是断言——
 *   `block-search.test.ts` 会逐条核对，声明与实况不符就变红。补上缺的块以后，
 *   原本 `expectInIndex: false` 的词会变红，逼着重新声明，不会静默改判。
 */

/** 算法规范名 → 索引里指代它的写法（含 FIPS 号与常用别称）。 */
export const ALGO_MARKERS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['ml-kem', ['ml-kem', 'fips 203', 'kyber']],
  ['ml-dsa', ['ml-dsa', 'fips 204', 'dilithium']],
  ['slh-dsa', ['slh-dsa', 'fips 205', 'sphincs']],
  ['falcon', ['falcon']],
  ['sm4', ['sm4']],
  ['sm3', ['sm3']],
  ['sm2', ['sm2']],
  ['sm9', ['sm9']],
  ['aes', ['aes']],
  ['zuc', ['zuc']],
  ['rsa', ['rsa']],
  ['ecdsa', ['ecdsa']],
  ['eddsa', ['eddsa', 'ed25519']],
  ['sha2', ['sha-256', 'sha-512', 'sha-224', 'sha-384']],
];

export interface FunctionTerm {
  /** 查询里怎么说这个功能。 */
  zh: string;
  /** 索引里接住该功能的写法。 */
  syn: readonly string[];
  /**
   * 该功能在索引里**应当**有没有承载块。
   *
   * `false` 表示「库里的确一个都没有」——这样的词照样要留在表里，因为它描述的正是
   * 用户会问而库里答不上的那一类缺口（`解封装` 全库零命中）。
   * 补上对应块以后这条会变红，提醒重新声明，免得判据静默失效。
   *
   * `partial` 是「有块，但只是空骨架/占位，不完成实际计算」：`密钥扩展` 就是这种。
   * `proc_aes_key_schedule` / `proc_sm4_key_schedule` 的存在让判据不再报缺席，
   * 但它们的注释明写「空循环，不计算轮密钥」——如实登记为 partial，避免把
   * 「有个同名骨架」误说成「密钥扩展已实现」。
   */
  expectInIndex: boolean | 'partial';
}

/** 功能维度词（查询里怎么说） → 索引里接住该功能的写法。 */
export const FUNCTION_TERMS: readonly FunctionTerm[] = [
  { zh: '密钥扩展', syn: ['密钥扩展', 'key schedule', 'key expansion', 'keyschedule'], expectInIndex: 'partial' },
  { zh: '解封装', syn: ['解封装', 'decaps'], expectInIndex: false },
  { zh: '封装', syn: ['封装', 'encaps'], expectInIndex: true },
  { zh: '签名', syn: ['签名', 'sign'], expectInIndex: true },
  { zh: '采样', syn: ['采样', 'sampl'], expectInIndex: true },
  { zh: '轮密钥加', syn: ['轮密钥加', 'addroundkey', 'round key', 'roundkey'], expectInIndex: true },
  { zh: '填充', syn: ['填充', 'pad'], expectInIndex: true },
  { zh: '加密', syn: ['加密', 'encrypt'], expectInIndex: true },
  { zh: 'ntt', syn: ['ntt'], expectInIndex: true },
  { zh: 's 盒', syn: ['s 盒', 'sbox', 's-box'], expectInIndex: true },
];

/**
 * 问句外壳：只去问「用哪个块」，不承载功能语义。
 * 供探针与文档使用；判定逻辑走 `FUNCTION_TERMS`。
 */
export const QUESTION_SCAFFOLD: readonly string[] = [
  '用哪个块',
  '用什么块',
  '用哪块',
  '哪个块',
  '哪个',
  '怎么填',
  '怎么查',
  '怎么',
  '如何',
  '什么',
  '用哪',
  '哪块',
  '是否',
];
