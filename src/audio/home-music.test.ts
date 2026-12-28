import { expect, it } from 'vitest';
import { levelOf } from './home-music';

const RATE = 16000;
const tone = (seconds: number, loud: number) =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => loud * Math.sin((2 * Math.PI * 1000 * i) / RATE),
  );

it('brings loud and quiet songs to the same level', () => {
  const [loud, soft] = [0.9, 0.15].map((much) => much * levelOf(tone(3, much), RATE)) as [
    number,
    number,
  ];
  expect(loud).toBeCloseTo(soft, 4);
  // What has next to nothing in it is not blown up into noise.
  expect(levelOf(tone(3, 0.001), RATE)).toBe(3);
  expect(levelOf(new Float32Array(RATE), RATE)).toBe(1);
});

it('takes no notice of the silence in a song', () => {
  const song = new Float32Array(9 * RATE);
  song.set(tone(3, 0.5), 6 * RATE);
  expect(levelOf(song, RATE)).toBeCloseTo(levelOf(tone(3, 0.5), RATE), 3);
});
