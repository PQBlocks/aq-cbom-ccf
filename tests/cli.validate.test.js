import { test, describe } from 'node:test';
import assert from 'node:assert';
import { main, parseArgs } from '../src/cli.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
function loadFixture(name) {
  const path = join(__dirname, '..', 'test', 'fixtures', name);
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function runCli(argv, bomOverride = null) {
  const stdoutChunks = [];
  const stderrChunks = [];
  const readFile = bomOverride
    ? () => JSON.stringify(bomOverride)
    : (p) => readFileSync(p, 'utf-8');
  const code = main(argv, {
    stdout: (c) => stdoutChunks.push(c),
    stderr: (c) => stderrChunks.push(c),
    readFile,
  });
  return {
    code,
    stdout: stdoutChunks.join(''),
    stderr: stderrChunks.join(''),
  };
}

describe('parseArgs', () => {
  test('defaults: level L3, format json, command validate', () => {
    const parsed = parseArgs(['validate', '--bom', '/tmp/bom.json']);
    assert.strictEqual(parsed.command, 'validate');
    assert.strictEqual(parsed.bomPath, '/tmp/bom.json');
    assert.strictEqual(parsed.level, 'L3');
    assert.strictEqual(parsed.format, 'json');
    assert.strictEqual(parsed.help, false);
  });

  test('explicit --level L6 and --format sarif', () => {
    const parsed = parseArgs(['validate', '--bom', '/tmp/bom.json', '--level', 'L6', '--format', 'sarif']);
    assert.strictEqual(parsed.level, 'L6');
    assert.strictEqual(parsed.format, 'sarif');
  });

  test('invalid --level throws', () => {
    assert.throws(() => parseArgs(['validate', '--bom', '/tmp/bom.json', '--level', 'L99']), /--level must be one of/);
  });

  test('invalid --format throws', () => {
    assert.throws(() => parseArgs(['validate', '--bom', '/tmp/bom.json', '--format', 'xml']), /--format must be one of/);
  });

  test('missing --bom throws via main', () => {
    const result = runCli(['validate']);
    assert.strictEqual(result.code, 1);
    assert.ok(result.stderr.includes('--bom <path> is required'));
  });

  test('unknown command throws', () => {
    assert.throws(() => parseArgs(['deploy', '--bom', '/tmp/bom.json']), /unknown command/);
  });
});

describe('main — happy path', () => {
  test('valid L3 BOM returns exit 0 and JSON report', () => {
    const bom = loadFixture('ccf-ready-l3-missing-field.json');
    const result = runCli(['validate', '--bom', '/tmp/bom.json', '--level', 'L3'], bom);
    assert.strictEqual(result.code, 1);
    const report = JSON.parse(result.stdout);
    assert.strictEqual(report.valid, false);
    assert.strictEqual(report.status, 'missing');
    assert.strictEqual(report.exitCode, 1);
    assert.ok(report.missingFields.length > 0);
  });

  test('malformed fixture returns exit 1 with malformed status', () => {
    const bom = loadFixture('ccf-ready-l3-malformed.json');
    const result = runCli(['validate', '--bom', '/tmp/bom.json', '--level', 'L3'], bom);
    assert.strictEqual(result.code, 1);
    const report = JSON.parse(result.stdout);
    assert.strictEqual(report.valid, false);
    assert.strictEqual(report.status, 'malformed');
    assert.strictEqual(report.exitCode, 1);
    assert.ok(report.malformedFields.length > 0);
  });

  test('--format sarif produces valid SARIF output', () => {
    const bom = loadFixture('ccf-ready-l3-missing-field.json');
    const result = runCli(['validate', '--bom', '/tmp/bom.json', '--level', 'L3', '--format', 'sarif'], bom);
    assert.strictEqual(result.code, 1);
    const sarif = JSON.parse(result.stdout);
    assert.ok(sarif.runs);
    assert.strictEqual(sarif.runs[0].tool.driver.name, '@pqblocks/aq-cbom-ccf');
    assert.ok(Array.isArray(sarif.runs[0].results));
  });

  test('valid all-components BOM returns exit 0', () => {
    const bom = {
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      version: 1,
      metadata: { component: { name: 'test-app', version: '1.0.0' } },
      components: [{
        type: 'library',
        name: 'example-lib',
        version: '1.0.0',
        properties: [
          { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'vulnerable-shor' },
          { name: 'appliedquantum:conc:serviceRef', value: 'svc-001' },
          { name: 'appliedquantum:conc:evidenceTier', value: 'internal' },
          { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
          { name: 'appliedquantum:path:negotiatedOutcome', value: 'pqc' },
          { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
          { name: 'appliedquantum:algorithm:signature', value: 'ML-DSA-65' },
          { name: 'appliedquantum:custody:platform', value: 'aws-nitro' },
          { name: 'appliedquantum:custody:firmwareFamily', value: 'nitro-v4' },
          { name: 'appliedquantum:custody:oemOrigin', value: 'amazon' },
          { name: 'appliedquantum:custody:certificate', value: 'cert-123' },
          { name: 'appliedquantum:conc:criticalityDerivesKeys', value: true },
          { name: 'appliedquantum:conc:criticalityAuthorizesIrreversible', value: false },
          { name: 'appliedquantum:conc:criticalityNotRevocable', value: true },
          { name: 'appliedquantum:conc:criticalityPastHorizon', value: false },
          { name: 'appliedquantum:conc:criticalityNoEquivalent', value: true },
          { name: 'appliedquantum:path:pathId', value: 'path-001' },
          { name: 'appliedquantum:path:counterpartyRef', value: 'cp-001' },
          { name: 'appliedquantum:path:counterpartyClass', value: 'population' },
          { name: 'appliedquantum:path:counterpartyTargetState', value: 'pqc-migrated' },
          { name: 'appliedquantum:path:counterpartyStateReason', value: 'migration-complete' },
          { name: 'appliedquantum:path:populationTargetPct', value: 0 },
          { name: 'appliedquantum:path:observationWindow', value: '2025-01-01/2025-12-31' },
          { name: 'appliedquantum:pki:crossSignedBy', value: 'ta-cross-ca' },
          { name: 'appliedquantum:pki:trustAnchorOperator', value: 'internal' },
          { name: 'appliedquantum:algorithm:keyAgreement', value: true },
          { name: 'appliedquantum:algorithm:keyAgreementTargetPct', value: 100 },
          { name: 'appliedquantum:algorithm:keyAgreementKeyCustody', value: true },
          { name: 'appliedquantum:path:keyCustodyPlatform', value: true },
          { name: 'appliedquantum:path:keyCustodyPlatformTargetPct', value: 100 },
          { name: 'appliedquantum:path:keyCustodyPlatformKeyAgreement', value: true },
          { name: 'appliedquantum:entropy:sourceDesign', value: 'trng-ring-oscillator' },
          { name: 'appliedquantum:entropy:generationDesign', value: 'ctr-drbg-aes256' },
          { name: 'appliedquantum:entropy:drbgSpecification', value: 'SP800-90A' },
          { name: 'appliedquantum:entropy:esvCertificate', value: 'esv-cert-001' },
          { name: 'appliedquantum:entropy:evidence', value: 'trng-ring-oscillator' },
          { name: 'appliedquantum:lineage:evidence', value: 'vendor-attestation' },
          { name: 'appliedquantum:lineage:disclosureStatus', value: 'full' },
          { name: 'appliedquantum:lineage:cmvpCertificate', value: 'cmvp-123' },
        ],
      }],
    };
    const result = runCli(['validate', '--bom', '/tmp/bom.json', '--level', 'L3'], bom);
    assert.strictEqual(result.code, 0);
    const report = JSON.parse(result.stdout);
    assert.strictEqual(report.valid, true);
    assert.strictEqual(report.status, 'ok');
    assert.strictEqual(report.exitCode, 0);
  });
});
