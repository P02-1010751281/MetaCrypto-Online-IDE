# MetaCrypto Online IDE documentation center


🐱 **Post-Quantum Cryptography Visual Programming Platform** — built on Blockly 13.x and Vue 3 (Composition API + TypeScript).


---

## Documentation index

### 📖 User docs

| Doc | Audience | Description |
|------|------|------|
| [USER-GUIDE.en.md](./guides/USER-GUIDE.en.md) | Users | End-to-end path from project creation and demos to block assembly, code generation, verification, and backend assessment |
| [TUTORIALS.en.md](./guides/TUTORIALS.en.md) | Users | Step-by-step editor, demo import, code generation, function wrapping, and assessment tutorials with interface states and troubleshooting |
| [Step-by-step assembly guide](./build/INDEX.en.md) | Users | Per-family, per-workspace instructions for every block: what to drag, where to connect it, and what result to expect |
| [CAPABILITY-MAP.en.md](./guides/CAPABILITY-MAP.en.md) | Users/Researchers | Primitives, algorithm families, demos, standard references, and evidence boundaries |
| [BLOCKLY-GUIDE.en.md](./guides/BLOCKLY-GUIDE.en.md) | Users | Blockly usage guide: editor operations, type system, function templates, algorithm assembly examples |
| [DEMO.en.md](./guides/DEMO.en.md) | Users | Demo guide index (per algorithm: SM4/AES/hash/SM2/post-quantum, with official-vector verification) |
| [AI-HELPER.en.md](./guides/AI-HELPER.en.md) | Users | Q&A assistant: doc search and answer evidence, block search by description, workspace generation from code, and model-assisted sentence picking with your own key (storage tiers and failure reasons included) |

Block documentation follows one overview plus multiple details: start with the [block overview](./blocks/INDEX.en.md), then open [symmetric ciphers](./blocks/symmetric.en.md), [hash/XOF](./blocks/hash.en.md), [classical public-key/elliptic-curve cryptography](./blocks/ecc-sbox.en.md), [stream cipher](./blocks/zuc.en.md), or [post-quantum cryptography](./blocks/post-quantum.en.md). Each category page exposes uniform entry points for normative source, structured entries, source code, demos, and coverage boundaries.


### 🛠️ Development docs

| Doc | Audience | Description |
|------|------|------|
| [ARCHITECTURE.en.md](./guides/ARCHITECTURE.en.md) | Developers | System architecture, data flow, module organization |
| [SETUP.en.md](./guides/SETUP.en.md) | Developers | Local startup, production preview, desktop builds, and acceptance checks |
| [DEVELOPMENT.en.md](./guides/DEVELOPMENT.en.md) | Developers | Environment setup, adding blocks, i18n, code style |
| [TYPE-SYSTEM.en.md](./guides/TYPE-SYSTEM.en.md) | Developers | Blockly type declarations, connection checks, and explicit conversions |
| [SPEC-CARDS.en.md](./guides/SPEC-CARDS.en.md) | Developers | SpecCard and run-manifest contracts and gates: how anchors, artifact hashes, input/output hashes and block mappings are recomputed |
| [METACRYPT-SYNC.en.md](./guides/METACRYPT-SYNC.en.md) | Developers | Alignment verdict for the editor shell and run chain across both repositories: mirrorable, needing adaptation, and excluded, with re-runnable checks |

### 📊 Status and audits

| Doc | Audience | Description |
|------|------|------|
| [AUDIT-REPORT.en.md](./audits/project/AUDIT-REPORT.en.md) | Developers | Cryptographic primitive completeness audit (including Chinese national standards) |
| [CRYPTO-RESEARCH-2026-09-12.md](./research/CRYPTO-RESEARCH-2026-09-12.md) | Developers/Researchers | Web research on standards, PQC, assurance, randomness assessment and teaching research; includes the local literature bundle |
| [AI-HELPER-RESEARCH-2026-11-13.md](./research/AI-HELPER-RESEARCH-2026-11-13.md) | Developers/Researchers | Feasibility study for an AI helper that turns literature, standards and reference code into MCL Blockly assets; Chinese source (fallback), covers current assets, external evidence, SpecCard/IR design, phases and risks |

### 🔬 Algorithm specifications

Coverage matrix (standard ↔ blocks ↔ demos ↔ templates ↔ guides): [standards/COVERAGE.en.md](./standards/COVERAGE.en.md). The relationship between the original-source extraction layer and the structured user-reference layer is documented in [standards/SOURCE-LAYERS.en.md](./audits/standards/SOURCE-LAYERS.en.md). Obligation-level cross-reference (which demo workspace or procedure executes each standard entry, and which entries are still unexecuted) is the generated [standards/SPEC-CARD-MATRIX.md](./standards/SPEC-CARD-MATRIX.md), checked by `npm run spec:matrix`; it is Chinese source with no English twin yet. Documentation i18n uses `.en.md` counterparts; when a standard page has no English translation, the English view keeps an explicit source-language fallback instead of pretending it is translated. The list below contains 41 standard and reference directories; `standards/papers/` is a literature index and is not counted as an algorithm directory:

| Doc | Description |
|------|------|
| [blocks/INDEX.en.md](./blocks/INDEX.en.md) | Block standard-basis reference (split by category) |
| [COVERAGE.en.md](./standards/COVERAGE.en.md) | Standards coverage matrix (standard ↔ block ↔ Demo ↔ template ↔ guide) |
| [SOURCE-LAYERS.en.md](./audits/standards/SOURCE-LAYERS.en.md) | Complete source layer versus structured reference layer |
| [fips197-AES/](./standards/fips197-AES/README.md) | FIPS 197 AES reference |
| [fips180-4-SHA2/](./standards/fips180-4-SHA2/README.md) | FIPS 180-4 SHA-2 reference |
| [fips202-SHA3/](./standards/fips202-SHA3/README.md) | FIPS 202 SHA-3 / SHAKE / KECCAK-p |
| [fips198-1-hmac/](./standards/fips198-1-hmac/README.md) | FIPS 198-1 HMAC |
| [sp800-38a-modes/](./standards/sp800-38a-modes/README.md) | SP 800-38A block modes (ECB/CBC/CTR) |
| [sp800-38b-cmac/](./standards/sp800-38b-cmac/README.md) | SP 800-38B CMAC |
| [sp800-38c-ccm/](./standards/sp800-38c-ccm/README.md) | SP 800-38C CCM authenticated encryption |
| [sp800-38d-gcm/](./standards/sp800-38d-gcm/README.md) | SP 800-38D GCM authenticated encryption |
| [sp800-38e-xts/](./standards/sp800-38e-xts/README.md) | SP 800-38E XTS disk encryption |
| [sp800-90a-drbg/](./standards/sp800-90a-drbg/README.md) | SP 800-90A DRBG random generator |
| [sp800-132-pbkdf2/](./standards/sp800-132-pbkdf2/README.md) | SP 800-132 PBKDF2 |
| [sp800-232-ascon/](./standards/sp800-232-ascon/README.md) | SP 800-232 ASCON lightweight AEAD |
| [fips186-5-ecdsa/](./standards/fips186-5-ecdsa/README.md) | FIPS 186-5 Digital Signature Standard (ECDSA, RSA key generation, and primality-test references) |
| [fips203-ML-KEM/](./standards/fips203-ML-KEM/README.md) | FIPS 203 ML-KEM (Kyber) |
| [fips204-ML-DSA/](./standards/fips204-ML-DSA/README.md) | FIPS 204 ML-DSA (Dilithium) |
| [fips205-SLH-DSA/](./standards/fips205-SLH-DSA/README.md) | FIPS 205 SLH-DSA stateless hash-based signatures |
| [falcon-v1.2/](./standards/falcon-v1.2/README.md) | Falcon submission specification v1.2 (NTRU lattice signatures, not final FIPS 206; only the SamplerZ block is implemented) |
| [mceliece-goppa/](./standards/mceliece-goppa/README.md) | McEliece / Goppa codes (code-based) |
| [rfc4648-base64/](./standards/rfc4648-base64/README.md) | RFC 4648 Base64 |
| [rfc2315-pkcs7/](./standards/rfc2315-pkcs7/README.md) | RFC 2315 PKCS#7 padding |
| [rfc5869-hkdf/](./standards/rfc5869-hkdf/README.md) | RFC 5869 HKDF |
| [rfc7748-x25519/](./standards/rfc7748-x25519/README.md) | RFC 7748 X25519 key exchange |
| [rfc8017-pkcs1/](./standards/rfc8017-pkcs1/README.md) | RFC 8017 PKCS#1 RSA encryption/signature |
| [rfc8032-eddsa/](./standards/rfc8032-eddsa/README.md) | RFC 8032 EdDSA |
| [rfc5903-ecdh/](./standards/rfc5903-ecdh/README.md) | RFC 5903 ECDH key agreement (P-256) |
| [rfc6979-ecdsa/](./standards/rfc6979-ecdsa/README.md) | RFC 6979 deterministic ECDSA (P-256/SHA-256 cases) |
| [rfc9106-argon2/](./standards/rfc9106-argon2/README.en.md) | RFC 9106 Argon2 reference |
| [gbt32905-SM3/](./standards/gbt32905-SM3/README.md) | GB/T 32905 SM3 hash |
| [gbt32907-SM4/](./standards/gbt32907-SM4/README.md) | GB/T 32907 SM4 block cipher |
| [gbt32915-randomness/](./standards/gbt32915-randomness/README.md) | GB/T 32915 binary-sequence randomness testing (status entry; source and split pending) |
| [gbt32918-SM2/](./standards/gbt32918-SM2/README.md) | GB/T 32918 SM2 public-key cryptography |
| [gmt0005-randomness/](./standards/gmt0005-randomness/README.md) | GM/T 0005 randomness testing (Go backend) |
| [gbt33133-ZUC/](./standards/gbt33133-ZUC/README.md) | GB/T 33133 ZUC stream cipher |
| [gbt36624-aead/](./standards/gbt36624-aead/README.md) | GB/T 36624 authenticated encryption |
| [gbt38635-SM9/](./standards/gbt38635-SM9/README.md) | GB/T 38635 SM9 identity-based cryptography |
| [gbt15852-mac/](./standards/gbt15852-mac/README.md) | GB/T 15852 MAC |
| [gbt17964-modes/](./standards/gbt17964-modes/README.md) | GB/T 17964 block cipher modes |
| [gmt0091-kdf/](./standards/gmt0091-kdf/README.md) | GM/T 0091 key derivation |
| [gmt0103-rng/](./standards/gmt0103-rng/README.md) | GM/T 0103 random number generator |
| [china-pqc-tracking/](./standards/china-pqc-tracking/README.md) | Public information on China’s post-quantum cryptography |
| [randomness-certification-sources/](./standards/randomness-certification-sources/README.md) | Official materials on randomness sources and cryptographic module validation |
| [papers/](./standards/papers/README.md) | Standard versions, research material and local literature index (not an algorithm implementation directory) |

### 🔍 Audit reports

| Document | Description |
|------|------|
| [audits/](./audits/README.md) | Index of audit and verification reports; `standards/` holds standards documentation audits, `project/` holds the overall project audit. Audit conclusions are not certification or formal verification |

### 🧪 Standards tooling and evidence (development)

These pages record extraction, splitting, evidence ledgers, and certification preparation. They are intended for developers, not as user guides:

| Doc | Description |
|------|------|
| [DOCUMENT-STATUS.en.md](./standards/DOCUMENT-STATUS.en.md) | Documentation extraction review, evidence tiers, and gap list |
| [REEXTRACTION-REPORT.en.md](./audits/standards/REEXTRACTION-REPORT.en.md) | Standards PDF re-extraction and visual spot-check record |
| [SOURCE-QUALITY-AUDIT.en.md](./audits/standards/SOURCE-QUALITY-AUDIT.en.md) | Source-layer quality grades for formulas, tables, font mappings, and readability |
| [FUNCTION-PRIMITIVE-INDEX.en.md](./standards/FUNCTION-PRIMITIVE-INDEX.en.md) | Function/primitive-family split index for standards references |
| [STRUCTURED-ENTRY-SCHEMA.en.md](./standards/STRUCTURED-ENTRY-SCHEMA.en.md) | Common entry fields for functions, primitives, formulas, and algorithm stages |
| [SOURCE-SPLIT-COVERAGE.en.md](./audits/standards/SOURCE-SPLIT-COVERAGE.en.md) | Source-to-entry split coverage and acceptance boundary |
| [SOURCE-SPLIT-INVENTORY.en.md](./audits/standards/SOURCE-SPLIT-INVENTORY.en.md) | Entry-by-entry source links for 247 structured entries |
| [CONFORMANCE-INVENTORY.md](./standards/CONFORMANCE-INVENTORY.md) | Verification objects and evidence scope for 258 active blocks (plus 1 compat identity), 29 procedure templates, and 61 demos (Chinese only) |
| [ENDPOINT-MATRIX.md](./demos/ENDPOINT-MATRIX.md) | Block endpoint (public standard algorithm interface) matrix (Chinese only) |
| [PRODUCT-CERTIFICATION-FEASIBILITY.en.md](./standards/PRODUCT-CERTIFICATION-FEASIBILITY.en.md) | Formal certification routes, candidate product boundary, gaps, and decision sequence |

### 📝 Root specifications

| File | Description |
|------|------|
| [README.md](../README.md) | Project intro, quick start |
| [RULES.md](../RULES.md) | Engineering behavior rules |
| [eslint.config.js](../eslint.config.js) | ESLint rules |
| [tsconfig.json](../tsconfig.json) | TypeScript config |
| [package.json](../package.json) | Dependencies & scripts |

---

## Documentation relationships

```mermaid
flowchart TD
  RULES["RULES.md · code rules"] --> DEVELOPMENT["DEVELOPMENT.md · development guide"]
  DEVELOPMENT --> ARCHITECTURE["ARCHITECTURE.md · system architecture"]
  ARCHITECTURE --> USER["USER-GUIDE.en.md · end-to-end user flow"]
  USER --> CAPABILITY["CAPABILITY-MAP.en.md · capability map"]
  ARCHITECTURE --> BLOCKLY["BLOCKLY-GUIDE.md · Blockly guide"]
  ARCHITECTURE --> DEMO["DEMO.md · demo guide"]
  ARCHITECTURE --> AUDIT["AUDIT-REPORT.md · primitive audit (2026-09-24 snapshot)"]
```

## Documentation style

User and development documents use declarative descriptions and task-oriented procedures; they are not written as Q&A or chat transcripts. English headings use sentence case. Product names, programming languages, standards, algorithms, and block identifiers retain their canonical casing, including Blockly, JavaScript, Python, JSON, XML, AES, SM3, ZUC, ML-KEM, and ML-DSA. The Chinese documents use `Demo` for a registered workspace artifact; filesystem paths such as `demos/` remain unchanged.

---

## Project overview

- **Frontend**: Vue 3 (Composition API + TypeScript)
- **Visual programming**: Blockly 13.x
- **Desktop packaging**: Tauri 2.x
- **Build**: Vite + vue-tsc
- **Code rules**: ESLint 10.x + RULES.md
- **Local storage**: IndexedDB
- **Code generation**: JavaScript / Python
