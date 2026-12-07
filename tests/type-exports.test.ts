import { test, describe } from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { validateCcbom, validateCcbomWithFormat } from '../src/validate.ts';
import type { CcbomReportStatus } from '../src/types.ts';
import { validatePercentage, isAbsoluteUri, isIsoDate } from '../src/validateValue.ts';

describe('type-exports - CcbomReportStatus exhaustive check', () => {
  test('pattern-matching on status covers all four CcbomReportStatus values', () => {
    // --- status 'ok' ---
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
            properties: [
                { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
                { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'vulnerable-shor' },
                { name: 'appliedquantum:conc:serviceRef', value: 'svc-001' },
                { name: 'appliedquantum:conc:evidenceTier', value: 'internal' },
                { name: 'appliedquantum:path:negotiatedOutcome', value: 'pqc' },
                { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
                { name: 'appliedquantum:algorithm:signature', value: 'ML-DSA-65' }
            ]
        }] };
      const result = validateCcbom(bom as unknown as any, { level: 'L1' });
      assert.strictEqual(result.status, 'ok');
    }

    // --- status 'missing' ---
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
            properties: [
                { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' }
            ]
        }] };
      const result = validateCcbom(bom as unknown as any, { level: 'L1' });
      assert.strictEqual(result.status, 'missing');
    }
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
            properties: [
                { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
                { name: 'appliedquantum:custody:platform', value: 'aws-nitro' }
            ]
        }] };
      const result = validateCcbom(bom as unknown as any, { level: 'L2' });
      assert.strictEqual(result.status, 'missing');
    }

    // --- status 'malformed' ---
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
            properties: [
                { name: 'appliedquantum:path:keyCustodyPlatform', value: 'yes' }
            ]
        }] };
      const result = validateCcbom(bom as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'malformed');
    }
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
            properties: [
                { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'unknown-value' }
            ]
        }] };
      const result = validateCcbom(bom as unknown as any, { level: 'L1' });
      assert.strictEqual(result.status, 'malformed');
    }

    // --- status 'parse_error' ---
    {
      const result = validateCcbom(null as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'parse_error');
    }
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: 'not-an-array'
      };
      const result = validateCcbom(bom as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'parse_error');
    }
    {
      const bom = {
        bomFormat: 'SPDX', specVersion: '1.6', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0', properties: [] }]
      };
      const result = validateCcbom(bom as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'parse_error');
    }
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '2.0', version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0', properties: [] }]
      };
      const result = validateCcbom(bom as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'parse_error');
    }
    {
      const bom = {
        bomFormat: 'CycloneDX', specVersion: '1.6', version: 2,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{ type: 'library', name: 'example-lib', version: '1.0.0', properties: [] }]
      };
      const result = validateCcbom(bom as unknown as any, { level: 'L3' });
      assert.strictEqual(result.status, 'parse_error');
    }
  });
});

describe('type-exports - TypeScript Compilation Verification', () => {
  test('tsc --noEmit runs without type errors across all relevant files', () => {
    const tscPath = './node_modules/.bin/tsc';
    const result = execFileSync(tscPath, ['--noEmit'], { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    assert.strictEqual(result.trim(), '', 'tsc --noEmit failed with output: ' + result);
  });

  test('validateCcbomWithFormat with sarif covers toSarif malformed-fields loop', () => {
    const malformedBom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
          properties: [
              { name: 'appliedquantum:path:keyCustodyPlatform', value: 'yes' }
          ]
      }] };
    const sarif = validateCcbomWithFormat(malformedBom as unknown as any, { level: 'L3', format: 'sarif' }) as any;
    assert.ok(sarif.runs);
    assert.ok(sarif.runs[0].results);
    assert.ok(sarif.runs[0].results.length > 0);
    assert.strictEqual(sarif.runs[0].tool.driver.name, '@pqblocks/aq-cbom-ccf');
  });

  test('validateCcbom with invalid registry path returns parse_error', () => {
    const validBom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
          properties: [
              { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
              { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'vulnerable-shor' }
          ]
      }] };
    const result = validateCcbom(validBom as unknown as any, { level: 'L1', registryPath: '/nonexistent/path/registry.json' });
    assert.strictEqual(result.status, 'parse_error');
  });

  test('CLI format parameter validation rejects invalid format', () => {
    const bom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0', properties: [] }]
    };
    const result = validateCcbom(bom as unknown as any, { level: 'L1', format: 'invalid-format' } as any);
    assert.strictEqual(result.status, 'parse_error');
  });

  test('CLI registry path validation rejects non-existent path', () => {
    const bom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0', properties: [] }]
    };
    const result = validateCcbom(bom as unknown as any, { level: 'L1', registryPath: '/invalid/registry/path.json' } as any);
    assert.strictEqual(result.status, 'parse_error');
  });

  test('boolean field validation with invalid value', () => {
    const bom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
          properties: [
              { name: 'appliedquantum:conc:criticalityAuthorizesIrreversible', value: 'yes' }
          ]
      }] };
    const result = validateCcbom(bom as unknown as any, { level: 'L2' });
    assert.strictEqual(result.status, 'malformed');
  });

  test('number field validation with invalid value', () => {
    const bom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
          properties: [
              { name: 'appliedquantum:algorithm:keyAgreementTargetPct', value: '105' }
          ]
      }] };
    const result = validateCcbom(bom as unknown as any, { level: 'L3' });
    assert.strictEqual(result.status, 'malformed');
  });

  test('percentage field validation with invalid value', () => {
    const bom = {
      bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{ type: 'library', name: 'example-lib', version: '1.0.0',
          properties: [
              { name: 'appliedquantum:algorithm:keyAgreementTargetPct', value: '150%' }
          ]
      }] };
    const result = validateCcbom(bom as unknown as any, { level: 'L3' });
    assert.strictEqual(result.status, 'malformed');
  });
});

describe('type-exports - validateValue unit coverage', () => {
  test('validatePercentage accepts bare and signed percentages', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- validation only
    assert.strictEqual(validatePercentage('42'), true);
    assert.strictEqual(validatePercentage('42.5'), true);
    assert.strictEqual(validatePercentage('-0'), true);
    assert.strictEqual(validatePercentage('100%'), true);
    assert.strictEqual(validatePercentage('150'), false);
    assert.strictEqual(validatePercentage('-1'), false);
    assert.strictEqual(validatePercentage('abc'), false);
    assert.strictEqual(validatePercentage(''), false);
  });

  test('isAbsoluteUri requires scheme prefix', () => {
    assert.strictEqual(isAbsoluteUri('https://example.com'), true);
    assert.strictEqual(isAbsoluteUri('urn:uuid:123'), true);
    assert.strictEqual(isAbsoluteUri('example.com'), false);
    assert.strictEqual(isAbsoluteUri('/path'), false);
    assert.strictEqual(isAbsoluteUri(''), false);
  });

  test('isIsoDate accepts real dates and rejects impossible ones', () => {
    assert.strictEqual(isIsoDate('2026-01-15'), true);
    assert.strictEqual(isIsoDate('2026-02-29'), false); // not a leap year
    assert.strictEqual(isIsoDate('not-a-date'), false);
    assert.strictEqual(isIsoDate('2026-13-01'), false);
  });
});