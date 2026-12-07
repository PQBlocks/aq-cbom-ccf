# Verification Evidence — @pqblocks/aq-cbom-ccf

This document records the authoritative schema references, cryptographic test vector provenance, and regression fixtures used to verify `@pqblocks/aq-cbom-ccf`.

---

## 1. Vendored Profile & Conformance Registry

- **File**: `registry/v1.0-rc-2026-09-09.json`
- **Package Metadata Reference**: `"ccf-conformance-statement-reference": "1.0-rc-2026-09-09"` in `package.json`
- **Property Count**: `50` `appliedquantum:*` properties across 9 namespaces (`algorithm`, `conc`, `custody`, `entropy`, `fs`, `lineage`, `path`, `pki`, `pqc`)
- **Cumulative Level Counts**:
  - `L1`: `7`
  - `L2`: `16`
  - `L3`: `39`
  - `L4`: `42`
  - `L5`: `47`
  - `L6`: `50`
  - `all`: `50`
- **Multi-valued Properties**:
  - `appliedquantum:conc:serviceRef`
  - `appliedquantum:pki:crossSignedBy`
  - `appliedquantum:pqc:regulatoryMapping`

---

## 2. NIST ACVP Vector Provenance

Two NIST ACVP FIPS 203 (ML-KEM) vector files are vendored in `tests/` and verified byte-for-byte via SHA-256 in `tests/official_vectors.test.js`:

| Vector File | Algorithm / Operation | Expected & Verified SHA-256 |
|---|---|---|
| `tests/ml_kem_encap_768.json` | `acvp:ML-KEM-encapDecap-FIPS203` | `a556952ce869bb89c3a3196a701dad89647c193a34c86eafb61a9d710d5b810f` |
| `tests/ml_kem_keygen_768.json` | `acvp:ML-KEM-keyGen-FIPS203` | `d7a62a2c3476957f56dd8d24f9004ea6776ccfe995ffe71a65bb9506dc9c7b1b` |

Every parameter set group in both vector files validates against the `appliedquantum:algorithm:kem` enum at `L1`, while an unregistered algorithm (`ML-KEM-999`) is rejected as `status: "malformed"`.

---

## 3. Regression & Kill Fixtures

| Fixture | Purpose | Verified Outcome (`--level L3`) |
|---|---|---|
| `test/fixtures/ccf-ready-l3-missing-field.json` | Sets `counterpartyClass: "population"` while omitting `appliedquantum:path:populationTargetPct` and lower-level fields | Exit code `1`, `status: "missing"`, lists `appliedquantum:path:populationTargetPct` |
| `test/fixtures/ccf-ready-l3-malformed.json` | Sets `appliedquantum:path:keyCustodyPlatform` to string `"true"` instead of boolean `true` | Exit code `1`, `status: "malformed"`, lists `appliedquantum:path:keyCustodyPlatform` (`expected: "boolean"`) |

---

## 4. Cleanroom & Conformance Scope

- All `145` tests across `27` suites pass with `0` skipped tests after final build.
- `@pqblocks/aq-cbom-ccf` is conformance-verified against the vendored Applied Quantum CBOM Profile `v1.0-rc-2026-09-09`; it is not FIPS 140-3 certified.
