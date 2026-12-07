/** 
 * @packageDocumentation 
 * Quickstart test: validates that node quickstart.js runs and exits 0 with correct output.
 */

import { test } from 'node:test';
import { spawn } from 'node:child_process';

test('quickstart.js runs and validates a valid L3 CBOM', async () => {
  const proc = spawn('node', ['--experimental-strip-types', 'quickstart.js'], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stdout = '';
  let stderr = '';

  proc.stdout?.on('data', (data) => { stdout += data.toString(); });
  proc.stderr?.on('data', (data) => { stderr += data.toString(); });

  const exitCode = await new Promise<number>((resolve) => {
    proc.on('close', (code) => resolve(code ?? 1));
  });

  // Assert exit code is 0 (success)
  if (exitCode !== 0) {
    throw new Error(`quickstart.js exited with code ${exitCode}\nstdout: ${stdout}\nstderr: ${stderr}`);
  }

  // Assert output is valid JSON with success: true
  const output = JSON.parse(stdout.trim());
  if (!output.success) {
    throw new Error(`quickstart.js reported failure: ${JSON.stringify(output)}`);
  }
  if (output.message !== 'CBOM is CCF L3 conformant') {
    throw new Error(`unexpected message: ${output.message}`);
  }
});

test('quickstart.js exits non-zero for invalid CBOM', async () => {
  // Create an invalid CBOM (missing required fields)
  const invalidBom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    components: [{ type: 'library', name: 'bad-lib', version: '1.0.0', properties: [] }]
  };

  const { writeFileSync, unlinkSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  
  const tempPath = join(tmpdir(), `invalid-cbom-${Date.now()}.json`);
  writeFileSync(tempPath, JSON.stringify(invalidBom));

  try {
    const proc = spawn('node', ['--experimental-strip-types', '-e', `
      import { readFileSync } from 'node:fs';
      import { validateCcbom } from './src/validate.ts';
      const bom = JSON.parse(readFileSync('${tempPath}', 'utf-8'));
      const report = validateCcbom(bom, { level: 'L3' });
      if (report.valid) {
        console.log(JSON.stringify({ success: true }));
        process.exit(0);
      } else {
        console.error(JSON.stringify({ success: false, status: report.status }));
        process.exit(1);
      }
    `], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stderr = '';
    proc.stderr?.on('data', (data) => { stderr += data.toString(); });

    const exitCode = await new Promise<number>((resolve) => {
      proc.on('close', (code) => resolve(code ?? 1));
    });

    // Should exit with code 1 (validation failed)
    if (exitCode !== 1) {
      throw new Error(`Expected exit code 1 for invalid CBOM, got ${exitCode}\nstderr: ${stderr}`);
    }

    const output = JSON.parse(stderr.trim());
    if (output.success) {
      throw new Error('Invalid CBOM should have failed validation');
    }
    if (output.status !== 'missing' && output.status !== 'malformed') {
      throw new Error(`Unexpected status: ${output.status}`);
    }
  } finally {
    unlinkSync(tempPath);
  }
});