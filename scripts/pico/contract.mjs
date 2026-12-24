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
];

// The row whose path is the longest prefix of an argv.
export function contractFor(args) {
  return CLI_CONTRACT.filter(({ path }) => path.every((part, index) => args[index] === part)).sort(
    (a, b) => b.path.length - a.path.length
  )[0];
}
