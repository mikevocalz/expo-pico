import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..', '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

describe('controllers', () => {
  const scenes = tsxFiles(SRC).filter((f) => /<ViroScene[\s>]/.test(readFileSync(f, 'utf8')));

  it('finds every Viro scene in the app', () => {
    expect(scenes.length).toBeGreaterThanOrEqual(4);
  });

  it.each(scenes.map((f) => [f.slice(SRC.length + 1)]))('%s mounts the controller', (rel) => {
    const source = readFileSync(join(SRC, rel), 'utf8');
    expect(source).toMatch(/<XrController \/>/);
  });

  it('cannot be hidden by a scene', () => {
    const input = readFileSync(join(SRC, 'scene', 'xrInput.tsx'), 'utf8');
    expect(input).toMatch(/<ViroController reticleVisibility controllerVisibility \/>/);
    for (const f of tsxFiles(SRC)) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/<XrController [^/]/);
    }
  });
});
