import fs from 'fs';
import os from 'os';
import path from 'path';

import { buildPicoManifest } from '../plugin/src/withPicoAndroidManifest';
import {
  APP_FUNCTIONS_ASSET,
  APP_FUNCTION_SERVICE,
  applyAppFunctionsContract,
  buildAppFunctionsXml,
  syncAppFunctionsAsset,
} from '../plugin/src/withPicoAppFunctions';
import { resolveOptions } from './support/picoOptions';

const services = (manifest: ReturnType<typeof buildPicoManifest>): any[] =>
  (manifest.manifest.application?.[0] as any)?.service ?? [];

describe('appFunctions option', () => {
  it('defaults to no functions and enables a declared one by default', () => {
    expect(resolveOptions().appFunctions).toEqual([]);
    expect(
      resolveOptions({
        appFunctions: [{ id: 'getRuntimeInfo' }, { id: 'scene.reset', enabledByDefault: false }],
      }).appFunctions
    ).toEqual([
      { id: 'getRuntimeInfo', enabledByDefault: true },
      { id: 'scene.reset', enabledByDefault: false },
    ]);
  });

  it.each([
    ['a non-array', { id: 'a' }, /must be an array/],
    ['a markup id', [{ id: 'a</function_id>' }], /\[0\]\.id must start with a letter/],
    ['a missing id', [{}], /\[0\]\.id/],
    ['a repeated id', [{ id: 'a' }, { id: 'a' }], /\[1\]\.id repeats "a"/],
    [
      'a non-boolean flag',
      [{ id: 'a', enabledByDefault: 'yes' }],
      /enabledByDefault must be a boolean/,
    ],
    ['an unknown key', [{ id: 'a', schema: 'x' }], /unknown keys: schema/],
  ])('rejects %s', (_label, appFunctions, message) => {
    expect(() => resolveOptions({ appFunctions: appFunctions as any })).toThrow(message);
  });
});

describe('generated manifest and asset', () => {
  const functions = resolveOptions({
    appFunctions: [{ id: 'getRuntimeInfo' }, { id: 'scene.reset', enabledByDefault: false }],
  }).appFunctions;

  it('declares one system-only AppFunctionService that names the asset', () => {
    const manifest = buildPicoManifest(resolveOptions());
    applyAppFunctionsContract(manifest, functions);
    applyAppFunctionsContract(manifest, functions);
    expect(services(manifest)).toEqual([
      {
        $: {
          'android:name': APP_FUNCTION_SERVICE,
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_APP_FUNCTION_SERVICE',
        },
        property: [
          {
            $: { 'android:name': 'android.app.appfunctions', 'android:value': APP_FUNCTIONS_ASSET },
          },
        ],
        'intent-filter': [
          { action: [{ $: { 'android:name': 'android.app.appfunctions.AppFunctionService' } }] },
        ],
      },
    ]);
  });

  it('removes the service when the option is emptied and keeps other services', () => {
    const manifest = buildPicoManifest(resolveOptions());
    const application = manifest.manifest.application as any[];
    if (application.length === 0) application.push({ $: {} });
    application[0].service = [{ $: { 'android:name': '.Other' } }];
    applyAppFunctionsContract(manifest, functions);
    expect(services(manifest)).toHaveLength(2);
    applyAppFunctionsContract(manifest, []);
    expect(services(manifest)).toEqual([{ $: { 'android:name': '.Other' } }]);
  });

  it('writes the tags the Android 16 indexer reads, for every function', () => {
    expect(buildAppFunctionsXml(functions)).toBe(
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<appfunctions>',
        '  <appfunction>',
        '    <function_id>getRuntimeInfo</function_id>',
        '    <enabled_by_default>true</enabled_by_default>',
        '    <id>getRuntimeInfo</id>',
        '    <enabledByDefault>true</enabledByDefault>',
        '  </appfunction>',
        '  <appfunction>',
        '    <function_id>scene.reset</function_id>',
        '    <enabled_by_default>false</enabled_by_default>',
        '    <id>scene.reset</id>',
        '    <enabledByDefault>false</enabledByDefault>',
        '  </appfunction>',
        '</appfunctions>',
        '',
      ].join('\n')
    );
  });

  it('writes the asset into the flavor source set and deletes it when emptied', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pico-appfn-'));
    try {
      const file = syncAppFunctionsAsset(dir, functions);
      expect(file).toBe(path.join(dir, 'assets', APP_FUNCTIONS_ASSET));
      expect(fs.readFileSync(file, 'utf8')).toBe(buildAppFunctionsXml(functions));
      syncAppFunctionsAsset(dir, []);
      expect(fs.existsSync(file)).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
