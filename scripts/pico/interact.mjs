// `accessibility` and `interact`, over `pico-cli interact`: the CLI's generic
// Android accessibility path. It reads the ROM's `uiautomator spatial` service,
// so it sees the app's 2D panel (React Native views), not Viro's GL scene.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  EXIT,
  PicoError,
  deviceSerial,
  failed,
  insideCwd,
  ok,
  packageId,
  usageError,
} from './core.mjs';
import { screenshot } from './image.mjs';

const SPATIAL_ONLY = {
  contract:
    '`pico-cli accessibility contract|inventory|project-audit|runtime-audit` author and verify a Contract for PICO Spatial SDK Entities and Attachments',
  scene:
    '`pico-cli scene-inspector` attaches to a debuggable Spatial SDK app and reads its Entity/Component data',
};
function spatialOnly(feature) {
  return new PicoError(
    EXIT.UNSUPPORTED,
    'unsupported-for-expo-viro',
    `${SPATIAL_ONLY[feature]}. This app renders through Viro/OpenXR and has neither. Run it in a separate native Spatial SDK project; the skills for that are the "native-spatial-sdk" profile in scripts/pico/skills-manifest.json. See docs/PICO-CLI-AUTOMATION.md.`,
    { feature, profile: 'native-spatial-sdk' }
  );
}

const query = (ctx, serial, app, extra = []) =>
  ctx.cli([
    'interact',
    'query',
    '--package',
    app,
    '--device',
    serial,
    ...extra,
    '--format',
    'json',
  ]);

// A control the user can act on needs a name a screen reader can speak.
export function auditControls(data) {
  const controls = data?.controls ?? [];
  const findings = [];
  const unlabeled = controls.filter((control) => control.actions?.length && !control.name?.trim());
  if (unlabeled.length)
    findings.push({
      rule: 'unlabeled-interactive',
      count: unlabeled.length,
      nodes: unlabeled.map((control) => ({ node: control.node, role: control.role })),
    });
  if (controls.length === 0) findings.push({ rule: 'no-accessible-controls', count: 1, nodes: [] });
  if (data?.partial) findings.push({ rule: 'partial-tree', count: 1, nodes: [] });
  return { controls: controls.length, content: data?.content?.length ?? 0, findings };
}

export const accessibility = {
  summary: 'Read the panel accessibility tree and flag unlabeled interactive elements',
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    mode: { type: 'string' },
  },
  usage: `  --device SERIAL   Required
  --package ID      Defaults to com.example.expopico. The app must be in the foreground.
  --mode MODE       tree (default). contract and scene are Spatial SDK only and return
                    unsupported-for-expo-viro with exit 6.
Rules: unlabeled-interactive, no-accessible-controls, partial-tree. Any finding exits 1.`,
  run(args, ctx) {
    const mode = args.mode ?? 'tree';
    if (SPATIAL_ONLY[mode]) throw spatialOnly(mode);
    if (mode !== 'tree') throw usageError(`--mode must be tree, contract or scene: ${mode}`);
    const serial = deviceSerial(args.device);
    const app = packageId(args.package);
    const result = query(ctx, serial, app);
    if (result.dry) return ok([], {});
    const audit = auditControls(result.data);
    const summary = [
      `${audit.controls} controls and ${audit.content} content nodes in ${app}`,
      ...audit.findings.map(
        (f) =>
          `${f.rule} x${f.count}${f.nodes.length ? `: ${f.nodes.map((n) => `${n.role} ${n.node}`).join(', ')}` : ''}`
      ),
    ];
    return audit.findings.length
      ? failed('accessibility-findings', summary, audit)
      : ok(summary, audit);
  },
};

const STEP_KINDS = ['tap', 'type', 'wait', 'assertText', 'screenshot'];
// The argument name is the one `interact query` publishes for the set_text action.
const SET_TEXT_ARGUMENT = 'ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE';

export function validateScript(script) {
  if (!Array.isArray(script?.steps) || script.steps.length === 0)
    throw usageError('The script needs a non-empty "steps" array');
  return script.steps.map((step, index) => {
    const kinds = Object.keys(step ?? {}).filter((key) => STEP_KINDS.includes(key));
    const where = `steps[${index}]`;
    if (kinds.length !== 1 || Object.keys(step).length !== 1)
      throw usageError(`${where} must have exactly one of: ${STEP_KINDS.join(', ')}`);
    const [kind] = kinds;
    const value = step[kind];
    const text = (v) => typeof v === 'string' && v.length > 0 && !v.startsWith('-');
    if (kind === 'wait' && !(Number.isInteger(value) && value >= 0 && value <= 60000))
      throw usageError(`${where}.wait must be milliseconds from 0 to 60000`);
    if (kind === 'assertText' && !text(value)) throw usageError(`${where}.assertText must be text`);
    if (kind === 'screenshot' && !(text(value) && /^[\w.-]+\.png$/.test(value)))
      throw usageError(`${where}.screenshot must be a .png file name`);
    if (kind === 'tap' && !(text(value?.text) && (value.role === undefined || text(value.role))))
      throw usageError(`${where}.tap needs "text" and an optional "role"`);
    if (kind === 'type' && !(text(value?.text) && typeof value.value === 'string'))
      throw usageError(`${where}.type needs "text" (the field's label) and "value"`);
    return { kind, value };
  });
}

export const interact = {
  summary: 'Run a scripted interaction: tap, type, wait, assertText, screenshot',
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    script: { type: 'string' },
    out: { type: 'string' },
  },
  usage: `  --device SERIAL   Required
  --package ID      Defaults to com.example.expopico
  --script FILE     JSON: {"steps":[{"tap":{"text":"Enter scene","role":"Button"}},
                    {"type":{"text":"Room code","value":"abc"}},{"wait":500},
                    {"assertText":"Lobby"},{"screenshot":"lobby.png"}]}
  --out DIR         Screenshot directory, default artifacts/pico-interact
Stops at the first failing step. A failed assertText exits 1.`,
  run(args, ctx) {
    const serial = deviceSerial(args.device);
    const app = packageId(args.package);
    if (!args.script) throw usageError('--script FILE is required');
    const file = path.resolve(ctx.cwd, args.script);
    if (!existsSync(file)) throw usageError(`--script not found: ${file}`);
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      throw usageError(`--script is not JSON: ${error.message}`);
    }
    const steps = validateScript(parsed);
    const outDir = insideCwd(args.out ?? 'artifacts/pico-interact', '--out', ctx.cwd);
    const act = (target, action, extra = []) =>
      ctx.cli([
        'interact',
        'act',
        '--package',
        app,
        '--device',
        serial,
        '--text',
        target.text,
        ...(target.role ? ['--role', target.role] : []),
        '--action',
        action,
        ...extra,
        '--format',
        'json',
      ]);
    const results = [];
    for (const [index, { kind, value }] of steps.entries()) {
      const record = { index, kind, status: 'ok' };
      results.push(record);
      if (kind === 'wait') ctx.sleep(value);
      else if (kind === 'tap') act(value, 'click');
      else if (kind === 'type')
        act(value, 'set_text', [
          '--arguments',
          JSON.stringify({ [SET_TEXT_ARGUMENT]: value.value }),
        ]);
      else if (kind === 'screenshot') {
        const shot = screenshot.run(
          { device: serial, out: path.join(outDir, value), replace: true, 'allow-blank': true },
          ctx
        );
        record.file = shot.data?.file;
      } else {
        const found = query(ctx, serial, app, ['--text', value]);
        const matches =
          found.data?.total ??
          (found.data?.controls?.length ?? 0) + (found.data?.content?.length ?? 0);
        if (!found.dry && matches === 0) {
          record.status = 'failed';
          const summary = results.map((r) => `${r.status} ${r.index} ${r.kind}`);
          return failed('assertion-failed', [...summary, `text not found on screen: "${value}"`], {
            steps: results,
          });
        }
      }
    }
    return ok([`${results.length} steps passed`], { steps: results });
  },
};
