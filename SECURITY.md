# Security Policy — @pqblocks/aq-cbom-ccf

## Supported Versions

Security maintenance and vulnerability updates are provided for:

| Version | Supported | Notes |
|---|:---:|---|
| `0.1.x` | **Yes** | Stable active track. |

---

## Reporting a Vulnerability

If you identify a validation bypass, SARIF formatting flaw, or security defect in `@pqblocks/aq-cbom-ccf`, please disclose it through:

### 1. GitHub Security Advisory (Preferred)
Open a private advisory report:
**[https://github.com/PQBlocks/aq-cbom-ccf/security/advisories/new](https://github.com/PQBlocks/aq-cbom-ccf/security/advisories/new)**

### 2. Direct Author Contact
- **Author:** Govind Dubey (`govinddubeycse+pqblocks@gmail.com`)
- **Issues:** [https://github.com/PQBlocks/aq-cbom-ccf/issues](https://github.com/PQBlocks/aq-cbom-ccf/issues)

---

## Scope

`@pqblocks/aq-cbom-ccf` validates CycloneDX 1.6 JSON documents against vendored Applied Quantum CCF metadata schemas (`registry/v1.0-rc-2026-09-09.json`). It performs no cryptographic operations, stores no secret keys, and initiates no network connections.
