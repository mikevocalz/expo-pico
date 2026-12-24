import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Read at build time (static export). Paths are relative to docs-site/, so every version the
// home page prints comes from the files the build itself uses.
const repo = join(process.cwd(), '..');
const text = (path: string) => readFileSync(join(repo, path), 'utf8');
const json = (path: string) => JSON.parse(text(path)) as Record<string, Record<string, string>>;

const bare = (range: string) => range.replace(/^[~^]/, '');
const first = (source: string, pattern: RegExp, what: string) => {
  const match = source.match(pattern);
  if (!match) throw new Error(`site-data: ${what} not found`);
  return match[1];
};

export interface Pins {
  expoSdk: string;
  reactNative: string;
  nitro: string;
  nitroNightly: string;
  reactViro: string;
  picoCli: string;
  spatialSdk: string;
}

export function pins(): Pins {
  const example = json('example/package.json').dependencies;
  const nitro = example['react-native-nitro-modules'];
  return {
    expoSdk: bare(example.expo).split('.')[0],
    reactNative: bare(example['react-native']),
    nitro,
    nitroNightly: first(nitro, /nightly\.(\d+)/, 'Nitro nightly number'),
    reactViro: bare(example['@reactvision/react-viro']),
    picoCli: first(
      json('package.json').scripts['pico:cli'],
      /@picoxr\/pico-cli@([\w.-]+)/,
      'PICO CLI pin'
    ),
    spatialSdk: first(
      text('packages/expo-pico-spatial/plugin/src/withPicoSpatialSdkRuntime.ts'),
      /SPATIAL_SDK_VERSION = '([^']+)'/,
      'PICO Spatial SDK version'
    ),
  };
}
