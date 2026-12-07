/**
 * Regression tests: wrong-type nested component properties must not throw in
 * buildComponentSummaries (src/validate.ts).
 *
 * A component's `properties` array containing non-object entries (strings,
 * numbers, null) or entries with non-string `name` values must be safely
 * filtered so `validateCcbom` never throws a TypeError and always returns a
 * structured report (`status: 'malformed'` or `'missing'`).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validateCcbom } from '../src/validate.ts';
import type { CcbomDocument } from '../src/types.ts';

function baseBom(): CcbomDocument {
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { component: { name: 'test-app', version: '1.0.0' } },
    components: [
      {
        type: 'library',
        name: 'wrong-type-comp',
        version: '1.0.0',
        properties: [],
      },
    ],
  } as CcbomDocument;
}

describe('regression: wrong-type nested properties must not crash', () => {
  test('properties array with string/number/null entries does not throw', async () => {
    const bom = baseBom();
    (bom.components as never[]).push({
      type: 'library',
      name: 'hostile-comp',
      properties: [
        { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
        'not-an-object',
        42,
        null,
        { name: 123, value: 'x' }, // name is not a string
        { value: 'y' },            // no name at all
      ],
    } as never);

    // Must not throw TypeError; must return a structured report.
    const report = validateCcbom(bom, { level: 'L1' });
    assert.ok(report, 'validateCcbom returned a report');
    assert.ok(typeof report.valid === 'boolean');
    assert.ok(typeof report.status === 'string');
  });

  test('wrong-type entries are excluded from componentSummaries presentFields', async () => {
    const bom = baseBom();
    (bom.components as never[]).push({
      type: 'library',
      name: 'hostile-comp',
      properties: [
        { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
        'not-an-object',
        null,
        { name: 123, value: 'x' },
      ],
    } as never);

    const report = validateCcbom(bom, { level: 'L1' });
    const summaries = report.componentSummaries ?? [];
    const hostile = summaries.find((s) => s.name === 'hostile-comp');
    assert.ok(hostile, 'hostile-comp has a summary');
    assert.deepEqual(
      hostile.presentFields,
      ['appliedquantum:algorithm:kem'],
      'only the well-typed appliedquantum:* property is reported present',
    );
  });

  test('properties of the wrong shape entirely (string instead of array) does not throw', async () => {
    const bom = baseBom();
    (bom.components as never)[0] = {
      type: 'library',
      name: 'weird-shape-comp',
      properties: 'not-an-array',
    } as never;

    const report = validateCcbom(bom, { level: 'L1' });
    assert.ok(report, 'validateCcbom returned a report');
  });

  test('every component summary presentFields entry is a string', async () => {
    const bom = baseBom();
    (bom.components as never[]).push({
      type: 'library',
      name: 'mixed-comp',
      properties: [
        { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta' },
        7,
        { name: 'appliedquantum:path:negotiatedOutcome', value: 'pqc' },
        false,
      ],
    } as never);

    const report = validateCcbom(bom, { level: 'L1' });
    const summaries = report.componentSummaries ?? [];
    for (const s of summaries) {
      for (const f of s.presentFields) {
        assert.equal(typeof f, 'string', `presentFields entry must be string, got ${typeof f}`);
        assert.ok(f.startsWith('appliedquantum:'), `presentFields entry must be an appliedquantum:* name, got ${f}`);
      }
    }
  });
});
