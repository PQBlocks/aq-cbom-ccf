// SPDX-License-Identifier: Apache-2.0
/**
 * @packageDocumentation
 * Command-line argument parsing for @pqblocks/aq-cbom-ccf.
 *
 * This module owns every detail of turning a raw `process.argv` slice into a
 * {@link ParsedArgs} value. It is deliberately pure: parsing never touches the
 * file system, the environment, or the process, so the entire surface can be
 * unit-tested without spawning the CLI.
 *
 * The grammar is intentionally small and strict — unknown flags are errors
 * rather than silently-ignored typos, because a silently-dropped `--level`
 * turns a security validation into a green lie.
 *
 * Grammar:
 *   <command>            currently only "validate"
 *   --bom <path>         required
 *   --level <L1..L6|all>
 *   --format <json|sarif>
 *   --help | -h
 */

/** The set of CCF levels the CLI accepts on `--level`, in order. */
export const VALID_LEVELS: readonly string[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'all'];

/** The set of output formats the CLI accepts on `--format`, in order. */
export const VALID_FORMATS: readonly string[] = ['json', 'sarif'];

/** The default target level when `--level` is omitted. */
export const DEFAULT_LEVEL = 'L3';

/** The default output format when `--format` is omitted. */
export const DEFAULT_FORMAT = 'json';

/** The only command the CLI understands. */
export const SUPPORTED_COMMANDS: readonly string[] = ['validate'];

/** The parsed, validated CLI arguments. */
export interface ParsedArgs {
  /** The sub-command (`validate`), or `null` when none was given. */
  command: string | null;
  /** The path to the CBOM file, or `null` when `--bom` was not supplied. */
  bomPath: string | null;
  /** The target CCF level. */
  level: string;
  /** The output format. */
  format: string;
  /** True when `--help` or `-h` was supplied. */
  help: boolean;
}

/**
 * Structured description of a parsing failure.
 *
 * Thrown values are caught by the CLI's top-level guard and rendered to
 * stderr, so the message must name the offending flag, not just say
 * "invalid input".
 */
export class ArgvParseError extends Error {
  /** The flag the error is about, when one applies (`--level`, `--format`). */
  readonly flag: string | null;
  /** The value that was rejected, when one applies. */
  readonly value: unknown;

  constructor(message: string, options: { flag?: string; value?: unknown } = {}) {
    super(message);
    this.name = 'ArgvParseError';
    this.flag = options.flag ?? null;
    this.value = options.value ?? null;
  }
}

/**
 * Build the default {@link ParsedArgs} with every flag at its documented
 * default. Exposed for tests that want to assert the defaults table.
 */
export function defaultArgs(): ParsedArgs {
  return {
    command: null,
    bomPath: null,
    level: DEFAULT_LEVEL,
    format: DEFAULT_FORMAT,
    help: false,
  };
}

/**
 * Parse a raw argv slice into a validated {@link ParsedArgs}.
 *
 * @param argv The raw argv slice (without `node` and the script path).
 * @returns The parsed arguments.
 * @throws {ArgvParseError} on unknown flags, missing flag values, or invalid
 *   `--level` / `--format` values.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const parsed = defaultArgs();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
      continue;
    }

    if (arg === '--bom') {
      const value = argv[++i];
      if (value === undefined || value.length === 0) {
        throw new ArgvParseError('--bom requires a path argument', { flag: '--bom' });
      }
      parsed.bomPath = value;
      continue;
    }

    if (arg === '--level') {
      const value = argv[++i];
      if (value === undefined || !VALID_LEVELS.includes(value)) {
        throw new ArgvParseError(
          `--level must be one of ${VALID_LEVELS.join(', ')} (got ${value === undefined ? '<missing>' : JSON.stringify(value)})`,
          { flag: '--level', value },
        );
      }
      parsed.level = value;
      continue;
    }

    if (arg === '--format') {
      const value = argv[++i];
      if (value === undefined || !VALID_FORMATS.includes(value)) {
        throw new ArgvParseError(
          `--format must be one of ${VALID_FORMATS.join(', ')} (got ${value === undefined ? '<missing>' : JSON.stringify(value)})`,
          { flag: '--format', value },
        );
      }
      parsed.format = value;
      continue;
    }

    // First bare token is the command; anything after it that is neither a
    // flag nor a flag value is a duplicate command.
    if (!arg.startsWith('-') && parsed.command === null) {
      parsed.command = arg;
      continue;
    }

    if (arg.startsWith('-')) {
      throw new ArgvParseError(`unknown flag: ${arg}`, { flag: arg });
    }

    throw new ArgvParseError(`unexpected argument: ${arg}`, { value: arg });
  }

  if (parsed.command !== null && !SUPPORTED_COMMANDS.includes(parsed.command)) {
    throw new ArgvParseError(
      `unknown command "${parsed.command}" — only ${SUPPORTED_COMMANDS.map((c) => `"${c}"`).join(' ')} is supported`,
      { value: parsed.command },
    );
  }

  return parsed;
}

/**
 * Convert an {@link ArgvParseError} into the one-line stderr message the CLI
 * prints, prefixed with `error:`.
 */
export function formatArgvError(err: ArgvParseError): string {
  return `error: ${err.message}\n`;
}