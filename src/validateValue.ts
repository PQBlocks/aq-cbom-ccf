// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * Field-level value validation.
 *
 * This module answers one question: given a property definition from the
 * registry and a raw value taken from a CBOM, does the value satisfy the
 * definition's data type, enum, and format constraints?
 *
 * The functions here are pure and side-effect free so they can be unit tested
 * in isolation and reused by the engine and by downstream tooling.
 */

import type { AppliedQuantumField } from './registry.ts';
import type { MalformedField } from './types.ts';

/**
 * Validate a single property value against its registry definition.
 *
 * @param property  The registry definition of the property under test.
 * @param value     The raw value pulled from the CBOM.
 * @returns `null` when the value is acceptable, otherwise a
 *          {@link MalformedField} describing the violation.
 */
export function validatePropertyValue(
  property: AppliedQuantumField,
  value: unknown,
): MalformedField | null {
  switch (property.dataType) {
    case 'boolean':
      if (typeof value !== 'boolean') {
        return typeMismatch(property, 'boolean', value);
      }
      return null;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return typeMismatch(property, 'number', value);
      }
      if (property.format === 'percentage' && (value < 0 || value > 100)) {
        return {
          field: property.name,
          actual: value,
          expected: 'percentage 0..100',
          why: `Value ${value} is not a percentage between 0 and 100`,
        };
      }
      return null;
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        return typeMismatch(property, 'integer', value);
      }
      return null;
    case 'array':
      if (!Array.isArray(value)) {
        return typeMismatch(property, 'array', value);
      }
      return null;
    case 'object':
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return typeMismatch(property, 'object', value);
      }
      return null;
    case 'string':
    default:
      if (typeof value !== 'string') {
        return typeMismatch(property, 'string', value);
      }
      return validateStringConstraints(property, value);
  }
}

/**
 * Validate the enum and format constraints that apply to a string value.
 *
 * @param property The property definition.
 * @param value    The string value to check.
 * @returns `null` when acceptable, otherwise a {@link MalformedField}.
 */
export function validateStringConstraints(
  property: AppliedQuantumField,
  value: string,
): MalformedField | null {
  if (property.enum && property.enum.length > 0) {
    if (!property.enum.includes(value)) {
      return {
        field: property.name,
        actual: value,
        expected: property.enum,
        why: `Value "${value}" is not one of the permitted enum values: ${property.enum.join(', ')}`,
      };
    }
    // An enum-constrained property is fully specified by its enum; a format
    // constraint would be redundant, so we do not apply it on top.
    return null;
  }
  if (property.format === 'date') {
    if (!isIsoDate(value)) {
      return {
        field: property.name,
        actual: value,
        expected: 'YYYY-MM-DD',
        why: `Value "${value}" is not a valid ISO 8601 date (YYYY-MM-DD)`,
      };
    }
    return null;
  }
  if (property.format === 'date-time') {
    if (Number.isNaN(Date.parse(value))) {
      return {
        field: property.name,
        actual: value,
        expected: 'ISO 8601 date-time',
        why: `Value "${value}" is not a valid ISO 8601 date-time`,
      };
    }
    return null;
  }
  if (property.format === 'uri') {
    if (!isAbsoluteUri(value)) {
      return {
        field: property.name,
        actual: value,
        expected: 'absolute URI',
        why: `Value "${value}" is not an absolute URI`,
      };
    }
    return null;
  }
  if (property.format === 'percentage') {
    const violation = validatePercentage(value);
    if (!violation) {
      return {
        field: property.name,
        actual: value,
        expected: 'percentage 0..100',
        why: `Value "${value}" is not a percentage between 0 and 100`,
      };
    }
    return null;
  }
  return null;
}

/**
 * Check whether a string is a syntactically valid ISO 8601 calendar date.
 *
 * A regex catches shape errors; a round-trip through `Date.parse` rejects
 * impossible dates such as `2025-02-30` that the regex alone would accept.
 *
 * @param value The candidate date string.
 * @returns True when the value is a real calendar date in `YYYY-MM-DD` form.
 */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  // Reject values Date silently rolls over (e.g. 2025-02-30 -> 2025-03-02).
  const [year, month, day] = value.split('-').map(Number);
  const d = new Date(parsed);
  return d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month && d.getUTCDate() === day;
}

/**
 * Validate that a string is a percentage in the closed interval [0, 100].
 *
 * Accepts either a bare number (`42`, `42.5`) or a number with a trailing
 * percent sign (`42%`). The numeric portion must be finite and within range.
 *
 * @param value The candidate percentage string.
 * @returns True when the value is a valid percentage.
 */
export function validatePercentage(value: string): boolean {
  const match = value.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*%?$/);
  if (!match) return false;
  const numeric = Number.parseFloat(match[1]);
  if (!Number.isFinite(numeric)) return false;
  return numeric >= 0 && numeric <= 100;
}

/**
 * Test whether a string is an absolute URI (has a scheme).
 *
 * A deliberately conservative check: it requires a `scheme:` prefix and a
 * non-empty remainder, which is enough to catch the common mistakes
 * (typo'd scheme, missing colon, bare path).
 *
 * @param value The candidate URI.
 * @returns True when the value looks like an absolute URI.
 */
export function isAbsoluteUri(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:\S+$/.test(value);
}

function typeMismatch(property: AppliedQuantumField, expected: string, actual: unknown): MalformedField {
  return {
    field: property.name,
    actual,
    expected,
    why: `Expected ${expected} but received ${describeType(actual)}`,
  };
}

/**
 * Produce a human-readable type name for an arbitrary JSON value.
 *
 * @param value The value to describe.
 * @returns A short type label suitable for an error message.
 */
export function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}