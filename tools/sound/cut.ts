/**
 * Makes the recordings that the game plays from the ones that people gave away, and lists each of
 * them in assets/CREDITS.md. It needs ffmpeg and, the first time, the network.
 *
 *   npx tsx tools/sound/cut.ts body          everything in tools/sound/body.ts
 *   npx tsx tools/sound/cut.ts body stone    only what is called `stone`
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { repoRoot } from '../validators/fs-utils';
import { animals } from './animals';
import { body } from './body';
import { decode, encode, fetched, loudness, peak, RATE } from './pcm';
import type { Cut, Source } from './source';
import { tools } from './tools';
import { world } from './world';

const groups: Readonly<Record<string, readonly Source[]>> = { body, animals, tools, world };
const PEAK = 0.9;

function shape(sides: Float32Array[], { fade = [0.003, 0.04], loop }: Cut): Float32Array[] {
  return sides.map((samples) => {
    if (loop) {
      // The end is laid over the start with equal power, and then left out.
      const lap = Math.round(loop * RATE);
      const whole = samples.slice(0, samples.length - lap);
      for (let i = 0; i < lap; i++) {
        const turn = (i / lap) * (Math.PI / 2);
        whole[i] =
          (samples[i] ?? 0) * Math.sin(turn) + (samples[whole.length + i] ?? 0) * Math.cos(turn);
      }
      return whole;
    }
    const [rise, fall] = fade.map((seconds) => Math.max(1, seconds * RATE)) as [number, number];
    return samples.map(
      (value, i) =>
        value * Math.min(1, i / rise) * Math.min(1, (samples.length - 1 - i) / fall) ** 2,
    );
  });
}

const [group = '', only] = process.argv.slice(2);
const sources = groups[group];
if (!sources) throw new Error('Name one of ' + Object.keys(groups).join(', '));

const folder = join(repoRoot, 'assets/audio/recorded', group);
mkdirSync(folder, { recursive: true });
const made = new Map<string, { sides: Float32Array[]; source: Source; loop: boolean }[]>();
for (const source of sources)
  for (const cut of source.cuts) {
    const takes = made.get(cut.name) ?? [];
    made.set(cut.name, takes);
    const wanted = !only || cut.name === only;
    const path = wanted ? await fetched(source.file) : '';
    const { above, below, hiss } = cut;
    const filters = [
      ...(hiss
        ? [
            `asendcmd=c='${String(hiss[0])} afftdn sn start; ${String(hiss[1])} afftdn sn stop'`,
            'afftdn=nr=20:nf=-40',
          ]
        : []),
      ...(above ? [`highpass=f=${String(above)}`, `highpass=f=${String(above)}`] : []),
      ...(below ? [`lowpass=f=${String(below)}`] : []),
    ];
    for (const [from, to] of cut.at)
      takes.push({
        source,
        loop: !!cut.loop,
        sides: wanted
          ? shape(decode(path, { from, to, channels: cut.stereo ? 2 : 1, filters }), cut)
          : [],
      });
  }

const rows: string[] = [];
const files = new Set<string>();
for (const [name, takes] of made) {
  // Every take is as loud as the others, and the one with the highest peak just fits.
  const levels = takes.map(({ sides }) => 1 / Math.max(1e-6, loudness(sides)));
  const top = Math.max(...takes.map(({ sides }, i) => peak(sides) * (levels[i] ?? 0)));
  for (const [i, { sides, source }] of takes.entries()) {
    const file = `${name}-${String(i + 1)}.ogg`;
    files.add(file);
    rows.push(
      `| \`audio/recorded/${group}/${file}\` | ${source.page} | ${source.author} | ${source.licence} |`,
    );
    if (!sides.length) continue;
    const level = ((levels[i] ?? 0) * PEAK) / top;
    const levelled = sides.map((side) => side.map((value) => value * level));
    encode(levelled, join(folder, file));
    const seconds = (levelled[0]?.length ?? 0) / RATE;
    console.log(
      `${group}/${file} ${seconds.toFixed(2)} s, loudness ${loudness(levelled).toFixed(3)}`,
    );
  }
}
for (const file of readdirSync(folder))
  if (file.endsWith('.ogg') && !files.has(file)) rmSync(join(folder, file));

const credits = join(repoRoot, 'assets/CREDITS.md');
const [start, end] = [`<!-- recordings: ${group} -->`, `<!-- end of ${group} -->`];
const text = readFileSync(credits, 'utf8');
const [from, to] = [text.indexOf(start), text.indexOf(end)];
if (from < 0 || to < from) throw new Error('CREDITS.md has no place for ' + group);
const table = rows.length
  ? ['| Asset | Source | Author | Licence |', '| --- | --- | --- | --- |', ...rows].join('\n')
  : '';
writeFileSync(
  credits,
  await format(text.slice(0, from + start.length) + `\n\n${table}\n\n` + text.slice(to), {
    ...(await resolveConfig(credits)),
    filepath: credits,
  }),
);
