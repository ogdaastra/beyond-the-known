import { carried, drowned } from '../../src/audio/gullet';
import { decode, fetched, loudness, RATE } from './pcm';
import type { Blend, Cut, Layer } from './source';

/** What a cut asks ffmpeg to take away. */
export const filtersOf = ({
  above,
  below,
  hiss,
  side,
  hits,
}: Pick<Cut, 'above' | 'below' | 'hiss' | 'side' | 'hits'>) => [
  ...(side === undefined ? [] : [`pan=mono|c0=c${String(side)}`]),
  ...(hiss
    ? [
        `asendcmd=c='${String(hiss[0])} afftdn sn start; ${String(hiss[1])} afftdn sn stop'`,
        'afftdn=nr=20:nf=-40',
      ]
    : []),
  ...(above ? [`highpass=f=${String(above)}`, `highpass=f=${String(above)}`] : []),
  ...(below ? [`lowpass=f=${String(below)}`] : []),
  ...(hits ? [`alimiter=limit=${String(hits)}:attack=3:release=40:level=false`] : []),
];

/** Comes in and goes out, so that no cut is ever heard. */
export const faded = (samples: Float32Array, [rise, fall]: readonly [number, number]) => {
  const [up, down] = [Math.max(1, rise * RATE), Math.max(1, fall * RATE)];
  return samples.map(
    (value, i) => value * Math.min(1, i / up) * Math.min(1, (samples.length - 1 - i) / down) ** 2,
  );
};

/** Samples to either side that have a say in one between two samples. */
const REACH = 32;

/** Plays it slower or faster, and slides from one to the other if there are two speeds. */
export function paced(samples: Float32Array, speed: Layer['speed'] = 1): Float32Array {
  const [first, last] = typeof speed === 'number' ? [speed, speed] : speed;
  if (first === 1 && last === 1) return samples;
  const out = new Float32Array(Math.floor((2 * samples.length) / (first + last)));
  let at = 0;
  for (let i = 0; i < out.length; i++) {
    const pace = first + ((last - first) * i) / out.length;
    // Faster is higher, and what would end up too high for the file has to go. Folded back down it
    // sounds crushed, and so does a line or a curve drawn from one sample to the next.
    const top = 0.97 * Math.min(1, 1 / pace);
    const reach = REACH / top;
    let sum = 0;
    for (let n = Math.ceil(at - reach); n <= at + reach; n++) {
      const x = Math.PI * (n - at);
      const near = Math.cos(x / (2 * reach)) ** 2;
      sum += (samples[n] ?? 0) * near * (x === 0 ? top : Math.sin(x * top) / x);
    }
    out[i] = sum;
    at += pace;
  }
  return out;
}

function laid(layer: Layer): { samples: Float32Array; start: number } {
  const { from, at, after = 0, speed, level = 1, fade = [0.01, 0.08] } = layer;
  const path = fetched(from.file);
  const [raw = new Float32Array()] = decode(path, {
    ...{ from: at[0], to: at[1] },
    filters: filtersOf(layer),
  });
  const samples = faded(paced(raw, speed), fade);
  const gain = level / Math.max(1e-6, loudness([samples]));
  return { samples: samples.map((value) => value * gain), start: Math.round(after * RATE) };
}

/** One take of a voice, with all of its layers, and the water that it is heard in. */
export function blended(layers: readonly Layer[], { water, small }: Blend): Float32Array {
  const parts = layers.map(laid);
  const dry = Math.max(...parts.map(({ samples, start }) => start + samples.length));
  const length =
    dry + Math.round((water ? water.seconds * 0.62 * Math.min(1, water.wet * 2) : 0) * RATE);
  const mixed = new Float32Array(length);
  for (const { samples, start } of parts)
    for (let i = 0; i < samples.length; i++)
      mixed[start + i] = (mixed[start + i] ?? 0) + (samples[i] ?? 0);
  let most = 1e-6;
  for (const value of mixed) most = Math.max(most, Math.abs(value));
  let n = 0;
  let voice = () => (mixed[n++] ?? 0) / most;
  if (water) voice = drowned(voice, water) as typeof voice;
  if (small) voice = carried(voice, ...small) as typeof voice;
  const step = voice as (t: number, dt: number) => number;
  const out = mixed.map((_, i) => step(i / RATE, 1 / RATE));
  return water ? faded(out, [0.002, 0.5]) : out;
}
