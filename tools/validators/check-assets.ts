/** Asset hygiene: allowed formats, naming, and sounds that are clear enough. */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles, repoRoot } from './fs-utils';

const MB = 1024 * 1024;

const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  models: ['.glb'],
  textures: ['.ktx2', '.png', '.jpg', '.webp'],
  shaders: ['.glsl', '.vert', '.frag'],
  film: ['.webm'],
  ears: ['.bin'],
  audio: ['.ogg', '.mp3', '.m4a', '.wav'],
};
const ALWAYS_ALLOWED = ['.md', '.json', '.txt', '.gitkeep'];
const NAME_RE =
  /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\.[a-z0-9]+)+$|^\.gitkeep$|^README\.md$|^CREDITS\.md$/;

/** Kilobits a second for each side. At half of this, water and hiss begin to sound crushed. */
const CLEAR = 90;
/** Older than this rule. Its original is on Wikimedia Commons, which refuses downloads from a cloud. */
const COARSE = ['assets/audio/story-air.ogg'];

/** What makes a sound file too coarse, read from the first and last page of it. */
function coarse(bytes: Buffer): string | null {
  const head = bytes.indexOf('OpusHead');
  if (head < 0) return 'is not Opus';
  const samples = Number(bytes.readBigInt64LE(bytes.lastIndexOf('OggS') + 6));
  const sides = bytes.readUInt8(head + 9);
  const rate = (bytes.length * 8) / ((samples - bytes.readUInt16LE(head + 10)) / 48) / sides;
  return rate < CLEAR ? `has only ${rate.toFixed()} kbit/s for each side` : null;
}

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
  if (folder === 'audio' && ext !== '.gitkeep' && !COARSE.includes(file)) {
    const why = coarse(readFileSync(join(repoRoot, file)));
    if (why)
      problems.push(`${file}: ${why}. Cut it again with tools/sound, at ${String(CLEAR)} or more`);
  }
  if (!NAME_RE.test(name))
    problems.push(`${file}: file names must be lowercase kebab-case or snake_case`);
}

if (problems.length > 0) {
  console.error('Asset problems:\n' + problems.map((p) => `  ✖ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Assets OK (${(total / MB).toFixed(2)} MB).`);
