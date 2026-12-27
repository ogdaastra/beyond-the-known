import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join } from 'node:path';

export const RATE = 48000;
/** For one side and for two. At half of this a splash or a hiss begins to sound crushed. */
const BITS = ['128k', '192k'] as const;
/** Downloads are kept here, so that cutting again needs no network. */
const kept = process.env['SOUND_SOURCES'] ?? '/tmp/sound-sources';

/** One file out of a library that is kept with git: `https://.../name.git#version:path`. */
function unshelved(file: string, path: string): void {
  const [, remote = '', version = '', name = ''] = /^(.*?\.git)#(\w+):(.*)$/.exec(file) ?? [];
  const shelf = join(kept, createHash('sha1').update(remote).digest('hex').slice(0, 16) + '.git');
  const git = (...args: string[]) =>
    execFileSync('git', ['--git-dir', shelf, ...args], { maxBuffer: 1 << 30 });
  if (!existsSync(join(shelf, 'shallow'))) {
    execFileSync('git', ['init', '-q', '--bare', shelf]);
    git('config', 'remote.origin.url', remote);
    // Only the list of what there is. Each file is fetched when it is first asked for.
    git('fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', version);
  }
  writeFileSync(path + '.part', git('cat-file', 'blob', `${version}:${name}`));
}

/** The path of a source on this computer. Each is downloaded once. */
export function fetched(file: string): string {
  if (!/^https:/.test(file)) return file;
  const name = createHash('sha1').update(file).digest('hex').slice(0, 16);
  const shelved = file.includes('.git#');
  const path = join(kept, name + (shelved ? '.wav' : extname(new URL(file).pathname) || '.audio'));
  if (existsSync(path)) return path;
  mkdirSync(kept, { recursive: true });
  // Unlike fetch, curl goes through the proxy of a cloud container.
  if (shelved) unshelved(file, path);
  else execFileSync('curl', ['-sSf', '-A', 'sound-cutter/1.0', '-o', path + '.part', file]);
  renameSync(path + '.part', path);
  return path;
}

/** A stretch of a file as samples from -1 to 1, one array for each channel. */
export function decode(
  path: string,
  {
    from = 0,
    to,
    channels = 1,
    filters = [] as readonly string[],
  }: {
    from?: number;
    to?: number;
    channels?: 1 | 2;
    filters?: readonly string[];
  } = {},
): Float32Array[] {
  const bytes = execFileSync(
    'ffmpeg',
    [
      // The rest of a long tape is not even read.
      ...['-v', 'error', ...(to ? ['-t', String(to + 1)] : [])],
      ...['-i', path, '-ac', String(channels), '-ar', String(RATE)],
      // Cut after the filters, so that they have settled by then.
      ...['-af', [...filters, `atrim=${String(from)}${to ? `:${String(to)}` : ''}`].join(',')],
      ...['-f', 'f32le', '-'],
    ],
    { maxBuffer: 1 << 30 },
  );
  const all = new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
  );
  return Array.from({ length: channels }, (_, side) =>
    channels === 1 ? all : all.filter((_, i) => i % channels === side),
  );
}

export function encode(sides: readonly Float32Array[], path: string): void {
  const [first] = sides;
  if (!first) throw new Error('Nothing to write to ' + path);
  const all = new Float32Array(first.length * sides.length);
  for (const [side, samples] of sides.entries())
    for (let i = 0; i < samples.length; i++) all[i * sides.length + side] = samples[i] ?? 0;
  execFileSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', String(sides.length)],
      ...['-i', '-', '-c:a', 'libopus', '-b:a', BITS[sides.length > 1 ? 1 : 0]],
      ...['-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', path],
    ],
    { input: Buffer.from(all.buffer) },
  );
}

/** How loud its loudest twentieth of a second is to the ear, which hardly counts the lowest notes. */
export function loudness(sides: readonly Float32Array[]): number {
  const span = RATE / 20;
  const slip = 1 - Math.exp((-2 * Math.PI * 150) / RATE);
  let most = 0;
  for (const samples of sides) {
    let [low, sum, count] = [0, 0, 0];
    for (const value of samples) {
      low += (value - low) * slip;
      sum += (value - low) ** 2;
      if (++count < span) continue;
      most = Math.max(most, sum / span);
      sum = count = 0;
    }
    most = Math.max(most, sum / span);
  }
  return Math.sqrt(most);
}

export const peak = (sides: readonly Float32Array[]): number =>
  sides.reduce((most, side) => side.reduce((m, value) => Math.max(m, Math.abs(value)), most), 0);
