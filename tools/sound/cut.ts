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
import { aloud } from './aloud';
import { animals } from './animals';
import { blended, faded, filtersOf } from './blend';
import { bellTapes, bellWorks } from './bell';
import { body } from './body';
import { byHand, mouthfuls, rinsing } from './by-hand';
import { chime } from './chime';
import { copies } from './copies';
import { inEars } from './ears';
import { pressedFlat } from './flat';
import { smallVoices } from './small-voices';
import { song } from './song';
import { decode, encode, fetched, loudness, peak, RATE } from './pcm';
import { ringRound, toneOf } from './tone';
import type { Blend, Cut, Layer, Source } from './source';
import { ground } from './ground';
import { heft } from './heft';
import { held } from './held';
import { hums } from './hums';
import { knocks, settles } from './knocks';
import { mask } from './mask';
import { band } from './music';
import { thuds, underPalm } from './palm';
import { plunge } from './plunge';
import { records } from './records';
import { answers, rings } from './rings';
import { strangers } from './strangers';
import { elder } from './elder';
import { swallow } from './swallow';
import { machines, tools } from './tools';
import { trap } from './trap';
import { voices } from './voices';
import { whistle } from './whistle';
import { oldWorks } from './works';
import { world } from './world';

const groups: Readonly<Record<string, readonly Source[]>> = {
  body: [...body, ...byHand, ...underPalm],
  animals,
  tools: [...tools, ...bellTapes],
  world,
  music: [],
  records,
};
const blends: Readonly<Record<string, readonly Blend[]>> = {
  animals: [...voices, ...smallVoices, ...song, ...copies, ...strangers, ...elder],
  body: [
    ...[...mask, ...plunge, ...swallow, ...held, ...inEars],
    ...[...aloud, ...mouthfuls, ...rinsing, ...whistle, ...heft, ...ground],
    ...trap,
    ...thuds,
  ],
  tools: [...machines, ...knocks, ...chime, ...rings, ...hums, ...bellWorks, ...oldWorks],
  world: [...settles, ...answers],
};
const PEAK = 0.9;

function shape(sides: Float32Array[], { fade = [0.003, 0.04], loop, tone }: Cut): Float32Array[] {
  return sides.map((samples) => {
    if (tone && loop) return ringRound(toneOf(samples, tone), loop, tone);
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
    return faded(samples, fade);
  });
}

const [group = '', only] = process.argv.slice(2);
const sources = groups[group];
if (!sources) throw new Error('Name one of ' + Object.keys(groups).join(', '));

/** The raw tape, because a filter hides what is wrong with it. Animals may growl as flat as they like. */
function sound(name: string, file: string, [from, to]: readonly [number, number]): void {
  const [raw] = group === 'animals' ? [] : decode(fetched(file), { from, to });
  if (raw && pressedFlat(raw, RATE))
    throw new Error(
      `${name}: ${file} was recorded too loud at ${String(from)} s and sounds crushed`,
    );
}

const folder = join(repoRoot, 'assets/audio/recorded', group);
mkdirSync(folder, { recursive: true });
interface Take {
  readonly sides: Float32Array[];
  /** All that it was made from. */
  readonly from: readonly Omit<Source, 'cuts'>[];
}
/** One take of a blend, and its end laid over its start if it goes on. */
function woven(layers: readonly Layer[], blend: Blend): Float32Array {
  const whole = blended(layers, blend);
  return blend.round ? ringRound(whole, ...blend.round) : whole;
}
const made = new Map<string, Take[]>();
for (const source of sources)
  for (const cut of source.cuts) {
    const takes = made.get(cut.name) ?? [];
    made.set(cut.name, takes);
    const wanted = !only || cut.name === only;
    const path = wanted ? fetched(source.file) : '';
    const filters = filtersOf(cut);
    if (wanted) for (const at of cut.at) sound(cut.name, source.file, at);
    if (cut.slot) {
      const length = Math.round(cut.slot * RATE);
      const row = new Float32Array(length * cut.at.length);
      for (const [i, [from, to]] of wanted ? cut.at.entries() : []) {
        const [one] = shape([...decode(path, { from, to, channels: 1, filters })], cut);
        if (!one || one.length > length) throw new Error(`${cut.name} does not fit its slot`);
        const level = 1 / Math.max(1e-6, peak([one]));
        row.set(
          one.map((value) => value * level),
          i * length,
        );
      }
      takes.push({ from: [source], sides: wanted ? [row] : [] });
      continue;
    }
    for (const [from, to] of cut.at)
      takes.push({
        from: [source],
        sides: wanted
          ? shape(decode(path, { from, to, channels: cut.stereo ? 2 : 1, filters }), cut)
          : [],
      });
  }
for (const blend of blends[group] ?? []) {
  const takes: Take[] = [];
  made.set(blend.name, takes);
  for (const layers of blend.takes) {
    if (!only || blend.name === only)
      for (const { from, at } of layers) sound(blend.name, from.file, at);
    takes.push({
      from: [...new Map(layers.map(({ from }) => [from.page, from])).values()],
      sides: !only || blend.name === only ? [woven(layers, blend)] : [],
    });
  }
}
if (group === 'music') for (const [name, takes] of band(only)) made.set(name, takes);

/** What it was made from may have come from several places. */
const each = (from: Take['from'], what: 'page' | 'author' | 'licence') =>
  [...new Set(from.map((source) => source[what]))].join(' + ');
const rows: string[] = [];
const files = new Set<string>();
for (const [name, takes] of made) {
  // Every take is as loud as the others, and the one with the highest peak just fits.
  const levels = takes.map(({ sides }) => 1 / Math.max(1e-6, loudness(sides)));
  const top = Math.max(...takes.map(({ sides }, i) => peak(sides) * (levels[i] ?? 0)));
  for (const [i, { sides, from }] of takes.entries()) {
    const file = `${name}-${String(i + 1)}.ogg`;
    files.add(file);
    rows.push(
      `| \`audio/recorded/${group}/${file}\` | ${each(from, 'page')} | ${each(from, 'author')} | ${each(from, 'licence')} |`,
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
