# Changelog

All notable changes to `@pqblocks/aq-cbom-ccf` are documented in this file (Keep a Changelog format, SemVer).

## [0.1.0] - 2026-12-03

### Added
- `validateCcbom` and `validateCcbomWithFormat` TypeScript/ESM validator covering Applied Quantum CCF conformance levels `L1`–`L6` and `all`.
- Vendored CCF property/level registry `registry/v1.0-rc-2026-09-09.json` referenced via `ccf-conformance-statement-reference`.
- Per-component duplicate single-valued property checking (`findMalformedFields`) and conditional requirement handling (`populationTargetPct`).
- SARIF 2.1.0 and structured JSON report generation (`toSarif`, `aq-cbom-ccf` CLI).
- Fixture suite covering L1–L6, malformed fields, missing required fields, and NIST ACVP ML-KEM parameter provenance checks.
