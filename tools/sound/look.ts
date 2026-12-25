/**
 * What is in a recording, for somebody who can't hear it: every sound that stands out, with when it
 * is, how loud, and how bright, and a picture of the whole.
 *
 *   npx tsx tools/sound/look.ts <file or https address> [picture.png] [from] [to]
 */
import { execFileSync } from 'node:child_process';
import { decode, fetched, RATE } from './pcm';

const [file, picture, first, last] = process.argv.slice(2);
if (!file) throw new Error('Name a file');
const path = await fetched(file);
const from = Number(first ?? 0);
const to = last ? Number(last) : undefined;
const [samples = new Float32Array()] = decode(path, { from, ...(to && { to }) });

const HOP = RATE / 100;
const db = (level: number) => 20 * Math.log10(Math.max(1e-6, level));
const levels = Array.from({ length: Math.floor(samples.length / HOP) }, (_, n) => {
  let sum = 0;
  for (let i = n * HOP; i < (n + 1) * HOP; i++) sum += (samples[i] ?? 0) ** 2;
  return db(Math.sqrt(sum / HOP));
});
const floor = levels.toSorted((a, b) => a - b)[Math.floor(levels.length / 10)] ?? -120;
const loudest = Math.max(...levels);
/** Hertz, from how often the wave crosses the middle. */
const bright = (a: number, b: number) => {
  let turns = 0;
  for (let i = a * HOP + 1; i < b * HOP; i++)
    if ((samples[i] ?? 0) > 0 !== (samples[i - 1] ?? 0) > 0) turns++;
  return Math.round((turns / 2 / Math.max(1, (b - a) * HOP)) * RATE);
};
const seconds = (n: number) => (from + n / 100).toFixed(2);
console.log(
  `${(samples.length / RATE).toFixed(2)} s, loudest ${loudest.toFixed(0)} dB, quietest tenth ${floor.toFixed(0)} dB`,
);
const open = Math.max(floor + 9, loudest - 32);
for (let n = 1; n < levels.length; n++) {
  const before = Math.min(...levels.slice(Math.max(0, n - 4), n));
  const now = levels[n] ?? -120;
  if (now < open || now < before + 9) continue;
  let end = n;
  let top = now;
  while (end < levels.length - 1) {
    const next = levels[end + 1] ?? -120;
    top = Math.max(top, next);
    const dip = Math.min(...levels.slice(Math.max(n, end - 3), end + 1));
    // It is over when it has died away, or when the next one begins.
    if (next < Math.max(floor + 3, top - 40) || (end - n > 8 && next > dip + 9)) break;
    end++;
  }
  console.log(
    `${seconds(n)} to ${seconds(end)}  ${top.toFixed(0)} dB  ${String(bright(n, end))} Hz`,
  );
  n = end;
}
if (picture)
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-ss', String(from), ...(to ? ['-to', String(to)] : []), '-i', path],
    ...['-lavfi', 'aformat=channel_layouts=mono,showspectrumpic=s=1600x480:scale=log:fscale=log'],
    picture,
  ]);
