/**
 * P4 A 线纵向切片 · 第 2 段：三档判定器（能搭 / 部分 / 不能）
 *
 * 输入：experiments/ai-helper-2026-11-14/p4/anchors.json（第 1 段的条款锚点）+ 五个条目页
 *      + src/services/ai-helper/block-index.json（222 块的产品索引）+ 契约里的块类型集合。
 * 输出：experiments/ai-helper-2026-11-14/p4/verdicts.json
 *
 * 纪律（P4-SCOPE.md §3.2/§3.3/§2.3）：
 *   1. **不读「项目状态」字段**——语料里 39 处状态与映射互相矛盾，状态只作人工备注，不进判据。
 *   2. 三级证据：L1 = 条目「项目映射」点名的真实块（条款→块）；L2 = 块 tooltip 引标准号（块→条款，
 *      须与同条款的检索候选相交，避免把全库提到标准的块都算进来；开启 `clauseMatch` 的标准还须
 *      tooltip 条款号与条款「标准定位」有交集，tooltip 只有标准号的块显式记为不可比）；
 *      L3 = block-search BM25 候选。L3 只作候选，永不单独升级为「能搭」。
 *   3. 档位由**步骤表**算：每一步标 canvas（画布上可见的块/块组合）、internal（只在生成器闭包里）
 *      或 none（没有块）。全 canvas → build；全 none 或不可执行 → missing；其余 → partial。
 *      步骤表是人工语义分解（依据条目页的「公式或伪代码」与「标准定义」），档位是机器按规则算的。
 *   4. 语义等价永远 `unverified`：本脚本不判断块与标准逐行等价。
 *
 * 复跑（隔离构建，不碰 verify:build / verify:all）：
 *   AIVERIFY_ENTRY=scripts/p4-verdicts.ts AIVERIFY_OUTDIR=dist-verify/p4 \
 *     npx vite build --config vite.verify.config.ts && node dist-verify/p4/p4-verdicts.js
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { search, type BlockIndex, type SearchHit } from '@/services/ai-helper/block-search';

const ROOT = process.cwd();
const OUT_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p4');
const INDEX = resolve(ROOT, 'src/services/ai-helper/block-index.json');
const MANIFEST = resolve(ROOT, 'docs/standards/standards-manifest.json');
/**
 * FIPS 180-4 的 SHA-2 块族：`hash_sha224_*` / `hash_sha256_*` / `hash_sha512_*`（384 与 512 共用块名）。
 * tooltip 里没有标准号的块进不了 `standardBlocks`，从此不可能出现在 L2——所以这条正则同时是
 * 「锚点守卫」的范围：族内任一块缺锚点即 fail-closed。别把范围写回 `hash_sha256_`，
 * 那样 SHA-512 压缩块会在无锚点状态下静默存活（§159 就是这么发现的）。
 */
const SHA2_BLOCK_RE = /^hash_sha(?:224|256|384|512)_/;

/**
 * 每个标准一份判定配置。**判定口径本身不在这里**（档位规则、证据层优先级、语义等价永远
 * unverified 都是共享代码），这里只放「随语料版式变化」的三项：
 *
 * - `anchors` / `out`：第 1 段的产物与本文产物路径；
 * - `standardNumberRe`：L2 用的标准号写法（tooltip 里怎么引这部标准）；
 * - `mappingHeading`：条目页里「块映射到哪」那一节的标题。FIPS 180-4 的五个条目页用「…映射」，
 *   SP 800-38B 的 03-MAC 用「…边界」（原文就写着「没有独立验证、截断策略」），只认「映射」会
 *   把 03 的 L1 证据整段漏掉——这是第二份切片抓到的第一处口径耦合。
 *
 * `designPartition` / `variantRe`：`sameVariant` 的判法随标准不同（FIPS 把块名带 256 的算同变体，
 * CMAC 把 cmac_* 算同变体）。它**只作产物里的描述字段**，不单独设闸——FIPS 180-4 的条款号本身
 * 已分离变体（§6.2.2 / §6.4.2 / §6.3），变体闸门会与条目页自己的「项目映射」冲突（见 L2 循环）。
 */
interface StandardConfig {
  id: string;
  anchors: string;
  out: string;
  standardNumberRe: RegExp;
  mappingHeading: RegExp;
  variantRe: RegExp;
  models: ClauseModel[];
  /** 是否把步骤的 note（探针/缺口证据）追加进 gaps；默认关闭以保持前两份产物逐字节不变。 */
  stepNotesInGaps?: boolean;
  /**
   * 是否把 L2 命中收紧为「tooltip 条款号 ∩ 条款标准定位 ≠ ∅」。
   *
   * 前提是条目页「标准定位」与块 tooltip 写的都是**正文条款号**（§x.y）。三份标准都已满足：
   * FIPS 180-4 与 SP 800-38B 的条目页由描述性文字补成条款号；SP 800-38C 的块 tooltip 补了
   * 正文步骤号（§6.1 步骤 N），附录号（§A.x）改为并列记录而不是唯一依据。三份都打开。
   *
   * 打开的意义是把「按标准号全文命中」收紧成「条款级命中」：tooltip 只有标准号、或条款号与
   * 条目「标准定位」无交集的块，进入 `l2.incomparable` / `l2.rejected` 并写明原因，不清空。
   * 条款号相交之后，若双方对同一小节都写了「步骤 a–b」，再按步骤收一次——SP 800-38C 的
   * §6.1 用八步细分，「步骤 2–4 的 CBC-MAC」不能算成「步骤 5–8 的 CTR」的证据。
   */
  clauseMatch?: boolean;
  /**
   * 是否在 L2 产物里逐块记录「块自述引用的附录号」（`l2.appendix`）与口径说明（`l2.clauseStatus`）。
   *
   * SP 800-38C 的块实现在附录 A（格式化函数、计数器块），正文 §6.1 的步骤只是调用它们；
   * 正文号用于闸门比较，附录号另记一份，避免「看着是正文命中、其实是附录」被静默吞掉。
   */
  recordAppendix?: boolean;
}

function selectStandard(argv: string[]): StandardConfig {
  const at = argv.indexOf('--standard');
  const id = at >= 0 ? argv[at + 1] : 'fips180-4-SHA2';
  const config = CONFIGS[id];
  if (!config) {
    console.error(`未知标准 ${id}；可选：${Object.keys(CONFIGS).join(' / ')}`);
    process.exit(2);
  }
  return config;
}

type Tier = 'build' | 'partial' | 'missing';
type Visibility = 'canvas' | 'internal' | 'none';
type Layer = 'L1' | 'L2' | 'L3' | 'none';

interface ClauseStep {
  id: string;
  section: string;
  text: string;
  blocks: string[];
  visibility: Visibility;
  note?: string;
}

interface ClauseModel {
  entryId: string;
  nonExecutable?: string;
  steps: ClauseStep[];
  /** 标准要求但块模型不表达的约束：单列，不参与档位计算。 */
  claimBoundaries: string[];
  extraGaps: string[];
}

interface AnchorFile {
  counts: Record<string, number>;
  standard: { id: string; name: string; version: string; source_checked_at: string; artifacts: Array<{ path: string; sha256: string }> };
  source: { path: string; lines: number; sha256: string };
  entries: Array<{ clauseId: string; entryPath: string; standardPosition: string | null; declaredPosition: string | null }>;
  clauseUnits: Array<{ clauseId: string; entryId: string; section: string; anchorLevel: string; click: unknown; source: { line_start: number; line_end: number; heading: string; slice_sha256: string }; matchesDeclared: boolean }>;
}

/**
 * 步骤表（人工语义分解，依据条目页的「标准定义」与「公式或伪代码」）。
 * blocks 里的核心块（variables_set / math_* / ctrl_iterate）只有 ctrl_iterate 属 222 项目块，
 * 其余是画布上原生的 Blockly 核心块——它们也算「画布可见」，但不参与 L1/L2 的块名匹配。
 */
const CLAUSE_MODELS: ClauseModel[] = [
  {
    entryId: '01-SHA2',
    nonExecutable: '本页是 SHA-2 算法族导航（参数表 + 算法清单），条目页自己写明「没有独立归属的公式或伪代码规范单元」；没有可执行单元，不能判「能搭」',
    steps: [
      { id: 's1', section: '§6.1–§6.7', text: '算法族导航与参数表（字长/分组/输出长度）', blocks: [], visibility: 'none' },
    ],
    claimBoundaries: ['参数表不是算法步骤；哈希函数的语义由 03/04/05 三页承载'],
    extraGaps: [],
  },
  {
    entryId: '02-Padding',
    steps: [
      { id: 's1', section: '§5.1', text: '追加 1 位（字节 0x80）', blocks: ['hash_sha256_pad'], visibility: 'canvas' },
      { id: 's2', section: '§5.1', text: '追加 k 个 0 位，使长度 ≡ 448 (mod 512)', blocks: ['hash_sha256_pad'], visibility: 'canvas' },
      { id: 's3', section: '§5.1', text: '追加原消息 bit 长度的 64-bit 大端编码', blocks: ['hash_sha256_pad'], visibility: 'canvas' },
      { id: 's4', section: '§5.2', text: '按 512-bit 切分填充后消息（N = bitlen/512 个分组）', blocks: ['data_bit_length', 'math_arithmetic', 'math_round', 'ctrl_iterate', 'pq_bytes_slice'], visibility: 'canvas', note: '试点工程里这一段是 ctrl_iterate + pq_bytes_slice + 两个原生数学块' },
    ],
    claimBoundaries: ['标准要求 0 ≤ λ < 2^64；填充块不强制该上限（块模型没有长度域约束）'],
    extraGaps: [],
  },
  {
    entryId: '03-MessageExpansion',
    steps: [
      { id: 's1', section: '§6.2.2', text: 'W[0..15] ← 分组的 16 个大端 32-bit 字', blocks: ['hash_sha256_schedule'], visibility: 'canvas', note: '§159 补上 hash_sha256_schedule：调度不再只存在于 compress 闭包里' },
      { id: 's2', section: '§6.2.2', text: 'W[16..63] 递推（σ0/σ1）', blocks: ['hash_sha256_schedule'], visibility: 'canvas' },
    ],
    claimBoundaries: [],
    extraGaps: [],
  },
  {
    entryId: '04-Compression',
    steps: [
      { id: 's1', section: '§6.2.2', text: '每分组初始化 a..h ← H(i−1)', blocks: ['hash_sha256_compress_w'], visibility: 'canvas', note: '§159 补上 hash_sha256_compress_w（给定已展开调度）' },
      { id: 's2', section: '§6.2.2', text: '64 轮 T1/T2 与工作字轮转', blocks: ['hash_sha256_compress_w'], visibility: 'canvas' },
      { id: 's3', section: '§6.2.2', text: '工作字加回链状态 H(i)', blocks: ['hash_sha256_compress_w'], visibility: 'canvas' },
      { id: 's4', section: '§6.2.2', text: 'For i=1 to N 依次处理全部分组', blocks: ['ctrl_iterate', 'pq_bytes_slice', 'hash_sha256_compress'], visibility: 'canvas', note: 'P4-SCOPE 判 partial 的理由是这段迭代缺块；本切片用 ctrl_iterate 组合出来了（B.2 两分组向量通过）' },
    ],
    claimBoundaries: [],
    extraGaps: [],
  },
  {
    entryId: '05-Digest',
    steps: [
      { id: 's1', section: '§6', text: '选变体初值 H(0)（SHA-224 取 §5.3.2；SHA-512/224、SHA-512/256 取 §5.3.6）', blocks: ['data_value', 'hash_sha512_hash'], visibility: 'canvas', note: 'SHA-512 族四档 IV 由 hash_sha512_hash 的 SIZE 下拉内嵌，data_value 只用于手工拼 32-bit 状态' },
      { id: 's2', section: '§6', text: '8 个工作字按大端串成摘要字节', blocks: ['hash_state_to_bytes'], visibility: 'canvas', note: '§161 补上 hash_state_to_bytes：状态字→摘要字节在画布上可见（SHA-1 为 5 字、SHA-224/256 为 8 字、SHA-384/512 为 8 个 64-bit 字）' },
      { id: 's3', section: '§6', text: '按变体截断输出长度（224/256/384/512）', blocks: ['hash_truncate'], visibility: 'canvas', note: '§161 补上 hash_truncate：取左起 t bit（t = 224/256/384/512）；与变体 IV 组合后由 digest-blocks-contract 逐字核对' },
    ],
    claimBoundaries: [],
    extraGaps: [],
  },
];

/**
 * SP 800-38B CMAC 的步骤表（人工语义分解，依据 01/02/03 三页的「原文摘录」与「公式或伪代码」）。
 *
 * 与 FIPS 切片同样的口径：**整段过程被一个块吸收时，被吸收的那些步骤记 internal，不记 canvas**。
 * CMAC 这里对应 `cmac_mac`（子密钥 + 最后块掩码 + CBC-MAC + 截断全在一个闭包里），所以
 * 「最后块掩码」这一步不能因为「cmac_mac 能算」就算能搭；能算的是它外圈的通用块组合。
 */
const CMAC_CLAUSE_MODELS: ClauseModel[] = [
  {
    entryId: '01-CMAC',
    steps: [
      { id: 's1', section: '§6', text: '子密钥生成（L=E_K(0^b)，K1/K2 加倍）', blocks: ['cmac_subkeys', 'cmac_double'], visibility: 'canvas' },
      { id: 's2', section: '§6', text: '最后块掩码（整块 xor K1；空消息/不完整块 pad 后 xor K2）', blocks: ['cmac_last_mask', 'cmac_subkeys'], visibility: 'canvas', note: 'cmac_last_mask（SP 800-38B §6.2 步骤 2–4）把「整块 ⊕ K1 / 补齐 10^j 后 ⊕ K2」收成一个块；K1/K2 由 cmac_subkeys 经 pq_bytes_slice 拆包，探针 last-mask-* 证实三条 Bytes 边都能接上' },
      { id: 's3', section: '§6', text: '以 X0=0 做 CBC-MAC：Xi=E_K(X(i−1) xor Mi)', blocks: ['data_bytes_slice', 'data_bytes_xor', 'aes_encrypt_block', 'ctrl_iterate'], visibility: 'canvas', note: '零 IV 的 CBC 链由基元拼：data_bytes_slice 切 16 字节块 → data_bytes_xor → aes_encrypt_block（mode_cbc_encrypt 已降格，按 deprecated.ts 的替代链书写）；不是专门的 CMAC 链块' },
      { id: 's4', section: '§6', text: '输出 Xn，必要时按协议指定长度截断', blocks: ['arr_slice'], visibility: 'canvas', note: '按字节切片；标准允许任意 bit 长度 Tlen' },
    ],
    claimBoundaries: ['标准允许 1 ≤ Tlen ≤ b 的任意 bit 长度；块模型按字节切片，bit 级截断不表达'],
    extraGaps: [],
  },
  {
    entryId: '02-Subkeys',
    steps: [
      { id: 's1', section: '§6.1', text: 'L = CIPH_K(0^b)', blocks: ['aes_encrypt_block', 'data_bytes_to_int_list'], visibility: 'canvas', note: 'L = AES_K(0^128)：aes_encrypt_block(STATE=16 字节零块, KEY) 得 Bytes（mode_ecb_encrypt 已降格、工具箱里取不到，不再作为证据）；探针 subkey-l 证明直连 cmac_double 仍被拒，subkey-l-convert 证明可经 §78 的 data_bytes_to_int_list 落到 IntList' },
      { id: 's2', section: '§6.1', text: 'MSB1(L)=0 → K1=L<<1，否则 K1=(L<<1) xor Rb', blocks: ['data_bytes_to_int_list', 'cmac_double'], visibility: 'canvas', note: 'data_bytes_to_int_list(L) → cmac_double（探针 subkey-double 通过）；§78 记录的双语言 K1 与 RFC 4493 §4 逐字节相同' },
      { id: 's3', section: '§6.1', text: 'MSB1(K1)=0 → K2=K1<<1，否则 K2=(K1<<1) xor Rb', blocks: ['cmac_double'], visibility: 'canvas', note: 'K2 = cmac_double(K1)：IntList 进 IntList 出，无需转换；§78 的双语言 K2 与 RFC 4493 §4 逐字节相同' },
      { id: 's4', section: '§6.1', text: 'Return K1, K2', blocks: ['cmac_subkeys'], visibility: 'canvas', note: 'cmac_subkeys 返回 K1‖K2；过程只能返回一个值，拆包在调用方' },
    ],
    claimBoundaries: [
      'Rb 的取值依赖分组长度（128 位为 0x87）；块固定 128 位路径，SM4 同构但 b=128 相同',
    ],
    extraGaps: [],
  },
  {
    entryId: '03-MAC',
    steps: [
      { id: 's1', section: '§6.2', text: 'Apply SUBK(K) from §6.1 to produce K1 and K2', blocks: ['cmac_subkeys'], visibility: 'canvas' },
      { id: 's2', section: '§6.2', text: 'Mlen=0 → n=1，否则 n=ceil(Mlen/b)', blocks: ['data_bit_length', 'math_arithmetic', 'math_round'], visibility: 'canvas' },
      { id: 's3', section: '§6.2', text: '把 M 切成 M1..M(n-1), Mn*', blocks: ['arr_partition_to_array', 'ctrl_iterate'], visibility: 'canvas' },
      { id: 's4', section: '§6.2', text: 'Mn* 整块 → Mn=K1 xor Mn*；否则 Mn=K2 xor (Mn*‖1‖0^j)', blocks: ['cmac_last_mask'], visibility: 'canvas', note: 'cmac_last_mask 直接实现这条分支：LAST 恰好 16 字节时 ⊕ K1，否则先补 0x80 与零再 ⊕ K2；单测用 RFC 4493 §4 的 K1/K2 与官方标签核对' },
      { id: 's5', section: '§6.2', text: 'C0 = 0^b', blocks: ['data_value'], visibility: 'canvas' },
      { id: 's6', section: '§6.2', text: 'for i=1..n: Ci = CIPH_K(C(i−1) xor Mi)', blocks: ['data_bytes_slice', 'data_bytes_xor', 'aes_encrypt_block', 'ctrl_iterate'], visibility: 'canvas', note: '零 IV 的 CBC 链由基元拼（替代链同 deprecated.ts 的 mode_cbc_encrypt）；单分组加密就是一次 aes_encrypt_block' },
      { id: 's7', section: '§6.2', text: 'T = MSB_Tlen(Cn)', blocks: ['arr_slice'], visibility: 'canvas', note: '按字节切片；bit 级 Tlen 不表达' },
      { id: 's8', section: '§6.2', text: 'Return T', blocks: ['procedures_defreturn'], visibility: 'canvas' },
    ],
    claimBoundaries: ['块模型不表达 bit 级截断（Tlen 非 8 的倍数）', '没有独立验证块（VER 路径不在块集合里）'],
    extraGaps: [],
  },
];

/**
 * SP 800-38C CCM 的步骤表（人工语义分解，依据 01–04 四页的「标准定义」「公式或伪代码」与
 * Appendix A 的格式化 / 计数器函数）。口径与前两份一致：整段被一个块吸收的步骤记 internal。
 *
 * CCM 的分解链比 CMAC 长（格式化 → CBC-MAC → CTR → 标签掩码）。§164 补上逐字节的
 * IntList→Bytes（data_int_list_to_bytes）与字节异或（data_bytes_xor）之后，计数器→AES、
 * 标签掩码这两段能在画布上拼出来了（探针 counter-bytes / bytes-ecb / mask-xor / xor-slice）；
 * §165 又把 pad_zero 修成「补到分组整数倍、已对齐不补」，与 §A.2 的 Pad 同口径，所以 02 的
 * AAD 拼接与 B 串组装也改判 canvas（探针 pad-zero-concat / pad-zero-msg）。
 */
const CCM_CLAUSE_MODELS: ClauseModel[] = [
  {
    entryId: '01-CCM',
    nonExecutable: '本页是 CCM 组合导航页，条目页自己写明「没有独立归属的公式或伪代码规范单元」；§6.1/§6.2 的过程在 02–04 三页拆开判，本页不能重复记「能搭」',
    steps: [
      { id: 's1', section: '§6.1', text: '生成-加密：格式化 (N,A,P) → CBC-MAC → CTR → C‖T', blocks: ['ccm_encrypt'], visibility: 'none', note: '整段过程由 ccm_encrypt 一步吸收；L1 记在 evidence.l1，不进档位' },
      { id: 's2', section: '§6.2', text: '解密-验证：CTR 解出 P → 重算标签 → 比对，失败不返回明文', blocks: ['ccm_decrypt'], visibility: 'none', note: '同上：整段由 ccm_decrypt 吸收，Clen ≤ Tlen 判 INVALID' },
    ],
    claimBoundaries: ['导航页的「能搭」应读成 02–04 三页的并集，不是本页自身可执行'],
    extraGaps: [],
  },
  {
    entryId: '02-Formatting',
    steps: [
      { id: 's1', section: '§6.1', text: 'L = 15 − len(nonce)；B0 = Flags(hasAAD, tagLen, L) ‖ nonce ‖ BE(len(M), L)', blocks: ['ccm_b0'], visibility: 'canvas', note: 'ccm_b0 一个块吸收 L 与 flags 编码（Appendix A.2）' },
      { id: 's2', section: '§6.1', text: 'AAD 长度前缀：a < 0xFF00 用 2 字节，否则 0xFFFE ‖ 4 字节', blocks: ['ccm_aad_len_prefix'], visibility: 'canvas' },
      { id: 's3', section: '§6.1', text: 'AAD 正文拼接与零填充到 16 字节边界', blocks: ['pq_byte_concat', 'pad_zero'], visibility: 'canvas', note: '§165 把 pad_zero 修成「补到整数倍、已对齐不补」（与 §A.2 Pad 同口径）后，拼接（pq_byte_concat）+ 补零（pad_zero）两步在画布上等价；探针 pad-zero-concat 通过；演示 CCM_Format 已用这两个块拼出三个 Example 的 B 串并在 verify:demos 中逐字节比对' },
      { id: 's4', section: '§6.1', text: 'Ctr(i) = Flags(0, 0, L) ‖ nonce ‖ BE(i, L)', blocks: ['ccm_counter_block'], visibility: 'canvas' },
      { id: 's5', section: '§6.1', text: 'S_i = AES_K(Ctr(i))', blocks: ['ccm_counter_block', 'data_int_list_to_bytes', 'aes_encrypt_block'], visibility: 'canvas', note: '两步合成：计数器块 IntList → data_int_list_to_bytes → aes_encrypt_block.STATE（探针 counter-bytes / bytes-ecb）；与 ccm_ctr 闭包内的同一步等价' },
      { id: 's6', section: '§6.1', text: 'B = B0 ‖ A 编码块 ‖ Pad(P) 的整串组装', blocks: ['pq_byte_concat', 'pad_zero', 'ccm_b0'], visibility: 'canvas', note: '同 s3：三段都已是 Bytes，pq_byte_concat 拼接、pad_zero 补到边界；探针 pad-zero-concat / pad-zero-msg 通过；演示 CCM_Format 已执行整串组装并逐字节比对三个 Example 的 B' },
    ],
    claimBoundaries: [
      '标准允许 7–13 字节 nonce 与 4–16 偶数 tagLen 的取值域；块模型已固定 AES-128 路径，非 128-bit 分组不表达',
      'AAD 长度 ≥ 0xFF00 的分支只在 ccm_aad_len_prefix 内表达（a < 2^32）',
    ],
    extraGaps: [],
  },
  {
    entryId: '03-CBC-MAC',
    steps: [
      { id: 's1', section: '§6.1', text: 'X0 = 0^128', blocks: ['data_int_list'], visibility: 'canvas', note: '16 字节零块用 data_int_list 字面量表达' },
      { id: 's2', section: '§6.1', text: '对 B0 ‖ EncodeAAD(A) ‖ Pad(P) 逐块 Xi = AES_K(X(i−1) ⊕ Bi)', blocks: ['ccm_cbc_mac'], visibility: 'canvas', note: 'ccm_cbc_mac 的契约就是这条链（含 CCM 专用格式化输入），与裸 CBC-MAC 不同；块吸收整链，逐块循环在生成器闭包内，画布上按端点块计 canvas（与 01 的差异是那里整页不可执行）' },
      { id: 's3', section: '§6.1', text: 'T = MSB_t(X_last ⊕ AES_K(Ctr(0)))', blocks: ['ccm_cbc_mac', 'ccm_counter_block', 'data_int_list_to_bytes', 'aes_encrypt_block', 'data_bytes_xor', 'pq_bytes_slice'], visibility: 'canvas', note: 'S0 = AES_K(Ctr(0)) 走计数器块→转换→aes_encrypt_block；X ⊕ S0 用 data_bytes_xor，MSB_t 用 pq_bytes_slice 取 [0,t)（t 以字节计，探针 mask-xor / xor-slice）' },
    ],
    claimBoundaries: ['CBC-MAC 的输入编码是 CCM 专用（B0 / AAD 长度编码 / 各自零填充），不能替换成裸 CBC-MAC'],
    extraGaps: [],
  },
  {
    entryId: '04-CTR',
    steps: [
      { id: 's1', section: '§5.5', text: '计数器块 Ctr_0 … Ctr_m（A_i 格式，i 从 0 起）', blocks: ['ccm_counter_block', 'ctrl_iterate'], visibility: 'canvas', note: 'ccm_counter_block 给单块，多块用 ctrl_iterate 组合' },
      { id: 's2', section: '§6.1', text: 'S_j = AES_K(Ctr_j)', blocks: ['ccm_counter_block', 'data_int_list_to_bytes', 'aes_encrypt_block'], visibility: 'canvas', note: '同 02：计数器块 IntList → 逐字节转换 → aes_encrypt_block（探针 counter-bytes / bytes-ecb）' },
      { id: 's3', section: '§6.1', text: 'C_i = P_i ⊕ S_i', blocks: ['ccm_ctr'], visibility: 'canvas' },
      { id: 's4', section: '§6.1', text: 'T = MSB_t(X ⊕ S0)', blocks: ['ccm_cbc_mac', 'ccm_counter_block', 'data_int_list_to_bytes', 'aes_encrypt_block', 'data_bytes_xor', 'pq_bytes_slice'], visibility: 'canvas', note: '与 03 的 s3 同一条组合：异或后按字节截断（探针 mask-xor / xor-slice）；ccm_ctr 只输出密文段，所以这一步要自己拼' },
    ],
    claimBoundaries: ['同一 key 下 nonce 重用会破坏 CCM 安全性；块模型没有 nonce 唯一性检查'],
    extraGaps: [],
  },
];

const CONFIGS: Record<string, StandardConfig> = {
  'fips180-4-SHA2': {
    id: 'fips180-4-SHA2',
    anchors: `${OUT_DIR}/anchors.json`,
    out: `${OUT_DIR}/verdicts.json`,
    standardNumberRe: /FIPS\s*180-4|180-4/i,
    mappingHeading: /^## .*映射/,
    variantRe: /^(?!.*(?:224|512)).*256/,
    models: CLAUSE_MODELS,
    clauseMatch: true,
  },
  'sp800-38b-cmac': {
    id: 'sp800-38b-cmac',
    anchors: `${OUT_DIR}/anchors-sp800-38b-cmac.json`,
    out: `${OUT_DIR}/verdicts-sp800-38b-cmac.json`,
    standardNumberRe: /SP\s*800-38B|800-38B/i,
    mappingHeading: /^## .*(映射|边界)/,
    variantRe: /cmac/,
    models: CMAC_CLAUSE_MODELS,
    clauseMatch: true,
  },
  'sp800-38c-ccm': {
    id: 'sp800-38c-ccm',
    anchors: `${OUT_DIR}/anchors-sp800-38c-ccm.json`,
    out: `${OUT_DIR}/verdicts-sp800-38c-ccm.json`,
    standardNumberRe: /SP\s*800-38C|800-38C/i,
    mappingHeading: /^## .*(映射|边界)/,
    variantRe: /ccm/,
    models: CCM_CLAUSE_MODELS,
    stepNotesInGaps: true,
    clauseMatch: true,
    recordAppendix: true,
  },
};

interface EntryPage {
  entryId: string;
  entryPath: string;
  title: string;
  mappingText: string;
  mappingLine: number;
  definition: string;
  formula: string;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/** 取某个 `## ` 二级标题下的正文，直到下一个二级标题。找不到返回空串。 */
function sectionOf(md: string, heading: RegExp): { text: string; line: number } {
  const lines = md.split('\n');
  const start = lines.findIndex((line) => heading.test(line));
  if (start < 0) return { text: '', line: 0 };
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index].startsWith('## ')) {
      end = index;
      break;
    }
  }
  return { text: lines.slice(start + 1, end).join('\n').trim(), line: start + 1 };
}

function loadEntryPage(entry: { clauseId: string; entryPath: string }, mappingHeading: RegExp): EntryPage {
  const md = readFileSync(resolve(ROOT, entry.entryPath), 'utf8');
  const mapping = sectionOf(md, mappingHeading);
  const definition = sectionOf(md, /^## 标准定义/);
  const formula = sectionOf(md, /^## 公式或伪代码/);
  const title = (md.split('\n').find((line) => line.startsWith('# ')) || '').replace(/^#\s*/, '');
  return {
    entryId: entry.clauseId,
    entryPath: entry.entryPath,
    title,
    mappingText: mapping.text,
    mappingLine: mapping.line,
    definition: definition.text,
    formula: formula.text,
  };
}

/** 映射小节里反引号点名的块，只保留产品索引里真有的块类型。 */
function mappingBlocks(text: string, index: BlockIndex): Array<{ blockType: string; quote: string }> {
  const known = new Set(index.blocks.map((block) => block.blockType));
  const found = new Map<string, string>();
  // 两种写法都认：裸块名 `` `hash_sha256_pad` `` 与带调用签名的 `` `hash_sha256_compress(V, W)` ``
  for (const match of text.matchAll(/`([a-z][a-z0-9_]*)(\([^`]*\))?`/g)) {
    const name = match[1];
    if (!known.has(name) || found.has(name)) continue;
    const at = text.indexOf(match[0]);
    const quote = text.slice(Math.max(0, at - 40), Math.min(text.length, at + match[0].length + 40)).replace(/\s+/g, ' ');
    found.set(name, quote);
  }
  return [...found.entries()].map(([blockType, quote]) => ({ blockType, quote }));
}

/** 块 tooltip 里引了标准号的块（L2 的候选池）。标准号写法随标准不同，由配置给。 */
function tooltipStandardBlocks(index: BlockIndex, standardNumberRe: RegExp): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of index.blocks) {
    const tooltip = `${block.tooltips.en}\n${block.tooltips.zh}`;
    if (!standardNumberRe.test(tooltip)) continue;
    out.set(block.blockType, tooltip.replace(/\s+/g, ' ').slice(0, 160));
  }
  return out;
}

/**
 * 从文本里取「§ 条款号」，`§6.1–§6.7` 这类区间展开成端点。
 *
 * 只认 `§` 前缀：标准号（FIPS 180-4、SP 800-38B）与附录编号（A.2）不会误入；
 * 所以 tooltip 只写标准号、没写条款号的块会得到空数组——这正是「不可比」的判据。
 */
export function clauseNumbers(text: string): string[] {
  const numbers = new Set<string>();
  const addRange = (from: string, to: string): void => {
    const fromParts = from.split('.');
    const toParts = to.split('.');
    const sameDepth = fromParts.length === toParts.length;
    const samePrefix = fromParts.slice(0, -1).join('.') === toParts.slice(0, -1).join('.');
    const start = Number(fromParts[fromParts.length - 1]);
    const end = Number(toParts[toParts.length - 1]);
    if (!sameDepth || !samePrefix || !Number.isInteger(start) || !Number.isInteger(end) || end < start) return;
    for (let index = start; index <= end; index += 1) {
      numbers.add([...fromParts.slice(0, -1), String(index)].join('.'));
    }
  };
  for (const match of text.matchAll(/§\s*(\d+(?:\.\d+)*)\s*[–—-]\s*§\s*(\d+(?:\.\d+)*)/g)) {
    addRange(match[1], match[2]);
  }
  for (const match of text.matchAll(/§\s*(\d+(?:\.\d+)*)/g)) numbers.add(match[1]);
  return [...numbers];
}

/** 两个条款号是否有交集：相等，或一方是另一方的点分段前缀（§5.1 与 §5.1.1 有交集）。 */
export function clausesIntersect(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);
}

/** 「§条款 步骤 a–b」里的步骤区间。同一小节用步骤编号细分时，块可能只覆盖其中几步。 */
export interface StepRange {
  clause: string;
  start: number;
  end: number;
}

/**
 * 从文本里取步骤区间：`§6.1 步骤 1–8` / `§6.1 步骤 5` / `§6.1 步骤 2–4（格式化见 §A.2）`。
 *
 * 只认「§数字条款 步骤」，附录号（§A.x）与「步骤」以外的区间不参与；单步记成 a–a。
 * SP 800-38C 的 §6.1 用八步细分，光比条款号会把「步骤 2–4 的 CBC-MAC」算成「步骤 5–8 的 CTR」的证据。
 */
export function stepRanges(text: string): StepRange[] {
  const ranges: StepRange[] = [];
  for (const match of text.matchAll(/§\s*(\d+(?:\.\d+)*)\s*步骤\s*(\d+)(?:\s*[–—-]\s*(\d+))?/g)) {
    const start = Number(match[2]);
    const end = match[3] ? Number(match[3]) : start;
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) continue;
    ranges.push({ clause: match[1], start, end });
  }
  return ranges;
}

/** 两组步骤区间是否至少有一段重叠。 */
export function stepsIntersect(a: StepRange[], b: StepRange[]): boolean {
  return a.some((left) => b.some((right) => left.start <= right.end && right.start <= left.end));
}

/**
 * 从文本里取「附录号」：`§A.2` / `Appendix A.2.1` / `附录 C`，区间 `A.2–A.3` 展开成端点。
 *
 * 附录号与正文章节号是**两套编号**（`§A.2` 的 2 不是 `§6.2` 的 2），不能交叉比大小或前缀。
 * 本函数只用于把「块自述指向附录」这件事显式记进产物，不参与 `clauseNumbers` 的正文交集。
 */
export function appendixNumbers(text: string): string[] {
  const numbers = new Set<string>();
  const prefix = String.raw`(?:Appendix|附录|§)`;
  const rangeRe = new RegExp(
    String.raw`${prefix}\s*([A-Z](?:\.\d+)*)\s*[–—-]\s*(?:Appendix\s*|附录\s*|§\s*)?([A-Z](?:\.\d+)*)`,
    'g',
  );
  const singleRe = new RegExp(String.raw`${prefix}\s*([A-Z](?:\.\d+)*)`, 'g');
  for (const match of text.matchAll(rangeRe)) {
    const fromParts = match[1].split('.');
    const toParts = match[2].split('.');
    const start = Number(fromParts[fromParts.length - 1]);
    const end = Number(toParts[toParts.length - 1]);
    const sameDepth = fromParts.length === toParts.length;
    const samePrefix = fromParts.slice(0, -1).join('.') === toParts.slice(0, -1).join('.');
    if (!sameDepth || !samePrefix || !Number.isInteger(start) || !Number.isInteger(end) || end < start) continue;
    for (let index = start; index <= end; index += 1) {
      numbers.add([...fromParts.slice(0, -1), String(index)].join('.'));
    }
  }
  for (const match of text.matchAll(singleRe)) numbers.add(match[1]);
  return [...numbers];
}

/**
 * 从块名取变体轴标签：`hash_sha224_hash` → `SHA-224`、`hash_sha512_pad` → `SHA-512`。
 *
 * 只认 SHA-2 的三位变体号（224/256/384/512）。块名里没有变体号的（`cmac_*`、`ccm_*`）返回空串——
 * 那些标准的 `variantRe` 命中全部候选块，变体闸门是空操作，拒因里也不必编一个变体名。
 */
export function variantOfBlock(blockType: string): string {
  // 块名形如 `hash_sha224_hash`：变体号紧跟在 `sha` 后面，前面是字母不是分隔符，
  // 按 `_<数字>_` 取会全部落空（这条曾被自测抓到）。
  const match = blockType.match(/sha(224|256|384|512)(?![0-9])/);
  return match ? `SHA-${match[1]}` : '';
}

export interface ClauseMatch {
  blockClauses: string[];
  positionClauses: string[];
  /** 逐对的交集（用于报告里写清「哪个条款号对上了哪个定位」）。 */
  intersection: Array<{ block: string; position: string }>;
}

/** L2 的条款比对：tooltip 的条款号 ∩ 条款「标准定位」的条款号。任一侧为空即不可比。 */
export function clauseIntersection(blockText: string, positionText: string): ClauseMatch {
  const blockClauses = clauseNumbers(blockText);
  const positionClauses = clauseNumbers(positionText);
  const intersection: Array<{ block: string; position: string }> = [];
  for (const block of blockClauses) {
    for (const position of positionClauses) {
      if (clausesIntersect(block, position)) intersection.push({ block, position });
    }
  }
  return { blockClauses, positionClauses, intersection };
}

/** L3 查询：页面标题 + 标准定义首句（不含映射小节的块名，避免把 L1 信息灌进候选）。 */
function queryFor(page: EntryPage, standardName: string): string {
  const firstSentence = page.definition.split(/[。\n]/).find((part) => part.trim().length > 4) || page.definition;
  return `${standardName} ${page.title} ${firstSentence.trim()}`;
}

function tierOf(model: ClauseModel, layer: Layer): { tier: Tier; reason: string } {
  if (model.nonExecutable) return { tier: 'missing', reason: 'non-executable' };
  const canvas = model.steps.filter((step) => step.visibility === 'canvas').length;
  const none = model.steps.filter((step) => step.visibility === 'none').length;
  if (none === model.steps.length) return { tier: 'missing', reason: 'no-block' };
  if (canvas === model.steps.length && layer !== 'none') return { tier: 'build', reason: 'all-steps-canvas' };
  return { tier: 'partial', reason: canvas > 0 ? 'mixed-steps' : 'internal-only' };
}

function main(): void {
  const config = selectStandard(process.argv.slice(2));
  const anchors = readJson<AnchorFile>(config.anchors);
  const index = readJson<BlockIndex>(INDEX);
  const manifest = readJson<{ entries: Array<{ id: string; standard: string; version: string }> }>(MANIFEST);
  const standard = manifest.entries.find((entry) => entry.id === config.id);
  if (!standard) throw new Error(`manifest 缺 ${config.id}`);
  if (anchors.standard.id !== standard.id) throw new Error('anchors 与 manifest 的标准 id 不一致，先重跑第 1 段');

  const standardBlocks = tooltipStandardBlocks(index, config.standardNumberRe);
  // FIPS 180-4 的 L2 靠块 tooltip 自带标准锚点（§148 补齐 256 路径，§159 补齐 512 压缩块）。
  // 族内八块必须齐全：少一块就说明有人把文案改回旧写法，那块从此进不了 L2，证据会静默变干。
  // 守卫范围由 SHA2_BLOCK_RE 定义，别再写回 /^hash_sha256_/（那个范围放过了 SHA-512 压缩块）。
  const sha2Blocks = index.blocks.filter((block) => SHA2_BLOCK_RE.test(block.blockType));
  const sha2Unanchored = sha2Blocks.filter((block) => !config.standardNumberRe.test(`${block.tooltips.en}\n${block.tooltips.zh}`));
  const sha2Anchored = sha2Blocks.length - sha2Unanchored.length;
  if (config.id === 'fips180-4-SHA2' && sha2Blocks.length === 0) throw new Error('索引缺 SHA-2 块，无法复核 L2');
  if (config.id === 'fips180-4-SHA2' && sha2Unanchored.length > 0) {
    throw new Error(
      `SHA-2 tooltip 锚点不全（${sha2Blocks.length - sha2Unanchored.length}/${sha2Blocks.length}）：缺锚点的块进不了 L2，先补 FIPS 180-4 条款号——${sha2Unanchored.map((block) => block.blockType).join('、')}`,
    );
  }
  const sha2Status = config.id === 'fips180-4-SHA2'
    ? `${sha2Anchored}/${sha2Blocks.length} 个 SHA-2 块 tooltip 带 FIPS 180-4 条款锚点（填充 §5.1.1／§5.1.2、压缩 §6.2.2 与 §6.4.2 步骤 1–4，其中调度单列步骤 1、给定调度的压缩列步骤 2–4；一次性哈希 §6.3 与 §6.4.2、§6.5–§6.7）；锚点是块自述，不等于与标准逐行等价`
    : '';
  const clauses = config.models.map((model) => {
    const anchorEntry = anchors.entries.find((entry) => entry.clauseId === model.entryId);
    if (!anchorEntry) throw new Error(`anchors 缺条目 ${model.entryId}`);
    const page = loadEntryPage(anchorEntry, config.mappingHeading);
    const l1Blocks = mappingBlocks(page.mappingText, index);
    const hits: SearchHit[] = search(index, {
      inTypes: [],
      outTypes: [],
      text: queryFor(page, standard.standard),
      limit: 10,
    });
    const top5 = hits.slice(0, 5).map((hit) => ({ blockType: hit.blockType, score: Math.round(hit.score * 100) / 100 }));
    const l2Candidates = hits.slice(0, 5).filter((hit) => standardBlocks.has(hit.blockType));
    const sameVariant = (blockType: string): boolean => config.variantRe.test(blockType);
    const l2Blocks: Array<{ blockType: string; tooltip: string; sameVariant: boolean; variant?: string; clause?: ClauseMatch }> = [];
    const l2Incomparable: Array<{ blockType: string; tooltip: string; appendixClauses?: string[]; reason: string }> = [];
    const l2Rejected: Array<{
      blockType: string;
      tooltip: string;
      tooltipClauses: string[];
      positionClauses: string[];
      appendixClauses?: string[];
      /** 变体轴：块名里的 SHA-2 变体号（只作描述；块名没有变体号时不写该字段）。 */
      variant?: string;
      tooltipSteps?: StepRange[];
      positionSteps?: StepRange[];
      reason: string;
    }> = [];
    const clausePosition = anchorEntry.standardPosition ?? '';
    if (config.clauseMatch && clauseNumbers(clausePosition).length === 0) {
      // fail-closed：开了条款比对却没有条款号，说明条目页「标准定位」被改回描述性文字，不能静默放行。
      throw new Error(`${model.entryId}: 条款标准定位没有条款号（${JSON.stringify(anchorEntry.standardPosition)}），L2 无法做条款比对`);
    }
    for (const hit of l2Candidates) {
      const tooltip = standardBlocks.get(hit.blockType) || '';
      if (!config.clauseMatch) {
        l2Blocks.push({ blockType: hit.blockType, tooltip, sameVariant: sameVariant(hit.blockType) });
        continue;
      }
      const match = clauseIntersection(tooltip, clausePosition);
      const blockAppendix = appendixNumbers(tooltip);
      const blockVariant = variantOfBlock(hit.blockType);
      // 变体只记录、不单独设闸。FIPS 180-4 的条款号本身已分离变体：§6.2.2 是 SHA-256、
      // §6.4.2 是 SHA-512、§6.3 是 SHA-224——条款轴已经回答了「这是哪条路径的块」。
      // 再加一层标准级变体过滤会与条目页自己的「项目映射」冲突：五个页面的 L1 各自都点名了
      // SHA-224/512 的块（02 的 hash_sha512_pad、05 的 hash_sha224_hash 等），
      // 同一块在 L1 算证据、在 L2 被变体轴拒，产物会自相矛盾（S10 的 variantLabel 因此撤掉）。
      if (match.blockClauses.length === 0) {
        l2Incomparable.push({
          blockType: hit.blockType,
          tooltip,
          ...(blockAppendix.length > 0 ? { appendixClauses: blockAppendix } : {}),
          ...(blockVariant ? { variant: blockVariant } : {}),
          reason:
            blockAppendix.length > 0
              ? `tooltip 只引附录号（${blockAppendix.map((item) => `§${item}`).join('、')}）：附录号与条款标准定位的正文号是两套编号，不可比`
              : 'tooltip 只有标准号、没有条款号，不可比',
        });
        continue;
      }
      if (match.intersection.length === 0) {
        l2Rejected.push({
          blockType: hit.blockType,
          tooltip,
          tooltipClauses: match.blockClauses,
          positionClauses: match.positionClauses,
          ...(blockAppendix.length > 0 ? { appendixClauses: blockAppendix } : {}),
          ...(blockVariant ? { variant: blockVariant } : {}),
          reason:
            blockAppendix.length > 0
              ? `tooltip 正文条款号与条款标准定位没有交集（另引附录号 ${blockAppendix.map((item) => `§${item}`).join('、')}，不同轴不比）`
              : 'tooltip 条款号与条款标准定位没有交集',
        });
        continue;
      }
      // 条款号相交后再按步骤收一次：同一小节用「§6.1 步骤 N」细分时，
      // 「步骤 2–4 的 CBC-MAC」不能算成「步骤 5–8 的 CTR」的证据。
      // 只有双方对每个共享条款都写了步骤才收紧；任一侧缺失就退回条款级，不猜。
      const sharedClauses = match.intersection
        .filter((pair) => pair.block === pair.position)
        .map((pair) => pair.block);
      const tooltipSteps = stepRanges(tooltip);
      const positionSteps = stepRanges(clausePosition);
      const stepComparable = sharedClauses.length > 0 && sharedClauses.every(
        (clause) => tooltipSteps.some((item) => item.clause === clause)
          && positionSteps.some((item) => item.clause === clause),
      );
      if (stepComparable) {
        const tooltipShare = tooltipSteps.filter((item) => sharedClauses.includes(item.clause));
        const positionShare = positionSteps.filter((item) => sharedClauses.includes(item.clause));
        if (!stepsIntersect(tooltipShare, positionShare)) {
          l2Rejected.push({
            blockType: hit.blockType,
            tooltip,
            tooltipClauses: match.blockClauses,
            positionClauses: match.positionClauses,
            ...(blockAppendix.length > 0 ? { appendixClauses: blockAppendix } : {}),
            tooltipSteps: tooltipShare,
            positionSteps: positionShare,
            reason: `条款号相交但步骤区间不相交：块自述 ${tooltipShare.map((item) => `§${item.clause} 步骤 ${item.start}–${item.end}`).join('、')}，条款标准定位 ${positionShare.map((item) => `§${item.clause} 步骤 ${item.start}–${item.end}`).join('、')}`,
          });
          continue;
        }
      }
      l2Blocks.push({
        blockType: hit.blockType,
        tooltip,
        sameVariant: sameVariant(hit.blockType),
        ...(blockVariant ? { variant: blockVariant } : {}),
        clause: match,
      });
    }    const layer: Layer = l1Blocks.length > 0 ? 'L1' : l2Blocks.length > 0 ? 'L2' : top5.length > 0 ? 'L3' : 'none';
    const { tier, reason } = tierOf(model, layer);
    const sectionUnits = anchors.clauseUnits
      .filter((unit) => unit.entryId === model.entryId)
      .map((unit) => ({
        section: unit.section,
        click: unit.click,
        anchorLevel: unit.anchorLevel,
        matchesDeclared: unit.matchesDeclared,
        slice_sha256: unit.source.slice_sha256,
        heading: unit.source.heading,
      }));
    // 不可执行条款只报一条原因：导航页不该被拆成「某步没有块」的噪音。
    const gaps = model.nonExecutable ? [model.nonExecutable] : [
      ...model.extraGaps,
      ...model.steps
        .filter((step) => step.visibility !== 'canvas')
        .map((step) => `${step.section} 步骤「${step.text}」${step.visibility === 'internal' ? '只在生成器闭包里，画布无法逐步核' : '没有对应块'}${config.stepNotesInGaps && step.note ? `（${step.note}）` : ''}`),
    ];
    return {
      clauseId: page.entryId,
      entryPath: page.entryPath,
      title: page.title,
      standardPosition: anchorEntry.standardPosition,
      tier,
      tierReason: reason,
      evidenceLayer: layer,
      anchors: sectionUnits,
      evidence: {
        l1: {
          hit: l1Blocks.length > 0,
          blocks: l1Blocks,
          source: { path: page.entryPath, line: page.mappingLine, heading: '项目映射' },
        },
        l2: config.clauseMatch ? {
          hit: l2Blocks.length > 0,
          clausePosition,
          blocks: l2Blocks,
          incomparable: l2Incomparable,
          rejected: l2Rejected,
          ...(config.id === 'fips180-4-SHA2' ? { sha2Status } : {}),
          ...(config.recordAppendix ? {
            appendix: [...l2Blocks, ...l2Incomparable, ...l2Rejected]
              .map((block) => ({ blockType: block.blockType, appendixClauses: appendixNumbers(block.tooltip) }))
              .filter((item) => item.appendixClauses.length > 0),
            clauseStatus:
              '已启用条款号闸门（clauseMatch=true）：块 tooltip 先写正文步骤号（§6.1 步骤 N）参与比较；实现细节在附录 A，附录号单列在 appendix 里，两套编号不跨轴比较',
          } : {}),
          note: 'L2 = tooltip 标准号 ∩ 条款号交集（§5.1 与 §5.1.1 视为相交，§6.1–§6.7 按区间展开）∩ 同一查询的前 5 个 BM25 候选；变体只作描述字段（variant / sameVariant），不单独设闸——FIPS 180-4 的条款号本身已分离变体（§6.2.2 / §6.4.2 / §6.3），标准级变体过滤会与条目页「项目映射」（L1）冲突；tooltip 只有标准号 / 只引附录号的块列入 incomparable，条款号对不上的列入 rejected',
        } : {
          hit: l2Blocks.length > 0,
          blocks: l2Blocks,
          // 附录号与正文条款号不同轴（§A.2 的 2 不是 §6.2 的 2），套用条款号闸门只会把证据清空
          // 而不是变准；这里逐块把附录号记下来并给一句口径说明，避免「看着是命中、其实是附录」。
          appendix: l2Blocks
            .map((block) => ({ blockType: block.blockType, appendixClauses: appendixNumbers(block.tooltip) }))
            .filter((item) => item.appendixClauses.length > 0),
          clauseStatus:
            '未启用条款号闸门（clauseMatch=false）：本标准的块自述引附录号（§A.x），条目「标准定位」是正文条款号（§6.x），两套编号不同轴，交集恒为空',
          note: '标准号取自块 tooltip，且该块须出现在同一查询的前 5 个 BM25 候选里；sameVariant 标出是否就是本条路径的变体',
        },
        l3: {
          hit: top5.length > 0,
          query: queryFor(page, standard.standard),
          top5,
          note: 'L3 只作候选，不单独升级档位',
        },
      },
      steps: model.steps,
      stepCounts: {
        total: model.steps.length,
        canvas: model.steps.filter((step) => step.visibility === 'canvas').length,
        internal: model.steps.filter((step) => step.visibility === 'internal').length,
        none: model.steps.filter((step) => step.visibility === 'none').length,
      },
      gaps,
      claimBoundaries: model.claimBoundaries,
      semantic_equivalence: 'unverified',
    };
  });

  const count = (tier: Tier): number => clauses.filter((clause) => clause.tier === tier).length;
  const layers = { L1: 0, L2: 0, L3: 0, none: 0 };
  for (const clause of clauses) layers[clause.evidenceLayer] += 1;

  const payload = {
    schemaVersion: 1,
    generatedBy: 'scripts/p4-verdicts.ts',
    standard: { id: standard.id, name: standard.standard, version: standard.version, source_checked_at: anchors.standard.source_checked_at },
    inputs: {
      anchors: config.anchors.replace(`${ROOT}/`, ''),
      anchorsSource: anchors.source,
      blockIndex: 'src/services/ai-helper/block-index.json',
      blockTypes: index.blocks.length,
      tooltipStandardPool: { size: standardBlocks.size, blocks: [...standardBlocks.keys()] },
    },
    rules: {
      noProjectStatusField: true,
      tiers: 'build = 全部步骤 canvas 且有 L1/L2；partial = 混合或仅内部；missing = 无可执行单元 / 全无块',
      evidence: config.clauseMatch
        ? 'L1 映射块名 > L2 tooltip 标准号 ∩ 条款号交集 ∩ BM25 候选 > L3 BM25 候选（只作候选）'
        : 'L1 映射块名 > L2 tooltip 标准号 ∩ BM25 候选 > L3 BM25 候选（只作候选）',
      ...(config.clauseMatch
        ? {
            l2Clause: 'L2 命中还须 tooltip 引用的条款号与条款「标准定位」有交集（点分段前缀）：§5.1 与 §5.1.1、§6 与 §6.2.2 视为相交，区间 §6.1–§6.7 展开后再比；tooltip 只有标准号时该块标为不可比、不计命中',
          }
        : {}),
      semanticEquivalence: 'unverified',
    },
    counts: {
      clauses: clauses.length,
      build: count('build'),
      partial: count('partial'),
      missing: count('missing'),
      evidenceLayers: layers,
      clausesWithSameVariantL2: clauses.filter((clause) => clause.evidence.l2.blocks.some((block) => block.sameVariant)).length,
      gaps: clauses.reduce((sum, clause) => sum + clause.gaps.length, 0),
    },
    clauses,
  };
  writeFileSync(config.out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  for (const clause of clauses) {
    console.log(`VERDICT ${clause.clauseId.padEnd(22)} ${clause.tier.padEnd(8)} layer=${clause.evidenceLayer} ` +
      `steps=${clause.stepCounts.canvas}/${clause.stepCounts.total} canvas, L1=${clause.evidence.l1.blocks.length} ` +
      `L2=${clause.evidence.l2.blocks.length} L3top5=${clause.evidence.l3.top5.slice(0, 3).map((hit) => hit.blockType).join(',')}`);
  }
  console.log(`VERDICTS build=${count('build')} partial=${count('partial')} missing=${count('missing')} ` +
    `layers=${JSON.stringify(layers)} gaps=${payload.counts.gaps}`);
  console.log(`VERDICTS out=${config.out.replace(`${ROOT}/`, '')}`);
}

/**
 * 纯函数自检：条款号解析与交集判定是 L2 判据的核心，单独跑一遍，
 * 免得只能靠产物反推（`node dist-verify/p4/p4-verdicts.js --self-test`）。
 */
export function selfTest(): void {
  const cases: Array<{ name: string; ok: boolean }> = [
    { name: 'clauseNumbers 单点', ok: JSON.stringify(clauseNumbers('FIPS 180-4 §5.1.1')) === JSON.stringify(['5.1.1']) },
    { name: 'clauseNumbers 区间展开', ok: clauseNumbers('§6.1–§6.7').join(',') === '6.1,6.2,6.3,6.4,6.5,6.6,6.7' },
    { name: 'clauseNumbers 列表', ok: clauseNumbers('FIPS 180-4 §6.2.2、§6.4.2').join(',') === '6.2.2,6.4.2' },
    { name: 'clauseNumbers 无条款号', ok: clauseNumbers('SHA-224 one-shot hash (FIPS 180-4): sha256 core').length === 0 },
    { name: '§5.1 与 §5.1.1 相交', ok: clauseIntersection('— §5.1.1', 'FIPS 180-4 §5.1，§5.2').intersection.length === 1 },
    { name: '§6.2.2 与 §6.1–§6.7 相交', ok: clauseIntersection('— §6.2.2 steps 2–4', '§6.1–§6.7').intersection.length > 0 },
    { name: '§5.1.1 与 §6.2.2 不相交', ok: clauseIntersection('— §5.1.1', 'FIPS 180-4 §6.2.2、§6.4.2').intersection.length === 0 },
    { name: 'appendixNumbers 取附录号', ok: appendixNumbers('CCM 首块 B0（SP 800-38C §A.2）').join(',') === 'A.2' },
    { name: 'appendixNumbers 附录区间展开', ok: appendixNumbers('NIST SP 800-38C Appendix A.2–A.3').join(',') === 'A.2,A.3' },
    { name: 'appendixNumbers 中文附录', ok: appendixNumbers('AES-128 官方向量（附录 C Example 1-3）').join(',') === 'C' },
    { name: 'clauseNumbers 不把附录号当条款号', ok: clauseNumbers('SP 800-38C §A.2.2').length === 0 },
    { name: '正文号与附录号不跨轴相交', ok: clauseIntersection('SP 800-38C §A.2', 'NIST SP 800-38C §6.1–§6.2').intersection.length === 0 },
    { name: '块自述正文号与附录号并出', ok: clauseNumbers('CCM 首块 B0（SP 800-38C §6.1 步骤 1，布局见 §A.2.1）').join(',') === '6.1' && appendixNumbers('CCM 首块 B0（SP 800-38C §6.1 步骤 1，布局见 §A.2.1）').join(',') === 'A.2.1' },
    { name: '步骤区间不被当成条款区间', ok: clauseNumbers('CCM 认证加密（NIST SP 800-38C §6.1 步骤 1–8）').join(',') === '6.1' },
    { name: 'stepRanges 解析', ok: JSON.stringify(stepRanges('CCM CBC-MAC（SP 800-38C §6.1 步骤 2–4，格式化见 §A.2）')) === JSON.stringify([{ clause: '6.1', start: 2, end: 4 }]) },
    { name: '步骤单步记成 a–a', ok: JSON.stringify(stepRanges('§6.1 步骤 1')) === JSON.stringify([{ clause: '6.1', start: 1, end: 1 }]) },
    { name: '步骤区间相交判定', ok: stepsIntersect([{ clause: '6.1', start: 6, end: 8 }], [{ clause: '6.1', start: 5, end: 8 }]) && !stepsIntersect([{ clause: '6.1', start: 2, end: 4 }], [{ clause: '6.1', start: 5, end: 8 }]) },
    { name: 'clauseIntersection 返回成对的 block/position', ok: clauseIntersection('SP 800-38C §6.1 步骤 2–4', 'NIST SP 800-38C §6.1 步骤 5–8').intersection[0]?.block === '6.1' },
    { name: 'variantOfBlock 取 SHA-2 变体号', ok: variantOfBlock('hash_sha224_hash') === 'SHA-224' && variantOfBlock('hash_sha256_pad_text') === 'SHA-256' && variantOfBlock('hash_sha512_pad') === 'SHA-512' },
    { name: '非 SHA-2 块名无变体号', ok: variantOfBlock('cmac_mac') === '' && variantOfBlock('ccm_b0') === '' },
    { name: 'FIPS 条款号本身分离变体', ok: clauseIntersection('SHA-224 one-shot hash (FIPS 180-4 §6.3, IV per §5.3.2)', 'FIPS 180-4 §6.2.2、§6.4.2').intersection.length === 0 && clauseIntersection('SHA-384/512 one-shot hash (FIPS 180-4 §6.4.2, §6.5)', 'FIPS 180-4 §6.2.2、§6.4.2').intersection.length > 0 },
    { name: '变体块按条款号参与 L2（不另设闸）', ok: clauseIntersection('SHA-512 padding (FIPS 180-4 §5.1.2)', 'FIPS 180-4 §5.1，§5.2').intersection.length > 0 && clauseIntersection('SHA-224 one-shot hash (FIPS 180-4 §6.3, IV per §5.3.2)', 'FIPS 180-4 §6.1–§6.7').intersection.length > 0 },
    { name: 'CMAC/CCM 块名不带 SHA-2 变体号', ok: ['cmac_mac', 'ccm_b0'].every((type) => variantOfBlock(type) === '') },
    // §159：锚点守卫曾只覆盖 hash_sha256_*（4/8），SHA-512 压缩块因此在无锚点状态下存活多轮。
    { name: 'SHA-2 锚点守卫覆盖四变体且不含 SHA-3', ok: ['hash_sha224_hash', 'hash_sha256_pad_hex', 'hash_sha512_pad', 'hash_sha512_compress'].every((type) => SHA2_BLOCK_RE.test(type)) && !SHA2_BLOCK_RE.test('hash_sha3_pad_text') },
    { name: 'SHA-512 压缩块锚点与 §6.4.2 相交', ok: clauseIntersection('SHA-512 round function (64-bit words, 80 rounds): v (8 words) + w (80 words) → 8 words — FIPS 180-4 §6.4.2 steps 2–4', 'FIPS 180-4 §6.2.2、§6.4.2').intersection.length > 0 },
  ];
  let failed = 0;
  for (const item of cases) {
    console.log(`SELFTEST ${item.ok ? 'ok  ' : 'FAIL'} ${item.name}`);
    if (!item.ok) failed += 1;
  }
  if (failed > 0) throw new Error(`clause self-test failed: ${failed}/${cases.length}`);
  console.log(`SELFTEST ${cases.length}/${cases.length} passed`);
}

if (process.argv.includes('--self-test')) selfTest();
else main();
