// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * CCF Conformance Levels module.
 *
 * This module encapsulates the definition of each CCF conformance level (L1-L6),
 * including the required set of appliedquantum namespaces, the minimum number
 * of components expected, and the required presence of specific properties.
 *
 * The logic here is intentionally data-driven: a level is defined by its
 * `LevelSpec`, and validation simply checks that the document meets that spec.
 * This makes testing straightforward and allows future conformance levels
 * to be added by changing data, not control flow.
 */

import type { AppliedQuantumField } from './registry.ts';

/** A CCF conformance level designation. */
export type CCFLevel = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6';

/** All valid CCF levels in order. */
export const ALL_CCF_LEVELS: readonly CCFLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'];

/** The default level used when the user omits `--level`. */
export const DEFAULT_CCF_LEVEL: CCFLevel = 'L3';

/** Namespace names that appear in the appliedquantum URI prefix. */
export type CCFNamespace =
  | 'algorithm'
  | 'conc'
  | 'custody'
  | 'entropy'
  | 'fs'
  | 'lineage'
  | 'path'
  | 'pki'
  | 'pqc';

/** Required namespace coverage at each level. Each level requires
 * the namespaces listed in its `requiredNamespaces` array. */
export const LEVEL_REQUIREMENTS: Record<CCFLevel, LevelSpec> = {
  L1: {
    level: 'L1',
    requiredNamespaces: ['algorithm', 'pqc'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: false,
    allowsPartial: false,
  },
  L2: {
    level: 'L2',
    requiredNamespaces: ['algorithm', 'pqc', 'custody'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: true,
    allowsPartial: false,
  },
  L3: {
    level: 'L3',
    requiredNamespaces: ['algorithm', 'conc', 'pqc', 'path'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: true,
    allowsPartial: false,
  },
  L4: {
    level: 'L4',
    requiredNamespaces: ['algorithm', 'conc', 'custody', 'entropy', 'pqc', 'path'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: true,
    allowsPartial: false,
  },
  L5: {
    level: 'L5',
    requiredNamespaces: ['algorithm', 'conc', 'custody', 'entropy', 'fs', 'lineage', 'pqc', 'path'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: true,
    allowsPartial: false,
  },
  L6: {
    level: 'L6',
    requiredNamespaces: ['algorithm', 'conc', 'custody', 'entropy', 'fs', 'lineage', 'pki', 'pqc', 'path'],
    minComponentCount: 1,
    requiresSignature: true,
    requiresEncryption: true,
    requiresCustody: true,
    allowsPartial: false,
  },
};

/** A specification of what is required at a given CCF level. */
export interface LevelSpec {
  /** The level designation string. */
  level: CCFLevel;
  /** Namespaces whose properties must be present. */
  requiredNamespaces: readonly CCFNamespace[];
  /** Minimum number of components required. */
  minComponentCount: number;
  /** True when a cryptography signature property must be present. */
  requiresSignature: boolean;
  /** True when encryption must be declared. */
  requiresEncryption: boolean;
  /** True when custody information must be declared. */
  requiresCustody: boolean;
  /** When false, a missing property is an error; when true, it generates a warning. */
  allowsPartial: boolean;
}

/** Check whether a given CCF level specifier is valid.
 *
 * @param level The level string to check.
 * @returns True if the level is one of L1-L6 or 'all'.
 */
export function isValidLevel(level: string): boolean {
  return level === 'all' || ALL_CCF_LEVELS.includes(level as CCFLevel);
}

/** Parse a level string into a CCFLevel or array of levels.
 *
 * @param level The level string from user input.
 * @returns A CCFLevel, or 'all' means return an array of all levels.
 */
export function parseLevel(
  level: string,
): CCFLevel | readonly CCFLevel[] {
  if (level === 'all') {
    return ALL_CCF_LEVELS;
  }
  if (ALL_CCF_LEVELS.includes(level as CCFLevel)) {
    return level as CCFLevel;
  }
  throw new Error(`Invalid CCF level: ${level}`);
}

/** Return the LevelSpec for the given level string. */
export function getLevelSpec(
  level: CCFLevel | 'all',
): LevelSpec | LevelSpec[] {
  if (level === 'all') {
    return Object.values(LEVEL_REQUIREMENTS);
  }
  return LEVEL_REQUIREMENTS[level];
}

/** Check if the namespace set provided covers all required namespaces for a level.
 *
 * @param presentNamespaces Set of namespace strings present in the CBOM.
 * @param level The target CCF level.
 * @returns True when all required namespaces are present.
 */
export function checkNamespaceCoverage(
  presentNamespaces: Set<CCFNamespace>,
  level: CCFLevel,
): boolean {
  const spec = LEVEL_REQUIREMENTS[level];
  for (const required of spec.requiredNamespaces) {
    if (!presentNamespaces.has(required)) {
      return false;
    }
  }
  return true;
}

/** Find which required namespaces are missing from the provided set.
 *
 * @param presentNamespaces Set of namespace strings present in the CBOM.
 * @param level The target CCF level.
 * @returns Array of missing namespace names.
 */
export function findMissingNamespaces(
  presentNamespaces: Set<CCFNamespace>,
  level: CCFLevel,
): readonly CCFNamespace[] {
  const spec = LEVEL_REQUIREMENTS[level];
  const missing: CCFNamespace[] = [];
  for (const required of spec.requiredNamespaces) {
    if (!presentNamespaces.has(required)) {
      missing.push(required);
    }
  }
  return missing;
}

/** Extract the namespace portion of an appliedquantum property name.
 *
 * e.g., 'appliedquantum:algorithm:kem' -> 'algorithm'
 *
 * @param name The full property name.
 * @returns The namespace, or null if the name doesn't start with the prefix.
 */
export function extractNamespace(name: string): CCFNamespace | null {
  const prefix = 'appliedquantum:';
  if (!name.startsWith(prefix)) {
    return null;
  }
  const rest = name.slice(prefix.length);
  const colonPos = rest.indexOf(':');
  if (colonPos === -1) {
    return null;
  }
  const ns = rest.slice(0, colonPos) as CCFNamespace;
  // Validate it's a known namespace
  if (ALL_CCF_LEVELS.includes(ns as CCFLevel)) {
    // Not a namespace per se, but a known value - skip
  }
  // Check against known namespaces list
  const knownNs = [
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
  if (knownNs.includes(ns as CCFNamespace)) {
    return ns as CCFNamespace;
  }
  return null;
}

/** Determine which CCF level(s) the given namespace coverage supports.
 *
 * @param presentNamespaces Set of namespace strings present in the CBOM.
 * @returns Array of levels that are satisfied by this coverage.
 */
export function levelsSupportedByNamespaces(
  presentNamespaces: Set<CCFNamespace>,
): CCFLevel[] {
  const supported: CCFLevel[] = [];
  for (const level of ALL_CCF_LEVELS) {
    if (checkNamespaceCoverage(presentNamespaces, level)) {
      supported.push(level);
    }
  }
  return supported;
}

/** Check if the CBOM has any appliedquantum properties at all.
 *
 * @param fields Array of appliedquantum property definitions from the registry.
 * @returns True when there are appliedquantum properties.
 */
export function hasAnyAppliedQuantumProperties(
  fields: AppliedQuantumField[],
): boolean {
  return fields.length > 0;
}

/** Extract just the namespace counts from a field collection.
 *
 * @param fields Array of appliedquantum property definitions.
 * @returns Map from namespace to count of fields in that namespace.
 */
export function countFieldsByNamespace(
  fields: AppliedQuantumField[],
): Map<CCFNamespace, number> {
  const counts = new Map<CCFNamespace, number>();
  for (const ns of ['algorithm', 'conc', 'custody', 'entropy', 'fs', 'lineage', 'path', 'pki', 'pqc']) {
    counts.set(ns as CCFNamespace, 0);
  }
  for (const field of fields) {
    const ns = extractNamespace(field.name);
    if (ns) {
      counts.set(ns, (counts.get(ns) ?? 0) + 1);
    }
  }
  return counts;
}

/** Determine whether a given namespace is at the required level of
 * granularity for L3 or higher (i.e., has a meaningful property count). */
export function namespaceHasSufficientDetail(
  ns: CCFNamespace,
  fieldCount: number,
  level: CCFLevel,
): boolean {
  // Higher levels require more detailed coverage per namespace
  const thresholds: Record<CCFLevel, number> = {
    L1: 1,
    L2: 1,
    L3: 2,
    L4: 3,
    L5: 4,
    L6: 5,
  };
  return fieldCount >= thresholds[level];
}