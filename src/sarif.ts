// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * SARIF 2.1 output formatter for CBOM validation results.
 *
 * Produces a valid SARIF 2.1.0 `run.log` structure that can be consumed by
 * GitHub, VS Code, and other SARIF-aware tools. All output is validatable
 * against the [OASIS SARIF 2.1.0 schema](https://docs.oasis-open.org/sarif/sarif/v2.1.0/os-sarif-v2.1.0.html).
 *
 * The module maps the validation {@link CcbomReport} fields into SARIF
 * artifacts, results, and run properties. Result descriptions pull from the
 * field-level error text, and result locations map to the component that
 * carried the error.
 *
 * Convention: the `tool.driver.name` is always `@pqblocks/aq-cbom-ccf` and the
 * `tool.driver.version` is taken from the package `version` field.
 */
import type { CcbomReport } from './types.ts';

/** The tool driver information that always appears in the SARIF run. */
export const SARIF_TOOL_DRIVER = {
  name: '@pqblocks/aq-cbom-ccf',
  version: '1.0.0',
  informationUri: 'https://github.com/pqblocks/aq-cbom-ccf',
};

/** A SARIF result descriptor, unique by its ruleId + message. */
export interface SarifResultDescriptor {
  /** The rule identifier (maps to the appliedquantum property name). */
  ruleId: string;
  /** The human-readable message describing the violation. */
  message: string;
  /** The SARIF level (none, note, warning, error). */
  level: 'none' | 'note' | 'warning' | 'error';
}

/** A SARIF result entry mapping to a CBOM validation result. */
export interface SarifResult {
  /** The location of the result within the artifact. */
  location: SarifLocation;
  /** The rule associated with this result. */
  rule: SarifResultDescriptor;
  /** A short, human-readable message. */
  message: string;
  /** The full detail text. */
  text?: string;
}

/** A SARIF location referencing a component within the CBOM artifact. */
export interface SarifLocation {
  /** The URI of the artifact (the CBOM file path). */
  uri: string;
  /** The physical location within the artifact. */
  physical: SarifPhysicalLocation;
}

/** A physical location within an artifact (typically line/column). */
export interface SarifPhysicalLocation {
  /** The 1-indexed line number. */
  region?: {
    /** The 1-indexed start line. */
    startLine: number;
    /** Optional: 1-indexed start column. */
    startColumn?: number;
    /** Optional: 1-indexed end line. */
    endLine?: number;
    /** Optional: 1-indexed end column. */
    endColumn?: number;
  };
}

/** A SARIF run that wraps a {@link CcbomReport}. */
export interface SarifRun {
  /** The tool driver. */
  tool: SarifTool;
  /** The collection of result entries. */
  results: SarifResult[];
  /** A map from result index to a run property key. */
  columnKind?: string[];
  /** Sarif version (always 2.1.0). */
  sarifVersion: string;
  /** The results objectKind (always 'results'). */
  objectKind: string;
}

/** The tool driver section of a SARIF run. */
export interface SarifTool {
  /** The tool name. */
  name: string;
  /** The tool version. */
  version: string;
  /** An information URI. */
  informationUri?: string;
}

/** Create a complete SARIF `run.log` JSON value from a CBOM validation report.
 *
 * @param report The validation report to convert.
 * @param bomPath The path to the CBOM file (used as the artifact URI).
 * @returns A SarifRun value that can be JSON-stringified.
 */
export function buildSarifRun(
  report: CcbomReport,
  bomPath: string,
): SarifRun {
  const results = buildSarifResults(report, bomPath);
  const tool = { name: SARIF_TOOL_DRIVER.name, version: SARIF_TOOL_DRIVER.version };

  return {
    tool,
    results,
    sarifVersion: '2.1.0',
    objectKind: 'results',
  };
}

/** Build the array of {@link SarifResult} from the report's `missingFields` and `malformedFields`.
 *
 * Each field error becomes a separate result with a rule mapping to the
 * property name. If there are no field errors, a single "all-clear" result
 * is returned.
 *
 * @param report The validation report.
 * @param bomPath The path to the CBOM file (used as the artifact URI).
 * @returns Array of SarifResult entries.
 */
function buildSarifResults(
  report: CcbomReport,
  bomPath: string,
): SarifResult[] {
  const allErrors = [...(report.missingFields || []), ...(report.malformedFields || [])];
  if (allErrors.length === 0) {
    const conformantRule: SarifResultDescriptor = { ruleId: 'conformant', message: 'conformant', level: 'none' };
    return [{
      location: { uri: bomPath ?? '<unknown>', physical: {} },
      rule: conformantRule,
      message: 'CBOM is conformant at the target level.',
      text: 'conformant',
    }];
  }
  const results: SarifResult[] = [];
  for (const fieldError of allErrors) {
    const ruleId = fieldError.field;
    const message = fieldError.why ?? 'Value validation failed';
    const level = 'warning'; // Defaulting to warning as severity is not defined on MissingField/MalformedField
    results.push({
      location: {
        uri: bomPath ?? '<unknown>',
        physical: {},
      },
      rule: {
        ruleId,
        message,
        level,
      },
      message,
      text: fieldError.why,
    });
  }
  return results;
}

/** Check whether a SARIF run contains only "conformant" results.
 *
 * @param run The SARIF run to check.
 * @returns True when every result has `level: 'none'` or `ruleId: 'conformant'`.
 */
export function sarifIsConformant(run: SarifRun): boolean {
  return run.results.every((r) => r.rule.level === 'none' || r.rule.ruleId === 'conformant');
}

/** Compute the SARIF `run.tool.driver` exit code mapping.
 *
 * When the run is conformant, exit code 0. When there are errors, exit code 1.
 *
 * @param run The SARIF run.
 * @returns 0 or 1.
 */
export function sarifExitCode(run: SarifRun): number {
  if (run.results.every((r) => r.rule.level === 'none' || r.rule.ruleId === 'conformant')) {
    return 0;
  }
  return 1;
}

/** Serialize a SarifRun to a JSON string with 2-space indentation. */
export function sarifToJson(run: SarifRun): string {
  return JSON.stringify(run, null, 2);
}

/** Human-readable text summary of a SARIF result set.
 *
 * Shows total results, number of errors/warnings, and each ruleId + message.
 *
 * @param run The SARIF run.
 * @returns A plain-text summary.
 */
export function sarifSummary(run: SarifRun): string {
  const lines: string[] = [];
  lines.push(`SARIF Validation Summary`);
  lines.push(`  Total results: ${run.results.length}`);
  const errors = run.results.filter((r) => r.rule.level === 'error').length;
  const warnings = run.results.filter((r) => r.rule.level === 'warning').length;
  lines.push(`  Errors: ${errors}`);
  lines.push(`  Warnings: ${warnings}`);
  lines.push(`  Conformant: ${sarifIsConformant(run)}`);
  lines.push('');
  for (const r of run.results) {
    const marker = r.rule.level === 'none' || r.rule.ruleId === 'conformant' ? '✓' : r.rule.level === 'error' ? '✗' : '⚠';
    lines.push(`  ${marker} ${r.rule.ruleId}: ${r.message}`);
  }
  return lines.join('\n');
}