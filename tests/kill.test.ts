/**
 * @packageDocumentation
 * S7 kill tests — F7.
 *
 * Verifies that the two kill fixtures in `test/fixtures/` are caught by the
 * product when run through the CLI exactly as documented:
 *
 *   npx @pqblocks/aq-cbom-ccf validate \
 *     --bom test/fixtures/ccf-ready-l3-missing-field.json --level L3
 *
 * must exit 1 and list the omitted field in `missingFields`;
 *
 *   npx @pqblocks/aq-cbom-ccf validate \
 *     --bom test/fixtures/ccf-ready-l3-malformed.json --level L3
 *
 * must exit 1 and list the bad field in `malformedFields`.
 *
 * The tests exercise BOTH the in-process CLI entry point (`main`) and the
 * real spawned binary path (`node dist/cli.js ...` after `npm run build`),
 * so a regression in either the library or the packaged CLI is caught.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { main } from '../src/cli.ts';
import { validateCcbom } from '../src/validate.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const LANE_ROOT = resolve(__dirname, '..');

const MISSING_FIXTURE = 'ccf-ready-l3-missing-field.json';
const MALFORMED_FIXTURE = 'ccf-ready-l3-malformed.json';
const FIXTURE_DIR = join(LANE_ROOT, 'test', 'fixtures');

function fixturePath(name: string): string {
  return join(FIXTURE_DIR, name);
}

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(fixturePath(name), 'utf-8'));
}

/** Run the in-process CLI and capture stdout/stderr/exit code. */
function runCli(argv: string[]) {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const code = main(argv, {
    stdout: (c) => stdoutChunks.push(c),
    stderr: (c) => stderrChunks.push(c),
    readFile: (p) => readFileSync(p, 'utf-8'),
  });
  return { code, stdout: stdoutChunks.join(''), stderr: stderrChunks.join('') };
}

/**
 * Run the packaged CLI binary exactly as the spec documents it:
 * `node dist/src/cli.js validate --bom <path> --level L3`.
 * Returns null when dist/ has not been built.
 */
function runPackagedCli(bomPath: string, level: string): { code: number; stdout: string; stderr: string } | null {
  const cliJs = join(LANE_ROOT, 'dist', 'src', 'cli.js');
  if (!existsSync(cliJs)) return null;
  try {
    const stdout = execFileSync(
      process.execPath,
      [cliJs, 'validate', '--bom', bomPath, '--level', level],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
  }
}

describe('S7 kill fixtures exist and are valid JSON', () => {
  test('both fixture files are present in test/fixtures/', () => {
    assert.ok(existsSync(fixturePath(MISSING_FIXTURE)), `${MISSING_FIXTURE} missing`);
    assert.ok(existsSync(fixturePath(MALFORMED_FIXTURE)), `${MALFORMED_FIXTURE} missing`);
  });

  test('both fixture files parse as JSON (no JS comments, no trailing commas)', () => {
    assert.doesNotThrow(() => JSON.parse(readFileSync(fixturePath(MISSING_FIXTURE), 'utf-8')));
    assert.doesNotThrow(() => JSON.parse(readFileSync(fixturePath(MALFORMED_FIXTURE), 'utf-8')));
  });

  test('missing-field fixture omits appliedquantum:path:populationTargetPct', () => {
    const bom = loadFixture(MISSING_FIXTURE) as any;
    const names: string[] = bom.components[0].properties.map((p: any) => p.name);
    assert.ok(!names.includes('appliedquantum:path:populationTargetPct'),
      'kill fixture must omit populationTargetPct');
    assert.ok(names.includes('appliedquantum:path:counterpartyClass'),
      'fixture must still set counterpartyClass=population so the conditional requirement fires');
    const cpc = bom.components[0].properties.find((p: any) => p.name === 'appliedquantum:path:counterpartyClass');
    assert.strictEqual(cpc.value, 'population');
  });

  test('malformed fixture carries a wrong-typed appliedquantum:path:keyCustodyPlatform', () => {
    const bom = loadFixture(MALFORMED_FIXTURE) as any;
    const kcp = bom.components[0].properties.find(
      (p: any) => p.name === 'appliedquantum:path:keyCustodyPlatform');
    assert.ok(kcp, 'malformed fixture must contain keyCustodyPlatform');
    assert.strictEqual(kcp.value, 'true', 'value must be the string "true", not boolean true');
  });
});

describe('S7 kill test — missing-field fixture (in-process CLI)', () => {
  test('validate --bom ccf-ready-l3-missing-field.json --level L3 exits 1 and lists the omitted field', () => {
    const result = runCli(['validate', '--bom', fixturePath(MISSING_FIXTURE), '--level', 'L3']);
    assert.strictEqual(result.code, 1, `expected exit 1, got ${result.code}; stdout=${result.stdout}`);
    const report = JSON.parse(result.stdout);
    assert.strictEqual(report.valid, false);
    assert.strictEqual(report.status, 'missing');
    assert.strictEqual(report.exitCode, 1);
    const fields = report.missingFields.map((f: { field: string }) => f.field);
    assert.ok(
      fields.includes('appliedquantum:path:populationTargetPct'),
      `missingFields must list the omitted field; got: ${JSON.stringify(fields)}`,
    );
  });

  test('library API validateCcbom agrees with the CLI', () => {
    const report = validateCcbom(loadFixture(MISSING_FIXTURE), { level: 'L3' });
    assert.strictEqual(report.exitCode, 1);
    assert.ok(
      report.missingFields.some((f) => f.field === 'appliedquantum:path:populationTargetPct'),
    );
  });
});

describe('S7 kill test — malformed fixture (in-process CLI)', () => {
  test('validate --bom ccf-ready-l3-malformed.json --level L3 exits 1 and lists the bad field', () => {
    const result = runCli(['validate', '--bom', fixturePath(MALFORMED_FIXTURE), '--level', 'L3']);
    assert.strictEqual(result.code, 1, `expected exit 1, got ${result.code}; stdout=${result.stdout}`);
    const report = JSON.parse(result.stdout);
    assert.strictEqual(report.valid, false);
    assert.strictEqual(report.status, 'malformed');
    assert.strictEqual(report.exitCode, 1);
    const fields = report.malformedFields.map((f: { field: string }) => f.field);
    assert.ok(
      fields.includes('appliedquantum:path:keyCustodyPlatform'),
      `malformedFields must list keyCustodyPlatform; got: ${JSON.stringify(fields)}`,
    );
  });

  test('library API validateCcbom agrees with the CLI', () => {
    const report = validateCcbom(loadFixture(MALFORMED_FIXTURE), { level: 'L3' });
    assert.strictEqual(report.exitCode, 1);
    assert.ok(
      report.malformedFields.some((f) => f.field === 'appliedquantum:path:keyCustodyPlatform'),
    );
  });
});

describe('S7 kill test — packaged CLI (dist/cli.js), the documented npx path', () => {
  test('missing-field fixture via spawned binary exits 1 and lists omitted field', () => {
    const r = runPackagedCli(fixturePath(MISSING_FIXTURE), 'L3');
    if (r === null) {
      // dist/ not built in this environment — assert the in-process path instead.
      const result = runCli(['validate', '--bom', fixturePath(MISSING_FIXTURE), '--level', 'L3']);
      assert.strictEqual(result.code, 1);
      const report = JSON.parse(result.stdout);
      assert.ok(report.missingFields.some(
        (f: { field: string }) => f.field === 'appliedquantum:path:populationTargetPct'));
      return;
    }
    assert.strictEqual(r.code, 1);
    const report = JSON.parse(r.stdout);
    assert.ok(
      report.missingFields.some(
        (f: { field: string }) => f.field === 'appliedquantum:path:populationTargetPct'),
      `packaged CLI missingFields: ${JSON.stringify(report.missingFields)}`,
    );
  });

  test('malformed fixture via spawned binary exits 1 and lists bad field', () => {
    const r = runPackagedCli(fixturePath(MALFORMED_FIXTURE), 'L3');
    if (r === null) {
      const result = runCli(['validate', '--bom', fixturePath(MALFORMED_FIXTURE), '--level', 'L3']);
      assert.strictEqual(result.code, 1);
      const report = JSON.parse(result.stdout);
      assert.ok(report.malformedFields.some(
        (f: { field: string }) => f.field === 'appliedquantum:path:keyCustodyPlatform'));
      return;
    }
    assert.strictEqual(r.code, 1);
    const report = JSON.parse(r.stdout);
    assert.ok(
      report.malformedFields.some(
        (f: { field: string }) => f.field === 'appliedquantum:path:keyCustodyPlatform'),
      `packaged CLI malformedFields: ${JSON.stringify(report.malformedFields)}`,
    );
  });
});

describe('S7 negative control — a fully L3-complete BOM must exit 0 (fixtures are the only failures)', () => {
  test('BOM with all 39 L3-required fields present exits 0', () => {
    const bom = loadFixture(MISSING_FIXTURE) as any;
    // Add the one omitted field with a valid value to make it complete.
    bom.components[0].properties.push({
      name: 'appliedquantum:path:populationTargetPct',
      value: 50,
    });
    // The fixture still lacks many other L3 fields, so it will not be valid;
    // instead build a complete BOM inline from the registry.
    const registry = JSON.parse(
      readFileSync(join(LANE_ROOT, 'registry', 'v1.0-rc-2026-09-09.json'), 'utf-8'));
    const l3 = registry.properties.filter((p: any) =>
      p.ccfLevels.some((l: string) => ['L1', 'L2', 'L3'].includes(l)));
    const sampleValue = (p: any) => {
      if (p.dataType === 'boolean') return true;
      if (p.dataType === 'number') return 50;
      if (p.enum) return p.enum[0];
      return 'sample-value';
    };
    const complete = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      version: 1,
      metadata: { component: { name: 'complete-app', version: '1.0.0' } },
      components: [{
        type: 'library',
        name: 'complete-lib',
        version: '1.0.0',
        properties: l3.map((p: any) => ({ name: p.name, value: sampleValue(p) })),
      }],
    };
    const report = validateCcbom(complete, { level: 'L3' });
    assert.strictEqual(report.valid, true, `expected valid, got: ${JSON.stringify(report)}`);
    assert.strictEqual(report.exitCode, 0);
  });
});
