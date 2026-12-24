// Shared by the automation tests. Nothing here starts the PICO CLI: `runner`
// answers with payloads from fixtures/.
//   fixtures/recorded.json       real `@picoxr/pico-cli@1.0.0` output, no device attached
//   fixtures/mocked-device.json  the real CLI driven by a scripted fake `adb`. Payload
//                                shapes are the CLI's; the device content is invented.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './core.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));
export const recorded = fixture('recorded.json');
export const mocked = fixture('mocked-device.json');
export const SERIAL = 'PA9410MGJ1234567';

// The PICO CLI argv is whatever follows the pinned package name.
const cliArgs = (args) => args.slice(args.findIndex((arg) => arg.startsWith('@picoxr/')) + 1);
// Answers a PICO CLI call with the first fixture whose key prefixes the argv.
export function runner(replies, other = () => ({ status: 0, stdout: '', stderr: '' })) {
  const seen = [];
  const run = (command, args) => {
    if (!args.some((arg) => arg.startsWith('@picoxr/'))) return other(command, args);
    const argv = cliArgs(args);
    seen.push(argv);
    const key = Object.keys(replies).find((candidate) => argv.join(' ').startsWith(candidate));
    assert.ok(key, `unexpected PICO CLI call: ${argv.join(' ')}`);
    const payload = replies[key];
    if (typeof payload === 'string') return { status: 0, stdout: payload, stderr: '' };
    const failure = payload.tool_status === 'FAILED' || payload.success === false;
    return { status: failure ? 3 : 0, stdout: JSON.stringify(payload), stderr: '' };
  };
  return { run, seen };
}
export const tmp = (t) => {
  const dir = mkdtempSync(path.join(ROOT, 'pico-automation-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
