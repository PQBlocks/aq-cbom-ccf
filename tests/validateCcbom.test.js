import { test, describe } from 'node:test';
import assert from 'node:assert';
import { validateCcbom } from '../src/validate.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
function loadFixture(name) {
    // Fixtures live at test/fixtures/ relative to workspace root;
    // __dirname resolves to tests/ so we go up one level.
    const path = join(__dirname, '..', 'test', 'fixtures', name);
    return JSON.parse(readFileSync(path, 'utf-8'));
}
function createValidL1Bom() {
    return {
        bomFormat: 'CycloneDX',
        specVersion: '1.6',
        version: 1,
        metadata: { component: { name: 'test-app', version: '1.0.0' } },
        components: [{
            type: 'library',
            name: 'example-lib',
            version: '1.0.0',
            properties: [
                { name: 'appliedquantum:pki:trustAnchorRef', value: 'ta-root-ca' },
                { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'vulnerable-shor' },
                { name: 'appliedquantum:conc:serviceRef', value: 'svc-001' },
                { name: 'appliedquantum:conc:evidenceTier', value: 'internal' },
                { name: 'appliedquantum:path:negotiatedOutcome', value: 'pqc' },
                { name: 'appliedquantum:algorithm:kem', value: 'ML-KEM-768' },
                { name: 'appliedquantum:algorithm:signature', value: 'ML-DSA-65' }
            ]
        }]
    };
}
function createValidL2Bom() {
    const bom = createValidL1Bom();
    bom.components[0].properties.push(
        { name: 'appliedquantum:conc:criticalityAuthorizesIrreversible', value: false },
        { name: 'appliedquantum:conc:criticalityDerivesKeys', value: true },
        { name: 'appliedquantum:conc:criticalityNoEquivalent', value: true },
        { name: 'appliedquantum:conc:criticalityNotRevocable', value: true },
        { name: 'appliedquantum:conc:criticalityPastHorizon', value: false },
        { name: 'appliedquantum:custody:platform', value: 'aws-nitro' },
        { name: 'appliedquantum:custody:firmwareFamily', value: 'nitro-v4' },
        { name: 'appliedquantum:custody:oemOrigin', value: 'amazon' },
        { name: 'appliedquantum:custody:certificate', value: 'cert-123' }
    );
    return bom;
}
function createValidL3Bom() {
    const bom = createValidL2Bom();
    bom.components[0].properties.push(
        { name: 'appliedquantum:path:pathId', value: 'path-001' },
        { name: 'appliedquantum:path:counterpartyRef', value: 'cp-001' },
        { name: 'appliedquantum:path:counterpartyClass', value: 'enterprise' },
        { name: 'appliedquantum:path:counterpartyTargetState', value: 'pqc-migrated' },
        { name: 'appliedquantum:path:counterpartyStateReason', value: 'migration-complete' },
        { name: 'appliedquantum:path:observationWindow', value: '2025-01-01/2025-12-31' },
        { name: 'appliedquantum:path:populationTargetPct', value: 0 },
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
        { name: 'appliedquantum:lineage:cmvpCertificate', value: 'cmvp-123' }
    );
    return bom;
}
function createValidL4Bom() {
    const bom = createValidL3Bom();
    bom.components[0].properties.push(
        { name: 'appliedquantum:fs:paymentContext', value: true },
        { name: 'appliedquantum:fs:crossBorder', value: false },
        { name: 'appliedquantum:fs:interopConstraint', value: 'none' }
    );
    return bom;
}
function createValidL5Bom() {
    const bom = createValidL4Bom();
    bom.components[0].properties.push(
        { name: 'appliedquantum:pqc:migrationStatus', value: 'hybrid-deployed' },
        { name: 'appliedquantum:pqc:horizonSource', value: 'nist-ir-8547' },
        { name: 'appliedquantum:pqc:hndlExposure', value: 'yes' },
        { name: 'appliedquantum:pqc:disallowedAfter', value: '2030-01-01' },
        { name: 'appliedquantum:pqc:regulatoryMapping', value: 'fips-203' }
    );
    return bom;
}
function createValidL6Bom() {
    const bom = createValidL5Bom();
    bom.components[0].properties.push(
        { name: 'appliedquantum:conc:discoveryMethod', value: 'automated-scan' },
        { name: 'appliedquantum:conc:assessmentDate', value: '2025-06-15' },
        { name: 'appliedquantum:conc:discoveryCoverage', value: '95' }
    );
    return bom;
}
function createValidAllBom() {
    return createValidL6Bom();
}
describe('validateCcbom', () => {
    describe('Valid BOMs at each level', () => {
        test('Valid L1 BOM returns ok', () => {
            const bom = createValidL1Bom();
            const result = validateCcbom(bom, { level: 'L1' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
            assert.deepStrictEqual(result.missingFields, []);
            assert.deepStrictEqual(result.malformedFields, []);
        });
        test('Valid L2 BOM returns ok', () => {
            const bom = createValidL2Bom();
            const result = validateCcbom(bom, { level: 'L2' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
        test('Valid L3 BOM returns ok', () => {
            const bom = createValidL3Bom();
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
        test('Valid L4 BOM returns ok', () => {
            const bom = createValidL4Bom();
            const result = validateCcbom(bom, { level: 'L4' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
        test('Valid L5 BOM returns ok', () => {
            const bom = createValidL5Bom();
            const result = validateCcbom(bom, { level: 'L5' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
        test('Valid L6 BOM returns ok', () => {
            const bom = createValidL6Bom();
            const result = validateCcbom(bom, { level: 'L6' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
        test('Valid all BOM returns ok', () => {
            const bom = createValidAllBom();
            const result = validateCcbom(bom, { level: 'all' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
            assert.strictEqual(result.exitCode, 0);
        });
    });
    describe('Missing required fields', () => {
        test('Missing L1 required field (vulnerabilityStatus) returns missing', () => {
            const bom = createValidL1Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:pqc:vulnerabilityStatus');
            const result = validateCcbom(bom, { level: 'L1' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.strictEqual(result.exitCode, 1);
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:pqc:vulnerabilityStatus'));
        });
        test('Missing L2 required field (custody:platform) returns missing', () => {
            const bom = createValidL2Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:custody:platform');
            const result = validateCcbom(bom, { level: 'L2' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:custody:platform'));
        });
        test('Missing L3 required field (path:pathId) returns missing', () => {
            const bom = createValidL3Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:path:pathId');
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:path:pathId'));
        });
        test('Missing L4 required field (fs:paymentContext) returns missing', () => {
            const bom = createValidL4Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:fs:paymentContext');
            const result = validateCcbom(bom, { level: 'L4' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:fs:paymentContext'));
        });
        test('Missing L5 required field (pqc:migrationStatus) returns missing', () => {
            const bom = createValidL5Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:pqc:migrationStatus');
            const result = validateCcbom(bom, { level: 'L5' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:pqc:migrationStatus'));
        });
        test('Missing L6 required field (conc:discoveryMethod) returns missing', () => {
            const bom = createValidL6Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:conc:discoveryMethod');
            const result = validateCcbom(bom, { level: 'L6' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.ok(result.missingFields.some(f => f.field === 'appliedquantum:conc:discoveryMethod'));
        });
        test('populationTargetPct NOT required when counterpartyClass is enterprise', () => {
            const bom = createValidL3Bom();
            bom.components[0].properties = bom.components[0].properties.filter(p => p.name !== 'appliedquantum:path:populationTargetPct');
            bom.components[0].properties.find(p => p.name === 'appliedquantum:path:counterpartyClass').value = 'enterprise';
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, true);
            assert.strictEqual(result.status, 'ok');
        });
    });
    describe('Malformed fields', () => {
        test('Malformed boolean field (keyCustodyPlatform=yes) returns malformed', () => {
            const bom = createValidL3Bom();
            const prop = bom.components[0].properties.find(p => p.name === 'appliedquantum:path:keyCustodyPlatform');
            prop.value = 'yes';
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.ok(result.malformedFields.some(f => f.field === 'appliedquantum:path:keyCustodyPlatform'));
        });
        test('Malformed enum field (vulnerabilityStatus=unknown-value) returns malformed', () => {
            const bom = createValidL1Bom();
            const prop = bom.components[0].properties.find(p => p.name === 'appliedquantum:pqc:vulnerabilityStatus');
            prop.value = 'unknown-value';
            const result = validateCcbom(bom, { level: 'L1' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.ok(result.malformedFields.some(f => f.field === 'appliedquantum:pqc:vulnerabilityStatus'));
        });
        test('Malformed percentage field (populationTargetPct=150) returns malformed', () => {
            const bom = createValidL3Bom();
            const prop = bom.components[0].properties.find(p => p.name === 'appliedquantum:path:populationTargetPct');
            prop.value = '150';
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.ok(result.malformedFields.some(f => f.field === 'appliedquantum:path:populationTargetPct'));
        });
        test('Malformed date field (assessmentDate=not-a-date) returns malformed', () => {
            const bom = createValidL6Bom();
            const prop = bom.components[0].properties.find(p => p.name === 'appliedquantum:conc:assessmentDate');
            prop.value = 'not-a-date';
            const result = validateCcbom(bom, { level: 'L6' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.ok(result.malformedFields.some(f => f.field === 'appliedquantum:conc:assessmentDate'));
        });
        test('Duplicate single-valued property returns malformed', () => {
            const bom = createValidL1Bom();
            bom.components[0].properties.push({ name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'weakened-grover' });
            const result = validateCcbom(bom, { level: 'L1' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.ok(result.malformedFields.some(f => f.field === 'appliedquantum:pqc:vulnerabilityStatus' && f.why?.includes('Duplicate')));
        });
    });
    describe('Empty and invalid BOMs', () => {
        test('Empty BOM (no components) returns parse_error', () => {
            const bom = {
                bomFormat: 'CycloneDX',
                specVersion: '1.6',
                version: 1,
                metadata: { component: { name: 'test-app', version: '1.0.0' } },
                components: []
            };
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'parse_error');
            assert.strictEqual(result.exitCode, 1);
        });
        test('BOM with missing components array returns parse_error', () => {
            const bom = {
                bomFormat: 'CycloneDX',
                specVersion: '1.6',
                version: 1,
                metadata: { component: { name: 'test-app', version: '1.0.0' } }
            };
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'parse_error');
            assert.strictEqual(result.exitCode, 1);
        });
        test('Null BOM returns parse_error', () => {
            const result = validateCcbom(null, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'parse_error');
            assert.strictEqual(result.exitCode, 1);
        });
        test('Invalid level parameter returns parse_error', () => {
            const bom = createValidL1Bom();
            const result = validateCcbom(bom, { level: 'L99' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'parse_error');
            assert.strictEqual(result.exitCode, 1);
            assert.ok(result.malformedFields.some(f => f.field === '--level'));
        });
        test('Invalid format parameter returns parse_error', () => {
            const bom = createValidL1Bom();
            const result = validateCcbom(bom, { level: 'L3', format: 'xml' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'parse_error');
            assert.strictEqual(result.exitCode, 1);
            assert.ok(result.malformedFields.some(f => f.field === '--format'));
        });
    });
    describe('Fixtures from test/fixtures', () => {
        test('ccf-ready-l3-missing-field.json fixture returns missing status', () => {
            const bom = loadFixture('ccf-ready-l3-missing-field.json');
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'missing');
            assert.strictEqual(result.exitCode, 1);
            assert.ok(result.missingFields.length > 0, 'Should list missing fields');
        });
        test('ccf-ready-l3-malformed.json fixture returns malformed status', () => {
            const bom = loadFixture('ccf-ready-l3-malformed.json');
            const result = validateCcbom(bom, { level: 'L3' });
            assert.strictEqual(result.valid, false);
            assert.strictEqual(result.status, 'malformed');
            assert.strictEqual(result.exitCode, 1);
            assert.ok(result.malformedFields.length > 0, 'Should list malformed fields');
        });
    });
});