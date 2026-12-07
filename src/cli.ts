#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * Command-line interface for @pqblocks/aq-cbom-ccf.
 *
 * Usage:
 *   aq-cbom-ccf validate --bom <path> [--level L1|L2|L3|L4|L5|L6|all] [--format json|sarif]
 *
 * Exit codes:
 *   0  CBOM is conformant at the target level
 *   1  CBOM is not conformant, OR a parameter is invalid, OR the registry
 *      cannot be loaded, OR the input file cannot be read
 *
 * The CLI writes the report to stdout as JSON (default) or SARIF, and a
 * human-readable diagnostic to stderr when a parameter is invalid.
 */

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateCcbom, validateCcbomWithFormat } from './validate.ts';
import type { CCFLevel } from './registry.ts';
import type { CcbomReport } from './types.ts';

const VALID_LEVELS: readonly CCFLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'all'];

export interface ParsedArgs {
  command: string | null;
  bomPath: string | null;
  level: CCFLevel;
  format: 'json' | 'sarif';
  help: boolean;
}

/**
 * Parse argv into a structured {@link ParsedArgs}.
 *
 * Throws on unknown flags, missing values, or invalid `--level` / `--format`
 * values. The caller is responsible for turning the throw into a user-facing
 * error message and exit code.
 *
 * @param argv The raw argv slice (without `node` and the script path).
 * @returns The parsed arguments.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    command: null,
    bomPath: null,
    level: 'L3',
    format: 'json',
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
      continue;
    }
    if (arg === '--bom') {
      parsed.bomPath = argv[++i] ?? null;
      continue;
    }
    if (arg === '--level') {
      const value = argv[++i];
      if (!value || !VALID_LEVELS.includes(value as CCFLevel)) {
        throw new Error('--level must be one of L1, L2, L3, L4, L5, L6, or all');
      }
      parsed.level = value as CCFLevel;
      continue;
    }
    if (arg === '--format') {
      const value = argv[++i];
      if (value !== 'json' && value !== 'sarif') {
        throw new Error('--format must be one of json or sarif');
      }
      parsed.format = value;
      continue;
    }
    if (!parsed.command && !arg.startsWith('-')) {
      parsed.command = arg;
      continue;
    }
    throw new Error(`unexpected argument: ${arg}`);
  }
  if (parsed.command !== null && parsed.command !== 'validate') {
    throw new Error(`unknown command "${parsed.command}" — only "validate" is supported`);
  }
  return parsed;
}

const HELP_TEXT = `
@pqblocks/aq-cbom-ccf — validate a CBOM against the Applied Quantum CBOM Profile
and the CCF Conformance Statement.

Usage:
  aq-cbom-ccf validate --bom <path> [--level L1|L2|L3|L4|L5|L6|all] [--format json|sarif]

Options:
  --bom <path>     Path to a CycloneDX 1.6/1.7 CBOM JSON file (required).
  --level <lvl>    Target CCF conformance level. One of L1..L6 or "all".
                   Defaults to L3.
  --format <fmt>   Output format: "json" (default) or "sarif".
  --help, -h       Show this help text.

Exit codes:
  0  CBOM is conformant at the target level.
  1  CBOM is not conformant, or a parameter is invalid, or the input is unreadable.
`.trim();

/**
 * The CLI entry point.
 *
 * Returns the process exit code. The caller (the `main()` guard at the
 * bottom of this file, or a test that imports this function directly) is
 * responsible for passing it to `process.exit`.
 *
 * @param argv The raw argv slice.
 * @param io   Optional IO overrides for testing.
 * @returns The exit code.
 */
export function main(
  argv: string[],
  io: {
    stdout?: (chunk: string) => void;
    stderr?: (chunk: string) => void;
    readFile?: (path: string) => string;
  } = {},
): number {
  const stdout = io.stdout ?? ((chunk: string) => process.stdout.write(chunk));
  const stderr = io.stderr ?? ((chunk: string) => process.stderr.write(chunk));
  const readFile = io.readFile ?? ((path: string) => readFileSync(path, 'utf-8'));

  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    stderr(`error: ${(err as Error).message}\n`);
    return 1;
  }

  if (parsed.help) {
    stdout(`${HELP_TEXT}\n`);
    return 0;
  }

  if (!parsed.bomPath) {
    stderr('error: --bom <path> is required\n');
    return 1;
  }

  let bom: unknown;
  try {
    bom = JSON.parse(readFile(parsed.bomPath));
  } catch (err) {
    stderr(`error: failed to read or parse --bom file: ${(err as Error).message}\n`);
    return 1;
  }

  if (parsed.format === 'sarif') {
    const sarif = validateCcbomWithFormat(bom, { level: parsed.level, format: 'sarif' });
    stdout(`${JSON.stringify(sarif, null, 2)}\n`);
    const report = validateCcbom(bom, { level: parsed.level });
    return report.exitCode;
  }

  const report: CcbomReport = validateCcbom(bom, { level: parsed.level });
  stdout(`${JSON.stringify(report, null, 2)}\n`);
  return report.exitCode;
}

// Only auto-run when invoked directly (or via npm bin symlink), not when imported by a test.
let isMain = false;
if (process.argv[1]) {
  try {
    isMain = realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    isMain = fileURLToPath(import.meta.url) === process.argv[1];
  }
}
if (isMain) {
  process.exit(main(process.argv.slice(2)));
}