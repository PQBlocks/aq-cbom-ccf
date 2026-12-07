// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * @pqblocks/aq-cbom-ccf — Field registry loader and CCF conformance-level mapping.
 *
 * The validator is fully data-driven. All property definitions, enums, data
 * types, layers and CCF level membership are read from a single version-pinned
 * registry file so that a new edition of the CCF Conformance Statement or the
 * Applied Quantum CBOM Profile can be absorbed by re-deriving the mapping table
 * and bumping the registry JSON — never by editing the validator code.
 *
 * The registry is intentionally vendored (not downloaded at runtime) so that
 * validation is deterministic and works in air-gapped CI.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/** Canonical CCF conformance levels, ordered from least to most complete. */
export const CCF_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'] as const;

/** A CCF conformance level, or the sentinel `all` meaning every level. */
export type CCFLevel = (typeof CCF_LEVELS)[number] | 'all';

/** Data types the profile registry may assign to a property. */
export type PropertyDataType = 'string' | 'boolean' | 'number' | 'integer' | 'object' | 'array';

/** Value formats that constrain a string property beyond its data type. */
export type PropertyValueFormat = 'date' | 'percentage' | 'date-time' | 'uri';

/** One property definition from the version-pinned registry. */
export interface AppliedQuantumField {
  /** Fully-qualified property name, e.g. `appliedquantum:pqc:vulnerabilityStatus`. */
  name: string;
  /** Primitive data type of the property value. */
  dataType: PropertyDataType;
  /** Optional closed set of permitted string values. */
  enum?: string[];
  /** Optional format constraint applied when `dataType` is `string`. */
  format?: PropertyValueFormat;
  /** True when the property may legitimately appear more than once on a component. */
  multiValued: boolean;
  /** Profile layers the property belongs to (informational, never used for keying). */
  layers: string[];
  /** CCF conformance levels at which this property is required. */
  ccfLevels: CCFLevel[];
}

/** The full contents of a parsed registry file. */
export interface FieldRegistry {
  /** Registry document version, e.g. `1.0-rc-2026-09-09`. */
  version: string;
  /** Human description of the source documents. */
  description: string;
  /** The property definitions, in registry order. */
  properties: AppliedQuantumField[];
}

/** Error raised when the registry cannot be located, read, or parsed. */
export class RegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistryError';
  }
}

const DEFAULT_REGISTRY_FILENAME = 'v1.0-rc-2026-09-09.json';

const _dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Resolve the registry path.
 *
 * Lookup order:
 *   1. explicit path passed by the caller (tests and embedding tools),
 *   2. `AQ_CBOM_REGISTRY` environment variable (CI escape hatch),
 *   3. the file vendored next to the package (`registry/` for the source tree,
 *      or the compiled location for the published `dist/` build).
 */
export function resolveRegistryPath(explicitPath?: string): string {
  if (explicitPath) return explicitPath;
  if (process.env.AQ_CBOM_REGISTRY) return process.env.AQ_CBOM_REGISTRY;
  // When compiled, this module lives in dist/; the registry ships in registry/.
  for (const candidate of [
    join(_dirname, '..', 'registry', DEFAULT_REGISTRY_FILENAME),
    join(_dirname, 'registry', DEFAULT_REGISTRY_FILENAME),
    join(_dirname, '..', '..', 'registry', DEFAULT_REGISTRY_FILENAME),
  ]) {
    try {
      readFileSync(candidate, 'utf-8');
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  return join(_dirname, '..', 'registry', DEFAULT_REGISTRY_FILENAME);
}

/**
 * Parse and validate the shape of a raw registry document.
 *
 * This runs a full structural check so that a truncated or edited registry
 * produces a clear, actionable error rather than a mysterious failure later
 * during validation.
 */
export function parseRegistry(raw: string): FieldRegistry {
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch (err) {
    throw new RegistryError(`field registry is not valid JSON: ${(err as Error).message}`);
  }
  if (!isPlainObject(doc)) {
    throw new RegistryError('field registry root must be a JSON object');
  }
  if (typeof doc.version !== 'string' || doc.version.length === 0) {
    throw new RegistryError('field registry is missing a string "version"');
  }
  if (!Array.isArray(doc.properties)) {
    throw new RegistryError('field registry is missing a "properties" array');
  }
  const properties: AppliedQuantumField[] = doc.properties.map((entry, index) =>
    parseProperty(entry, index),
  );
  if (properties.length === 0) {
    throw new RegistryError('field registry declares zero properties');
  }
  const seen = new Set<string>();
  for (const property of properties) {
    if (seen.has(property.name)) {
      throw new RegistryError(`field registry contains duplicate property name "${property.name}"`);
    }
    seen.add(property.name);
  }
  return {
    version: doc.version,
    description: typeof doc.description === 'string' ? doc.description : '',
    properties,
  };
}

function parseProperty(entry: unknown, index: number): AppliedQuantumField {
  if (!isPlainObject(entry)) {
    throw new RegistryError(`field registry property #${index} is not an object`);
  }
  if (typeof entry.name !== 'string' || !entry.name.startsWith('appliedquantum:')) {
    throw new RegistryError(
      `field registry property #${index} has a missing or non-appliedquantum "name"`,
    );
  }
  if (!isPropertyDataType(entry.dataType)) {
    throw new RegistryError(
      `field registry property "${entry.name}" has an unknown dataType ${JSON.stringify(entry.dataType)}`,
    );
  }
  if (entry.enum !== undefined && !isStringArray(entry.enum)) {
    throw new RegistryError(`field registry property "${entry.name}" has a non-array "enum"`);
  }
  if (entry.format !== undefined && !isPropertyValueFormat(entry.format)) {
    throw new RegistryError(
      `field registry property "${entry.name}" has an unknown format ${JSON.stringify(entry.format)}`,
    );
  }
  if (!isStringArray(entry.layers) || entry.layers.length === 0) {
    throw new RegistryError(
      `field registry property "${entry.name}" must declare a non-empty "layers" array`,
    );
  }
  if (!isLevelArray(entry.ccfLevels)) {
    throw new RegistryError(
      `field registry property "${entry.name}" must declare "ccfLevels" drawn from L1..L6`,
    );
  }
  return {
    name: entry.name,
    dataType: entry.dataType,
    enum: entry.enum,
    format: entry.format,
    multiValued: entry.multiValued === true,
    layers: entry.layers,
    ccfLevels: entry.ccfLevels,
  };
}

/** Load and parse the registry, caching the result for the process lifetime. */
let _registryCache: FieldRegistry | null = null;

/** Loaded-at-package-init constant exported for embedders. */
export const fieldRegistry = loadRegistry();

/**
 * Load the version-pinned field registry.
 *
 * @param registryPath Optional explicit path. Defaults to the vendored file.
 * @returns The parsed {@link FieldRegistry}.
 * @throws {RegistryError} when the file is unreadable or malformed.
 */
export function loadRegistry(registryPath?: string): FieldRegistry {
  if (_registryCache && !registryPath) return _registryCache;
  const resolved = resolveRegistryPath(registryPath);
  let raw: string;
  try {
    raw = readFileSync(resolved, 'utf-8');
  } catch (err) {
    throw new RegistryError(`field registry file unreadable at ${resolved}: ${(err as Error).message}`);
  }
  const registry = parseRegistry(raw);
  if (!registryPath) _registryCache = registry;
  return registry;
}

/**
 * Clear the cached registry. Intended for tests that swap the registry path.
 */
export function clearRegistryCache(): void {
  _registryCache = null;
}

/**
 * A flat lookup of required fields by level.
 *
 * `levelMapping.L1` lists the properties required for L1 conformance,
 * `levelMapping.L6` lists the full set, and `levelMapping.all` is the union
 * across every level (equivalent to `levelMapping.L6` in this profile).
 *
 * The mapping is cumulative: a level-L4 target requires every property that
 * L1..L4 demand, because a higher conformance level subsumes the lower ones.
 */
export type LevelMapping = Record<'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'all', string[]>;

/**
 * Build the cumulative level→required-fields mapping from the registry.
 *
 * For a target level Ln, the required set is every property whose `ccfLevels`
 * contains any of L1..Ln. This reflects the profile rule that higher CCF
 * levels extend, rather than replace, the requirements of the levels below.
 *
 * @param registry The registry whose `ccfLevels` drive the mapping.
 * @returns A {@link LevelMapping} keyed by level, with `all` equal to the L6 set.
 */
export function buildLevelMapping(registry: FieldRegistry): LevelMapping {
  const cumulative: Record<string, string[]> = {};
  const ordered = [...CCF_LEVELS];
  for (let i = 0; i < ordered.length; i++) {
    const level = ordered[i];
    const prefix = ordered.slice(0, i + 1);
    const required: string[] = [];
    for (const property of registry.properties) {
      // Property is required for level Ln if any level in L1..Ln appears in its ccfLevels
      if (property.ccfLevels.some((lvl) => (prefix as readonly CCFLevel[]).includes(lvl))) {
        required.push(property.name);
      }
    }
    cumulative[level] = required;
  }
  return {
    L1: cumulative.L1,
    L2: cumulative.L2,
    L3: cumulative.L3,
    L4: cumulative.L4,
    L5: cumulative.L5,
    L6: cumulative.L6,
    all: Array.from(new Set(ordered.flatMap((lvl) => cumulative[lvl]))),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isPropertyDataType(value: unknown): value is PropertyDataType {
  return (
    value === 'string' ||
    value === 'boolean' ||
    value === 'number' ||
    value === 'integer' ||
    value === 'object' ||
    value === 'array'
  );
}

function isPropertyValueFormat(value: unknown): value is PropertyValueFormat {
  return value === 'date' || value === 'percentage' || value === 'date-time' || value === 'uri';
}

function isLevelArray(value: unknown): value is CCFLevel[] {
  return (
    isStringArray(value) &&
    value.length > 0 &&
    value.every((item) => (CCF_LEVELS as readonly string[]).includes(item))
  );
}