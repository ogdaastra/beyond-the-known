/**
 * Asset hygiene: allowed formats, naming, per-file and total size caps.
 * Azure Static Web Apps (free plan) caps the whole deployed app at 250 MB, so assets are
 * budgeted well below that. See docs/technical/PERFORMANCE.md.
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, repoRoot } from './fs-utils';

const MB = 1024 * 1024;
const MAX_FILE_BYTES = 8 * MB;
const MAX_TOTAL_BYTES = 150 * MB;

const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  models: ['.glb'],
  textures: ['.ktx2', '.png', '.jpg', '.webp'],
  shaders: ['.glsl', '.vert', '.frag'],
  audio: ['.ogg', '.mp3', '.m4a', '.wav'],
};
const ALWAYS_ALLOWED = ['.md', '.json', '.txt', '.gitkeep'];
const NAME_RE =
  /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\.[a-z0-9]+)+$|^\.gitkeep$|^README\.md$|^CREDITS\.md$/;

const problems: string[] = [];
let total = 0;

for (const file of listFiles('assets')) {
  const bytes = statSync(join(repoRoot, file)).size;
  total += bytes;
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
  if (bytes > MAX_FILE_BYTES)
    problems.push(
      `${file}: ${(bytes / MB).toFixed(1)} MB exceeds the ${MAX_FILE_BYTES / MB} MB per-file cap`,
    );
  if (ext === '.wav' && bytes > 1 * MB)
    problems.push(`${file}: WAV files over 1 MB must be compressed (.ogg/.m4a)`);
}

if (total > MAX_TOTAL_BYTES) {
  problems.push(
    `assets/ totals ${(total / MB).toFixed(1)} MB, over the ${MAX_TOTAL_BYTES / MB} MB budget`,
  );
}

if (problems.length > 0) {
  console.error('Asset problems:\n' + problems.map((p) => `  ✖ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Assets OK (${(total / MB).toFixed(2)} MB).`);
