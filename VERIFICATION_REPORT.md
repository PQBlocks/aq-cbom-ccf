# Verification Report — @pqblocks/aq-cbom-ccf

**Package**: `@pqblocks/aq-cbom-ccf` (`v0.1.0`)
**Author**: Govind Dubey (`@MrGovindDubey`, `govinddubeycse+pqblocks@gmail.com`)
**Environment**: Linux `7.3.7-2-cachyos`, Node.js `v26.13.1`, npm `12.2.3`, TypeScript `5.9.3`

---

## 1. Build & Type-Check Verification

Command:
```bash
npm run build
```

Result:
- `tsc` completed with exit code `0` and emitted `dist/src/*.js` and `dist/src/*.d.ts`.
- `dist/src/cli.js` permissions set to `0755` (`-rwxr-xr-x`) for direct CLI and symlink execution.
- `tests/type-exports.test.ts` additionally verified `tsc --noEmit` exits `0` with empty diagnostic output across `src/**/*.ts` and `tests/**/*.ts`.

---

## 2. Automated Test Suite Verification

Command:
```bash
npm test
```

Observed Summary:
- **Tests**: `145`
- **Suites**: `27`
- **Passed**: `145`
- **Failed**: `0`
- **Cancelled**: `0`
- **Skipped**: `0`
- **Todo**: `0`
- **Line Coverage (all files)**: `83.12%` (`src/validate.ts`: `100.00%`, `src/cli.ts`: `90.11%`, `src/registry.ts`: `85.86%`, `src/validateValue.ts`: `79.81%`, `dist/src/cli.js`: `77.56%`)
- **Function Coverage (all files)**: `87.50%`

---

## 3. Cumulative Registry Level Mapping Check

Command:
```bash
node --input-type=module -e "import { loadRegistry, buildLevelMapping } from './dist/src/index.js'; const r = loadRegistry(); const m = buildLevelMapping(r); console.log({ L1: m.L1.length, L2: m.L2.length, L3: m.L3.length, L4: m.L4.length, L5: m.L5.length, L6: m.L6.length, all: m.all.length });"
```

Observed Output:
- Registry version: `1.0-rc-2026-09-09`, total properties: `50`
- `{ L1: 7, L2: 16, L3: 39, L4: 42, L5: 47, L6: 50, all: 50 }`

---

## 4. CLI, Fixture & Symlink Execution Verification

1. **Help Output**:
   - `node dist/src/cli.js --help` exited `0` and printed usage, `--bom`, `--level`, `--format`, and exit code contract (`0` / `1`).
2. **Missing-Field Kill Fixture (`test/fixtures/ccf-ready-l3-missing-field.json`)**:
   - `node dist/src/cli.js validate --bom test/fixtures/ccf-ready-l3-missing-field.json --level L3 --format json` exited `1`, reported `"status": "missing"`, and listed `appliedquantum:path:populationTargetPct` in `missingFields`.
3. **Malformed-Field Kill Fixture (`test/fixtures/ccf-ready-l3-malformed.json`)**:
   - `node dist/src/cli.js validate --bom test/fixtures/ccf-ready-l3-malformed.json --level L3 --format json` exited `1`, reported `"status": "malformed"`, and flagged `appliedquantum:path:keyCustodyPlatform` (`actual: "true"`, `expected: "boolean"`).
4. **Symlink Invocation**:
   - Creating a symlink to `dist/src/cli.js` and executing it directly (and via `node`) returned `--help` with exit `0` and rejected `ccf-ready-l3-missing-field.json` with exit `1`, confirming `realpathSync` entrypoint detection in `src/cli.ts`.
5. **Quickstart & Examples**:
   - `node quickstart.js` exited `0` with `{"success": true, "message": "CBOM is CCF L3 conformant"}`.
   - `node examples/quickstart.js` exited `0` with identical output.
6. **Cleanroom Packaging (`tests/packaging-cleanroom.test.ts`)**:
   - Verified `npm pack` produces an installable tarball, installs cleanly into an isolated consumer directory, resolves `@pqblocks/aq-cbom-ccf` ESM exports, and executes the installed `quickstart.js` with exit `0`.

---

## 5. NIST ACVP Vector Provenance Verification

Verified in `tests/official_vectors.test.js` via SHA-256 digest matching:
- `tests/ml_kem_encap_768.json`: `a556952ce869bb89c3a3196a701dad89647c193a34c86eafb61a9d710d5b810f`
- `tests/ml_kem_keygen_768.json`: `d7a62a2c3476957f56dd8d24f9004ea6776ccfe995ffe71a65bb9506dc9c7b1b`

Every ML-KEM parameter set test group in both vectors validated cleanly at `L1`, and unregistered algorithm `ML-KEM-999` failed with `status: "malformed"`.
