import { expect, it } from 'vitest';
import { closeness, dryness, REACH, warmth } from './closeness';
import { EarBench, GRID, Tones } from './ear-bench';
import { BANDS, BYTES, LEVEL, MOMENT, open } from './heads';

const RATE = 48000;
/** Ears that change nothing, but that the right one is later by so much. */
const plain = (moments = 0) => {
  const bytes = new Uint8Array(BYTES).fill(LEVEL);
  bytes.fill(moments, GRID * 2 * BANDS);
  return bytes;
};

/** What comes out of both ears for a sound that is somewhere in each block. */
async function hear(
  bytes: Uint8Array,
  sound: (i: number) => number,
  where: (block: number) => readonly [number, number, number, number],
  blocks = 60,
) {
  const bench = new EarBench(RATE, 2, 1);
  bench.wear(await open(bytes, RATE));
  const heard = [new Float32Array(blocks * 128), new Float32Array(blocks * 128)] as const;
  for (let block = 0; block < blocks; block++) {
    const at = where(block);
    bench.tell(Float32Array.from([0, block ? 0 : 1, 0, ...at]));
    const input = Float32Array.from({ length: 128 }, (_, i) => sound(block * 128 + i));
    const out = [new Float32Array(128), new Float32Array(128)];
    bench.process([[input], []], [out]);
    for (const ear of [0, 1] as const) heard[ear].set(out[ear] ?? [], block * 128);
  }
  return heard;
}
const loud = (samples: Float32Array) => 10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0));
const peak = (samples: Float32Array) =>
  samples.reduce((best, x, i) => (Math.abs(x) > Math.abs(samples[best] ?? 0) ? i : best), 0);

it('turns samples into tones as the textbook says', () => {
  const [re, im] = [new Float32Array(16), new Float32Array(16)];
  for (let i = 0; i < 16; i++) re[i] = Math.cos((2 * Math.PI * 3 * i) / 16);
  new Tones(16).run(re, im);
  for (let k = 0; k < 16; k++) {
    expect(re[k]).toBeCloseTo(k === 3 || k === 13 ? 8 : 0, 4);
    expect(im[k]).toBeCloseTo(0, 4);
  }
});

it('gives a click back whole, and later to the ear that is further away', async () => {
  const wait = 25;
  const [left, right] = await hear(
    plain(wait),
    (i) => (i === 300 ? 1 : 0),
    () => [-1, 0, 0, 9],
  );
  expect(peak(right) - peak(left)).toBe(Math.round(wait * MOMENT * RATE));
  expect(right[peak(right)]).toBeCloseTo(left[peak(left)] ?? 0, 4);
  expect(loud(left)).toBeCloseTo(-2.7, 1);
});

it('does not break a tone up while it goes round the head', async () => {
  const hertz = 750;
  const tone = (i: number) => Math.sin((2 * Math.PI * hertz * i) / RATE);
  const [left] = await hear(
    plain(20),
    tone,
    (block) => [Math.sin(block / 9), 0, -Math.cos(block / 9), 9],
    120,
  );
  // A tone that is whole is told by its last two samples. Any step would stand out from that.
  const turn = 2 * Math.cos((2 * Math.PI * hertz) / RATE);
  let worst = 0;
  for (let i = 2000; i < left.length; i++)
    worst = Math.max(
      worst,
      Math.abs((left[i] ?? 0) - turn * (left[i - 1] ?? 0) + (left[i - 2] ?? 0)),
    );
  expect(worst).toBeLessThan(0.003);
});

it('makes what is close louder in the ear beside it, and changes nothing at arm’s length', async () => {
  let seed = 1;
  const noise = Array.from(
    { length: 60 * 128 },
    () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5,
  );
  const from = (far: number) =>
    hear(
      plain(),
      (i) => noise[i] ?? 0,
      () => [1, 0, 0, far],
    );
  const [away, arm, close] = [await from(9), await from(REACH), await from(0.25)];
  expect(arm[0]).toEqual(away[0]);
  expect(arm[1]).toEqual(away[1]);
  expect(loud(close[1]) - loud(away[1])).toBeGreaterThan(5);
  expect(loud(close[0]) - loud(away[0])).toBeLessThan(0);
});

it('comes closer without a step', () => {
  expect(closeness(REACH, 1)).toEqual({ low: 0, high: 0 });
  expect(warmth(REACH)).toBe(0);
  expect(dryness(REACH)).toBe(1);
  for (const toward of [-1, -0.3, 0, 0.6, 1])
    for (let far = 0.05; far < 1.2; far += 0.01) {
      const [here, there] = [closeness(far, toward), closeness(far + 0.01, toward)];
      expect(Math.abs(here.low - there.low)).toBeLessThan(1.6);
      expect(Math.abs(here.high - there.high)).toBeLessThan(1.6);
    }
});
