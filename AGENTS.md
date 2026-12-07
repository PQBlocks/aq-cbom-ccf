# AGENTS.md — Contributor & AI Agent Guidelines

Guidelines for human and AI contributors working on `@pqblocks/aq-cbom-ccf` (`PQBlocks/aq-cbom-ccf`).

---

## Core Engineering Rules

1. **Strict TypeScript & ESM Only**:
   - Package is `"type": "module"` targeting `ES2022` / `ESNext` (`tsconfig.json` `strict: true`).
   - All relative imports in `src/` use `.ts` extensions (`rewriteRelativeImportExtensions: true` rewrites them to `.js` in `dist/`).
   - Never emit CommonJS (`require()` / `module.exports`).

2. **Data-Driven Registry Architecture**:
   - Property definitions, enums, formats, layers, and `ccfLevels` belong in `registry/v1.0-rc-2026-09-09.json`, never hardcoded inside validation loops.
   - Level requirements in `buildLevelMapping` are cumulative (`L1` through `Ln`).
   - The validator must remain 100% offline (no network requests at runtime or during tests).

3. **Fail-Closed Input Handling**:
   - `validateCcbom` must never throw on hostile or malformed JSON shapes (e.g., `null`, arrays, non-object properties, wrong-typed `properties` entries). Always return a structured `CcbomReport` with `exitCode: 1` and `status` in `{'missing', 'malformed', 'parse_error'}`.
   - Unknown CLI flags or invalid `--level` / `--format` values must fail with exit code `1` and an explicit error on `stderr`.

4. **Verification Before Completion**:
   - Always run `npm run build` before `npm test` so `dist/` matches `src/`.
   - Run `npm test` (must pass 100% with `0` skipped tests) and `node benchmark.js` (10-field mean latency must stay $\le 5\text{ ms}$).
   - Verify CLI behavior directly (`node dist/src/cli.js --help`, kill fixtures exiting `1`, `node quickstart.js` exiting `0`).
   - Never overclaim readiness or unqualified FIPS certification.

5. **Attribution & Contact**:
   - Author: `Govind Dubey` (`@MrGovindDubey`)
   - Contact Email: `govinddubeycse+pqblocks@gmail.com`
   - License: `Apache-2.0` (`// SPDX-License-Identifier: Apache-2.0` header in `src/*.ts`).
