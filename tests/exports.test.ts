import { test, describe } from 'node:test';
import assert from 'node:assert';
import { validateCcbom, toSarif, validateCcbomWithFormat } from '../src/validate.ts';
import { loadRegistry } from '../src/registry.ts';
import { buildLevelMapping, CCF_LEVELS } from '../src/registry.ts';
import { describeType, isAbsoluteUri, isIsoDate, validatePercentage, validatePropertyValue, validateStringConstraints } from '../src/validateValue.ts';
import { main as runCli, parseArgs } from '../src/cli.ts';
import type {
  CcbomReport,
  CcbomComponent,
  CcbomDocument,
  CcbomProperty,
  MissingField,
  MalformedField,
  AppliedQuantumField,
  CCFLevel,
  LevelMapping,
  PropertyDataType,
  PropertyValueFormat,
  CcbomReportStatus,
  ValidateOptions,
} from '../src/types.ts';

describe('exports — TypeScript compilation and importability', () => {
  test('validateCcbom is importable and returns report', () => {
    const bom = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      version: 1,
      metadata: { component: { name: 'test', version: '1.0.0' } },
      components: [
        {
          type: 'library',
          name: 'test-lib',
          version: '1.0.0',
          properties: [
            { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'not-known-quantum-vulnerable' },
          ],
        },
      ],
    } as CcbomDocument;
    const report = validateCcbom(bom, { level: 'L3' });
    assert.strictEqual(typeof report.valid, 'boolean');
    assert.ok(report.status);
    assert.ok(report.exitCode === 0 || report.exitCode === 1);
  });

  test('toSarif is importable and returns SARIF object', () => {
    const bom = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      version: 1,
      metadata: { component: { name: 'test', version: '1.0.0' } },
      components: [
        {
          type: 'library',
          name: 'test-lib',
          version: '1.0.0',
          properties: [
            { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'not-known-quantum-vulnerable' },
          ],
        },
      ],
    } as CcbomDocument;
    const result = toSarif(validateCcbom(bom, { level: 'L3' }), { level: 'L3', format: 'sarif' } as ValidateOptions);
    assert.ok(result !== undefined);
    assert.ok(Object.prototype.hasOwnProperty.call(result, 'runs'));
  });

  test('validateCcbomWithFormat is importable', () => {
    const bom = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      version: 1,
      metadata: { component: { name: 'test', version: '1.0.0' } },
      components: [
        {
          type: 'library',
          name: 'test-lib',
          version: '1.0.0',
          properties: [
            { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'not-known-quantum-vulnerable' },
          ],
        },
      ],
    } as CcbomDocument;
    const result = validateCcbomWithFormat(bom, { level: 'L3' });
    assert.ok(result !== undefined);
  });

  test('loadRegistry loads and returns registry', () => {
    const registry = loadRegistry();
    assert.ok(Array.isArray(registry.properties));
    assert.ok(registry.properties.length > 0);
    for (const prop of registry.properties) {
      assert.ok(prop.name.startsWith('appliedquantum:'));
      assert.ok(prop.dataType);
      assert.ok(Array.isArray(prop.ccfLevels));
      assert.ok(Array.isArray(prop.layers));
    }
  });

  test('buildLevelMapping builds mapping with all levels', () => {
    const registry = loadRegistry();
    const mapping = buildLevelMapping(registry);
    assert.ok(mapping.L1 && Array.isArray(mapping.L1));
    assert.ok(mapping.L2 && Array.isArray(mapping.L2));
    assert.ok(mapping.L3 && Array.isArray(mapping.L3));
    assert.ok(mapping.L4 && Array.isArray(mapping.L4));
    assert.ok(mapping.L5 && Array.isArray(mapping.L5));
    assert.ok(mapping.L6 && Array.isArray(mapping.L6));
    assert.ok(mapping.all && Array.isArray(mapping.all));
    assert.strictEqual(mapping.all.length, registry.properties.length);
  });

  test('level=all catches missing non-L6 fields and malformed values', () => {
    const registry = loadRegistry();
    const mapping = buildLevelMapping(registry);
    const partial = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      components: [
        {
          type: 'library',
          name: 'c',
          properties: [
            { name: mapping.L6[0], value: true },
            { name: 'appliedquantum:pki:trustAnchorOperator', value: 'bogus-operator' },
          ],
        },
      ],
    };
    const r = validateCcbom(partial, { level: 'all' });
    assert.strictEqual(r.valid, false);
    assert.ok(r.missingFields.length > 0);
    assert.ok(r.malformedFields.some((m) => m.field === 'appliedquantum:pki:trustAnchorOperator'));
  });

  test('CCF_LEVELS constant is correct', () => {
    assert.strictEqual(CCF_LEVELS.length, 6);
    assert.ok(CCF_LEVELS.includes('L1'));
    assert.ok(CCF_LEVELS.includes('L6'));
  });

  test('FieldRegistry type has required fields', () => {
    const registry = loadRegistry();
    const prop = registry.properties[0] as AppliedQuantumField;
    assert.ok(prop.name.startsWith('appliedquantum:'));
    assert.ok(['string', 'boolean', 'number'].includes(prop.dataType as PropertyDataType));
    assert.ok(Array.isArray(prop.layers));
    assert.ok(Array.isArray(prop.ccfLevels));
  });

  test('ParsedArgs type values work', () => {
    const parsed = parseArgs(['validate', '--bom', '/tmp/bom.json']);
    assert.strictEqual(parsed.command, 'validate');
    assert.strictEqual(parsed.level, 'L3');
  });

  test('CcbomReportStatus type has valid values', () => {
    const statuses: CcbomReportStatus[] = ['ok', 'missing', 'malformed', 'parse_error'];
    for (const s of statuses) {
      const _test: CcbomReportStatus = s;
    }
  });

  test('CcbomReport type has all required fields', () => {
    const report: CcbomReport = {
      level: 'L3',
      valid: true,
      status: 'ok',
      exitCode: 0,
      missingFields: [],
      malformedFields: [],
    };
    assert.ok(report.level);
    assert.strictEqual(typeof report.valid, 'boolean');
    assert.ok(report.status);
    assert.ok(typeof report.exitCode === 'number');
    assert.ok(Array.isArray(report.missingFields));
    assert.ok(Array.isArray(report.malformedFields));
  });

  test('AppliedQuantumField type has required fields', () => {
    const field: AppliedQuantumField = {
      name: 'appliedquantum:test:name',
      dataType: 'string',
      ccfLevels: ['L3'],
      layers: ['Test'],
      enum: undefined,
      format: undefined,
      multiValued: false,
    };
    assert.ok(field.name);
    assert.ok(field.dataType);
    assert.ok(Array.isArray(field.ccfLevels));
    assert.ok(Array.isArray(field.layers));
  });

  test('PropertyDataType is a valid union', () => {
    const types: PropertyDataType[] = ['string', 'boolean', 'number', 'integer', 'object', 'array'];
    for (const t of types) {
      const _check: PropertyDataType = t;
    }
  });

  test('PropertyValueFormat is a valid union', () => {
    const formats: PropertyValueFormat[] = ['date', 'percentage', 'date-time', 'uri'];
    for (const f of formats) {
      const _check: PropertyValueFormat = f;
    }
  });

  test('LevelMapping type has all level keys', () => {
    const mapping: LevelMapping = {
      L1: [],
      L2: [],
      L3: [],
      L4: [],
      L5: [],
      L6: [],
      all: [],
    };
    const _check: LevelMapping = mapping;
  });
});