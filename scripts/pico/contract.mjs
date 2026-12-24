// Every PICO CLI subcommand and flag the automation layer passes. Two tests read
// this table: automation.test.mjs checks that no command builds an argv outside
// it, and contract.test.mjs runs the pinned CLI's --help for each row and fails
// when a subcommand or flag is gone.
export const CLI_CONTRACT = [
  { path: [], flags: ['--version'] },
  { path: ['doctor'], flags: ['--format'] },
  { path: ['device', 'list'], flags: ['--format'] },
  { path: ['device', 'info'], flags: ['--device', '--format'] },
  { path: ['device', 'props'], flags: ['--device', '--filter', '--format'] },
  { path: ['project', 'detect'], flags: ['--project', '--format'] },
  { path: ['project', 'compat'], flags: ['--dir', '--format'] },
  { path: ['app', 'install'], flags: ['--device', '--replace', '--format'] },
  { path: ['app', 'launch'], flags: ['--device', '--activity', '--format'] },
  { path: ['app', 'info'], flags: ['--device', '--format'] },
  { path: ['app', 'logcat'], flags: ['--device', '--package', '--lines', '--level', '--format'] },
  { path: ['log'], flags: ['--device', '--lines', '--level', '--buffer', '--format'] },
  {
    path: ['capture', 'screenshot'],
    flags: ['--device', '--out', '--replace', '--spatial', '--size', '--text', '--format'],
  },
  // perf, accessibility and interact
  { path: ['interact', 'query'], flags: ['--package', '--device', '--text', '--format'] },
  {
    path: ['interact', 'act'],
    flags: ['--package', '--device', '--text', '--role', '--action', '--arguments', '--format'],
  },
  // `--format json` is a perf-wide option, listed once in `perf --help`.
  { path: ['perf'], flags: ['--format'] },
  { path: ['perf', 'doctor', 'check'], flags: ['--tool'] },
  { path: ['perf', 'trace', 'record'], flags: ['--device', '--package', '--duration', '--output'] },
  { path: ['perf', 'daemon', 'status'], flags: [] },
  { path: ['perf', 'daemon', 'start'], flags: [] },
  { path: ['perf', 'daemon', 'stop'], flags: [] },
  { path: ['perf', 'trace', 'load'], flags: ['--spatial-diagnose'] },
  {
    path: ['perf', 'trace', 'analysis', 'frame.appOverview'],
    flags: ['--session', '--package', '--fps'],
  },
  { path: ['perf', 'session', 'close'], flags: [] },
  // emulator
  { path: ['emulator', 'list'], flags: ['--format'] },
  { path: ['emulator', 'status'], flags: ['--adb-device', '--format'] },
  { path: ['emulator', 'start'], flags: ['--avd', '--format'] },
  { path: ['emulator', 'stop'], flags: ['--avd', '--adb-device', '--yes', '--format'] },
  { path: ['emulator', 'log'], flags: ['--last', '--format'] },
  { path: ['emulator', 'config', 'get', 'background'], flags: ['--format'] },
  { path: ['emulator', 'config', 'get', 'quality'], flags: ['--avd', '--format'] },
  { path: ['emulator', 'config', 'set', 'background'], flags: ['--format'] },
  { path: ['emulator', 'config', 'set', 'quality'], flags: ['--avd', '--yes', '--format'] },
  { path: ['emulator', 'config', 'reset', 'background'], flags: ['--format'] },
  { path: ['emulator', 'input', 'status'], flags: ['--format'] },
  { path: ['emulator', 'input', 'mode'], flags: ['--format'] },
  { path: ['emulator', 'input', 'tap'], flags: ['--source', '--hand', '--x', '--y', '--format'] },
  { path: ['emulator', 'input', 'drag'], flags: ['--source', '--hand', '--format'] },
  // app functions. `shell` carries `cmd app_function execute-app-function`: the CLI
  // has no subcommand that invokes a third-party app's function.
  { path: ['app-function', 'list'], flags: ['--device', '--format'] },
  { path: ['shell'], flags: ['--device', '--command-file', '--format'] },
];

// The row whose path is the longest prefix of an argv.
export function contractFor(args) {
  return CLI_CONTRACT.filter(({ path }) => path.every((part, index) => args[index] === part)).sort(
    (a, b) => b.path.length - a.path.length
  )[0];
}
