// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * Public type surface for @pqblocks/aq-cbom-ccf.
 *
 * These types describe the conformance report produced by
 * {@link validateCcbom} and the shapes of the entities it reads out of a
 * CycloneDX BOM. They are intentionally plain interfaces so that consumers can
 * pattern-match on `status` and read the structured `missingFields` /
 * `malformedFields` arrays without casting through `any`.
 */

import type { AppliedQuantumField, CCFLevel } from './registry.ts';

// Re-exported so that consumers (and `tests/exports.test.ts`) can pull the
// complete type surface from this module alone.
export type { AppliedQuantumField, CCFLevel };
export type { LevelMapping, PropertyDataType, PropertyValueFormat } from './registry.ts';

/** The terminal outcome of validating one CBOM against a target level. */
export type CcbomReportStatus = 'ok' | 'missing' | 'malformed' | 'parse_error';

/** The output format requested on the CLI (or programmatically). */
export type CcbomReportFormat = 'json' | 'sarif';

/** A single property entry as it appears inside a CycloneDX component. */
export interface CcbomProperty {
  /** Fully-qualified property name, e.g. `appliedquantum:algorithm:kem`. */
  name: string;
  /** The raw value, which may be a string, boolean, number, or array. */
  value: unknown;
}

/** A CycloneDX component carrying the `appliedquantum:*` properties under test. */
export interface CcbomComponent {
  /** Component type as defined by CycloneDX (`library`, `application`, ...). */
  type?: string;
  /** Component name. */
  name?: string;
  /** Component version. */
  version?: string;
  /** The `appliedquantum:*` property entries. */
  properties?: CcbomProperty[];
  /** Any additional CycloneDX fields are preserved for round-tripping. */
  [key: string]: unknown;
}

/** The top-level CBOM document structure the validator consumes. */
export interface CcbomDocument {
  /** CycloneDX `bomFormat`; must be the string `CycloneDX`. */
  bomFormat?: unknown;
  /** CycloneDX `specVersion`; `1.6` and `1.7` are accepted. */
  specVersion?: unknown;
  /** CycloneDX `version`; the profile requires the integer `1`. */
  version?: unknown;
  /** CycloneDX `metadata` block (used only for structural checks). */
  metadata?: unknown;
  /** The components to validate. */
  components?: unknown;
  /** Any additional fields are tolerated for forward compatibility. */
  [key: string]: unknown;
}

/** A single entry in `missingFields` — a required property that is absent. */
export interface MissingField {
  /** The absent property name. */
  field: string;
  /** The profile layer the property belongs to. */
  layer: string;
  /** A human-readable explanation of why the field is required. */
  why: string;
  /** S14: 0-based index of the component that lacks this field. */
  componentIndex?: number;
  /** S14: name of the component that lacks this field. */
  componentName?: string;
}

/** A single entry in `malformedFields` — a present property with a bad value. */
export interface MalformedField {
  /** The offending property name, or `--level`/`--format` for parameter errors. */
  field: string;
  /** The value that was actually present (when applicable). */
  actual?: unknown;
  /** What was expected: the expected type, enum, or format. */
  expected?: unknown;
  /** A human-readable explanation of the violation. */
  why: string;
  /** S14: 0-based index of the component carrying the offending property. */
  componentIndex?: number;
  /** S14: name of the component carrying the offending property. */
  componentName?: string;
}

/** S14: per-component validation summary for granular reporting. */
export interface ComponentSummary {
  /** 0-based index of the component within the document's `components` array. */
  index: number;
  /** Component name (falls back to the bom-ref, then to `component-<index>`). */
  name: string;
  /** Names of the `appliedquantum:*` properties present on this component. */
  presentFields: string[];
  /** Required-at-level fields this component does not carry. */
  missingFields: MissingField[];
  /** Fields whose values violate their type, enum, or format on this component. */
  malformedFields: MalformedField[];
}

/** The typed conformance report returned by {@link validateCcbom}. */
export interface CcbomReport {
  /** The target CCF level the report is keyed to (`all` means every level). */
  level: CCFLevel;
  /** True when the CBOM satisfies every requirement for the target level. */
  valid: boolean;
  /** The terminal outcome of the validation. */
  status: CcbomReportStatus;
  /** Process-style exit code: `0` for ok, `1` for any failure. */
  exitCode: number;
  /** Required properties that were absent from the CBOM. */
  missingFields: MissingField[];
  /** Present properties whose value violates its type, enum, or format. */
  malformedFields: MalformedField[];

  /** S14: per-component validation summary for granular reporting. */
  componentSummaries?: ComponentSummary[];
}

/**
 * Options accepted by {@link validateCcbom}.
 *
 * `level` is the only required option. `registryPath` is primarily used by
 * tests and embedders who need to validate against a registry other than the
 * one vendored with the package.
 */
export interface ValidateOptions {
  /** The target CCF conformance level. Defaults to `L3` when omitted. */
  level?: CCFLevel;
  /** Optional override for the registry file path. */
  registryPath?: string;
  /** The output format for the report (`json` or `sarif`). Defaults to `json`. */
  format?: CcbomReportFormat;
}