// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Batch validation of multiple CBOM documents.
 *
 * This module provides functions for validating collections of CBOM files,
 * aggregating results, and producing summary statistics. It is useful for CI
 * pipelines that need to validate many CBOMs at once (e.g., scanning an
 * entire dependency tree).
 *
 * All functions are pure and accept an options object so they can be
 * parametrised for sequential or parallel execution patterns.
 */

import { readFileSync } from 'node:fs';
import type { CcbomReport } from './types.ts';

/**
 * The core validation function injected into the batch helpers.
 *
 * This is the shape of `validateCcbom` from the main entry point; it is
 * declared structurally here so that `batch` does not depend on the
 * implementation module (keeping the dependency graph acyclic for tests).
 */
export type ValidateCbomFunc = (
  bom: unknown,
  opts?: { level?: string; format?: 'json' | 'sarif' },
) => CcbomReport;

/** Options passed to every batch function. */
export interface BatchOptions {
  /** Target CCF level for every validation in the batch. */
  level: string;
  /** Output format for each report. */
  format?: 'json' | 'sarif';
  /** When true, continue validating all items even after the first failure. */
  continueOnFailure?: boolean;
  /** Maximum number of consecutive failures before bailing. */
  maxFailures?: number;
}

/** Result of validating a single CBOM in a batch. */
export interface BatchResult {
  /** The CBOM file path or identifier. */
  bomPath: string;
  /** The validation report for this CBOM. */
  report: CcbomReport;
  /** True when the CBOM is conformant at the target level. */
  conformant: boolean;
  /** When conformant is false, the reason or first error. */
  failureReason?: string;
}

/** Aggregate statistics over a {@link BatchResult} collection. */
export interface BatchSummary {
  /** Total number of items validated. */
  total: number;
  /** Number of conformant items. */
  conformant: number;
  /** Number of non-conformant items. */
  nonConformant: number;
  /** Array of file paths that failed. */
  failedPaths: readonly string[];
  /** The worst (most severe) failure reason across the batch. */
  worstFailure?: string;
}

/** Validate a single CBOM file and wrap the result in a {@link BatchResult}.
 *
 * @param bomPath Path to the CBOM file.
 * @param validateCBOM The core validation function (usually validateCcbom).
 * @param options Batch options (level, format).
 * @returns A BatchResult describing the outcome.
 */
export function validateSingle(
  bomPath: string,
  validateCBOM: ValidateCbomFunc,
  options: BatchOptions,
): BatchResult {
  let bom: unknown;
  try {
    const raw = readFileSync(bomPath, 'utf-8');
    bom = JSON.parse(raw);
  } catch (err) {
    return {
      bomPath,
      report: {
        level: 'L1',
        valid: false,
        status: 'parse_error',
        exitCode: 1,
        missingFields: [],
        malformedFields: [
          { field: 'parse', why: `Failed to read or parse "${bomPath}": ${(err as Error).message}` },
        ],
      },
      conformant: false,
      failureReason: `Failed to read or parse "${bomPath}": ${(err as Error).message}`,
    };
  }

  const report = validateCBOM(bom, { level: options.level, format: options.format });

  return {
    bomPath,
    report,
    conformant: report.exitCode === 0,
    failureReason: [...(report.missingFields ?? []), ...(report.malformedFields ?? [])][0]?.why,
  };
}

/** Validate an array of CBOM files and return per-result plus a summary.
 *
 * @param bomPaths Array of file paths to validate.
 * @param validateCBOM The core validation function.
 * @param options Batch options.
 * @returns An object with `results` (array of {@link BatchResult}) and
 *   `summary` (a {@link BatchSummary}).
 */
export function validateBatch(
  bomPaths: readonly string[],
  validateCBOM: ValidateCbomFunc,
  options: BatchOptions,
): { results: readonly BatchResult[]; summary: BatchSummary } {
  const results: BatchResult[] = [];
  let failures = 0;
  const failedPaths: string[] = [];

  for (const bomPath of bomPaths) {
    const result = validateSingle(bomPath, validateCBOM, options);
    results.push(result);

    if (!result.conformant) {
      failures += 1;
      failedPaths.push(bomPath);
    }

    if (options.continueOnFailure === false && failures >= (options.maxFailures ?? failures + 1)) {
      break;
    }
  }

  const summary: BatchSummary = {
    total: results.length,
    conformant: results.filter((r) => r.conformant).length,
    nonConformant: results.filter((r) => !r.conformant).length,
    failedPaths: failedPaths as readonly string[],
    worstFailure: results.find((r) => !r.conformant)?.failureReason,
  };

  // Compute the worst failure reason (simplest heuristic: first found)
  if (summary.worstFailure === undefined && failedPaths.length > 0) {
    summary.worstFailure = results.find((r) => !r.conformant)?.failureReason;
  }

  return { results, summary };
}

/** Group {@link BatchResult} entries by their conformance status.
 *
 * @param results Array of BatchResult.
 * @returns An object with `conformant` and `nonConformant` arrays of
 *   bomPath strings.
 */
export function groupByConformance(
  results: readonly BatchResult[],
): { conformant: readonly string[]; nonConformant: readonly string[] } {
  const conformant: string[] = [];
  const nonConformant: string[] = [];
  for (const r of results) {
    if (r.conformant) {
      conformant.push(r.bomPath);
    } else {
      nonConformant.push(r.bomPath);
    }
  }
  return { conformant: conformant as readonly string[], nonConformant: nonConformant as readonly string[] };
}

/** Compute the pass rate (as a percentage) from a {@link BatchSummary}.
 *
 * @param summary The batch summary.
 * @returns Pass rate in percent, rounded to 2 decimal places.
 */
export function passRate(summary: BatchSummary): number {
  if (summary.total === 0) return 0;
  return Number(((summary.conformant / summary.total) * 100).toFixed(2));
}

/** Sort {@link BatchResult} in descending order of severity of failure.
 *
 * Results with `failureReason` containing the word "parse" are treated as
 * highest severity (inability to even read the file), followed by
 * "conformance" failures, then other errors.
 *
 * @param results Array of BatchResult to sort (mutated in place, returned).
 * @returns The same array, sorted.
 */
export function sortBySeverity(
  results: BatchResult[],
): BatchResult[] {
  const severityRank: Record<string, number> = {
    parse: 0,
    conformant: 1,
    default: 2,
  };
  return results.sort((a, b) => {
    const aRank = findSeverityRank(a.failureReason ?? '', severityRank);
    const bRank = findSeverityRank(b.failureReason ?? '', severityRank);
    return aRank - bRank;
  });
}

/** Internal helper: find the severity rank for a failure reason string. */
function findSeverityReason(reason: string, rankMap: Record<string, number>): number {
  for (const [key, rank] of Object.entries(rankMap)) {
    if (reason.toLowerCase().includes(key)) {
      return rank;
    }
  }
  return rankMap.default;
}

/** Determine the severity rank for a failure reason. */
export function findSeverityRank(
  reason: string,
  severityRank: Record<string, number>,
): number {
  return findSeverityReason(reason, severityRank);
}
