// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Extended validation rules module.
 *
 * Provides a rule engine for cross-field and conditional validation beyond
 * the simple field-presence and type checks performed by the core validator.
 *
 * Rules are expressed as data objects and evaluated against a validation
 * context, making it easy to add new rules without touching the validator
 * engine. Each rule has:
 * - a unique identifier
 * - a human-readable description
 * - a list of fields it depends on
 * - a predicate function that determines whether the rule is violated
 *
 * The engine evaluates rules against a ValidationContext that contains
 * the parsed CBOM and the registry. Rule violations are returned as
 * string messages, which the caller can optionally merge into report
 * field errors.
 */

import type { CcbomComponent, CcbomDocument } from './types.ts';
import type { AppliedQuantumField } from './registry.ts';

/** A validation rule definition. */
export interface ValidationRule {
  /** Unique rule identifier (e.g., "kem-signature-coexist"). */
  id: string;
  /** Human-readable description of the rule. */
  description: string;
  /** List of field names this rule depends on. */
  dependsOn: readonly string[];
  /** Predicate that returns true when the rule is VIOLATED. */
  isViolated: (ctx: ValidationContext) => boolean;
  /** Optional severity level (defaults to 'error'). */
  severity?: 'error' | 'warning';
}

/** Context provided to rule predicates. */
export interface ValidationContext {
  /** The parsed CBOM document. */
  doc: CcbomDocument;
  /** The registry fields. */
  registry: AppliedQuantumField[];
  /** The target CCF level. */
  level: string;
}

/** Result of evaluating a rule. */
export interface RuleViolation {
  /** Rule identifier. */
  ruleId: string;
  /** Rule description. */
  description: string;
  /** Severity level. */
  severity: 'error' | 'warning';
}

/**
 * Rule: A component declaring KEM must also declare a signature algorithm.
 *
 * AppliedQuantum profile expects components that use ML-KEM to declare the
 * signature property for the quantum-safe migration path.
 */
export const KEM_REQUIRES_SIGNATURE: ValidationRule = {
  id: 'kem-signature-coexist',
  description: 'A component declaring a KEM algorithm must also declare a signature algorithm.',
  dependsOn: ['appliedquantum:algorithm:kem', 'appliedquantum:algorithm:signature'],
  severity: 'error',
  isViolated(ctx: ValidationContext): boolean {
    for (const component of ctx.doc.components as unknown[]) {
      const props = extractAppliedQuantumProperties(component);
      const hasKem = props.some((p) => p.name === 'appliedquantum:algorithm:kem');
      const hasSignature = props.some((p) => p.name === 'appliedquantum:algorithm:signature');
      if (hasKem && !hasSignature) {
        return true;
      }
    }
    return false;
  },
};

/**
 * Rule: A component declaring a signature must also declare a KEM algorithm
 * or an explicit reason for its absence.
 */
export const SIGNATURE_REQUIRES_KEM: ValidationRule = {
  id: 'signature-requires-kem',
  description: 'A component declaring a signature must also declare a KEM algorithm.',
  dependsOn: ['appliedquantum:algorithm:signature'],
  severity: 'warning',
  isViolated(ctx: ValidationContext): boolean {
    for (const component of ctx.doc.components as unknown[]) {
      const props = extractAppliedQuantumProperties(component);
      const hasKem = props.some((p) => p.name === 'appliedquantum:algorithm:kem');
      const hasSignature = props.some((p) => p.name === 'appliedquantum:algorithm:signature');
      if (hasSignature && !hasKem) {
        return true;
      }
    }
    return false;
  },
};

/**
 * Rule: A component declaring PQC status must not mark itself as
 * "vulnerable-shor" while also claiming a PQC algorithm.
 */
export const VULNERABLE_STATUS_VS_PQC: ValidationRule = {
  id: 'pqc-status-consistent',
  description:
    'A component marked "vulnerable-shor" must not simultaneously claim a PQC (ML-KEM/ML-DSA) algorithm.',
  dependsOn: ['appliedquantum:pqc:vulnerabilityStatus'],
  severity: 'error',
  isViolated(ctx: ValidationContext): boolean {
    const pqcAlgs = new Set(['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024', 'ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87']);
    for (const component of ctx.doc.components as unknown[]) {
      const props = extractAppliedQuantumProperties(component);
      const vulnerable = props.some(
        (p) =>
          p.name === 'appliedquantum:pqc:vulnerabilityStatus' &&
          p.value === 'vulnerable-shor',
      );
      const hasPqcAlg = props.some(
        (p) => pqcAlgs.has(String(p.value)),
      );
      if (vulnerable && hasPqcAlg) {
        return true;
      }
    }
    return false;
  },
};

/**
 * Rule: If a component declares custody metadata, it must declare the
 * certificate property (or explicitly mark it as not applicable).
 */
export const CUSTODY_REQUIRES_REF: ValidationRule = {
  id: 'custody-needs-ref',
  description:
    'A component declaring any custody metadata must also declare a certificate reference.',
  dependsOn: ['appliedquantum:custody:firmwareFamily'],
  severity: 'warning',
  isViolated(ctx: ValidationContext): boolean {
    for (const component of ctx.doc.components as unknown[]) {
      const props = extractAppliedQuantumProperties(component);
      const hasCustody = props.some(
        (p) =>
          p.name === 'appliedquantum:custody:firmwareFamily' ||
          p.name === 'appliedquantum:custody:platform',
      );
      const hasCert = props.some((p) => p.name === 'appliedquantum:custody:certificate');
      if (hasCustody && !hasCert) {
        return true;
      }
    }
    return false;
  },
};

/** The default rule set applied by {@link evaluateRules}. */
export const DEFAULT_RULES: readonly ValidationRule[] = [
  KEM_REQUIRES_SIGNATURE,
  SIGNATURE_REQUIRES_KEM,
  VULNERABLE_STATUS_VS_PQC,
  CUSTODY_REQUIRES_REF,
];

/** Helper to extract appliedquantum properties from an arbitrary value. */
function extractAppliedQuantumProperties(
  component: unknown,
): { name: string; value: unknown }[] {
  const out: { name: string; value: unknown }[] = [];
  if (typeof component === 'object' && component !== null && !Array.isArray(component)) {
    const c = component as CcbomComponent;
    const props = c.properties;
    if (Array.isArray(props)) {
      for (const p of props) {
        if (
          typeof p === 'object' &&
          p !== null &&
          typeof p.name === 'string' &&
          p.name.startsWith('appliedquantum:')
        ) {
          out.push({ name: p.name, value: p.value });
        }
      }
    }
  }
  return out;
}

/** Evaluate a set of rules against a validation context.
 *
 * @param ctx The validation context.
 * @param rules The rules to evaluate (defaults to {@link DEFAULT_RULES}).
 * @returns An array of {@link RuleViolation} for each violated rule.
 */
export function evaluateRules(
  ctx: ValidationContext,
  rules: readonly ValidationRule[] = DEFAULT_RULES,
): readonly RuleViolation[] {
  const violations: RuleViolation[] = [];
  for (const rule of rules) {
    try {
      if (rule.isViolated(ctx)) {
        violations.push({
          ruleId: rule.id,
          description: rule.description,
          severity: rule.severity ?? 'error',
        });
      }
    } catch {
      // A rule that throws is treated as a violation, with a note.
      violations.push({
        ruleId: rule.id,
        description: `Rule evaluation failed: ${rule.description}`,
        severity: 'error',
      });
    }
  }
  return violations;
}

/** Filter violations to only those at or above a given severity level. */
export function filterBySeverity(
  violations: readonly RuleViolation[],
  minSeverity: 'error' | 'warning',
): readonly RuleViolation[] {
  return violations.filter((v) => {
    if (minSeverity === 'warning') return true;
    return v.severity === 'error';
  });
}

/** Convert rule violations into human-readable strings for report merging. */
export function violationMessages(violations: readonly RuleViolation[]): readonly string[] {
  return violations.map((v) => `${v.severity === 'error' ? '✗' : '⚠'} ${v.ruleId}: ${v.description}`);
}

/** Filter rules that apply at the given CCF level.
 *
 * Rules are currently defined independent of level, so this returns
 * all rules unchanged. Reserved for future level-gated rules.
 */
export function rulesForLevel(
  rules: readonly ValidationRule[],
  level: string,
): readonly ValidationRule[] {
  return rules;
}