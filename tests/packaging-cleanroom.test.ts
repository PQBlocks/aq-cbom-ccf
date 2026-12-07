import { test, describe } from 'node:test';
import assert from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const LANE_ROOT = resolve(__dirname, '..');

function readPkg() {
  return JSON.parse(readFileSync(resolve(LANE_ROOT, 'package.json'), 'utf-8'));
}

function resolveInLane(p: string) {
  return resolve(LANE_ROOT, p);
}

describe('packaging — clean-room install contract', () => {
  test('package.json main entry resolves to existing file after build', () => {
    const pkg = readPkg();
    const mainPath = resolveInLane(pkg.main);
    // This will FAIL currently: main is ./dist/index.js but actual output is ./dist/src/index.js
    assert.ok(statSync(mainPath).isFile(), `main entry "${pkg.main}" does not exist at ${mainPath}`);
  });

  test('package.json exports["."].import resolves to existing file', () => {
    const pkg = readPkg();
    const importPath = pkg.exports?.['.']?.import ?? pkg.main;
    const resolved = resolveInLane(importPath);
    assert.ok(statSync(resolved).isFile(), `exports["."].import "${importPath}" does not exist at ${resolved}`);
  });

  test('package.json types entry resolves to existing .d.ts file', () => {
    const pkg = readPkg();
    const typesPath = pkg.types;
    const resolved = resolveInLane(typesPath);
    assert.ok(statSync(resolved).isFile(), `types entry "${typesPath}" does not exist at ${resolved}`);
    assert.ok(typesPath.endsWith('.d.ts'), `types entry must end with .d.ts, got "${typesPath}"`);
  });

  test('package.json exports["."].types resolves to existing .d.ts file', () => {
    const pkg = readPkg();
    const typesPath = pkg.exports?.['.']?.types ?? pkg.types;
    const resolved = resolveInLane(typesPath);
    assert.ok(statSync(resolved).isFile(), `exports["."].types "${typesPath}" does not exist at ${resolved}`);
    assert.ok(typesPath.endsWith('.d.ts'), `exports["."].types must end with .d.ts, got "${typesPath}"`);
  });

  test('quickstart.js imports only shipped files (no .ts source imports)', () => {
    const quickstartPath = resolveInLane('quickstart.js');
    const content = readFileSync(quickstartPath, 'utf-8');
    // Should not import .ts files (won't exist in clean install)
    assert.ok(!content.includes('.ts\'') && !content.includes('.ts"'),
      `quickstart.js contains .ts imports which won't exist in clean install: ${content.match(/from\s+['"][^'"]*\.ts['"]/g)?.join(', ')}`);
    // Should import from dist/ (compiled output that IS shipped)
    // Either from dist/ or from package name (which resolves to dist/src/index.js via exports)
    // Current bug: imports './src/validate.ts'
  });

  // Heavy clean-room test — packs tarball, installs in temp, imports & runs quickstart
  test('clean-room: tarball installs and package imports + quickstart runs', { timeout: 180000 }, () => {
    const workDir = join(tmpdir(), `aq-cbom-cleanroom-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(workDir, { recursive: true });

    try {
      // 1. Pack the tarball from lane root
      const packResult = execFileSync('npm', ['pack', '--pack-destination', workDir], {
        cwd: LANE_ROOT,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const tarballName = packResult.trim().split('\n').pop()?.trim();
      assert.ok(tarballName, 'npm pack produced no output');
      const tarballPath = join(workDir, tarballName);

      // 2. Create a consumer dir and install the tarball
      const consumerDir = join(workDir, 'consumer');
      mkdirSync(consumerDir, { recursive: true });
      writeFileSync(join(consumerDir, 'package.json'), JSON.stringify({ name: 'consumer', private: true }, null, 2));

      execFileSync('npm', ['install', tarballPath], {
        cwd: consumerDir,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      // 3. Import the package and assert key exports are functions
      const importScript = `
        import { validateCcbom, CCF_LEVELS, fieldRegistry } from '@pqblocks/aq-cbom-ccf';
        console.log('validateCcbom:', typeof validateCcbom);
        console.log('CCF_LEVELS:', typeof CCF_LEVELS);
        console.log('fieldRegistry:', typeof fieldRegistry);
        if (typeof validateCcbom !== 'function') throw new Error('validateCcbom not a function');
        if (!CCF_LEVELS) throw new Error('CCF_LEVELS missing');
        if (!fieldRegistry) throw new Error('fieldRegistry missing');
        console.log('OK: package imports correctly');
      `;
      execFileSync('node', ['--input-type=module', '-e', importScript], {
        cwd: consumerDir,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      // 4. Run quickstart.js from installed package and assert it exits 0 (valid sample)
      // quickstart.js is shipped as a root file, but npm installs it under node_modules/@pqblocks/aq-cbom-ccf/
      const quickstartPath = join(consumerDir, 'node_modules', '@pqblocks', 'aq-cbom-ccf', 'quickstart.js');
      execFileSync('node', [quickstartPath], {
        cwd: consumerDir,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

    } finally {
      // Cleanup
      try { rmSync(workDir, { recursive: true, force: true }); } catch {}
    }
  });
});