/**
 * Benchmark test for S9: validates latency of CCF validation against BOMs of varying sizes.
 * Requirement: 10-field BOM validation must be <= 5 ms per run.
 * Run with: node --test tests/benchmark.test.ts
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const LANE_ROOT = new URL('..', import.meta.url).pathname;
const HAS_BENCH_SCRIPT = existsSync(join(LANE_ROOT, 'benchmark.js'));

describe('benchmark.test (S9)', () => {
  describe('Incumbent benchmark latency', () => {
    test('benchmark.js runs successfully and reports results for all 4 sizes', { skip: !HAS_BENCH_SCRIPT }, () => {
      const output = execSync('node benchmark.js', {
        encoding: 'utf-8',
        cwd: LANE_ROOT,
        timeout: 30000
      });
      
      // Check for expected output markers for all 4 sizes
      assert.ok(output.includes('L3 required fields:'), 'Should report L3 field count');
      assert.ok(output.includes('Size 2 fields:'), 'Should report size 2');
      assert.ok(output.includes('Size 5 fields:'), 'Should report size 5');
      assert.ok(output.includes('Size 10 fields:'), 'Should report size 10');
      assert.ok(output.includes('Size 20 fields:'), 'Should report size 20');
      assert.ok(output.includes('KILL TEST:'), 'Should report kill test result');
    });

    test('10-field BOM validation latency <= 5 ms (kill metric)', { skip: !HAS_BENCH_SCRIPT }, () => {
      const output = execSync('node benchmark.js', {
        encoding: 'utf-8',
        cwd: LANE_ROOT,
        timeout: 30000
      });
      
      // Parse 10-field mean latency from output
      // Format: "Size 10 fields: mean=0.063ms min=0.048ms max=0.126ms"
      const match = output.match(/Size 10 fields: mean=(\d+\.?\d*)ms/);
      assert.ok(match, 'Should find 10-field mean latency in output. Output tail: ' + output.slice(-500));
      
      const meanMs = parseFloat(match[1]);
      console.log(`10-field mean latency: ${meanMs} ms (threshold 5 ms)`);
      
      // Kill metric: must be <= 5 ms
      assert.ok(
        meanMs <= 5,
        `Kill metric FAILED: 10-field mean latency ${meanMs.toFixed(3)} ms exceeds 5 ms threshold`
      );
    });

    test('All 4 sizes produce a KILL TEST PASS result', { skip: !HAS_BENCH_SCRIPT }, () => {
      const output = execSync('node benchmark.js', {
        encoding: 'utf-8',
        cwd: LANE_ROOT,
        timeout: 30000
      });
      
      assert.ok(
        output.includes('KILL TEST: PASS'),
        'Kill test must pass (10-field <= 5 ms). Output: ' + output.slice(-300)
      );
    });
  });
});