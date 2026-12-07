// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * Public API surface for @pqblocks/aq-cbom-ccf.
 *
 * This is the single entry point consumers import. It re-exports the
 * validator, the registry loader, the value checker, and every type needed
 * to consume the conformance report without reaching into internal modules.
 *
 * Quick start:
 *
 * ```ts
 * import { validateCcbom } from '@pqblocks/aq-cbom-ccf';
 *
 * const report = validateCcbom(bom, { level: 'L3' });
 * if (!report.valid) {
 *   for (const missing of report.missingFields) {
 *     console.error(`missing ${missing.field}: ${missing.why}`);
 *   }
 * }
 * ```
 */

// Core validator and SARIF conversion.
export { validateCcbom, validateCcbomWithFormat, toSarif } from './validate.ts';

// Registry loading and the level→required-fields mapping.
export {
  CCF_LEVELS,
  buildLevelMapping,
  clearRegistryCache,
  fieldRegistry,
  loadRegistry,
  parseRegistry,
  resolveRegistryPath,
  RegistryError,
} from './registry.ts';
export type {
  AppliedQuantumField,
  CCFLevel,
  FieldRegistry,
  LevelMapping,
  PropertyDataType,
  PropertyValueFormat,
} from './registry.ts';

// Value-level validation helpers (useful for embedders who already own the
// property definitions and only need the per-value check).
export {
  describeType,
  isAbsoluteUri,
  isIsoDate,
  validatePercentage,
  validatePropertyValue,
  validateStringConstraints,
} from './validateValue.ts';

// CLI entry point, so embedders can shell out to the same logic the binary
// uses without spawning a process.
export { main as runCli, parseArgs } from './cli.ts';
export type { ParsedArgs } from './cli.ts';

// Type surface.
export type {
  CcbomComponent,
  CcbomDocument,
  CcbomProperty,
  CcbomReport,
  CcbomReportFormat,
  CcbomReportStatus,
  MalformedField,
  MissingField,
  ValidateOptions,
  ComponentSummary,
} from './types.ts';