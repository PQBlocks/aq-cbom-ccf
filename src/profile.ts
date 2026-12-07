// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * CCF Conformance Statement profile metadata and coverage analysis.
 *
 * This module describes what each CCF conformance level means in human-readable
 * terms, extracts metadata from the field registry, and computes field
 * coverage percentages for validation reports.
 *
 * The coverage computation helps answer "how much of the CBOM conforms?" —
 * useful for operators who want to know why a CBOM at L4 failed, rather than
 * just which field failed.
 */

import type { CcbomReport } from './types.ts';
import type { AppliedQuantumField } from './registry.ts';

/** Human-readable description of each CCF level. */
export const LEVEL_DESCRIPTIONS: Record<string, string> = {
  L1: 'L1 — Algorithmic baseline: required cryptographic algorithms and PQC migration governance properties.',
  L2: 'L2 — Custody layering: adds custody metadata (certificate, firmware, platform) beyond L1.',
  L3: 'L3 — Concentration and path: adds concentration evidence and negotiated outcome beyond L2.',
  L4: 'L4 — Entropy coverage: adds entropy sources beyond L3.',
  L5: 'L5 — Filesystem and lineage: adds filesystem references and provenance lineage beyond L4.',
  L6: 'L6 — PKI anchor: adds PKI trust anchor references beyond L5.',
};

/** Profile metadata extracted from the registry header fields. */
export interface ProfileMetadata {
  /** Profile version string (e.g. "1.0-rc-2026-09-09"). */
  version: string;
  /** Human-readable profile description. */
  description: string;
  /** Total number of property definitions in the registry. */
  propertyCount: number;
  /** Namespaces covered by the registry. */
  namespaces: readonly string[];
  /** CCF conformance levels supported. */
  ccfLevels: readonly string[];
}

/** Field coverage summary across all properties at a given level. */
export interface FieldCoverage {
  /** Total number of field definitions at this level. */
  totalFields: number;
  /** Number of fields present and valid in the CBOM. */
  presentFields: number;
  /** Number of fields missing or malformed. */
  missingFields: number;
  /** Coverage percentage, 0..100. */
  coveragePercent: number;
  /** Fields grouped by namespace. */
  byNamespace: Record<string, FieldCoverageNamespace>;
}

/** Coverage within a single namespace. */
export interface FieldCoverageNamespace {
  totalFields: number;
  presentFields: number;
  missingFields: number;
  coveragePercent: number;
}

/** Extract profile metadata from a field registry object.
 *
 * @param registry The parsed registry JSON object.
 * @returns A {@link ProfileMetadata} value.
 */
export function extractProfileMetadata(registry: unknown): ProfileMetadata {
  const reg = registry as Record<string, unknown>;
  const version = typeof reg.version === 'string' ? reg.version : 'unknown';
  const description =
    typeof reg.description === 'string' ? reg.description : 'No description';
  const properties = reg.properties as Array<Record<string, unknown>> | undefined;
  const propertyCount = properties ? properties.length : 0;

  const namespaces = new Set<string>();
  if (properties) {
    for (const prop of properties) {
      const name = typeof prop.name === 'string' ? prop.name : '';
      if (name.startsWith('appliedquantum:')) {
        const rest = name.slice('appliedquantum:'.length);
        const colonPos = rest.indexOf(':');
        if (colonPos !== -1) {
          namespaces.add(rest.slice(0, colonPos));
        }
      }
    }
  }

  return {
    version,
    description,
    propertyCount,
    namespaces: Array.from(namespaces).sort(),
    ccfLevels: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'],
  };
}

/** Compute field coverage from a validation report and the field registry.
 *
 * Compares the fields defined in the registry against those that appear
 * as malformed or missing in the report.
 *
 * @param report The validation report containing fieldErrors.
 * @param registry The parsed registry JSON object.
 * @returns A {@link FieldCoverage} value.
 */
export function computeFieldCoverage(
  report: CcbomReport,
  registry: unknown,
): FieldCoverage {
  const properties = (registry as Record<string, unknown>)?.properties as
    | Array<Record<string, unknown>>
    | undefined;
  const fieldErrors = [...(report.missingFields || []), ...(report.malformedFields || [])];

  const malformedFields = new Set<string>();
  for (const err of fieldErrors) {
    if (err.field) malformedFields.add(err.field);
  }

  let totalFields = 0;
  let presentFields = 0;
  let missingFields = 0;
  const byNamespace: Record<string, FieldCoverageNamespace> = {};

  const initNs = (ns: string): FieldCoverageNamespace => ({
    totalFields: 0,
    presentFields: 0,
    missingFields: 0,
    coveragePercent: 0,
  });

  if (properties) {
    for (const prop of properties) {
      const name = typeof prop.name === 'string' ? prop.name : '';
      if (!name.startsWith('appliedquantum:')) continue;

      const rest = name.slice('appliedquantum:'.length);
      const colonPos = rest.indexOf(':');
      const ns = colonPos !== -1 ? rest.slice(0, colonPos) : 'unknown';

      if (!byNamespace[ns]) byNamespace[ns] = initNs(ns);
      const nsCov = byNamespace[ns];

      totalFields++;
      nsCov.totalFields++;

      if (malformedFields.has(name)) {
        missingFields++;
        nsCov.missingFields++;
      } else {
        presentFields++;
        nsCov.presentFields++;
      }
    }
  }

  const coveragePercent =
    totalFields > 0 ? Number(((presentFields / totalFields) * 100).toFixed(2)) : 0;

  // Compute per-namespace coverage percentages
  for (const ns of Object.keys(byNamespace)) {
    const nsCov = byNamespace[ns];
    nsCov.coveragePercent =
      nsCov.totalFields > 0
        ? Number(((nsCov.presentFields / nsCov.totalFields) * 100).toFixed(2))
        : 0;
  }

  return {
    totalFields,
    presentFields,
    missingFields,
    coveragePercent,
    byNamespace,
  };
}

/** Return a human-readable description of a CCF level.
 *
 * @param level The CCF level string (L1-L6 or 'all').
 * @returns The description text.
 */
export function describeLevel(level: string): string {
  const key = level === 'all' ? 'L1' : level;
  return LEVEL_DESCRIPTIONS[key] ?? 'Unknown CCF level';
}

/** Return descriptions for all CCF levels as an array.
 *
 * @returns Array of { level, description } objects.
 */
export function allLevelDescriptions(): { level: string; description: string }[] {
  return Object.entries(LEVEL_DESCRIPTIONS).map(([level, description]) => ({
    level,
    description,
  }));
}

/** Determine the conformance gap — which field namespaces are missing or
 * under-covered for the target level.
 *
 * @param coverage A {@link FieldCoverage} value.
 * @param level The target CCF level.
 * @returns Array of namespace names that need attention.
 */
export function conformanceGap(
  coverage: FieldCoverage,
  level: string,
): readonly string[] {
  const gap: string[] = [];
  for (const [ns, cov] of Object.entries(coverage.byNamespace)) {
    if (cov.coveragePercent < 100) {
      gap.push(ns);
    }
  }
  return gap;
}

/** Compute the field coverage ratio as a float between 0 and 1.
 *
 * @param coverage A {@link FieldCoverage} value.
 * @returns 0..1 where 1.0 means full coverage.
 */
export function coverageRatio(coverage: FieldCoverage): number {
  if (coverage.totalFields === 0) return 0;
  return coverage.presentFields / coverage.totalFields;
}