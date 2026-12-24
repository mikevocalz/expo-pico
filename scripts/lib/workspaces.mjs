// Shared by the dependency tests under scripts/: the repo root and its workspaces.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
export const read = (file) => readFileSync(join(ROOT, file), 'utf8');
export const workspaces = readJson(join(ROOT, 'package.json')).workspaces.map((dir) => ({
  dir,
  manifest: readJson(join(ROOT, dir, 'package.json')),
}));
