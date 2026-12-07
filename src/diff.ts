// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Diffing and comparing two CBOM validation reports.
 *
 * Provides typed delta structures and helper functions to identify:
 * - Missing fields in one report compared to another
 * - Malformed fields (type/format violations)
 * - Missing components
 * - New components
 *
 * The primary use case is to generate a diff report that can be
 * programmatically consumed by CI systems or human reviewers.
 */

import type { CcbomReport, MissingField, MalformedField } from './types.ts';

/** A single field that exists in one report but not the other. */
export interface DiffField {
  /** The field path (e.g., "appliedquantum:algorithm:kem") */
  path: string;
  /** The error value from the first report */
  valueA?: MissingField | MalformedField;
  /** The error value from the second report */
  valueB?: MissingField | MalformedField;
  /** Why the field is different (if any) */
  why?: string;
}

/** A single component that exists in one report but not the other. */
export interface DiffComponent {
  /** The component identifier (e.g., "component-0") */
  identifier: string;
  /** The component object from report A (or undefined) */
  componentA?: unknown;
  /** The component object from report B (or undefined) */
  componentB?: unknown;
  /** Why the component is different (if any) */
  why?: string;
}

/** A delta between two CBOM reports. */
export interface ReportDelta {
  /** Components that exist in A but are missing in B. */
  missingComponents: DiffComponent[];
  /** Components that exist in B but are missing in A. */
  newComponents: DiffComponent[];
  /** Fields that exist in A but are missing in B. */
  missingFields: DiffField[];
  /** Fields that exist in B but are missing in A. */
  newFields: DiffField[];
  /** Fields that exist in both but have different values. */
  changedFields: DiffField[];
}

/** Combine missingFields and malformedFields into a single array for diffing. */
function allFieldErrors(report: CcbomReport): readonly (MissingField | MalformedField)[] {
  return [...(report.missingFields ?? []), ...(report.malformedFields ?? [])];
}

/** Build a map from field name to error for a report. */
function buildFieldErrorMap(
  report: CcbomReport,
): Record<string, MissingField | MalformedField> {
  const map: Record<string, MissingField | MalformedField> = {};
  for (const err of allFieldErrors(report)) {
    map[err.field] = err;
  }
  return map;
}

/** Generate a delta between two CBOM reports. */
export function generateDelta(
  reportA: CcbomReport,
  reportB: CcbomReport,
): ReportDelta {
  const delta: ReportDelta = {
    missingComponents: [],
    newComponents: [],
    missingFields: [],
    newFields: [],
    changedFields: [],
  };

  // Compare field errors between the two reports
  const fieldErrorsMapA = buildFieldErrorMap(reportA);
  const fieldErrorsMapB = buildFieldErrorMap(reportB);

  // Fields missing in B
  for (const field of Object.keys(fieldErrorsMapA)) {
    if (!(field in fieldErrorsMapB)) {
      delta.missingFields.push({
        path: field,
        valueA: fieldErrorsMapA[field],
        valueB: undefined,
        why: 'Field missing in report B',
      });
    }
  }

  // Fields new in B
  for (const field of Object.keys(fieldErrorsMapB)) {
    if (!(field in fieldErrorsMapA)) {
      delta.newFields.push({
        path: field,
        valueA: undefined,
        valueB: fieldErrorsMapB[field],
        why: 'Field added in report B',
      });
    }
  }

  // Fields changed between reports
  for (const field of Object.keys(fieldErrorsMapA)) {
    if (field in fieldErrorsMapB) {
      const errA = fieldErrorsMapA[field];
      const errB = fieldErrorsMapB[field];
      if (errA.why !== errB.why) {
        delta.changedFields.push({
          path: field,
          valueA: errA,
          valueB: errB,
          why: 'Field differs between reports',
        });
      }
    }
  }

  return delta;
}

/** Human-readable summary of a ReportDelta. */
export function deltaSummary(delta: ReportDelta): string {
  const lines: string[] = [];
  lines.push('Report Diff Summary');
  lines.push(`  Missing components: ${delta.missingComponents.length}`);
  lines.push(`  New components: ${delta.newComponents.length}`);
  lines.push(`  Missing fields: ${delta.missingFields.length}`);
  lines.push(`  New fields: ${delta.newFields.length}`);
  lines.push(`  Changed fields: ${delta.changedFields.length}`);

  if (delta.missingComponents.length > 0) {
    lines.push('  Missing components:');
    for (const c of delta.missingComponents) {
      lines.push(`    - ${c.identifier} (A: ${c.componentA ? 'present' : 'absent'})`);
    }
  }

  if (delta.newComponents.length > 0) {
    lines.push('  New components:');
    for (const c of delta.newComponents) {
      lines.push(`    - ${c.identifier} (B: ${c.componentB ? 'present' : 'absent'})`);
    }
  }

  if (delta.missingFields.length > 0) {
    lines.push('  Missing fields:');
    for (const f of delta.missingFields) {
      lines.push(`    - ${f.path} (A: ${f.valueA?.why || 'unknown'}, B: absent)`);
    }
  }

  if (delta.newFields.length > 0) {
    lines.push('  New fields:');
    for (const f of delta.newFields) {
      lines.push(`    - ${f.path} (B: ${f.valueB?.why || 'unknown'}, A: absent)`);
    }
  }

  if (delta.changedFields.length > 0) {
    lines.push('  Changed fields:');
    for (const f of delta.changedFields) {
      lines.push(`    - ${f.path} (A: ${f.valueA?.why || 'unknown'}, B: ${f.valueB?.why || 'unknown'})`);
    }
  }

  return lines.join('\n');
}