// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Validation metrics collection and statistics.
 *
 * Collects timing and outcome metrics from validation runs. Useful for
 * observability dashboards and performance regression detection.
 *
 * The metrics tracker is intentionally simple: it records raw timing
 * values and exit codes, and computes aggregates on demand.
 */

import type { CcbomReport } from './types.ts';

/** A single validation timing sample. */
export interface ValidationSample {
  /** Unix timestamp (ms) when the validation started. */
  timestamp: number;
  /** Duration of the validation in milliseconds. */
  durationMs: number;
  /** The CCF level that was validated. */
  level: string;
  /** The exit code (0 = conformant, 1 = non-conformant). */
  exitCode: number;
  /** Number of components in the CBOM. */
  componentCount: number;
  /** Number of field errors reported. */
  errorCount: number;
}

/** Aggregated statistics over a set of validation samples. */
export interface ValidationStats {
  /** Total number of samples recorded. */
  count: number;
  /** Mean duration in milliseconds. */
  meanMs: number;
  /** Median duration in milliseconds. */
  medianMs: number;
  /** 95th percentile duration in milliseconds. */
  p95Ms: number;
  /** 99th percentile duration in milliseconds. */
  p99Ms: number;
  /** Minimum duration in milliseconds. */
  minMs: number;
  /** Maximum duration in milliseconds. */
  maxMs: number;
  /** Pass rate as a percentage (0-100). */
  passRate: number;
  /** Number of samples that passed (exitCode === 0). */
  passCount: number;
  /** Number of samples that failed (exitCode === 1). */
  failCount: number;
}

/** A metrics tracker that accumulates validation samples. */
export class MetricsTracker {
  private readonly samples: ValidationSample[] = [];

  /** Record a validation run. */
  record(
    durationMs: number,
    level: string,
    exitCode: number,
    componentCount: number,
    errorCount: number,
  ): void {
    this.samples.push({
      timestamp: Date.now(),
      durationMs,
      level,
      exitCode,
      componentCount,
      errorCount,
    });
  }

  /** Record a validation run from a report and timing. */
  recordFromReport(
    report: CcbomReport,
    durationMs: number,
    componentCount: number,
  ): void {
    this.record(
      durationMs,
      report.level ?? 'unknown',
      report.exitCode,
      componentCount,
      (report.missingFields?.length ?? 0) + (report.malformedFields?.length ?? 0),
    );
  }

  /** Get all recorded samples. */
  getSamples(): readonly ValidationSample[] {
    return this.samples;
  }

  /** Compute aggregate statistics from recorded samples. */
  getStats(): ValidationStats {
    if (this.samples.length === 0) {
      return {
        count: 0,
        meanMs: 0,
        medianMs: 0,
        p95Ms: 0,
        p99Ms: 0,
        minMs: 0,
        maxMs: 0,
        passRate: 0,
        passCount: 0,
        failCount: 0,
      };
    }

    const durations = this.samples.map((s) => s.durationMs).sort((a, b) => a - b);
    const count = durations.length;
    const passCount = this.samples.filter((s) => s.exitCode === 0).length;
    const failCount = count - passCount;

    const sum = durations.reduce((a, b) => a + b, 0);
    const meanMs = sum / count;
    const medianMs = durations[Math.floor(count / 2)];
    const p95Ms = durations[Math.floor(count * 0.95)];
    const p99Ms = durations[Math.floor(count * 0.99)];
    const minMs = durations[0];
    const maxMs = durations[count - 1];
    const passRate = (passCount / count) * 100;

    return {
      count,
      meanMs,
      medianMs,
      p95Ms,
      p99Ms,
      minMs,
      maxMs,
      passRate,
      passCount,
      failCount,
    };
  }

  /** Reset the tracker, discarding all samples. */
  reset(): void {
    this.samples.length = 0;
  }
}

/** Create a new metrics tracker instance. */
export function createMetricsTracker(): MetricsTracker {
  return new MetricsTracker();
}

/** Compute percentile from a sorted array of numbers.
 *
 * @param sorted Sorted array of numbers.
 * @param p Percentile (0..1, e.g., 0.95 for 95th percentile).
 * @returns The value at the given percentile.
 */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.floor(sorted.length * p);
  return sorted[Math.min(idx, sorted.length - 1)];
}

/** Compute standard deviation from a sample array. */
export function stdDev(samples: readonly number[]): number {
  if (samples.length < 2) return 0;
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((sum, x) => sum + (x - mean) ** 2, 0) / samples.length;
  return Math.sqrt(variance);
}

/** Compute coefficient of variation (stddev / mean) as a percentage. */
export function coefficientOfVariation(samples: readonly number[]): number {
  if (samples.length === 0) return 0;
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  if (mean === 0) return 0;
  return (stdDev(samples) / mean) * 100;
}

/** Format a validation stats object as a human-readable string. */
export function formatStats(stats: ValidationStats): string {
  return [
    `Validation Stats (n=${stats.count})`,
    `  Pass rate: ${stats.passRate.toFixed(1)}% (${stats.passCount}/${stats.count})`,
    `  Duration: mean=${stats.meanMs.toFixed(2)}ms median=${stats.medianMs.toFixed(2)}ms`,
    `            min=${stats.minMs.toFixed(2)}ms max=${stats.maxMs.toFixed(2)}ms`,
    `            p95=${stats.p95Ms.toFixed(2)}ms p99=${stats.p99Ms.toFixed(2)}ms`,
  ].join('\n');
}