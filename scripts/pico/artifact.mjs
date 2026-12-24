// `artifact`: is this APK the one the flavor is supposed to produce? Needs no device.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_APK, EXIT, PicoError, ROOT, failed, ok, usageError } from './core.mjs';

const LOADER = 'libopenxr_loader.so';
const META_ENTRIES = /"(com\.oculus|oculus\.|horizonos|com\.meta\.)[^"]*"/i;
const PICO_ENTRIES = /"(pvr\.|com\.pico|com\.pvr)[^"]*"/i;
// The same manifest rules .github/workflows/ci.yml greps for, per flavor. The
// 16 KB allowlist matches `yarn verify:apk:pico` and `yarn verify:apk:quest`.
const FLAVORS = {
  pico: {
    required: [
      'pvr.app.type',
      'expo.modules.pico.IMMERSIVE_ACTIVITY',
      'expo.modules.pico.PicoPanelActivity',
    ],
    forbidden: META_ENTRIES,
    allow: ['libpxrplatformloader4j.so'],
  },
  quest: { required: ['com.oculus.intent.category.2D'], forbidden: PICO_ENTRIES, allow: [] },
};
const XR_MODE_META = 'com.pico.xrMode';
const OPENXR_PERMISSIONS = [
  'org.khronos.openxr.permission.OPENXR',
  'org.khronos.openxr.permission.OPENXR_SYSTEM',
];

// Entry names from the ZIP central directory. No decompression, no dependency.
export function zipEntries(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0)
    throw new PicoError(EXIT.CHECK_FAILED, 'not-an-apk', 'No ZIP end-of-central-directory record');
  const count = buffer.readUInt16LE(end + 10);
  const names = [];
  let offset = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50)
      throw new PicoError(EXIT.CHECK_FAILED, 'not-an-apk', 'Corrupt ZIP central directory');
    const [name, extra, comment] = [28, 30, 32].map((field) => buffer.readUInt16LE(offset + field));
    names.push(buffer.toString('utf8', offset + 46, offset + 46 + name));
    offset += 46 + name + extra + comment;
  }
  return names;
}

function findAapt2(env) {
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
  const tools = sdk && path.join(sdk, 'build-tools');
  const versions = tools && existsSync(tools) ? readdirSync(tools) : [];
  const newest = versions
    .filter((version) => existsSync(path.join(tools, version, 'aapt2')))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .pop();
  if (!newest)
    throw new PicoError(
      EXIT.ENV_NOT_READY,
      'tool-missing',
      'aapt2 was not found under $ANDROID_HOME/build-tools. Install Android SDK build-tools.'
    );
  return path.join(tools, newest, 'aapt2');
}

// aapt2's text listing of the APK's binary manifest. A dry run plans the call.
export function dumpManifest(ctx, apk) {
  const args = ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apk];
  if (ctx.dryRun) return ctx.exec('aapt2', args).stdout;
  const dump = ctx.exec(findAapt2(ctx.env), args);
  if (dump.status !== 0)
    throw new PicoError(
      EXIT.CHECK_FAILED,
      'manifest-unreadable',
      `aapt2 exited ${dump.status}: ${dump.stderr.trim()}`
    );
  return dump.stdout;
}

// The android:value of the <meta-data> called `name` in a dumpManifest listing.
export function manifestMetaData(manifest, name) {
  const element = manifest
    .split(/^\s*E: /m)
    .find((block) => block.startsWith('meta-data') && block.includes(`="${name}"`));
  return (element && /:value\([^)]*\)="([^"]*)"/.exec(element)?.[1]) ?? null;
}

// The XR mode an APK was built for. The config plugin writes it into every
// build's manifest (MANIFEST_META.XR_MODE), so this reads the file itself and
// not the flag or environment variable the caller passed.
export const apkXrMode = (ctx, apk) => manifestMetaData(dumpManifest(ctx, apk), XR_MODE_META);

export const artifact = {
  summary: 'Verify a built APK: ABI, manifest declarations, OpenXR loader, 16 KB alignment',
  options: {
    apk: { type: 'string' },
    flavor: { type: 'string' },
    require: { type: 'string', multiple: true },
  },
  usage: `  --apk PATH       Defaults to ${DEFAULT_APK}
  --flavor NAME    pico (default) or quest
  --require NAME   Also require this manifest value, for example a permission; repeatable
Runs aapt2 and scripts/verify-16kb-alignment.py.`,
  run(args, ctx) {
    const flavor = args.flavor ?? 'pico';
    const rules = FLAVORS[flavor];
    if (!rules)
      throw usageError(`--flavor must be one of ${Object.keys(FLAVORS).join(', ')}: ${flavor}`);
    const apk = path.resolve(ROOT, args.apk ?? DEFAULT_APK);
    if (!apk.endsWith('.apk')) throw usageError(`--apk must be an APK: ${apk}`);
    const allow = rules.allow.flatMap((name) => ['--allow', name]);
    const aligned = () =>
      ctx.exec('python3', [path.join(ROOT, 'scripts/verify-16kb-alignment.py'), apk, ...allow]);
    if (ctx.dryRun) {
      dumpManifest(ctx, apk);
      aligned();
      return ok([], {});
    }
    if (!existsSync(apk))
      return failed('apk-missing', [`${apk} does not exist. Build it with: yarn pico:build`], {
        apk,
      });

    const checks = [];
    const add = (id, pass, detail) => checks.push({ id, pass, detail });
    const entries = zipEntries(readFileSync(apk));
    const abis = [
      ...new Set(entries.map((name) => /^lib\/([^/]+)\/.+\.so$/.exec(name)?.[1]).filter(Boolean)),
    ];
    const arm64 = entries.filter(
      (name) => name.startsWith('lib/arm64-v8a/') && name.endsWith('.so')
    );
    add(
      'abi-arm64-v8a',
      arm64.length > 0,
      `${arm64.length} arm64-v8a libraries; ABIs in the APK: ${abis.join(', ') || 'none'}`
    );

    const manifest = dumpManifest(ctx, apk);
    const declares = (value) => manifest.includes(`"${value}"`);
    const missing = [...rules.required, ...(args.require ?? [])].filter(
      (value) => !declares(value)
    );
    add(
      'manifest-required',
      missing.length === 0,
      missing.length ? `missing: ${missing.join(', ')}` : `declares ${rules.required.join(', ')}`
    );
    const foreign = rules.forbidden.exec(manifest)?.[0];
    add(
      'manifest-flavor-isolation',
      !foreign,
      foreign
        ? `declares another platform's entry ${foreign}`
        : 'no entries from the other headset platform'
    );

    // An OpenXR app needs a loader from somewhere: packaged in the APK, or the
    // system one, which Android 12+ only exposes when the manifest declares it.
    const bundled = arm64.includes(`lib/arm64-v8a/${LOADER}`);
    const declared = declares(LOADER);
    add(
      'openxr-loader',
      bundled || declared,
      `${LOADER}: ${bundled ? 'packaged' : 'not packaged'}, ${declared ? 'declared' : 'not declared'} with <uses-native-library>`
    );

    const alignment = aligned();
    add(
      '16kb-alignment',
      alignment.status === 0,
      alignment.status === 0
        ? 'every arm64-v8a library has 16 KB PT_LOAD alignment'
        : `${alignment.stdout}${alignment.stderr}`.trim().split('\n').slice(-5).join(' | ')
    );

    const info = { openxrPermissions: OPENXR_PERMISSIONS.filter(declares) };
    const summary = [
      ...checks.map((check) => `${check.pass ? 'pass' : 'fail'} ${check.id}: ${check.detail}`),
      `info OpenXR permissions declared: ${info.openxrPermissions.join(', ') || 'none'}`,
    ];
    const data = { apk, flavor, abis, checks, ...info };
    return checks.every((check) => check.pass)
      ? ok(summary, data)
      : failed('artifact-check-failed', summary, data);
  },
};
