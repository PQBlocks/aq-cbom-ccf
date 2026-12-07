# Use Cases — @pqblocks/aq-cbom-ccf

Practical integration patterns for `@pqblocks/aq-cbom-ccf` in CI/CD pipelines, policy gates, and air-gapped environments.

---

## 1. GitHub Actions CI/CD Gate with SARIF 2.1.0

Enforce CCF Level 3 conformance on every pull request and export findings in SARIF 2.1.0 for GitHub Code Scanning:

```yaml
name: CBOM CCF Gate
on: [pull_request]

jobs:
  validate-cbom:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npx @pqblocks/aq-cbom-ccf validate --bom ./cbom.json --level L3 --format sarif > cbom.sarif
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: cbom.sarif
```

---

## 2. Programmatic Build-Time Policy Enforcement

Validate generated CycloneDX 1.6 CBOMs inside Node.js build tooling and inspect per-component summaries:

```javascript
import { readFileSync } from 'node:fs';
import { validateCcbom } from '@pqblocks/aq-cbom-ccf';

const bom = JSON.parse(readFileSync('./cbom.json', 'utf-8'));
const report = validateCcbom(bom, { level: 'L3' });

if (!report.valid) {
  for (const comp of report.componentSummaries ?? []) {
    console.error(`[${comp.name}] missing=${comp.missingFields.length}, malformed=${comp.malformedFields.length}`);
  }
  process.exit(report.exitCode);
}
```

---

## 3. Conditional `populationTargetPct` Governance Checks

When a component declares `appliedquantum:path:counterpartyClass` as `"population"`, CCF Level 3 requires `appliedquantum:path:populationTargetPct` (`0`–`100`). For `"enterprise"` or `"government"` counterparties, `populationTargetPct` is automatically waived by `validateCcbom` without manual overrides.

---

## 4. Air-Gapped / Custom Registry Deployment

Because `registry/v1.0-rc-2026-09-09.json` is vendored inside the package, validation requires zero network access. Organizations extending or pinning a custom internal profile revision can point to an alternate registry JSON via `AQ_CBOM_REGISTRY` or `options.registryPath`:

```bash
AQ_CBOM_REGISTRY=/etc/cbom/custom-registry.json aq-cbom-ccf validate --bom cbom.json --level L5
```
