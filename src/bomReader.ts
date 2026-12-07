// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * BOM document loading, parsing, and envelope validation.
 *
 * This module owns everything that turns raw input (a file path, a string,
 * or stdin) into a structured {@link CcbomDocument} that the validator can
 * consume. It is deliberately separated from `validate.ts` so that loading
 * concerns (IO errors, JSON parse errors, CycloneDX envelope checks) are not
 * mixed with conformance concerns (missing fields, malformed values).
 *
 * All functions here are pure except the file-reading entry point
 * {@link readBomFile}, which takes an optional IO override for testability.
 */

import type { CcbomComponent, CcbomDocument, CcbomProperty } from './types.ts';
import { readFileSync } from 'node:fs';

/** Errors thrown by this module carry a code and a detail string. */
export class BomReadError extends Error {
  readonly code: string;
  readonly detail: string;

  constructor(code: string, message: string, detail = '') {
    super(message);
    this.name = 'BomReadError';
    this.code = code;
    this.detail = detail;
  }
}

/** A version-pinned CycloneDX spec version the reader accepts. */
export type BomSpecVersion = '1.6' | '1.7';

/** The bomFormat value CycloneDX requires. */
export const BOM_FORMAT = 'CycloneDX';

/** Accepted spec versions, oldest first. */
export const ACCEPTED_SPEC_VERSIONS: readonly BomSpecVersion[] = ['1.6', '1.7'];

/** Required top-level integer version for CycloneDX 1.6/1.7. */
export const REQUIRED_BOM_VERSION = 1;

/** CycloneDX namespaces as URI strings. */ 
export const CYCLONEDX_NAMESPACE_1_6 = 'http://cyclonedx.org/schema/bom-1.6';
export const CYCLONEDX_NAMESPACE_1_7 = 'http://cyclonedx.org/schema/bom-1.7';

/** Properties that may appear on every component (CycloneDX structural keys). */
export const COMPONENT_STRUCTURAL_KEYS = [
  'type',
  'name',
  'version',
  'bom-ref',
  'description',
  'publisher',
  'group',
  'properties',
  'components',
] as const;

/** CycloneDX document-level keys (non-appliedquantum). */
export const DOCUMENT_STRUCTURAL_KEYS = [
  'bomFormat',
  'specVersion',
  'version',
  'metadata',
  'components',
  'dependencies',
] as const;

/** Name prefix for applied quantum profile properties. */
export const APPLIEDQUANTUM_PREFIX = 'appliedquantum:';

/** Prefix for appliedquantum property namespaces used for filtering. */
export const APPLIEDQUANTUM_NAMESPACES = [
  'algorithm',
  'conc',
  'custody',
  'entropy',
  'fs',
  'lineage',
  'path',
  'pki',
  'pqc',
] as const;

/** IO overrides for testing readBomFile without touching the file system. */
export interface BomReaderIO {
  readFile?: (path: string) => string;
}

/** Parse a raw string into a {@link CcbomDocument}, returning errors via throws.
 *
 * @param raw The raw JSON string.
 * @returns The parsed document.
 * @throws {BomReadError} when the string is not valid JSON or is not a
 *   CycloneDX object.
 */
export function parseBomString(raw: string): CcbomDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new BomReadError(
      'invalid-json',
      `CBOM input is not valid JSON: ${(err as Error).message}`,
      raw.slice(0, 200),
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new BomReadError(
      'not-an-object',
      'CBOM top-level value must be a JSON object',
      describeType(parsed),
    );
  }
  return parsed as CcbomDocument;
}

/** Read a CBOM from a file path and parse it.
 *
 * @param path Path to a CycloneDX 1.6/1.7 JSON CBOM file.
 * @param io   Optional IO overrides (readFile). Defaults to node:fs.
 * @returns The parsed document.
 * @throws {BomReadError} when the file cannot be read or parsed.
 */
export function readBomFile(path: string, io: BomReaderIO = {}): CcbomDocument {
  const readFile = io.readFile ?? ((p: string) => readFileSync(p, 'utf-8'));
  let raw: string;
  try {
    raw = readFile(path);
  } catch (err) {
    throw new BomReadError(
      'unreadable-file',
      `failed to read CBOM file "${path}": ${(err as Error).message}`,
    );
  }
  return parseBomString(raw);
}

/** Deep structural validation of a CycloneDX envelope.
 *
 * Checks bomFormat, specVersion, version, and components presence. Returns
 * null when the envelope is well-formed, or a human-readable message when it
 * is not.
 *
 * @param doc The parsed document.
 * @returns null when valid, otherwise an error message.
 */
export function validateBomEnvelope(doc: unknown): string | null {
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) {
    return 'CBOM must be a JSON object';
  }
  const d = doc as CcbomDocument;

  if (d.bomFormat !== BOM_FORMAT) {
    return `CBOM.bomFormat must be the string "${BOM_FORMAT}"`;
  }

  if (!ACCEPTED_SPEC_VERSIONS.includes(d.specVersion as BomSpecVersion)) {
    return `CBOM.specVersion must be one of ${ACCEPTED_SPEC_VERSIONS.join(', ')} (got ${JSON.stringify(d.specVersion)})`;
  }

  if (d.version !== REQUIRED_BOM_VERSION) {
    return `CBOM.version must be the integer ${REQUIRED_BOM_VERSION} (got ${JSON.stringify(d.version)})`;
  }

  if (!Array.isArray(d.components)) {
    return 'CBOM.components must be an array';
  }

  if (d.components.length === 0) {
    return 'CBOM.components must contain at least one component';
  }

  return null;
}

/** Extract the components that carry appliedquantum:* properties.
 *
 * Components that are not plain objects are skipped silently so a malformed
 * component does not abort the whole document.
 *
 * @param doc The parsed document.
 * @returns The array of component objects.
 */
export function extractComponents(doc: CcbomDocument): CcbomComponent[] {
  const out: CcbomComponent[] = [];
  const arr = doc.components as unknown[];
  for (const entry of arr) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      !Array.isArray(entry)
    ) {
      out.push(entry as CcbomComponent);
    }
  }
  return out;
}

/** Collect all appliedquantum:* properties from every component, tagged with
 * the index of the component they came from.
 *
 * @param components The components to scan.
 * @returns Entries of { property, componentIndex }.
 */
export function collectAppliedQuantumProperties(
  components: CcbomComponent[],
): { property: CcbomProperty; componentIndex: number }[] {
  const out: { property: CcbomProperty; componentIndex: number }[] = [];
  components.forEach((component, componentIndex) => {
    const props = component.properties;
    if (!Array.isArray(props)) return;
    for (const prop of props) {
      if (
        typeof prop === 'object' &&
        prop !== null &&
        typeof prop.name === 'string' &&
        prop.name.startsWith(APPLIEDQUANTUM_PREFIX)
      ) {
        out.push({ property: prop as CcbomProperty, componentIndex });
      }
    }
  });
  return out;
}

/** Group collected properties by component index for per-component reporting.
 *
 * @param collected Output of {@link collectAppliedQuantumProperties}.
 * @param componentCount Total number of components in the document.
 * @returns An array indexed by component index of property arrays.
 */
export function groupPropertiesByComponent(
  collected: { property: CcbomProperty; componentIndex: number }[],
  componentCount: number,
): { property: CcbomProperty; componentIndex: number }[][] {
  const byComponent: { property: CcbomProperty; componentIndex: number }[][] =
    Array.from({ length: componentCount }, () => []);
  for (const entry of collected) {
    const idx = entry.componentIndex;
    if (idx >= 0 && idx < componentCount) {
      byComponent[idx].push(entry);
    }
  }
  return byComponent;
}

/** Produce a human-readable type label for an arbitrary JSON value. */
export function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/** Count how many appliedquantum:* properties are present across all
 * components, returning both the total and a per-namespace breakdown.
 *
 * @param collected Collected appliedquantum properties.
 * @returns { total, byNamespace } where byNamespace maps each namespace to
 *   its count.
 */
export function countAppliedQuantumProperties(
  collected: { property: CcbomProperty; componentIndex: number }[],
): { total: number; byNamespace: Record<string, number> } {
  const byNamespace: Record<string, number> = {};
  for (const ns of APPLIEDQUANTUM_NAMESPACES) {
    byNamespace[ns] = 0;
  }
  for (const entry of collected) {
    const parts = entry.property.name.slice(APPLIEDQUANTUM_PREFIX.length).split(':');
    const ns = parts[0];
    if (Object.prototype.hasOwnProperty.call(byNamespace, ns)) {
      byNamespace[ns] += 1;
    }
  }
  return { total: collected.length, byNamespace };
}

/** Return a structural summary of a CBOM document useful for logging and
 * diagnostics: component count, property count, namespace breakdown.
 *
 * @param doc The parsed document.
 * @returns A {@link BomSummary} value.
 */
export function summarizeBom(doc: CcbomDocument): BomSummary {
  const components = extractComponents(doc);
  const collected = collectAppliedQuantumProperties(components);
  const counts = countAppliedQuantumProperties(collected);
  return {
    componentCount: components.length,
    appliedQuantumPropertyCount: counts.total,
    byNamespace: counts.byNamespace,
    hasMetadata: doc.metadata !== undefined && doc.metadata !== null,
    hasComponents: Array.isArray(doc.components) && doc.components.length > 0,
    specVersion: doc.specVersion,
    bomFormat: doc.bomFormat,
  };
}

/** A structural summary of a CBOM document. */
export interface BomSummary {
  componentCount: number;
  appliedQuantumPropertyCount: number;
  byNamespace: Record<string, number>;
  hasMetadata: boolean;
  hasComponents: boolean;
  specVersion: unknown;
  bomFormat: unknown;
}

/** Normalize a component's name: prefer explicit name, then bom-ref, then
 * a generated fallback. */
export function componentName(component: CcbomComponent, index: number): string {
  if (typeof component.name === 'string' && component.name.length > 0) {
    return component.name;
  }
  const ref = component['bom-ref'];
  if (typeof ref === 'string' && ref.length > 0) {
    return ref;
  }
  return `component-${index}`;
}

/** Validate that every entry in `components` is a plain object with a
 * `properties` array when present. Returns null or an error message. */
export function validateComponentShapes(
  components: CcbomComponent[],
): string | null {
  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    if (typeof c !== 'object' || c === null || Array.isArray(c)) {
      return `CBOM.components[${i}] must be an object`;
    }
    const props = c.properties;
    if (props !== undefined && props !== null && !Array.isArray(props)) {
      return `CBOM.components[${i}].properties must be an array`;
    }
    if (Array.isArray(props)) {
      for (let j = 0; j < props.length; j++) {
        const p = props[j];
        if (
          typeof p !== 'object' ||
          p === null ||
          Array.isArray(p) ||
          typeof p.name !== 'string' ||
          p.name.length === 0
        ) {
          return `CBOM.components[${i}].properties[${j}] must be an object with a non-empty string "name"`;
        }
      }
    }
  }
  return null;
}