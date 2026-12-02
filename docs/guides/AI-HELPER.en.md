# AI assistant: document search, answer evidence, and model-assisted sentence picking with your own key

The AI assistant in MetaCrypto Online IDE is a local-first search tool: repository docs, standard PDF page text and block metadata are indexed at build time, and queries run in the browser to return an answer with evidence; no network and no model are required. Model-assisted sentence picking is an optional enhancement: it is off by default, the provider and key are supplied by the user, and the model may only pick among candidate sentences — it cannot rewrite a sentence, add content or replace the evidence.

This page describes the current behaviour of four entry points: **Q&A assistant** in the sidebar (doc search / block search), **Start from a file**, the fourth panel in the left activity bar (the A/B single entry), and the two panels it routes to — **Generate workspace from code** (also available directly from the **More** menu) and **Standards → workspace** (preview + human sign-off). Evaluation readings (recall@5, eval-set pass rates) are not usage instructions; see the [feasibility research](../research/AI-HELPER-RESEARCH-2026-11-13.md) and the records under `experiments/ai-helper-2026-11-14/`.

## 1. Entry points and boundaries

| Entry | Location | Purpose |
|---|---|---|
| Q&A assistant | Assistant icon in the left activity bar; click again to return to the **Files** panel | Doc search and block search share one panel with two tabs |
| Start from a file | Fourth icon in the left activity bar (the A/B single entry) | Pick a file or paste content, decide whether it belongs to line A (documents) or line B (code), and route to that panel; the decision comes with its evidence and can be changed |
| Generate workspace from code | Reached by routing from the single entry (the same item is in the **More** menu) | Reverse-parse pasted or selected code into a block workspace; several sources of one reference implementation load as a project (one block file per `.c`) |
| Standards → workspace | Reached by routing from the single entry (preview + human sign-off) | Shows three-tier verdicts, gaps and source anchors per standard slice, records a per-clause sign-off, and opens that slice's pilot project; generates no workspace |

Detection only **pre-fills** the choice; it never locks it: a clear extension decides by extension, a missing or conflicting extension decides by content signals (imports, function definitions, `#include` versus chapter/clause structure, appendices, standard numbers, formulas), and when neither holds the panel says "cannot tell" and asks the user to pick with the switch. After an override the panel marks it as **changed by you**, so the machine's judgement and the user's choice stay distinguishable.

Three boundaries come first:

1. **Search and answers stay offline.** The doc index, PDF page index and block index are build-time artifacts shipped with the app; queries run in the browser and send no request.
2. **The answer layer is extractive.** Every answer sentence quotes the source verbatim and carries a line number; the card is labelled "extracted from source, each sentence links back (no generative model)". It works with the model switched off.
3. **The model only picks sentences.** With the toggle on, the question and at most five candidate sentences (all from the same best section) go to the provider the user configured; the reply must still pass reference-integrity checks, and anything out of range is discarded while the retrieval answer and evidence stay on screen.

## 2. Doc search

### 2.1 Input and search scope

Type one sentence into **Doc search** (for example "which steps does one block cipher round contain"); search starts about 120 ms after typing stops and returns at most 12 hits. Query terms are expanded through the glossary (synonyms, English abbreviations and Chinese names), and each hit lists the matched terms.

The **Include standard PDFs** checkbox on the query row controls the search scope:

- unchecked: only Markdown body text under `docs/**/*.md` (internal review material in `docs/audits/` stays out of the retrieval corpus but remains browsable in the doc centre);
- checked: the standard PDF page index is searched as well, and hits carry a `PDF` marker and a page number;
- PDF originals are third-party standards and are not bundled, so a PDF hit never opens a file; it only reports "path + page".

When the PDF index is missing (for example `npm run docs:index:pdf` was never run), the panel degrades to Markdown-only search and says so in the status line instead of silently searching less.

### 2.2 Result list and keyboard

Each hit shows a kind marker (`MD` / `PDF`), the document title, the section heading, `path:line` (a page number for PDFs) and an excerpt. One document contributes only its highest-scoring section, so clicking a hit lands on that line.

| Key | Action |
|---|---|
| `↑` / `↓` | Move the selection between hits |
| `Enter` | Open the selected hit |
| `Esc` | Close the panel |

A Markdown hit opens the documentation centre in a new tab at that line; when the browser blocks the new window, the app navigates the current page instead. A PDF hit copies `path#page=N` to the clipboard and shows a notice in the corner, so the user can open it inside the repository.

**Browse all docs** at the bottom of the panel enters the documentation centre with the current query (`/docs?q=…`) to keep looking across the whole tree.

### 2.3 The answer card: answer and evidence

When there are hits, an answer card appears above the result list, titled **Answer** and labelled "extracted from source, each sentence links back (no generative model)":

- the answer is taken only from the highest-scoring section, in source order, without rewriting or concatenation;
- every sentence carries a `[n]` index and is verbatim source text with Markdown markers stripped;
- **Evidence `path:line`** is clickable and opens that exact source line;
- **Coverage N%** is the share of question terms present in the selected sentences, which shows how much of the question the answer actually covers;
- a PDF hit has no body text to split into sentences, so it only provides a page excerpt, explicitly tagged "PDF page excerpt".

### 2.4 When there is no answer

When the corpus holds no section that directly supports an answer, the card does not pass off "the nearest section" as an answer:

1. it **says what to try next, split by cause** (`AnswerRefusal`):

   | Cause | Meaning | Suggested next step |
   |---|---|---|
   | `no-candidates` | the corpus has no material on this topic | rephrasing will not help; browse the docs index |
   | `named-missed` | the named object appears in no candidate section | use a broader phrasing, or check whether it has a docs page |
   | `pattern-missed` | a section covers the topic but not in the asked sentence form (e.g. "three steps", "flow") | ask differently |
   | `low-coverage` | candidates exist, but too few question terms appear in them | look at the nearest sections below |

2. it lists the missing question terms (up to six, `missing: …`);
3. it points at the nearest related sections below for the user to check.

This rule is why the result list below always stays: no direct answer does not mean no relevant material.

## 3. Block search

**Block search** maps a natural-language description to block types that can be dragged onto the canvas:

- type one sentence describing the job, or use structured filters only;
- **Filters** is collapsed by default; expanding it selects an input type and/or an output type (`Bytes`, `IntList`, `Bits`, `Number`, `String`, `Boolean`, `SBox`);
- Procedure templates (e.g. `proc_mode_gcm`) have no typed sockets and match filters by **function signature**: the reason line reads "template signature parameter … (not a socket)" and no `→ type` tag is shown;
- each hit shows the block label, the block type identifier, its output types and why it matched;
- clicking a hit or pressing `Enter` inserts that block into the visible canvas area (starting 40 px from the top-left of the viewport, offset by 24 px per consecutive insert so blocks do not stack); `↑` / `↓` moves the selection and `Esc` closes the panel.

**Find docs** on each hit asks the opposite question — how the documentation describes this block. Most of these blocks are shared mathematical primitives with no dedicated page, so an empty result is an answer too.

## 4. Cross-tab links

Both tabs feed each other:

| Direction | Appears when | Behaviour |
|---|---|---|
| Docs → blocks | The hit's content derives identifiers present in the block vocabulary | A **Find blocks** button switches to the block tab with the derived query |
| Blocks → docs | Always | A **Find docs** button switches to the doc tab with a block-related query |

A link only applies the next time the opposite tab is shown; clicking a tab yourself clears the query carried over from the previous link and returns to a clean input.

## 5. Generate workspace from code

The **Generate workspace from code** panel is the entry point of line B (reference implementation → workspace): it no longer has its own activity-bar icon and is reached by routing from **Start from a file** once the content is judged code (the **More** menu still opens it directly). It is not the same path as **Import workspace**: importing loads an existing workspace file, while this reverse-parses code into a new workspace. Like the other panels, it is a mutually exclusive panel: it docks in the left column (460px wide) and leaves the canvas visible and usable; on narrow screens the column collapses into a top strip and the panel appears as an overlay.

The order is fixed: parse, review diagnostics, load. Each step can stop:

1. **Input**: paste code, or read a file with **Choose file** (2 MB limit; larger files are rejected);
2. **Parse**: produces workspace state and diagnostics only, without touching the canvas;
3. **Review**: every diagnostic is tagged "unrecognised" or "possibly different semantics"; up to 20 are listed and the heading gives the total;
4. **Load**: **Load workspace** is an explicit action, and the note next to it states how many blocks on the current canvas will be replaced and that this cannot be undone.

Three recognition paths:

| Source shape | Path | Notes |
|---|---|---|
| Python generated by this platform | Template matching | Rebuilds statements in the shape the generators emit |
| Other Python | Standard-library syntax tree (AST) | Structure only; parameter types fall back to `bytes`; nodes that cannot be converted are warned about separately |
| C/C++ reference implementation (C subset) | Built-in C subset parser | Compiles nothing; function-like macros are expanded with preprocessor semantics first, and constructs outside the subset are reported line by line |

**A multi-file reference implementation is loaded as a project.** A reference implementation is often several files: choose the project's other sources with **Project files (.c/.h)**, either here or at the **Start from a file** entry (files chosen there travel along, and the main file counts as a source), then press **Parse as project** for per-file readings — blocks, functions and diagnostics for every source file plus one line of project-level problems (a name defined in more than one file). A `.h` is context only and each `.c` becomes one block file; the source that defines `main` is the entry, and a library without `main` falls back to the first source. **Load as project** creates a local project and opens it and does **not** overwrite the current canvas: a multi-file project carries a file list and an entry that a single canvas file cannot hold, so squeezing it into the current project would degrade it to single-file semantics. Project symbols are registered before loading; without that step the call block's dropdown resolves another file's function to the first procedure on the canvas while loading, which silently calls a different function. The block count in the status bar is refreshed after loading. Two boundaries: `static` visibility is not analysed (a duplicate name produces one project-level problem), and a `.c` that is both `#include`d and chosen as a project source is a redefinition in C, which is likewise reported.

**Directory import.** **Choose directory** picks a whole reference-implementation directory: only `.c` / `.h` are read (at most 64 at a time; files beyond that are reported one by one, and `README` or build artifacts are never read, so picking a home directory by mistake does not pull tens of thousands of files into memory). A file's identity is its **project-relative path** — `src/a.c` and `test/a.c` are two files instead of overwriting each other as they did when keyed by name, block file names keep the directory level (`src/main.c.block.json`), and both the `# file:` banner in generated code and the file list show it. A local `#include "arith.h"` resolves **relative to the including file's directory** first (`src/main.c` gets `src/arith.h`), then by full path, and finally by file name; that matches C's quoted-include rule and is what makes a typedef width such as `u8` come out right (measured: `u8 wide = 300` truncates to 44 under `unsigned char`, and the generated code and `gcc -std=c11 -O1` both print 419). The **Start from a file** entry offers the same directory picker: the main file (a source named `main.*` first, otherwise the shallowest one) goes into the text box, and the remaining files travel with the detection result to line B as project files, so **Parse as project** needs no second selection. The directory list shows each source file as a chip; clicking another one makes it the main file (headers are not offered because they produce no block files), replacing the text box with that file's text and turning the rest back into companion files.

The C subset covers declarations (a registered `typedef` alias is read the same way in a local declaration and in a `for` header as at global scope, so `u8 x = 1;` and `unsigned char x = 1;` produce the same blocks), `for` / `if` / `while` / `return` (a condition follows C's non-zero-is-true rule: a literal condition becomes a true or false block, so `while (1)` generates `while True:` and `if (x & 1)` becomes a `!= 0` comparison; `for (;;)` falls back to `while` with its body kept), the ternary expression (`cond ? a : b` becomes an if/else value block, its condition following the same non-zero-is-true rule — `(x & 1) ? a : b` becomes `a if … != 0 else b` and `1 ? a : b` gets a true/false block — and only the selected branch is evaluated), arithmetic and bitwise operators, subscript reads and writes, and calls to functions defined in the same translation unit (a local `#include "x.c"` is merged into that unit once the included file is chosen in the "start from a file" entry or in the "generate workspace from code" panel, so functions from the included file stay callable; a file chosen at the entry travels along with the detection result, so it does not have to be chosen again in the panel; an include line may carry a trailing comment (`#include "x.c"  // round functions`), and including the same file more than once merges it once and warns at each occurrence, since C would expand it repeatedly and usually report a redefinition). Function-like macros (for example `#define getSBoxValue(num) (sbox[(num)])`) are expanded at their call sites with C preprocessor semantics, so `tempa[0] = getSBoxValue(tempa[0])` becomes a subscript read and write. An object-like macro whose body is a single floating-point literal (optionally signed, with an `f` / `F` / `l` / `L` suffix) is expanded verbatim and produces the same `float-literal` diagnostic as a direct literal (the sign stays a unary C operator, so the message carries the constant's spelling). An object-like macro has its integer literal or integer constant expression substituted (`#define BUFLEN (ETA * N / 4)` becomes the evaluated number, so precedence and parentheses never have to be re-derived), while a body that references a variable, forms a cycle or cannot be evaluated stays a variable name; a 256-entry byte table identical byte for byte to a registered standard table (AES / SM4 / ZUC) becomes one S-box block labelled with that preset, while a table above 64 entries whose elements are all integer literals becomes an integer-list block (the data stays off the canvas and the generated code is still a flat list; unsigned narrow elements are reduced modulo the declared width, signed narrow out-of-range values keep their original value with one note per table), and a large table with a non-integer element still produces no block and one diagnostic each; a pointer parameter (`uint8_t* p`) and a fixed-size one-dimensional array parameter (`uint8_t s[16]`, `const uint8_t rk[16]`) are both carried as a one-dimensional writable list (generated as `list[int]`, so `s[i] = …` in the body is a list read or write back into the caller's buffer); an array length — global, local or parameter — may be written as an integer constant expression (`uint8_t buf[ETA*N/4]`, `r[2*N]` fold to a concrete length), and falls back to `bytes` when the argument is a variable, `sizeof`, a function-like macro, or a macro body that cannot be evaluated (it references a variable, forms a cycle, divides by zero or shifts out of range), a pointer local variable (`uint8_t *p = buf;`) is carried as an alias (the generated `p = buf` refers to the same list, so `p[i]` reads and writes the original buffer; an uninitialised pointer, an address-of initialiser, pointer arithmetic and a two-dimensional target are not carried); a scalar parameter (`int` / `uint8_t` / `uint64_t` / `_Bool` and so on) is always annotated as `int`, while an array parameter whose shape cannot be read (`a[]`, `b[n][2]`) still falls back to `bytes` (identified by diagnostic line only, so scalar parameters on the same line fall back too); a `memcpy(destination, source, length)` whose length is an integer constant and whose two sides are 8-bit element arrays (`buf` or `buf + offset`) becomes a per-element copy loop (`dst[o1 + i] = src[o2 + i]` inside `for i_memcpy in range(0, n)`, built from the existing loop and list access blocks, with no new block type), while a non-literal length, a wider element, a range beyond the declared length or the `&buf[i]` form produces one diagnostic each; a `memset(destination, value, length)` whose fill value is an integer literal from 0 to 255, whose destination is an 8-bit element array (`buf` or `buf + offset`) and whose length is an integer constant becomes a per-element fill loop (`dst[o + i] = value` inside `for i_memset in range(0, n)`, with `0xFF` folded to -1 on a signed 8-bit element because the byte is stored as it is, not as 255), while a non-literal fill value, a wider element (the length is in bytes and is never converted by element width), a range beyond the declared length, the `&buf[i]` form or an argument count other than three produces one diagnostic each; length and bounds are left unmodelled; a fixed-size array above 64 entries (`uint8_t rk[176]`) gets a zero initial value written as `[0] * 176` (a local array is uninitialised in C and that semantic difference is still reported, while a global array is zero-initialised by C so no difference is reported), and arrays of at most 64 entries keep a list literal; a multi-dimensional array (`T a[H][W][D]`, a `typedef` alias, or a parameter of such a buffer type, `A* p`) is flattened to a one-dimensional list in C row-major order — `a[r][c][d]` is exactly `a[(r*W + c)*D + d]`, folded to a single number when every subscript is a literal, and `(*p)[r][c][d]` is flattened the same way, with the number of dimensions and the total length bounded by the block model's 32-bit integers and list limit; nested brace initial values for such an array (`{{1, 2}, {3, 4}}`) are flattened in the same row-major order, omitted elements are zero-filled and excess ones dropped as C does, and a braced list that does not line up with the dimensions (`{1, {2, 3}}`) produces no assignment and one diagnostic; a **single-field array struct** (`typedef struct { T field[N]; } name;`) is carried as that array: `poly v;` is a list of length N, `v.field[i]` / `p->field[i]` (with `p` a `poly *`) flatten to `v[i]` / `p[i]`, and passing the whole field as an argument (`ntt(p->field)`) passes the same list — a single-field array struct is that run of elements in memory, so flattening is value for value identical; the field length may be an integer literal or an object-like macro that evaluates (`int16_t coeffs[KYBER_N]`). A struct parameter passed by value (`void f(poly p)`) is reported as a semantic difference: C passes a copy while the block model passes the same list, so a member write inside the body reaches the caller. A multi-field struct (`typedef struct { uint64_t s[25]; unsigned int pos; } keccak_state;`) is flattened into one list in field order: `st.s[i]` is `st[i]` and `st.pos` is `st[25]`; a nested struct (`typedef struct { poly vec[K]; } polyvec;`) and an array of structs (`poly a[K]`) are carried as lists of lists: `p->vec[i]` is the i-th element list, `p->vec[i].c[j]` is a two-level subscript and `a[i].c[j]` likewise, while `polyvec a[K]` is three levels; address-of (`&x`) is carried only for list-like operands (`&p->vec[i]` / `&a[i]` / `&state` pass the same list object), and a scalar address (`&buf[0]`) is still diagnosed; a union, a pointer field and more than two levels of nesting are still not carried and each produces a diagnostic. while dereferences (`*p`), multi-level pointers (`**`), system headers (`#include <stdint.h>`), quoted includes whose body was not supplied, and macros using `#` / `##` produce no block and are listed one by one in the diagnostics. An explicit conversion reads a multi-word type name: `(uint8_t)` / `(uint16_t)` / `(unsigned char)` / `(unsigned short)` become a bitwise-AND mask (`& 0xFF` / `& 0xFFFF`, value-for-value identical to C truncation), while multi-word spellings such as `(unsigned long)` / `(long long)` / `(unsigned long int)`, a qualified `(const uint8_t)` and a `typedef`'d scalar alias `(uword)` use the same rule as declarations (a 64-bit target becomes a conversion block; `(void)` / `(float)` / `(double)` and array aliases stay outside the subset and the function is still blocked by a diagnostic); type names are normalised to the standard C word order, so `short unsigned` / `unsigned short int` read like `unsigned short` and `long int` reads like `long`, and `ssize_t` / `ptrdiff_t` / `intptr_t` can be written directly and are carried as 64-bit types (previously they were reachable only through a `typedef`); a signed narrowing (`(int8_t)` / `(short)` / `(signed char)`) becomes `((x & mask) ^ sign) - sign`, value for value identical to gcc's sign extension (`(int8_t)200` is -56, `(short)70000` is 4464), the 0/1 normalisation of `_Bool` / `bool` becomes the comparison-with-zero condition block (`1 if x != 0 else 0`), applying to explicit conversions, declaration initialisers, assignments, compound assignments, increments and decrements, `_Bool` return values, `_Bool` parameters (converted at function entry, so code called directly from outside C still reads 0/1) and `_Bool` array elements, with 64-bit sources compared as 64-bit (never truncated to 32 bits first, so `0x100000000` stays true), a comparison or logical result is an int 0/1 in C, so when it is used as a value (return value, declaration initialiser, assignment, array element, argument, an operand of an arithmetic, bitwise or comparison operator, or either branch of a ternary) it becomes the same condition block yielding 1 or 0, while a condition position (`if` / `while` / `&&` / `||` / `!` / the ternary test) connects the comparison block straight to the boolean input with no extra wrapper (before this, a construct such as `(a < 3) + 2` made the whole workspace fail to load, because a boolean output cannot connect to a number input), an assignment into a narrow type (`uint8_t t = …`, `t = …`, `s[i] = …`, `return …`) gets the same mask from the target type, whether the right-hand side is a variable, a subscript, a call, an out-of-range literal, an arithmetic expression, a ternary or a bitwise complement (C converts on every store into a narrow type: `uint8_t a = 300` is 44 and `int8_t s = 200` is -56, matching gcc value for value), while a right-hand side whose range already fits the target (a variable of the same or a narrower type, an in-range literal, a call to a function of this unit known to return a narrow type) gets no identity mask; a compound assignment (`t ^= x`, `s[i] ^= v`) is converted to the declared width the same way, and an argument passed to a narrow parameter is converted at the call site (`take8(300)` is 44 before the callee sees it), skipped for pointer, array and struct parameters and for arguments whose range already fits, and skipped when the parameter signature cannot be read; 32-bit conversions are still reported as a semantic difference, and the narrowing rule looks types up by their normalised name, so `unsigned short t = …` and `short int t = …` read like `uint16_t` and `short` (unsigned gets the mask, signed gets the sign extension); integer division becomes floor division, so an index such as `Rcon[i / Nk]` is no longer a float; when a negative numerator or divisor does not divide exactly, floor division differs from C truncation toward zero, and that semantic difference is reported at each site. A bitwise complement `~x` becomes the 32-bit bitwise-NOT block and is carried as a 32-bit unsigned bit pattern: the bits match C's `int` complement, and the two differ only when the result is used as a signed number (comparison with a negative value, arithmetic right shift, signed division or remainder, printing), which is reported as a semantic difference at each site. 64-bit integers are carried from the declared type: a `uint64_t` / `int64_t` local variable, parameter or return value becomes the 64-bit blocks (literals are converted exactly from the source text, so `0xFFFFFFFFFFFFFFFF` never passes through floating point, and wraparound at 2^64, arithmetic right shift, signed division and remainder, unsigned comparison and `~` all match C value for value), while 32-bit and 64-bit values are joined only by the explicit conversion blocks (zero extension, sign extension, low-32-bit truncation, and signed/unsigned bit-pattern reinterpretation); mixed-width arithmetic, shifts and comparisons are all carried by the 64-bit blocks. The target ABI is declared explicitly as LP64: `long` / `unsigned long` / `size_t` / `ssize_t` / `ptrdiff_t` / `intptr_t` / `uintptr_t` are carried as 8 bytes (`long long` / `unsigned long long` are 64-bit on every common ABI), and `typedef` aliases and multi-word spellings such as `unsigned long int` resolve through the same rule; this is a stated convention, not a guarantee — a reference implementation compiled for ILP32 or LLP64 reads these types differently, which is reported once per translation unit the first time one is used, with no ABI auto-detection and no switch, and a type that cannot be read keeps its original diagnostic rather than being guessed. Arithmetic conversions follow C's usual arithmetic conversions (`long + unsigned int` is 64-bit signed, `unsigned long + long` is 64-bit unsigned); the loop bounds of a 64-bit loop variable are carried as 32-bit integers because of the block model and are reported for each such loop, a hand-written 8-byte load or store loop becomes a `U64 load` / `U64 store` block (BE load: `for (int i = 0; i < 8; i++) v = (v << 8) | p[i]`; LE load: `v |= (uint64_t)p[i] << (8 * i)`; BE store: `p[i] = (uint8_t)(v >> (8 * (7 - i)))`; both `p[off + i]` and `p[i + off]` are accepted), with the generated code calling a `crypto_load_u64_be`-style helper, and nothing is recognised when the loop is not eight iterations, the accumulator is not zeroed, the element is not 8-bit, the offset is not a 32-bit value, or the body holds more than one statement (the loop then keeps its `ctrl_range` form), the same transfer written as eight unrolled assignments (`v = (v << 8) | p[0]; …`, `v |= (uint64_t)p[0]; …`, `p[0] = (uint8_t)(v >> 56); …`) is recognised as the same pair of blocks: the k-th assignment must move exactly `p[k]`, and the byte order is decided from the eight shifts together (BE descending `56 - 8k`, LE ascending `8k`), so seven assignments only, a scrambled index order, another statement in between, a non-8-bit element or a mismatched shift is not recognised, the same pair of shapes with 32-bit values becomes `U32 load` / `U32 store` (the width follows the declared type of the accumulator or stored value: `uint32_t` / `unsigned int` moves 4 bytes and the `uint64_t` family 8), an unrolled form with an offset (`p[off + k]`) is accepted as long as every assignment uses the same `off`, while signed `int32_t` is not recognised; 16-bit values follow the same rule and land as `U16 load` / `U16 store` (`uint16_t` / `unsigned short` moves 2 bytes, with a two-iteration loop or two unrolled assignments, the offset form included), and 8-bit loads still have to be assembled by hand, `sizeof` is folded only when the operand width is statically known: an array name (element count × element width), a scalar name (its declared type width), a built-in integer type name (`sizeof(uint8_t)`, plus multi-word spellings such as `sizeof(unsigned int)` / `sizeof(unsigned long long int)` and a qualified `sizeof(const uint8_t)`; the `long` / `size_t` family reuses the LP64 note above), `float` / `double` (4 and 8 bytes by IEEE-754 single/double precision; these widths only serve the byte count, and the block model still does not carry floating-point values), a `typedef`'d scalar alias (`sizeof(uword)`) and a registered struct (its type name, a variable or an array of it, folded by C's storage layout: each field is padded to its own alignment and the struct is rounded up to its largest alignment — `uint8_t a[3]; uint32_t b;` is 8 rather than the flattened 4, and an array of structs is multiplied by its outer length), while a pointer parameter, an unsized array, an expression operand (`sizeof(buf[0])`), a pointer type (`sizeof(unsigned int *)`), a struct whose field width cannot be read (a `long double` field) and an unknown type name still produce one diagnostic each (so does `sizeof(long double)`: the width and alignment of the extended format vary by platform, so it is not folded), and `__int128` and floating-point values stay outside the subset — `float` / `double` appear only as widths in `sizeof` folding and struct layout, while a `(float)` / `(double)` / `(long double)` conversion (qualified or through a `typedef` alias) gets its own `float-cast` diagnostic instead of a syntax error that drops the statement; a declaration that carries a floating-point value (a variable, an array, a parameter, a return type or a struct variable with a floating-point field) is reported once per declaration, because the block model holds those values as 32-bit integers (fractional parts, rounding and `NaN` / `±Inf` have no counterpart), and a floating-point literal is taken as one token in its source spelling (`2.5` / `2.` / `1e3` / `1.5e-3f` / `.5` / `0x1p3`) with one `unsupported` diagnostic each, instead of being read as struct member access or reported as a syntax error. Conditional compilation is evaluated as a C integer constant expression: `defined`, integer and character constants, object-like macro names (their bodies expanded recursively), `?:`, and the remaining arithmetic, bitwise, relational and logical operators all evaluate; a condition that cannot be evaluated produces one diagnostic and its branch is treated as false, while the code after it parses as usual — a stray `#endif` and an unclosed `#if` likewise produce only a diagnostic. Syntax errors are recovered in layers: one bad statement is dropped on its own, a function body that runs to the end still keeps its signature, and an unknown top-level type skips one segment only — a construct outside the subset no longer voids the whole file.

Code judged to be JavaScript is still reported as "no blocks will be loaded" instead of listing per-line noise; on any path, when functions are recognised but no blocks can be assembled, the dialog refuses to produce a half-built workspace and lists the recognised function names.

The syntax-tree parser is the Pyodide Python runtime inside the browser (about 12 MB), bundled with the app at the same origin (`public/pyodide/`), loaded on the first parse and reused afterwards; it depends on no external CDN, and a load or parse failure reports the reason as-is (missing assets, or the 45-second parse timeout).

## 6. Standards → workspace (preview + human sign-off)

The entry point of line A (standard text → workspace) is reached by routing from the single entry once the content is judged a document. It does **not pick an entry for you**: the panel first lists the three registered standards and, until one is chosen, only shows guidance. Two separate actions help you choose. **Matching by designation** answers only "which registered standard does what you brought look like": when the text or file name carries a designation or algorithm name such as `FIPS 180-4`, `800-38B` or `CMAC`, the panel pre-selects that entry and states that this only reads the designation, not that your copy is the registered source. **Checking a file** answers "is it the same bytes": it hashes a local file with sha256 and compares it with the registered source, selects the entry on a match, and reports a mismatch explicitly rather than guessing. Neither action splits arbitrary text into clauses: the tiers hold for the registered source only, and importing an arbitrary PDF generates no new verdicts.

It lays out "standard slices → clause units → three tiers" for a person to read and **generates no workspace**; next to the tiers it records a **human sign-off**: who signed or rejected which clause, when, with an optional note, and the verdict fingerprint at that moment.

| View | What it answers |
|---|---|
| Standard slices | Verdicts for three slices today: NIST FIPS 180-4 (SHA-2), NIST SP 800-38B (CMAC) and NIST SP 800-38C (CCM) |
| Clause units | Clauses split out of entry pages, with their standard position and step count |
| Three tiers | Buildable / partial / not buildable — whether a clause's steps can be assembled from canvas blocks |
| Gaps and claim boundaries | Which steps live only inside generator closures, and which parameter ranges the block model does not express |
| Source anchors | Every anchor carries a line range; clicking it opens the doc centre at that line |
| Pilot project | The same slice actually assembled from existing blocks as a multi-file project (SHA-2 33 blocks / CMAC 41 / CCM 113), driven by official vectors |

Three qualifiers must be read together with the tiers:

1. The tiers are **build-time machine candidates**: `scripts/p4-*` produce the verdict JSON and `scripts/build-verdicts-index.mjs` merges it into `src/services/ai-helper/verdicts-index.json` (regenerated before every build);
2. **Semantic equivalence is always unverified** (`semantic_equivalence = unverified`): a tier says whether steps can be assembled, never that an implementation matches the standard;
3. **Sign-off stays with a person**: the panel header shows signed / rejected / pending counts, and each clause lets a person record a name, a note and either a sign-off or a rejection. A record is bound to the verdict fingerprint at that moment (step text, gaps, anchor line ranges); when the artifact is regenerated and the clause changes, the old record is shown as **data changed, re-review required** instead of still counting as signed. Records live in browser storage only and can be exported as JSON carrying both the export-time and the record-time index fingerprints. There is no one-click generation.

Next to the tiers the panel also lists a **pilot project**: the same slice actually assembled from existing blocks as a multi-file project, with block totals and the file list taken from the artifact. "Open pilot project" only **copies an editable record** into this device's project list and jumps to the editor — the build artifact is untouched, and it is not "generate a workspace from the standard text". If this device already holds the same pilot, the panel first asks whether to replace it or open the existing one (replacing discards those edits). The pilot itself is still a machine-candidate demo, not a proof of conformance.

After changing a verdict JSON or a pilot project, rerun `npm run verdicts:index` (`verdicts:index:check` only compares): the index and `src/services/ai-helper/pilot-projects/*.json` are regenerated together, and a stale artifact is named in the error. The source JSON must be committed, otherwise the script refuses to generate — the artifact has to be reproducible.

## 7. Let the model pick sentences (bring your own key)

### 7.1 Off by default

**Let the model pick sentences** is off by default. While it is unchecked the app sends no external request and needs no key; switching it on without a configuration shows "Model not configured" and opens the settings dialog immediately.

### 7.2 Configuration

The **Model settings (bring your own key)** dialog has three required fields, an optional unit-price group and one risk notice:

| Field | Validation |
|---|---|
| Base URL | Must be `https://` on any host, or `http://127.0.0.1` / `localhost` on this machine; plain http on any other host is rejected |
| Model id | Required |
| API key | Required; sent only in a request header |

The unit price is optional and turns this call's tokens into an amount: state it **per million tokens**, input and output separately (their ratio is often 3–5×); leave the output price blank to reuse the input price, and leave the currency blank for `USD`. The repository keeps no price list — prices differ per provider, model and month, so a built-in table would only go stale; you enter the price from your own bill. Leave it blank and no cost is shown: a blank price is not the same as free.

The repository ships no default provider, default model or key: an empty configuration means "no model attached", not "use the default".

### 7.3 Where the key lives

| Tier | Written when | Lifetime |
|---|---|---|
| Session tier (default) | **Save** without ticking remember | Lost when the tab closes |
| Persistent tier | Tick **Remember**, then save | Written to `localStorage`, kept after the browser closes |

The two tiers are mutually exclusive: writing the persistent tier clears the session copy. **Clear** empties both tiers, turns the toggle off and resets the status line.

### 7.4 What one call does

| Item | Value |
|---|---|
| Protocol | OpenAI-compatible `chat/completions` (appended to the Base URL) |
| Payload | The user question plus at most five candidate sentences (each with id and source line); candidates come from the best section only |
| Sampling | `temperature: 0`, `stream: false`, output capped at 300 tokens by default (configurable) |
| Timeout | 20 s by default, actually aborted at the deadline |
| Retries | None; a failure is never re-sent automatically |

The key only travels in the `Authorization` header — never in the request body and never in error messages.

### 7.5 How the reply is checked and used

The model may pick sentences and may also write a short explanation; the two go through different gates because they do not carry the same evidentiary weight.

**Answer sentences** may only reference candidate ids and must return at most five picks. The reply passes reference-integrity checks, and each of the three violation classes gets its own message instead of a generic failure:

| Violation | Message |
|---|---|
| An id outside the candidates | the model picked a sentence outside the candidates (unknown id) |
| The same sentence picked twice | the model picked the same sentence more than once |
| More picks than allowed | the model picked more sentences than allowed |

**The explanation** (`notes`) is not evidence: the answer card shows it in its own block (left rule plus the "model note (not part of the answer evidence)" tag), and **every sentence must name its basis** — the candidate ids it rests on. A sentence that cannot be tied to a candidate id is **dropped whole** without failing the call: empty text, no support, a support id outside the candidates, a duplicate, or more than four sentences each cost only that one sentence, and the card shows a `−n` counter for how many were dropped (hovering gives the reasons). A well-written explanation never becomes evidence, and an unsupported one never discards the usable picks.

After the checks pass, the answer card shows only the selected sentences, and the evidence remains the `path:line` of that one section — picking sentences cannot make the evidence point at a different file. The status line reports the call: `model picked n sentence(s) · N tokens · M ms`, and appends `≈USD 0.00054` once a unit price is set (hovering states that it is an estimate and the provider bill is the authority). A verification failure or a declined answer keeps the same readout and cost and only adds a reason line — a failed call still costs money.

### 7.6 How failures are shown

Failures start with "Model call failed: " and name the cause: timeout (20 s), authentication failed (401), forbidden (403), quota or rate limited (429; no retry), the model did not return the required JSON, empty content, network error, incomplete configuration, or an unknown HTTP status.

A failure never swallows the answer: the retrieval result and its evidence stay on screen with one extra line explaining the cause. To try again, ask again — not retrying automatically is deliberate.

### 7.7 Risks and what is not done

- The key lives in browser storage: same-origin scripts and extensions can read it, and it may reach disk backups. By default it is kept for this tab only and lost when the tab closes.
- With the toggle on, the question and candidate sentence text go to the provider the user configured; how that data is handled depends on that provider.
- **The cost is an estimate, not a bill**: the amount is converted from the unit price you entered and the `usage` the provider returned, then rounded for display; cached-input pricing, reasoning-token surcharges and tiered prices are outside the model. When the provider returns no `usage` (or only a total without the input/output split) no cost is shown — the status line says "no usage" instead of pretending zero.
- Unit prices live in this machine's `localStorage` (they are not secrets); **Clear** removes the key and the configuration only, never the prices you entered.
- No real provider has been verified inside the repository (it ships no key); the existing acceptance run uses a local fake provider over real HTTP, crossing the CSP.

## 8. Index and corpus maintenance

| Command | Purpose |
|---|---|
| `npm run docs:index` | Rebuild the Markdown doc index (`docs/**/*.md`, dot-directories and `docs/audits/` skipped) |
| `npm run docs:index:pdf` | Rebuild the standard PDF page index |
| `npm run docs:index:check` | Verify the index matches the current corpus |

Indexes are build-time artifacts tied to the documentation in the tree: after adding or editing docs the index must be rebuilt, otherwise search and answers keep working from the old corpus (`docs:index:check` reports the mismatch). Search itself touches no network or backend, but the two large indexes are not part of the first-load bundle: the Markdown index (about 4 MB) and the PDF page index (about 3.4 MB) are loaded on demand the first time that range is searched, while the block index (about 288 KB) ships with the panel.

## 9. Related documents

| Purpose | Document |
|---|---|
| Editor, projects and the overall code-generation path | [User guide](./USER-GUIDE.en.md) |
| Covered algorithm families and evidence boundaries | [Capability map](./CAPABILITY-MAP.en.md) |
| Research, design and evaluation readings for the AI assistant | [AI-HELPER-RESEARCH-2026-11-13](../research/AI-HELPER-RESEARCH-2026-11-13.md) |
| Mirroring relationship and mirrorable scope with the other repository | [Cross-repository alignment](./METACRYPT-SYNC.en.md) |
