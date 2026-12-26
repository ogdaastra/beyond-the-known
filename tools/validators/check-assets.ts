/** Asset hygiene: allowed formats and naming. */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, repoRoot } from './fs-utils';

const MB = 1024 * 1024;

const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  models: ['.glb'],
  textures: ['.ktx2', '.png', '.jpg', '.webp'],
  shaders: ['.glsl', '.vert', '.frag'],
  film: ['.webm'],
  audio: ['.ogg', '.mp3', '.m4a', '.wav'],
};
const ALWAYS_ALLOWED = ['.md', '.json', '.txt', '.gitkeep'];
const NAME_RE =
  /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\.[a-z0-9]+)+$|^\.gitkeep$|^README\.md$|^CREDITS\.md$/;

const problems: string[] = [];
let total = 0;

for (const file of listFiles('assets')) {
  total += statSync(join(repoRoot, file)).size;
  const parts = file.split('/');
  const name = parts[parts.length - 1] ?? '';
  const folder = parts[1] ?? '';
  const ext = name === '.gitkeep' ? '.gitkeep' : name.slice(name.lastIndexOf('.')).toLowerCase();
  if (parts.length > 2 && !ALWAYS_ALLOWED.includes(ext)) {
    const allowed = ALLOWED[folder];
    if (!allowed) problems.push(`${file}: unknown asset folder "${folder}"`);
    else if (!allowed.includes(ext))
      problems.push(
        `${file}: "${ext}" is not allowed in assets/${folder} (allowed: ${allowed.join(', ')})`,
      );
  }
  if (!NAME_RE.test(name))
    problems.push(`${file}: file names must be lowercase kebab-case or snake_case`);
}

if (problems.length > 0) {
  console.error('Asset problems:\n' + problems.map((p) => `  ✖ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Assets OK (${(total / MB).toFixed(2)} MB).`);
