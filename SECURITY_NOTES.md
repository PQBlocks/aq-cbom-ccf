# Security Notes — @pqblocks/aq-cbom-ccf

## Scope and Non-Cryptographic Nature

`@pqblocks/aq-cbom-ccf` is a static schema and metadata conformance validator for CycloneDX 1.6 Cryptographic Bills of Materials (CBOMs).
- **No cryptographic primitives**: It does not generate keys, perform encryption/signing/KEMs, or handle private key material.
- **Not FIPS certified**: This tool checks metadata fields (including CMVP/ESV certificate reference fields inside CBOMs) and is not itself a FIPS 140-3 validated module.
- **No network I/O**: All schema definitions are loaded from the vendored local registry (`registry/v1.0-rc-2026-09-09.json`). It makes zero outbound HTTP/DNS requests.

---

## Trust Boundaries & Hostile Input Handling

1. **Untrusted CBOM JSON**:
   - `validateCcbom(bom, options)` validates arbitrary `unknown` inputs without throwing uncaught exceptions.
   - `validateBomStructure` rejects non-objects, arrays, `null`, invalid `bomFormat` (`!== 'CycloneDX'`), invalid `specVersion` (`!== '1.6'`), invalid `version` (`!== 1`), and empty `components` arrays with `status: 'parse_error'` and `exitCode: 1`.
   - `collectAppliedQuantumProperties` and `buildComponentSummaries` type-guard every component and `properties` entry (`typeof prop === 'object' && prop !== null && typeof prop.name === 'string'`), preventing prototype/type-confusion crashes on hostile nested arrays.

2. **Registry Integrity (`AQ_CBOM_REGISTRY` / `registryPath`)**:
   - `parseRegistry` enforces strict structural validation on every property definition (`appliedquantum:` prefix, permitted `dataType` and `format`, non-empty `layers`, valid `ccfLevels`, and duplicate property name rejection).
   - If `AQ_CBOM_REGISTRY` or an explicit `registryPath` points to an unreadable or malformed file, `loadRegistry` throws `RegistryError`, which `validateCcbom` surfaces cleanly as `status: 'parse_error'` (`exitCode: 1`).
   - In multi-tenant or shared CI runners, ensure `AQ_CBOM_REGISTRY` is not attacker-controlled, as an attacker-supplied registry could relax required fields.

3. **CLI & Symlink Execution**:
   - `src/cli.ts` uses `realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))` so `npm` `.bin` symlinks execute reliably while library imports do not trigger CLI side effects.
   - Unknown CLI flags and commands are rejected strictly rather than ignored, preventing silent bypasses of `--level` or `--format`.

4. **SARIF 2.1.0 Output**:
   - `toSarif` embeds component names and field violation messages as JSON strings without executing shell commands or template interpolation.
