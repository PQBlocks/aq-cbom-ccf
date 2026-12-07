# Testing Guide — @pqblocks/aq-cbom-ccf

## Prerequisites

- Node.js `>=20.0.0` (verified on Node `v26.13.1`, npm `12.2.3`, TypeScript `5.9.3`)
- Dependencies installed via `npm install`

---

## Running the Test Suite

Build the TypeScript sources first, then execute the native Node test runner with coverage:

```bash
npm run build
npm test
```

`npm test` runs:
```bash
node --test --experimental-strip-types --experimental-test-coverage 'tests/**/*.test.{ts,js,mjs,cjs}'
```

Additional standalone checks:
```bash
# Quickstart end-to-end sample
node quickstart.js

# Latency benchmark
node benchmark.js

# CLI kill fixtures (both must exit 1)
node dist/src/cli.js validate --bom test/fixtures/ccf-ready-l3-missing-field.json --level L3 --format json
node dist/src/cli.js validate --bom test/fixtures/ccf-ready-l3-malformed.json --level L3 --format json
```

---

## Test Inventory Matrix

| Test File | Tests | Suites | Scope |
|---|---:|---:|---|
| `tests/validateCcbom.test.js` | 26 | 6 | L1–L6 & `all` valid BOMs, missing/malformed/duplicate fields, conditional `populationTargetPct`, invalid envelopes, fixtures |
| `tests/official_vectors.test.js` | 20 | 1 | SHA-256 provenance of vendored NIST ACVP ML-KEM vectors (`ml_kem_encap_768.json`, `ml_kem_keygen_768.json`), all parameter sets at L1, negative unregistered algorithm check |
| `tests/exports.test.ts` | 15 | 1 | Public TypeScript API surface, `level: 'all'`, `CCF_LEVELS`, registry mapping types |
| `tests/exports.test.js` | 14 | 1 | Public ESM JavaScript API surface |
| `tests/type-exports.test.ts` | 12 | 3 | Exhaustive `CcbomReportStatus` (`ok`, `missing`, `malformed`, `parse_error`), `tsc --noEmit`, SARIF output, `validateValue` helpers |
| `tests/kill.test.ts` | 11 | 5 | Kill fixtures via in-process CLI, library API, and spawned `dist/src/cli.js` subprocess, plus 39-field L3 negative control |
| `tests/cli.validate.test.js` | 10 | 2 | `parseArgs` validation, CLI JSON/SARIF output, exit codes |
| `tests/level-mapping.test.ts` | 7 | 1 | 50-property registry validation, level mapping, L3 missing-field fixture |
| `tests/packaging-cleanroom.test.ts` | 6 | 1 | `package.json` `main`/`types`/`exports` resolution, clean `npm pack` tarball install + import + `quickstart.js` execution |
| `tests/registry.test.ts` | 6 | 1 | Registry schema invariants (TypeScript) |
| `tests/registry.test.js` | 6 | 1 | Registry schema invariants (JavaScript) |
| `tests/wrongtype-nested-properties.test.ts` | 4 | 1 | Hostile/wrong-type `properties` entries regression guard |
| `tests/benchmark.test.ts` | 3 | 2 | Executes `benchmark.js` and asserts 10-field mean latency $\le 5\text{ ms}$ |
| `tests/s14_duplicate_reporting.test.ts` | 3 | 1 | Per-component duplicate scoping and `componentIndex` reporting |
| `tests/quickstart.test.ts` | 2 | 0 | Runs `quickstart.js` (exit 0) and invalid CBOM check (exit 1) |
| **Total** | **145** | **27** | **100% pass rate, 0 skipped** |
