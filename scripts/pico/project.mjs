// `project`: wrap `project detect` and `project compat` as validation, and refuse
// the one CLI workflow that would rewrite this repository as a Spatial SDK app.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { EXIT, PicoError, ROOT, failed, ok, usageError } from './core.mjs';

const REFUSAL = `This repository is an Expo + React Native + Viro/OpenXR app, not a native PICO Spatial SDK or Unity project.
\`pico-cli project configure\` installs a platform plugin and Knowledge selection for those project types and
would point agents at Spatial-only workflows that cannot build or validate Viro's scene graph.
Use a separate checkout for a Spatial SDK project. See docs/PICO-CLI-AUTOMATION.md.`;

export const project = {
  summary: 'Validate the repository with `project detect` and `project compat`',
  options: { platform: { type: 'string' }, 'gradle-dir': { type: 'string' } },
  positionals: true,
  usage: `  --gradle-dir DIR   Gradle root for \`project compat\`, default example/android (run a prebuild first)
\`yarn pico:project configure ...\` is refused with exit 6.`,
  run(args, ctx) {
    const [action = 'check', ...rest] = args._;
    if (action === 'configure' || args.platform)
      throw new PicoError(EXIT.UNSUPPORTED, 'unsupported-for-expo-viro', REFUSAL, {
        refused: `project configure${args.platform ? ` --platform ${args.platform}` : ''}`,
      });
    if (action !== 'check' || rest.length)
      throw usageError(`Unknown project action: ${args._.join(' ')}`);

    const detect = ctx.cli(['project', 'detect', '--project', ROOT, '--format', 'json']);
    const platform = detect.data?.platform ?? 'unknown';
    const configured = detect.data?.configured?.platforms ?? [];
    const checks = [
      {
        id: 'not-a-spatial-project',
        pass: detect.dry || (!['spatial', 'unity'].includes(platform) && configured.length === 0),
        detail: `project detect reports platform "${platform}", configured platforms: ${configured.join(', ') || 'none'}`,
      },
    ];

    // `project compat` compares a Gradle project's PICO Spatial SDK series with
    // installed tools and the ROM. Its findings are reported as the CLI gives
    // them; `missing` means it found no Spatial SDK series to compare, which is
    // the expected answer for a Viro/OpenXR app and is not a failure here.
    const gradleDir = path.resolve(ROOT, args['gradle-dir'] ?? 'example/android');
    let compat = {
      status: 'skipped',
      detail: `${gradleDir} has no settings.gradle; run yarn example:prebuild:android`,
    };
    if (
      ctx.dryRun ||
      ['settings.gradle', 'settings.gradle.kts'].some((f) => existsSync(path.join(gradleDir, f)))
    ) {
      const result = ctx.cli(['project', 'compat', '--dir', gradleDir, '--format', 'json'], {
        allowFail: true,
      });
      if (!result.dry && !result.data)
        throw new PicoError(
          EXIT.CLI_FAILED,
          'cli-failed',
          `pico-cli project compat failed: ${result.message}`
        );
      const findings = result.data?.checks ?? [];
      const blocking = findings.filter(
        (finding) => !['ok', 'pass', 'missing', 'skipped'].includes(finding.status)
      );
      compat = {
        status: result.ok ? 'pass' : blocking.length ? 'fail' : 'not-applicable',
        findings,
      };
      checks.push({
        id: 'compat',
        pass: blocking.length === 0,
        detail:
          findings.map((f) => `${f.dimension}/${f.phase} ${f.status}: ${f.message}`).join(' | ') ||
          'no findings',
      });
    }
    const summary = [
      ...checks.map((check) => `${check.pass ? 'pass' : 'fail'} ${check.id}: ${check.detail}`),
      ...(compat.status === 'skipped' ? [`skip compat: ${compat.detail}`] : []),
    ];
    const data = { platform, configuredPlatforms: configured, compat, checks };
    return checks.every((check) => check.pass)
      ? ok(summary, data)
      : failed('project-check-failed', summary, data);
  },
};
