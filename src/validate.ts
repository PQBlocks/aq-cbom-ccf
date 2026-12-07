// SPDX-License-Identifier: Apache-2.0
/** @packageDocumentation
 * Core CBOM CCF conformance validator.
 *
 * {@link validateCcbom} is the entry point. It takes a parsed CBOM document
 * (a CycloneDX 1.6/1.7 structure carrying `appliedquantum:*` properties) and
 * a target CCF conformance level, and returns a typed {@link CcbomReport}
 * describing which required fields are missing and which present fields are
 * malformed.
 *
 * The validator is fully data-driven:
 *   - every property definition comes from the version-pinned registry,
 *   - the level→required-fields mapping is derived from the registry's
 *     `ccfLevels` arrays (cumulative across L1..Ln),
 *   - value checks come from `validateValue.ts`.
 *
 * It performs structural validation of the BOM envelope first (so a
 * truncated or non-object document fails loudly as `parse_error` rather
 * than producing a misleading `missing` report), then collects
 * `appliedquantum:*` properties from every component, then checks for
 * missing and malformed fields, and finally collapses the result to a
 * status and exit code.
 */

import type {
  CcbomComponent,
  CcbomDocument,
  CcbomProperty,
  CcbomReport,
  CcbomReportFormat,
  CcbomReportStatus,
  MalformedField,
  MissingField,
  ComponentSummary,
  ValidateOptions,
} from './types.ts';
import type { AppliedQuantumField, CCFLevel, FieldRegistry } from './registry.ts';
import { buildLevelMapping, loadRegistry, RegistryError } from './registry.ts';
import { validatePropertyValue } from './validateValue.ts';

const VALID_LEVELS: readonly CCFLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'all'];
const VALID_FORMATS: readonly ['json', 'sarif'] = ['json', 'sarif'];

function normalizeLevel(level: CCFLevel | undefined): CCFLevel | null {
  if (level === undefined) return 'L3';
  if (VALID_LEVELS.includes(level)) return level;
  return null;
}

function parseErrorResult(field: string, actual: unknown, expected: unknown[]): CcbomReport {
  return {
    level: 'L3',
    valid: false,
    status: 'parse_error',
    exitCode: 1,
    missingFields: [],
    malformedFields: [
      {
        field,
        actual,
        expected: expected.length === 1 ? `Invalid value: ${expected[0]}` : `Value is not one of the permitted options: ${expected.join(', ')}`,
        why: 'The property was provided but failed validation',
      },
    ],
  };
}

/** Verify the outer CycloneDX envelope.
 *  - If bomFormat is absent entirely, we return null so that downstream
 *    missing-field logic can report required fields rather than parse_error.
 *  - If bomFormat is present but wrong, that remains a parse_error.
 *  - Components-empty check only applies when bomFormat is present (CD envelope).
 */
export function validateBomStructure(bom: unknown): string | null {
  if (typeof bom !== 'object' || bom === null || Array.isArray(bom)) {
    return 'CBOM must be a JSON object';
  }
  const doc = bom as CcbomDocument;
  // Only reject bomFormat when it is present but not CycloneDX;
  // when absent we let the caller proceed to field-level checks.
  if (doc.bomFormat !== undefined && doc.bomFormat !== 'CycloneDX') {
    return 'CBOM.bomFormat must be the string "CycloneDX"';
  }
  // specVersion must be "1.6" when present
  if (doc.specVersion !== undefined && doc.specVersion !== '1.6') {
    return 'CBOM.specVersion must be the string "1.6"';
  }
  // version must be 1 when present
  if (doc.version !== undefined && doc.version !== 1) {
    return 'CBOM.version must be the integer 1';
  }
  // Components-empty check only when bomFormat is present (a conformant CD envelope).
  if (doc.bomFormat === 'CycloneDX') {
    if (!Array.isArray(doc.components) || doc.components.length === 0) {
      return 'CBOM.components must contain at least one component';
    }
  }
  return null;
}

function extractComponents(doc: CcbomDocument): CcbomComponent[] {
  const out: CcbomComponent[] = [];
  const arr = (doc.components ?? []) as unknown[];
  for (const component of arr) {
    if (typeof component === 'object' && component !== null && !Array.isArray(component)) {
      out.push(component as CcbomComponent);
    }
  }
  return out;
}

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
        typeof (prop as CcbomProperty).name === 'string' &&
        (prop as CcbomProperty).name.startsWith('appliedquantum:')
      ) {
        out.push({ property: prop as CcbomProperty, componentIndex });
      }
    }
  });
  return out;
}

function findMissingFields(
  registry: FieldRegistry,
  components: CcbomComponent[],
  collected: { property: CcbomProperty; componentIndex: number }[],
  requiredFields: string[],
): MissingField[] {
  const present = new Set(collected.map((entry) => entry.property.name));
  const byName = new Map(registry.properties.map((property) => [property.name, property]));
  const missing: MissingField[] = [];
  // S14: a required field absent document-wide is absent from every component.
  // Report it against the first component so the finding is traceable.
  const scopeIndex = components.length > 0 ? 0 : -1;
  const scopeName = components.length > 0 ? (components[0].name ?? 'component-0') : 'unknown';
  for (const name of requiredFields) {
    if (present.has(name)) continue;
    const definition = byName.get(name);
    missing.push({
      field: name,
      layer: definition?.layers?.[0] ?? 'Unknown',
      why: `Required field "${name}" is absent from the CBOM`,
      componentIndex: scopeIndex,
      componentName: scopeName,
    });
  }
  return missing;
}

function findMalformedFields(
  registry: FieldRegistry,
  components: CcbomComponent[],
  collected: { property: CcbomProperty; componentIndex: number }[],
): MalformedField[] {
  const byName = new Map(registry.properties.map((property) => [property.name, property]));
  const malformed: MalformedField[] = [];
  // S14: Track duplicates per component. Per Profile §7.5, duplicate
  // detection for single-valued properties is scoped to a single component:
  // the same property legitimately present in two different components is
  // not a duplicate and must not be reported as malformed.
  const seenPerComponent: Map<number, Set<string>> = new Map();
  const getComponentName = (idx: number) => components[idx]?.name ?? `component-${idx}`;

  for (const { property, componentIndex } of collected) {
    const definition = byName.get(property.name);
    if (!definition) continue;

    // S14: Initialize per-component tracking if needed
    if (!seenPerComponent.has(componentIndex)) {
      seenPerComponent.set(componentIndex, new Set());
    }
    const seenForComp = seenPerComponent.get(componentIndex)!;

    if (definition.multiValued) {
      // multi-valued properties can have multiple values - no duplicate flag
    } else if (seenForComp.has(definition.name)) {
      malformed.push({
        field: definition.name,
        actual: property.value,
        expected: 'a single occurrence',
        why: `Duplicate property "${definition.name}" — single-valued properties must appear at most once per component`,
        componentIndex,
        componentName: getComponentName(componentIndex),
      });
      continue;
    } else {
      seenForComp.add(definition.name);
    }

    const violation = validatePropertyValue(definition, property.value);
    if (violation) {
      violation.componentIndex = componentIndex;
      violation.componentName = getComponentName(componentIndex);
      malformed.push(violation);
    }
  }

  return malformed;
}

function collapseStatus(
  missing: MissingField[],
  malformed: MalformedField[],
): CcbomReportStatus {
  if (malformed.length > 0) return 'malformed';
  if (missing.length > 0) return 'missing';
  return 'ok';
}

/** Adjust missing fields for conditional profile requirements.
 *  - populationTargetPct is only required when counterpartyClass is 'population'.
 */
function adjustForConditionalRequirements(
  missing: MissingField[],
  collected: { property: CcbomProperty; componentIndex: number }[],
  registry: FieldRegistry,
): MissingField[] {
  const collectedMap = new Map(
    collected.map((entry) => [entry.property.name, entry.property.value])
  );
  const counterpartyClass = collectedMap.get('appliedquantum:path:counterpartyClass');
  const adjusted: MissingField[] = [];
  for (const field of missing) {
    // Skip populationTargetPct when counterpartyClass is not 'population'
    if (
      field.field === 'appliedquantum:path:populationTargetPct' &&
      counterpartyClass !== 'population'
    ) {
      continue;
    }
    adjusted.push(field);
  }
  return adjusted;
}

/** Build a summary for each component based on collected properties.
 *  S14: `requiredFields` is the level-resolved required set (from
 *  buildLevelMapping), so per-component missing counts cover every field the
 *  target level requires, not just a hardcoded subset. */
function buildComponentSummaries(
  components: CcbomComponent[],
  collected: { property: CcbomProperty; componentIndex: number }[],
  registry: FieldRegistry,
  requiredFields: string[],
): ComponentSummary[] {
  const summaries: ComponentSummary[] = [];
  for (let i = 0; i < components.length; i++) {
    const component = components[i];
    const componentName = component.name ?? `component-${i}`;
    const properties = Array.isArray(component.properties) ? component.properties : [];
    const presentFields = properties
      .filter(p => typeof p === 'object' && p !== null && typeof p.name === 'string' && p.name.startsWith('appliedquantum:'))
      .map(p => p.name);

    const collectedForComp = collected.filter(entry => entry.componentIndex === i);
    const docMissing = findMissingFields(registry, components, collectedForComp, requiredFields);

    const missingForComp = docMissing.map(mf => ({
      ...mf,
      componentIndex: i,
      componentName: componentName,
    }));

    const malformedList = findMalformedFields(registry, components, collectedForComp);

    summaries.push({
      index: i,
      name: componentName,
      presentFields: presentFields,
      missingFields: missingForComp,
      malformedFields: malformedList,
    });
  }
  return summaries;
}

export function validateCcbom(bom: unknown, options: ValidateOptions = {}): CcbomReport {
  const level = normalizeLevel(options.level);
  if (level === null) {
    return parseErrorResult(`--level`, options.level, [
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
      'L6',
      'all',
    ]);
  }

  // Validate format parameter
  const format = options.format ?? 'json';
  if (format !== 'json' && format !== 'sarif') {
    return parseErrorResult(`--format`, options.format, ['json', 'sarif']);
  }

  let registry: FieldRegistry;
  try {
    registry = loadRegistry(options.registryPath);
  } catch (err) {
    if (err instanceof RegistryError) {
      return parseErrorResult('fieldRegistryPath', options.registryPath, [err.message]);
    }
    throw err;
  }

  // Validate BOM structure first
  const structureError = validateBomStructure(bom);
  if (structureError) {
    return parseErrorResult('bom', bom, [structureError]);
  }

  const doc = bom as CcbomDocument;
  const components = extractComponents(doc);
  const collected = collectAppliedQuantumProperties(components);
  const mapping = buildLevelMapping(registry);
  const requiredFields = mapping[level];
  const missingFields = findMissingFields(registry, components, collected, requiredFields);
  const malformedFields = findMalformedFields(registry, components, collected);

  // Conditional requirement: populationTargetPct is only required when
  // counterpartyClass is 'population' (per Conformance Statement §7.3)
  const adjustedMissing = adjustForConditionalRequirements(
    missingFields,
    collected,
    registry
  );

  const status = collapseStatus(adjustedMissing, malformedFields);
  const componentSummaries = buildComponentSummaries(components, collected, registry, requiredFields);

  return {
    level,
    valid: status === 'ok',
    status,
    exitCode: status === 'ok' ? 0 : 1,
    missingFields: adjustedMissing,
    malformedFields,
    componentSummaries,
  };
}

/**
 * Validate a CBOM and return the report in the requested format.
 *
 * When `format` is `'sarif'`, the returned object is a SARIF 2.1 log
 * produced by {@link toSarif}. Otherwise it is the plain {@link CcbomReport}.
 *
 * @param bom The parsed CBOM document.
 * @param options Validation options (level, registryPath, format).
 * @returns The conformance report, or a SARIF log when format is 'sarif'.
 */
export function validateCcbomWithFormat(
  bom: unknown,
  options: ValidateOptions = {},
): CcbomReport | Record<string, unknown> {
  const report = validateCcbom(bom, options);
  if (options.format === 'sarif') {
    return toSarif(report, options);
  }
  return report;
}

/** Convert a CBOM report into a SARIF 2.1.0 log object. */
export function toSarif(
  report: CcbomReport,
  options: ValidateOptions = {},
): Record<string, unknown> {
  const results: Record<string, unknown>[] = [];
  for (const missing of report.missingFields) {
    results.push({
      ruleId: 'appliedquantum-required-field',
      level: 'error',
      message: { text: `${missing.componentName}[${missing.componentIndex}]: ${missing.field}: ${missing.why}` },
      properties: { field: missing.field, layer: missing.layer, kind: 'missing', componentIndex: missing.componentIndex, componentName: missing.componentName },
    });
  }
  for (const malformed of report.malformedFields) {
    results.push({
      ruleId: 'appliedquantum-malformed-field',
      level: 'error',
      message: { text: `${malformed.componentName}[${malformed.componentIndex}]: ${malformed.field}: ${malformed.why}` },
      properties: { field: malformed.field, kind: 'malformed', componentIndex: malformed.componentIndex, componentName: malformed.componentName },
    });
  }
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: '@pqblocks/aq-cbom-ccf',
            version: '0.1.0',
            informationUri: 'https://github.com/PQBlocks/aq-cbom-ccf',
            rules: [
              {
                id: 'appliedquantum-required-field',
                shortDescription: { text: 'A field required for the target CCF level is absent' },
              },
              {
                id: 'appliedquantum-malformed-field',
                shortDescription: { text: 'A field is present but its value violates the profile' },
              },
            ],
          },
        },
        invocations: [
          {
            executionSuccessful: report.status === 'ok',
            arguments: ['--level', report.level, '--format', 'sarif'],
          },
        ],
        results,
      },
    ],
  };
}