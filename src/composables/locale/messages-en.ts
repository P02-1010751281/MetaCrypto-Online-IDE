export const MESSAGES_EN: Record<string, string> = {
  CRYPTO_LOGIC_XOR_XOR: 'XOR^XOR',
  CRYPTO_LOGIC_OR_XOR: 'OR^XOR',
  CRYPTO_LOGIC_AND_XOR: 'AND^XOR',
  CRYPTO_LOGIC_XOR_OR: 'XOR^OR',
  CRYPTO_LOGIC_OR_OR: 'OR^OR',
  CRYPTO_LOGIC_AND_OR: 'AND^OR',
  CRYPTO_LOGIC_XOR_AND: 'XOR^AND',
  CRYPTO_LOGIC_OR_AND: 'OR^AND',
  CRYPTO_LOGIC_AND_AND: 'AND^AND',
  CRYPTO_LOGIC_XOR: 'XOR',
  CRYPTO_LOGIC_OR: 'OR',
  CRYPTO_LOGIC_AND: 'AND',
  CRYPTO_LOGIC_NOT: 'NOT',
  CRYPTO_LOGIC_COMPOUND_TOOLTIP: 'Execute compound logic operation',
  CRYPTO_LOGIC_TOOLTIP: 'Execute logic operation on inputs',
  CRYPTO_LOGIC_NOT_TOOLTIP: 'Execute NOT operation on input',
  CRYPTO_LOGIC_OUTPUT_VAR: 'Output Var',

  CRYPTO_BITWISE_AND: 'Bitwise AND(&)',
  CRYPTO_BITWISE_OR: 'Bitwise OR(|)',
  CRYPTO_BITWISE_XOR: 'Bitwise XOR(^)',
  CRYPTO_BITWISE_RIGHT_SHIFT: 'Right Shift(>>)',
  CRYPTO_BITWISE_LEFT_SHIFT: 'Left Shift(<<)',
  CRYPTO_BITWISE_RIGHT_ROTATE: 'Right Rotate(>>>)',
  CRYPTO_BITWISE_LEFT_ROTATE: 'Left Rotate(<<<)',
  CRYPTO_BITWISE_TOOLTIP:
    'Execute bitwise logic operation on two inputs, can be chained',
  CRYPTO_BIT_OPERATION_TOOLTIP:
    'Execute bitwise operation (logic/shift/rotate) on two inputs, can be chained',
  CRYPTO_BIT_NOT32: 'NOT32(',
  CRYPTO_BIT_NOT32_TOOLTIP: '32-bit bitwise NOT on input',
  CRYPTO_U64_NUMBER_TOOLTIP:
    'Unsigned 64-bit integer literal: decimal or 0x hex, kept as written',
  CRYPTO_I64_NUMBER_TOOLTIP:
    'Signed 64-bit integer literal: decimal or 0x hex, optional leading minus',
  CRYPTO_U64_OPERATION_TOOLTIP:
    'Arithmetic or bitwise op on two unsigned 64-bit values: shift count modulo 64, result modulo 2^64',
  CRYPTO_I64_OPERATION_TOOLTIP:
    'Arithmetic or bitwise op on two signed 64-bit values: arithmetic right shift, division truncates toward zero, result wraps in two\'s complement',
  CRYPTO_U64_NOT_TOOLTIP:
    '64-bit bitwise NOT: result modulo 2^64 (the bit pattern of ~ on uint64_t in C)',
  CRYPTO_I64_NOT_TOOLTIP:
    '64-bit bitwise NOT: inverts the two\'s complement bits and reads back as signed',
  CRYPTO_U64_COMPARE_TOOLTIP:
    'Compare two unsigned 64-bit values; signed and unsigned orders differ, do not mix',
  CRYPTO_I64_COMPARE_TOOLTIP:
    'Compare two signed 64-bit values by two\'s complement numeric order',
  CRYPTO_U64_FROM_U32_TOOLTIP:
    'uint32_t -> uint64_t zero extension: value unchanged, width becomes 64-bit',
  CRYPTO_U32_FROM_U64_TOOLTIP:
    'uint64_t -> uint32_t truncation: keep the low 32 bits, same as the C conversion',
  CRYPTO_I64_FROM_I32_TOOLTIP:
    'int32_t -> int64_t sign extension: value unchanged, width becomes 64-bit',
  CRYPTO_I32_FROM_I64_TOOLTIP:
    'int64_t -> int32_t truncation: keep the low 32 bits and read back as two\'s complement, same as the C conversion',
  CRYPTO_U64_FROM_I64_TOOLTIP:
    'int64_t -> uint64_t bit reinterpretation: bits unchanged, negatives become 2^64 minus their magnitude',
  CRYPTO_I64_FROM_U64_TOOLTIP:
    'uint64_t -> int64_t bit reinterpretation: bits unchanged, values above 2^63-1 become negative',
  CRYPTO_U16_LOAD_TOOLTIP:
    'Assemble bytes[offset..offset+1] into an unsigned 16-bit integer in the chosen byte order (BE: highest byte first, LE: lowest byte first)',
  CRYPTO_U16_STORE_TOOLTIP:
    'Split the 16-bit value into 2 bytes in the chosen byte order and write them back into bytes[offset..offset+1] in place',
  CRYPTO_U32_LOAD_TOOLTIP:
    'Assemble bytes[offset..offset+3] into an unsigned 32-bit integer in the chosen byte order (BE: highest byte first, LE: lowest byte first)',
  CRYPTO_U32_STORE_TOOLTIP:
    'Split the 32-bit value into 4 bytes in the chosen byte order and write them back into bytes[offset..offset+3] in place',
  CRYPTO_U64_LOAD_TOOLTIP:
    'Assemble bytes[offset..offset+7] into an unsigned 64-bit integer in the chosen byte order (BE: highest byte first, LE: lowest byte first)',
  CRYPTO_U64_STORE_TOOLTIP:
    'Split the 64-bit value into 8 bytes in the chosen byte order and write them back into bytes[offset..offset+7] in place',
  CRYPTO_ASSIGN_TOOLTIP: 'Assignment: left value equals right value',
  CRYPTO_EXPR_INFIX_TOOLTIP:
    'Expression block: supports XOR, AND, OR, =; with = both inputs accept 64-bit values, and the Number side is zero-extended from the 32-bit unsigned domain (use a U64 literal block for constants above 32 bits)',

  CRYPTO_ROTATE_LEFT: '32-bit Rotate Left Input',
  CRYPTO_ROTATE_LEFT_BIT: 'Bits',
  CRYPTO_ROTATE_LEFT_OP: '32-bit Rotate Left with Op Input',
  CRYPTO_ROTATE_LEFT_TOOLTIP: 'Rotate left by specified bits',
  CRYPTO_ROTATE_LEFT_OP_TOOLTIP:
    'Rotate left then execute operation (XOR, AND, OR, ADD)',
  CRYPTO_ROTATE_RIGHT: '32-bit Rotate Right Input',
  CRYPTO_ROTATE_RIGHT_OP: '32-bit Rotate Right with Op Input',
  CRYPTO_ROTATE_RIGHT_TOOLTIP: 'Rotate right by specified bits',
  CRYPTO_ROTATE_RIGHT_OP_TOOLTIP:
    'Rotate right then execute operation (XOR, AND, OR, ADD)',
  CRYPTO_BYTE_SUBSTITUTE: 'Byte Substitute Input',
  CRYPTO_BYTE_SUBSTITUTE_OUTPUT: 'Output Var',
  CRYPTO_BYTE_SUBSTITUTE_TOOLTIP: 'Substitute input byte with output byte',

  CRYPTO_ITERATE: 'Iterate',
  CRYPTO_ITERATE_TIMES: 'times',
  CRYPTO_ITERATE_DO: 'Do',
  CRYPTO_ITERATE_TOOLTIP: 'Custom iteration loop',
  CRYPTO_ABORT: 'Abort(',
  CRYPTO_ABORT_TOOLTIP:
    'Aborts the current procedure with an error: JavaScript emits throw new Error(...), Python emits raise ValueError(...); used for reject-on-failure paths, so later statements never run',

  CRYPTO_CURVE_PARAMS: 'Elliptic Curve Params',
  CRYPTO_CURVE_PARAMS_TOOLTIP: 'Set elliptic curve a, b, p parameters',
  CRYPTO_CURVE_POINT: 'Elliptic Curve Point',
  CRYPTO_CURVE_POINT_TOOLTIP: 'Define a point on elliptic curve',
  CRYPTO_CURVE_DOUBLE_POINT: 'Elliptic Curve Double Point',
  CRYPTO_CURVE_DOUBLE_POINT_TOOLTIP: 'Calculate double point on elliptic curve',
  CRYPTO_CURVE_ADD: 'Elliptic Curve Point Addition',
  CRYPTO_CURVE_ADD_TOOLTIP: 'Execute point addition on elliptic curve',
  CRYPTO_CURVE_MULTIPLY: 'Elliptic Curve Scalar Multiply',
  CRYPTO_CURVE_MULTIPLY_TOOLTIP:
    'Execute k-times point multiplication on elliptic curve',

  CRYPTO_SBOX_SIZE: 'S-box Size',
  CRYPTO_SBOX_ROW: 'Row',
  CRYPTO_SBOX_TOOLTIP: 'Define an S-box lookup table, click + to import CSV',
  CRYPTO_SBOX_SUB: 'S-box Substitute Input Var',
  CRYPTO_SBOX_SUB_VAR: 'S-box',
  CRYPTO_SBOX_SUB_TOOLTIP:
    'Apply an S-box to an unsigned 32-bit word in big-endian byte order; the first 256 entries must be integer byte values.',

  CRYPTO_SM3_PAD_TEXT: 'SM3 Text Pad',
  CRYPTO_SM3_PAD_TEXT_TOOLTIP: 'SM3 text string padding (UTF-8)',
  CRYPTO_SM3_PAD_HEX: 'SM3 Hex Pad',
  CRYPTO_SM3_PAD_HEX_TOOLTIP: 'SM3 hex string padding (2 hex chars = 1 byte)',
  CRYPTO_SM3_PAD: 'SM3 Pad',
  CRYPTO_SM3_PAD_TOOLTIP:
    'SM3 message padding: pad message to multiple of 512 bits',
  CRYPTO_SM3_COMPRESS: 'SM3 Compress',
  CRYPTO_SM3_COMPRESS_TOOLTIP:
    "SM3 compression function: OUT = CF(V, B) with expanded message W, W'",

  CRYPTO_SHA256_PAD: 'SHA-256 Pad',
  CRYPTO_SHA256_PAD_TOOLTIP: 'SHA-256 message padding (1 || 0* || len) — FIPS 180-4 §5.1.1',
  CRYPTO_SHA256_PAD_HEX: 'SHA-256 Hex Pad',
  CRYPTO_SHA256_PAD_HEX_TOOLTIP: 'SHA-256 hex string padding — FIPS 180-4 §5.1.1',
  CRYPTO_SHA256_PAD_TEXT: 'SHA-256 Text Pad',
  CRYPTO_SHA256_PAD_TEXT_TOOLTIP: 'SHA-256 text string padding (UTF-8) — FIPS 180-4 §5.1.1',
  CRYPTO_SHA256_COMPRESS: 'SHA-256 Compress',
  CRYPTO_SHA256_COMPRESS_TOOLTIP:
    'SHA-256 compression function: OUT = CF(V, W) — FIPS 180-4 §6.2.2 steps 2–4',

  CRYPTO_SHA3_PAD_TEXT: 'SHA-3 Text Pad',
  CRYPTO_SHA3_PAD_TEXT_TOOLTIP:
    'SHA-3 pad10*1 padding (UTF-8 text input), aligned to rate r',
  CRYPTO_SHA3_PAD_HEX: 'SHA-3 Hex Pad',
  CRYPTO_SHA3_PAD_HEX_TOOLTIP:
    'SHA-3 pad10*1 padding (hex input), aligned to rate r',
  CRYPTO_SHA3_PAD: 'SHA-3 Pad',
  CRYPTO_SHA3_PAD_TOOLTIP:
    'SHA-3 pad10*1 padding: M || d || 0x00…0x00 xor 0x00…0x80, aligned to rate r (FIPS 202)',
  CRYPTO_SHA3_RATE: ', rate=',
  CRYPTO_SHA3_SUFFIX: 'suffix=',
  CRYPTO_SHA3_KECCAK_F_TOOLTIP:
    'Keccak-f permutation: supports widths 200/400/800/1600 with 18/20/22/24 rounds. SHA-3/SHAKE use only Keccak-f[1600]; smaller widths are permutation primitives, not SHA-3/SHAKE implementations.',
  CRYPTO_SHA3_ABSORB: 'Absorb',
  CRYPTO_SHA3_ABSORB_TOOLTIP:
    'Sponge absorb phase: State ^= Pi, then State = Keccak-f(State)',
  CRYPTO_SHA3_SQUEEZE: 'Squeeze',
  CRYPTO_SHA3_SQUEEZE_TOOLTIP:
    'Sponge squeeze phase: read r bits from state, re-run Keccak-f if more output needed',
  CRYPTO_SHA3_OUTLEN: ', outLen=',

  CRYPTO_ITERATE_VAR: 'Var',
  CRYPTO_ITERATE_LOOP: 'Loop',

  CRYPTO_RANGE_VAR: 'Var',
  CRYPTO_RANGE_FROM: 'from',
  CRYPTO_RANGE_TO: 'to (exclusive)',
  CRYPTO_RANGE_DO: 'Do',
  CRYPTO_RANGE_TOOLTIP:
    'Equivalent to Python range(FROM, TO): TO is an exclusive bound, so the body never runs when FROM >= TO. control_for (controls_for) is inclusive and counts down when FROM > TO; only this block maps literally to range(a, b). FROM/TO are value inputs, so variables and expressions are accepted.',

  CRYPTO_CONVERT_TO_INT: 'Convert to Int',
  CRYPTO_CONVERT_TO_INT_TOOLTIP:
    'Convert variable to integer type, assign result to itself',
  CRYPTO_CONVERT_VAR: 'Var',
  CRYPTO_CONVERT_BYTES: 'Bytes',
  CRYPTO_CONVERT_BITS: 'Bit String',
  CRYPTO_CONVERT_BITS_TO_BYTES_TOOLTIP: 'Convert bit string to bytes',
  CRYPTO_CONVERT_BYTES_TO_BITS_TOOLTIP: 'Convert bytes to bit string',
  CRYPTO_BYTES_TO_INT_LIST: 'Bytes → Int List(',
  CRYPTO_BYTES_TO_INT_LIST_TOOLTIP:
    'Converts a byte sequence to an integer list element by element (0..255, order preserved; an explicit conversion, not a bit operation)',
  CRYPTO_INT_LIST_TO_BYTES: 'Int List → Bytes(',
  CRYPTO_INT_LIST_TO_BYTES_TOOLTIP:
    'Packs a list of 0..255 integers into a byte string element by element (order preserved; an explicit conversion, no d-bit packing and no 32/64-bit word concatenation)',
  CRYPTO_INT_LIST_TO_WORDS32: 'Int List → State Words(',
  CRYPTO_INT_LIST_TO_WORDS32_TOOLTIP:
    'Reduces 8 integers to their canonical residues mod 2^32 (0…2^32−1) for hash state slots such as SHA-256; a length other than 8 raises at runtime',
  CRYPTO_BYTES_XOR: 'Byte XOR(',
  CRYPTO_BYTES_XOR_TOOLTIP:
    'A ⊕ B byte by byte: both inputs must be the same length; a length mismatch or out-of-range element raises instead of padding or truncating',
  CRYPTO_BYTES_EQUAL: 'Bytes equal(',
  CRYPTO_BYTES_EQUAL_TOOLTIP:
    'Compares two byte strings byte by byte: true when both length and contents match; a length mismatch is false without raising; out-of-range elements or non-byte input raise',
  CRYPTO_BYTES_CONCAT: 'Byte Concat(',
  CRYPTO_BYTES_CONCAT_TOOLTIP:
    'A‖B: concatenates two byte strings in order; the result length is the sum of both; out-of-range elements raise instead of being dropped',
  CRYPTO_BYTES_SLICE: 'Byte Slice(',
  CRYPTO_BYTES_SLICE_TOOLTIP:
    'Takes LENGTH bytes starting at START, truncating at the end (a START past the length yields an empty string); START and LENGTH must be non-negative integers, no negative indexing',
  CRYPTO_BYTES_PAD: 'Pad Right(',
  CRYPTO_BYTES_PAD_TOOLTIP:
    'Pads with 0x00 on the right up to SIZE bytes; an input longer than SIZE raises instead of being truncated',
  CRYPTO_BYTES_INCREMENT: 'Bytes Increment(',
  CRYPTO_BYTES_INCREMENT_TOOLTIP:
    'Increments the whole byte string as a big-endian unsigned integer, carrying through every byte and wrapping on top-byte overflow; the result keeps the length, an empty input raises',

  CRYPTO_MEASURE_BIT_LENGTH: 'Bit Length(',
  CRYPTO_MEASURE_BIT_LENGTH_TOOLTIP: 'Return the bit length of the input',
  CRYPTO_MEASURE_BYTE_LENGTH: 'Byte Length(',
  CRYPTO_MEASURE_BYTE_LENGTH_TOOLTIP: 'Return the byte length of the input',
  CRYPTO_BLOCK_COUNT: 'Block Count(',
  CRYPTO_BLOCK_COUNT_TOOLTIP:
    'Number of blocks for a block size: ⌈byte length/SIZE⌉; SIZE must be a positive integer, an empty input yields 0; used as the loop bound for per-block processing',

  CRYPTO_NUMBER_LABEL: 'Value input (number/text/string/expression/constant)',
  CRYPTO_NUMBER_TOOLTIP: 'Enter a number or expression',

  CRYPTO_PARTITION_SPLIT: 'Split',
  CRYPTO_PARTITION_INTO: 'into',
  CRYPTO_PARTITION_COUNT: 'parts',
  CRYPTO_PARTITION_AS: 'as',
  CRYPTO_PARTITION_MODE_BYTES: 'byte slices',
  CRYPTO_PARTITION_MODE_WORDS32: '32-bit words',
  CRYPTO_PARTITION_TARGET: 'into',
  CRYPTO_PARTITION_TOOLTIP:
    'Split bytes into equal byte slices or 32-bit big-endian words and assign to a target variable',

  CRYPTO_APPEND_LIST: 'Append to',
  CRYPTO_APPEND_VALUE: 'value',
  CRYPTO_APPEND_TOOLTIP:
    'Append the value to the end of the list, mutating it in place. Appending to a temporary literal (such as a freshly created empty list) has no effect: the list must be a variable or an addressable list expression.',

  CRYPTO_MOD_INVERSE_ASSIGN: 'Mod Inverse d',
  CRYPTO_MOD_INVERSE_TOOLTIP: 'Compute d = modular inverse of e mod φ(n)',

  CRYPTO_FIELD_ADD_TOOLTIP:
    'Finite field operation: add/sub/mul A and B then modulo P',

  CRYPTO_NTT_TOOLTIP:
    'NTT uses n=256 and exactly 256 coefficients. q=3329 is ML-KEM, q=8380417 is ML-DSA, and q=12289 is teaching-only.',
  CRYPTO_INTT_TOOLTIP:
    'Inverse NTT uses n=256 and exactly 256 coefficients, converting NTT evaluation form back to coefficient form.',
  CRYPTO_NTT_MUL: 'NTT Mul(',
  CRYPTO_NTT_MUL_TOOLTIP:
    'NTT-domain multiplication: ML-KEM half-NTT for q=3329 or ML-DSA pointwise multiplication for q=8380417; both inputs require 256 coefficients.',
  CRYPTO_NTT_BUTTERFLY: 'Butterfly(',
  CRYPTO_NTT_BUTTERFLY_TOOLTIP:
    'Butterfly operation: CT=(a+ζ·b, a-ζ·b) for NTT, GS=((a+b)/2, ζ·(b-a)/2) for INTT',
  CRYPTO_NTT_ZETA: ', ζ=',
  CRYPTO_NTT_TYPE: ', Type=',

  CRYPTO_XOF_TOOLTIP:
    'XOF (SHAKE128): Extendable Output Function. Generates arbitrary-length pseudorandom byte stream from a seed (FIPS 202)',
  CRYPTO_PRF_TOOLTIP:
    'PRF (SHAKE256): Pseudo-Random Function. seed || nonce → output bytes. Used by CBD sampling (FIPS 203 Alg 8)',

  CRYPTO_CATEGORY_CTRL: 'Control Flow',
  CRYPTO_CATEGORY_VARIABLE: 'Variables',
  CRYPTO_CATEGORY_MATH: 'Math',
  CRYPTO_CATEGORY_ARRAY: 'Arrays',
  CRYPTO_CATEGORY_DATA: 'Data Processing',
  CRYPTO_CATEGORY_BIT: 'Bitwise Operations',
  CRYPTO_CATEGORY_LOGIC: 'Logic Operations',
  CRYPTO_CATEGORY_SBOX: 'S-box Unit',
  CRYPTO_CATEGORY_HASH: 'Hash & Padding',
  CRYPTO_CATEGORY_SYMMETRIC: 'Symmetric Cipher',
  CRYPTO_CATEGORY_NUMTHEORY: 'Number Theory',
  CRYPTO_CATEGORY_ECC: 'Elliptic Curve',
  CRYPTO_CATEGORY_POSTQUANTUM_BASIC: 'PQC · Basic',
  CRYPTO_CATEGORY_POSTQUANTUM_ADVANCED: 'PQC · Advanced',
  CRYPTO_CATEGORY_ZUC: 'Stream Cipher',
  CRYPTO_TOOLBOX_SECTION_BLOCK: 'Blocks',
  CRYPTO_TOOLBOX_SECTION_FUNCTIONS: 'Function / Procedure',
  CRYPTO_CATEGORY_PROCEDURE: 'Functions',
  CRYPTO_CATEGORY_CRYPTO_TEMPLATES: 'Crypto Templates',

  CRYPTO_FUNCTIONS_IMPORT_BUTTON: '📥 Import',
  CRYPTO_FUNCTIONS_EXPORT_BUTTON: '📤 Export',
  CRYPTO_FUNCTIONS_PANEL_TITLE: 'Function Manager',
  CRYPTO_FUNCTIONS_NEW_BUTTON: '＋ New',
  CRYPTO_FUNCTIONS_ADD_TIP: 'Add to toolbox',
  CRYPTO_FUNCTIONS_REMOVE_TIP: 'Remove from toolbox',
  CRYPTO_FUNCTIONS_EXPORT_TIP: 'Export as .json',
  CRYPTO_FUNCTIONS_WORKSPACE_SECTION: 'Workspace Functions',
  PROC_AES_ROUND_LABEL: '🔧 AES_Round',
  PROC_AES_LAST_ROUND_LABEL: '🔧 AES_LastRound',
  PROC_AES_KEY_SCHEDULE_LABEL: '🔧 AES key-schedule empty loop (10x)',
  PROC_SM4_ROUND_LABEL: '🔧 SM4_Round',
  PROC_SM4_KEY_SCHEDULE_LABEL: '🔧 SM4 key-schedule empty loop (32x)',
  PROC_SHA256_HASH_LABEL: '🔧 SHA-256 (atom composition)',
  PROC_SM3_HASH_LABEL: '🔧 SM3 (atom composition)',
  PROC_HMAC_SHA256_LABEL: '🔧 HMAC-SHA-256 scaffold (message unset)',
  PROC_SM3_HMAC_LABEL: '🔧 SM3-HMAC scaffold (message unset)',
  PROC_PBKDF2_LABEL: '🔧 PBKDF2 empty-loop scaffold',
  PROC_HKDF_LABEL: '🔧 HKDF empty-loop scaffold',
  PROC_MLKEM_KEYGEN_LABEL: '🔧 ML-KEM KeyGen fragment',
  PROC_MLKEM_ENCAPS_LABEL: '🔧 ML-KEM-512 Encaps template',
  PROC_ZUC_KEYSTREAM_LABEL: '🔧 ZUC keystream scaffold (IV/length unset)',
  PROC_MD_ITERATE_LABEL: '🔧 MD_Iterate',
  PROC_SPONGE_DUPLEX_LABEL: '🔧 Sponge squeeze scaffold (not duplex)',
  PROC_MODE_ECB_LABEL: '🔧 AES-128-ECB (data/key)',
  PROC_MODE_CBC_LABEL: '🔧 AES-128-CBC (data/key/iv)',
  PROC_MODE_CTR_LABEL: '🔧 AES-128-CTR (data/key/nonce)',
  PROC_MODE_GCM_LABEL: '🔧 AES-128-GCM (key/iv/aad/msg)',
  PROC_MODE_CCM_LABEL: '🔧 AES-128-CCM (key/nonce/aad/msg/tagLen)',
  PROC_NTT_VEC_LABEL: '🔧 NTT_Vec',
  PROC_PQ_CBD_LABEL: '🔧 CBD_NTT_Vec',
  PROC_PQ_MAT_MUL_LABEL: '🔧 Scalar Mat×Vec teaching',
  PROC_PQ_SAMPLE_LABEL: '🔧 SampleNTT_Mat',
  PROC_PQ_VEC_ADD_LABEL: '🔧 Vec_Add',
  PROC_PQ_VEC_SUB_LABEL: '🔧 Vec_Sub',

  CRYPTO_SUBCAT_BASE: 'Base',
  CRYPTO_SUBCAT_SYMMETRIC: 'Symmetric',
  CRYPTO_SUBCAT_HASH_MAC_KDF: 'Hash / MAC / KDF',
  CRYPTO_SUBCAT_MODE: 'Mode',
  CRYPTO_SUBCAT_ITERATE_SPONGE_PQC: 'Iterate / Sponge / PQC',
  CRYPTO_SUBCAT_ZUC: 'ZUC / Stream Cipher',


  CRYPTO_PROCEDURES_PARAM_MSG: 'message',
  CRYPTO_PROCEDURES_TEMPLATE_TOOLTIP: 'Create a crypto-typed function wrapper for organizing complex cipher algorithms.',

  CRYPTO_IFRETURN_LABEL: '🔧 if return',
  CRYPTO_RETURN_LABEL: '🔧 return',
  CRYPTO_PROCEDURES_ENCRYPT_LABEL: '🔐 AES-128-ECB encrypt template',
  CRYPTO_PROCEDURES_DECRYPT_LABEL: '🔓 AES-128-ECB decrypt template',
  CRYPTO_PROCEDURES_HASH_LABEL: '#️⃣ SHA-256 padding template',

  CRYPTO_SBOX_SIZE_LIMIT: 'S-box size limited to 32x32',
  CRYPTO_SBOX_PRESET: 'Preset',
  CRYPTO_SBOX_PRESET_NONE: 'Custom (CSV)',
  CRYPTO_SBOX_PRESET_AES: 'AES S-box (FIPS 197)',
  CRYPTO_SBOX_PRESET_SM4: 'SM4 S-box (GB/T 32907-2016)',
  CRYPTO_SBOX_PRESET_ZUC_S0: 'ZUC S0 (GB/T 33133)',
  CRYPTO_SBOX_PRESET_ZUC_S1: 'ZUC S1 (GB/T 33133)',
  CRYPTO_SBOX_ARRAY_1D: '1D Array',
  CRYPTO_SBOX_ARRAY_2D: '2D Array',
  CRYPTO_SBOX_IMPORT_CSV: 'Import CSV',
  CRYPTO_SBOX_EXPORT_CSV: 'Export CSV',
  CRYPTO_SBOX_CREATE_VARIABLE: 'Create SBox Variable',
  CRYPTO_SBOX_CSV_COUNT_ERROR:
    'CSV file must contain exactly {0} values, but found {1}.',
  CRYPTO_SBOX_CSV_INVALID_VALUE:
    'The {0}th value "{1}" is not a valid hex format.',
  CRYPTO_SBOX_CSV_READ_ERROR: 'Failed to read CSV file',
  // Block search panel (BlockSearchPanel) — read from Blockly.Msg
  CRYPTO_CLOSE: 'Close',
  CRYPTO_BLOCK_SEARCH_TITLE: 'Blocks',
  CRYPTO_BLOCK_SEARCH_PLACEHOLDER:
    'Describe the task, e.g. "MAC with a 16-byte key"',
  CRYPTO_BLOCK_SEARCH_IN: 'Input type',
  CRYPTO_BLOCK_SEARCH_OUT: 'Output type',
  CRYPTO_BLOCK_SEARCH_ANY_IN: 'Any input',
  CRYPTO_BLOCK_SEARCH_ANY_OUT: 'Any output',
  CRYPTO_BLOCK_SEARCH_HINT: 'Describe a task, or filter only by input/output type.',
  CRYPTO_BLOCK_SEARCH_EMPTY: 'No matching block. Try another wording, or drop the filters.',
  CRYPTO_BLOCK_SEARCH_FILTERS: 'Filters',
  CRYPTO_BLOCK_SEARCH_FOOT: '↑↓ select · Enter insert · Esc close',
};
