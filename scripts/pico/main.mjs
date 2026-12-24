#!/usr/bin/env node
// Entry point for the PICO CLI automation layer: `node scripts/pico/main.mjs <command>`.
// Every command prints a text summary, or one JSON document with --json, and
// exits with a code from EXIT in core.mjs. See docs/PICO-CLI-AUTOMATION.md.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';
import { acceptance } from './acceptance.mjs';
import { appFunction } from './appfunction.mjs';
import { artifact } from './artifact.mjs';
import { EXIT, PicoError, createContext, parse } from './core.mjs';
import { build, devices, install, launch, run } from './device.mjs';
import { emulator } from './emulator.mjs';
import { env } from './env.mjs';
import { compare, screenshot } from './image.mjs';
import { accessibility, interact } from './interact.mjs';
import { logs } from './logs.mjs';
import { perf } from './perf.mjs';
import { project } from './project.mjs';

export const COMMANDS = {
  env,
  devices,
  project,
  build,
  install,
  launch,
  run,
  logs,
  screenshot,
  compare,
  perf,
  accessibility,
  interact,
  artifact,
  emulator,
  'app-function': appFunction,
  acceptance,
};

const EXIT_HELP = `Exit codes: 0 ok, 1 check failed or regression, 2 usage error, 3 environment not ready,
4 no, ambiguous or offline device, 5 PICO CLI failure, 6 unsupported for an Expo/Viro app or this ROM.`;

function help(name) {
  const command = COMMANDS[name];
  if (!command)
    return `Usage: node scripts/pico/main.mjs <command> [options]\n\n${Object.entries(COMMANDS)
      .map(([key, value]) => `  ${key.padEnd(14)} ${value.summary}`)
      .join(
        '\n'
      )}\n\nEvery command takes --json, --dry-run and --help. The PICO CLI is ${PICO_CLI_PACKAGE}.\n${EXIT_HELP}`;
  return `Usage: yarn pico:${name} [options]\n${command.summary}\n\n${command.usage}\n  --json            Print one JSON document instead of the text summary
  --dry-run         Print the commands that would run; start nothing\n${EXIT_HELP}`;
}

// Returns { exitCode, result }. Never throws: every failure becomes a typed result.
export function execute(argv, dependencies = {}) {
  const [name, ...rest] = argv;
  const command = COMMANDS[name];
  const base = { schema: 'expo-pico/pico-automation@1', command: name ?? null };
  if (!command) {
    const asked = !name || name === '--help' || name === '-h';
    return {
      exitCode: asked ? EXIT.OK : EXIT.USAGE,
      result: { ...base, ok: asked, status: asked ? 'help' : 'usage', summary: [help()] },
      text: asked ? help() : `Unknown command: ${name}\n${help()}`,
    };
  }
  let ctx;
  let outcome;
  let json = rest.includes('--json');
  const evidenceClass = command.evidenceClass?.(rest);
  try {
    const args = parse(rest, command.options, command.positionals);
    json = Boolean(args.json);
    if (args.help)
      return {
        exitCode: EXIT.OK,
        result: { ...base, ok: true, status: 'help', summary: [help(name)] },
        text: help(name),
      };
    ctx = createContext({ ...dependencies, dryRun: Boolean(args['dry-run']) });
    outcome = command.run(args, ctx);
    if (ctx.dryRun)
      outcome = {
        exit: EXIT.OK,
        status: 'dry-run',
        summary: ctx.calls.map((call) => `would run: ${call.tool} ${call.args.join(' ')}`),
        data: {},
      };
  } catch (error) {
    const known = error instanceof PicoError;
    outcome = {
      exit: known ? error.exit : EXIT.INTERNAL,
      status: known ? error.code : 'internal-error',
      summary: [],
      error: {
        code: known ? error.code : 'internal-error',
        message: error.message,
        details: error.details,
      },
    };
  }
  const result = {
    ...base,
    ok: outcome.exit === EXIT.OK,
    status: outcome.status,
    exitCode: outcome.exit,
    dryRun: Boolean(ctx?.dryRun),
    summary: outcome.summary ?? [],
    data: outcome.data ?? null,
    // Emulator results say so at the top level, on success, failure and dry run,
    // so nothing downstream can count them as hardware evidence.
    ...(evidenceClass ? { evidenceClass } : {}),
    ...(outcome.error ? { error: outcome.error } : {}),
    cli: ctx?.calls ?? [],
  };
  const text = [
    `pico:${name}: ${result.status} (exit ${result.exitCode})`,
    ...result.summary.map((line) => `  ${line}`),
    ...(outcome.error ? [`  ${outcome.error.message}`] : []),
  ].join('\n');
  return { exitCode: outcome.exit, result, text, json };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { exitCode, result, text, json } = execute(process.argv.slice(2));
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else (exitCode === EXIT.OK ? process.stdout : process.stderr).write(`${text}\n`);
  process.exitCode = exitCode;
}
