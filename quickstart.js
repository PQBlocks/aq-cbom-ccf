#!/usr/bin/env node
/** 
 * @packageDocumentation
 * Quickstart example for @pqblocks/aq-cbom-ccf.
 * 
 * This script demonstrates end-to-end usage in 30 seconds or less.
 * It validates a sample CBOM against CCF Level 3 conformance.
 * 
 * Run with: node quickstart.js
 */

/** @packageDocumentation */
import { validateCcbom } from '@pqblocks/aq-cbom-ccf';

// A minimal valid CBOM that satisfies L3 requirements
const sampleBom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  version: 1,
  metadata: {
    component: { name: 'my-app', version: '1.0.0' }
  },
  components: [
    {
      type: 'library',
      name: 'example-lib',
      version: '1.0.0',
      properties: [
        { name: 'appliedquantum:pqc:vulnerabilityStatus', value: 'not-known-quantum-vulnerable' },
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
        { name: 'appliedquantum:lineage:cmvpCertificate', value: 'cmvp-123' }
      ]
    }
  ]
};

const report = validateCcbom(sampleBom, { level: 'L3' });

if (report.valid) {
  console.log(JSON.stringify({ success: true, message: 'CBOM is CCF L3 conformant' }, null, 2));
  process.exit(0);
} else {
  console.error(JSON.stringify({
    success: false,
    message: 'CBOM validation failed',
    status: report.status,
    exitCode: report.exitCode
  }, null, 2));
  process.exit(1);
}