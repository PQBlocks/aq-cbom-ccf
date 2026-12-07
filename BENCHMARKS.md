# Benchmarks — @pqblocks/aq-cbom-ccf

Latency measurements collected directly via `node benchmark.js` (also asserted in `tests/benchmark.test.ts`).

---

## Environment

- **CPU**: `Intel(R) Core(TM) i5-10300H CPU @ 2.50GHz` (8 cores)
- **OS**: `Linux 7.3.7-2-cachyos`
- **Node.js**: `v26.13.1`
- **Registry**: `registry/v1.0-rc-2026-09-09.json` (50 property definitions, 39 cumulative L3 required fields)

---

## Methodology

`benchmark.js` loads the registry once, constructs CycloneDX 1.6 CBOMs targeting CCF level `L3` with `2`, `5`, `10`, and `20` properties, runs 1 uncounted warm-up invocation per size, and measures 10 timed `validateCcbom(bom, { level: 'L3' })` calls per size using `process.hrtime.bigint()`.

- **Performance Gate**: 10-field mean validation latency must be $\le 5.0\text{ ms}$.

---

## Observed Results (`node benchmark.js`)

| CBOM Property Count | Mean Latency (ms) | Min Latency (ms) | Max Latency (ms) |
|---:|---:|---:|---:|
| 2 fields | `0.163` | `0.077` | `0.639` |
| 5 fields | `0.158` | `0.097` | `0.290` |
| 10 fields | `0.086` | `0.056` | `0.108` |
| 20 fields | `0.126` | `0.084` | `0.270` |

- **10-field mean**: `0.086 ms` (threshold $\le 5\text{ ms}$) — **PASS** (~58x faster than the 5 ms budget).
- Run-to-run latency varies slightly with OS scheduling and V8 JIT warm-up; all 4 sizes consistently complete in sub-millisecond mean time.
