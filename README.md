# @pqblocks/aq-cbom-ccf

[![Status: Stable](https://img.shields.io/badge/status-Stable-059669.svg)](https://pqblocks.github.io)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org/)
[![npm version](https://img.shields.io/npm/v/@pqblocks/aq-cbom-ccf.svg)](https://www.npmjs.com/package/@pqblocks/aq-cbom-ccf)
[![Docs](https://img.shields.io/badge/docs-pqblocks.github.io-059669.svg)](https://pqblocks.github.io/packages/aq-cbom-ccf/)

Validates CycloneDX 1.6 Cryptographic Bills of Materials (CBOMs) against the **Applied Quantum CBOM Profile** and the **Cryptographic Concentration Framework (CCF) Conformance Statement** (`v1.0-rc-2026-09-09`) across conformance levels `L1`–`L6` and `all`.

`@pqblocks/aq-cbom-ccf` provides an offline, deterministic TypeScript/ESM library and CLI gate (`aq-cbom-ccf`) that outputs structured JSON reports and OASIS SARIF 2.1.0 logs for CI/CD pipelines.

> **Disclaimer**: This package performs schema and conformance metadata validation only. It is not FIPS 140-3 certified and performs no cryptographic operations.

---

## Installation

```bash
npm install @pqblocks/aq-cbom-ccf
```

Package & documentation: [npm (`@pqblocks/aq-cbom-ccf`)](https://www.npmjs.com/package/@pqblocks/aq-cbom-ccf) · [PQBlocks Docs](https://pqblocks.github.io/packages/aq-cbom-ccf/)

**Note**: This package is ESM-only (`"type": "module"`) and requires Node.js `>=20.0.0`. Use ES `import` syntax; CommonJS `require()` is not supported.

---

## Quickstart

### JavaScript / TypeScript API

```javascript
import { validateCcbom } from '@pqblocks/aq-cbom-ccf';

const bom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  version: 1,
  metadata: { component: { name: 'payments-api', version: '1.0.0' } },
  components: [
    {
      type: 'library',
      name: 'tls-kem-module',
      version: '1.0.0',
      properties: [
        { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
        { name: 'appliedquantum:algorithm:signature', value: 'ML-DSA-65' },
        { name: 'appliedquantum:conc:evidenceTier', value: 'internal' },
        { name: 'appliedquantum:conc:serviceRef', value: 'svc-payments-01' },
        { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
        { name: 'appliedquantum:path:negotiatedOutcome', value: 'pqc' },
        { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'not-known-quantum-vulnerable' }
      ]
    }
  ]
};

const report = validateCcbom(bom, { level: 'L1' });
console.log(JSON.stringify({ valid: report.valid, status: report.status, exitCode: report.exitCode }));
if (!report.valid) {
  process.exit(report.exitCode);
}
```

A full Level 3 quickstart script is included at [`quickstart.js`](quickstart.js) (`node quickstart.js`).

### CLI (CI/CD Gate)

```bash
# Validate a CBOM against CCF L3 (default) and emit JSON
aq-cbom-ccf validate --bom test/fixtures/ccf-ready-l3-missing-field.json --level L3 --format json

# Emit OASIS SARIF 2.1.0 for GitHub Code Scanning
aq-cbom-ccf validate --bom cbom.json --level L3 --format sarif > results.sarif
```

Exit codes:
- `0`: CBOM satisfies all required fields and value constraints at the target level (`status: "ok"`).
- `1`: CBOM is non-conformant (`missing`, `malformed`, `parse_error`) or CLI arguments/input are invalid.

---

## Architecture & Validation Pipeline

```mermaid
flowchart TD
    A["Input CBOM JSON (CycloneDX 1.6)"] --> B["Structure Guard (validateBomStructure)"]
    B -->|"Invalid envelope"| E1["parse_error (exitCode 1)"]
    B -->|"Valid envelope"| C["Vendored Registry Loader (L1..L6, 50 properties)"]
    C --> D["Cumulative Level Mapping (buildLevelMapping)"]
    D --> F["Component Property Collector (appliedquantum:*)"]
    F --> G["Missing, Conditional & Duplicate/Value Checker"]
    G -->|"malformedFields > 0"| E2["malformed (exitCode 1)"]
    G -->|"missingFields > 0"| E3["missing (exitCode 1)"]
    G -->|"All checks pass"| E4["ok (exitCode 0)"]
    E1 --> H["JSON CcbomReport / SARIF 2.1.0 Output"]
    E2 --> H
    E3 --> H
    E4 --> H
```

```mermaid
sequenceDiagram
    participant CI as "CI Gate / Caller"
    participant CLI as "aq-cbom-ccf CLI"
    participant Reg as "Registry (v1.0-rc-2026-09-09)"
    participant Eng as "validateCcbom Engine"

    CI->>CLI: "validate --bom cbom.json --level L3 --format json"
    CLI->>CLI: "parseArgs & readFileSync(cbom.json)"
    CLI->>Eng: "validateCcbom(bom, { level: 'L3' })"
    Eng->>Reg: "loadRegistry() & buildLevelMapping()"
    Reg-->>Eng: "39 cumulative L1..L3 required fields"
    Eng->>Eng: "Check envelope, duplicates, value types/enums, populationTargetPct"
    alt "Conformant"
        Eng-->>CLI: "{ valid: true, status: 'ok', exitCode: 0 }"
        CLI-->>CI: "JSON / SARIF report (exit 0)"
    else "Missing / Malformed / Parse Error"
        Eng-->>CLI: "{ valid: false, status: 'missing'|'malformed'|'parse_error', exitCode: 1 }"
        CLI-->>CI: "JSON / SARIF report (exit 1)"
    end
```

---

## CCF Conformance Levels

The vendored registry (`registry/v1.0-rc-2026-09-09.json`) defines **50** `appliedquantum:*` properties across 9 namespaces (`algorithm`, `conc`, `custody`, `entropy`, `fs`, `lineage`, `path`, `pki`, `pqc`). Levels are cumulative (`L1` $\subset$ `L2` $\subset$ `L3` $\subset$ `L4` $\subset$ `L5` $\subset$ `L6`):

| Level | Cumulative Required Fields | Focus Area |
|---|---|---|
| `L1` | 7 | Core algorithm (`ML-KEM`, `ML-DSA`/`SLH-DSA`), PQC vulnerability status, trust anchor, path outcome, evidence tier |
| `L2` | 16 | Adds custody platform/firmware/OEM/certificate and 5 criticality booleans |
| `L3` | 39 | Adds protocol path metadata, key agreement/custody percentages, entropy/DRBG/ESV, lineage/CMVP, and trust anchor operator (`populationTargetPct` required when `counterpartyClass === "population"`) |
| `L4` | 42 | Adds financial/sector context (`fs:crossBorder`, `fs:interopConstraint`, `fs:paymentContext`) |
| `L5` | 47 | Adds PQC migration governance (`migrationStatus`, `horizonSource`, `hndlExposure`, `disallowedAfter`, `regulatoryMapping`) |
| `L6` | 50 | Adds discovery coverage, discovery method, and assessment date |
| `all` | 50 | Union of all levels (equivalent to `L6`) |

---

## API Reference

All public symbols are exported from `@pqblocks/aq-cbom-ccf` (`src/index.ts`):

| Symbol | Kind | Description |
|---|---|---|
| `validateCcbom(bom, options?)` | Function | Validate a parsed CBOM document; returns `CcbomReport` (`valid`, `status`, `exitCode`, `missingFields`, `malformedFields`, `componentSummaries`) |
| `validateCcbomWithFormat(bom, options?)` | Function | Returns `CcbomReport` for `format: 'json'` or OASIS SARIF 2.1.0 log for `format: 'sarif'` |
| `toSarif(report, options?)` | Function | Convert an existing `CcbomReport` into a SARIF 2.1.0 JSON object |
| `loadRegistry(registryPath?)` | Function | Load and validate the vendored (or `AQ_CBOM_REGISTRY` / explicit) JSON field registry |
| `parseRegistry(raw)` | Function | Parse and validate a raw JSON registry string into a `FieldRegistry` |
| `buildLevelMapping(registry)` | Function | Derive cumulative `LevelMapping` (`L1`–`L6`, `all`) from a `FieldRegistry` |
| `clearRegistryCache()` | Function | Clear the in-process cached `FieldRegistry` |
| `resolveRegistryPath(explicitPath?)` | Function | Resolve the registry path from explicit argument, `AQ_CBOM_REGISTRY`, or vendored file |
| `fieldRegistry` | Constant | Preloaded default `FieldRegistry` instance |
| `CCF_LEVELS` | Constant | `['L1', 'L2', 'L3', 'L4', 'L5', 'L6']` |
| `RegistryError` | Class | Error thrown when the registry cannot be located, read, or parsed |
| `validatePropertyValue(property, value)` | Function | Validate a single property value against its `AppliedQuantumField` constraints |
| `validateStringConstraints(property, value)` | Function | Validate enum and format (`date`, `date-time`, `uri`, `percentage`) constraints |
| `validatePercentage(value)` | Function | Validate a string percentage in `[0, 100]` |
| `isIsoDate(value)` | Function | Validate a calendar date in `YYYY-MM-DD` format |
| `isAbsoluteUri(value)` | Function | Validate an absolute URI with scheme prefix |
| `describeType(value)` | Function | Human-readable JSON type name (`null`, `array`, `string`, etc.) |
| `runCli(argv, io?)` | Function | Programmatic CLI entry point returning numeric exit code (`0` or `1`) |
| `parseArgs(argv)` | Function | Parse CLI flags into `ParsedArgs` |

Exported TypeScript types: `CcbomComponent`, `CcbomDocument`, `CcbomProperty`, `CcbomReport`, `CcbomReportFormat`, `CcbomReportStatus`, `MalformedField`, `MissingField`, `ValidateOptions`, `ComponentSummary`, `AppliedQuantumField`, `CCFLevel`, `FieldRegistry`, `LevelMapping`, `PropertyDataType`, `PropertyValueFormat`, `ParsedArgs`.

---

## Documentation Index

- [SECURITY.md](SECURITY.md) — Vulnerability disclosure policy and scope
- [SECURITY_NOTES.md](SECURITY_NOTES.md) — Input handling, trust boundaries, and offline determinism
- [TESTING.md](TESTING.md) — Test suite inventory and execution guide
- [VERIFICATION_REPORT.md](VERIFICATION_REPORT.md) — Verified test, CLI, and ACVP vector provenance outputs
- [BENCHMARKS.md](BENCHMARKS.md) — Latency benchmarks across CBOM sizes
- [EVIDENCE.md](EVIDENCE.md) — Standards references, kill fixtures, and provenance hashes
- [USE_CASES.md](USE_CASES.md) — CI/CD gating, SARIF reporting, and multi-component integration examples
- [CHANGELOG.md](CHANGELOG.md) — Release history

---

## Author & License

- **Author**: Govind Dubey ([@MrGovindDubey](https://github.com/MrGovindDubey))
- **Contact**: `govinddubeycse+pqblocks@gmail.com`
- **Organization**: [PQBlocks](https://github.com/PQBlocks)
- **License**: [Apache-2.0](LICENSE) — see [NOTICE](NOTICE) for attribution details.
