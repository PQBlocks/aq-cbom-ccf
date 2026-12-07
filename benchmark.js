/**
 * Benchmark script for @pqblocks/aq-cbom-ccf validator.
 * Generates BOMs of 4 sizes (2, 5, 10, 20 L3 fields) and measures validation latency.
 * Run with: node benchmark.js
 * Used by tests/benchmark.test.ts to assert <= 5 ms for 10-field case.
 */

import { loadRegistry, buildLevelMapping } from './src/registry.ts';
import { validateCcbom } from './src/validate.ts';

const L3_LEVEL = 'L3';
const RUNS_PER_SIZE = 10;
const SIZES = [2, 5, 10, 20];

// Helper: pick a valid sample value for a property definition
function pickSampleValue(prop) {
  switch (prop.dataType) {
    case 'boolean':
      return true;
    case 'number':
      return 42;
    case 'integer':
      return 42;
    case 'string':
      if (prop.enum && prop.enum.length > 0) {
        return prop.enum[0];
      }
      switch (prop.format) {
        case 'date':
          return '2025-01-15';
        case 'date-time':
          return '2025-01-15T12:00:00Z';
        case 'uri':
          return 'https://example.com';
        case 'percentage':
          return '50%';
        default:
          return 'sample-value';
      }
    case 'array':
      return ['item1'];
    case 'object':
      return { key: 'value' };
    default:
      return 'sample-value';
  }
}

// Build a valid BOM for L3 with exactly `targetFieldCount` properties
function buildBomForL3(registry, mapping, targetFieldCount) {
  const l3Fields = mapping[L3_LEVEL];
  const requiredCount = l3Fields.length;
  
  if (targetFieldCount > requiredCount) {
    throw new Error(`Target field count ${targetFieldCount} exceeds L3 required fields (${requiredCount})`);
  }

  // Select first `targetFieldCount` fields from L3 required fields
  // Ensure we include conditional fields (counterpartyClass + populationTargetPct pair)
  const selectedNames = new Set();
  const properties = [];
  
  // Priority: include the conditional pair first (path:counterpartyClass + path:populationTargetPct)
  // because they must appear together for L3 to be valid with population class
  const conditionalPair = [
    'appliedquantum:path:counterpartyClass',
    'appliedquantum:path:populationTargetPct'
  ];
  
  for (const name of conditionalPair) {
    if (l3Fields.includes(name) && properties.length < targetFieldCount) {
      const prop = registry.properties.find(p => p.name === name);
      if (prop) {
        properties.push({ name, value: pickSampleValue(prop) });
        selectedNames.add(name);
      }
    }
  }

  // Fill remaining slots with other L3 fields
  for (const name of l3Fields) {
    if (properties.length >= targetFieldCount) break;
    if (selectedNames.has(name)) continue;
    const prop = registry.properties.find(p => p.name === name);
    if (prop) {
      properties.push({ name, value: pickSampleValue(prop) });
      selectedNames.add(name);
    }
  }

  // Build the BOM
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { component: { name: 'test-app', version: '1.0.0' } },
    components: [{
      type: 'library',
      name: 'example-lib',
      version: '1.0.0',
      properties
    }]
  };
}

async function runBenchmark() {
  console.log('Loading registry...');
  const registry = loadRegistry();
  const mapping = buildLevelMapping(registry);
  
  console.log(`L3 required fields: ${mapping.L3.length}`);
  console.log(`Running benchmark: ${RUNS_PER_SIZE} runs per size for sizes ${SIZES.join(', ')}`);
  console.log('');

  const results = {};

  for (const size of SIZES) {
    const latencies = [];
    const bom = buildBomForL3(registry, mapping, size);
    
    // Warm-up run (not counted)
    validateCcbom(bom, { level: L3_LEVEL });

    for (let i = 0; i < RUNS_PER_SIZE; i++) {
      const start = process.hrtime.bigint();
      const report = validateCcbom(bom, { level: L3_LEVEL });
      const end = process.hrtime.bigint();
      
      const ms = Number(end - start) / 1_000_000;
      latencies.push(ms);
      
      // Sanity: validation should pass (valid BOM for selected fields)
      if (!report.valid) {
        console.warn(`Warning: validation failed on run ${i+1} for size ${size}:`, 
          report.missingFields.length ? 'missing' : 'malformed',
          report.missingFields.concat(report.malformedFields).map(f => f.field).join(', '));
      }
    }

    const mean = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    const min = Math.min(...latencies);
    const max = Math.max(...latencies);
    results[size] = { mean, min, max, latencies };
    
    console.log(`Size ${size} fields: mean=${mean.toFixed(3)}ms min=${min.toFixed(3)}ms max=${max.toFixed(3)}ms`);
  }

  console.log('');
  console.log('=== BENCHMARK SUMMARY ===');
  for (const size of SIZES) {
    const r = results[size];
    console.log(`${size}-field: mean ${r.mean.toFixed(3)} ms (min ${r.min.toFixed(3)}, max ${r.max.toFixed(3)})`);
  }

  // Check kill metric
  const tenFieldMean = results[10].mean;
  const killThreshold = 5; // ms
  console.log('');
  console.log(`Kill metric: 10-field mean = ${tenFieldMean.toFixed(3)} ms (threshold ≤ ${killThreshold} ms)`);
  console.log(`KILL TEST: ${tenFieldMean <= killThreshold ? 'PASS' : 'FAIL'}`);
  
  return { results, killMetricPass: tenFieldMean <= killThreshold };
}

// Run if invoked directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runBenchmark().catch(err => {
    console.error('Benchmark failed:', err);
    process.exit(1);
  });
}

export { runBenchmark };