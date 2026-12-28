import { expect, it } from 'vitest';
import { animals } from './animals';
import { body } from './body';
import { byHand, mouthfuls, rinsing } from './by-hand';
import { crushed, pressedFlat } from './flat';
import { ground } from './ground';
import { heft } from './heft';
import { held } from './held';
import { knocks, settles } from './knocks';
import { mask } from './mask';
import { plunge } from './plunge';
import { smallVoices } from './small-voices';
import { swallow } from './swallow';
import { machines, tools } from './tools';
import { voices } from './voices';
import { world } from './world';

const RATE = 48000;
const made = (seconds: number, at: (t: number) => number) =>
  new Float32Array(seconds * RATE).map((_, i) => at(i / RATE));
/** Even noise, the same each time. */
function noise(loud: number): (t: number) => number {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return () => loud * Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
}

it('knows a tape that was recorded too loud', () => {
  expect(pressedFlat(made(0.5, noise(0.1)), RATE)).toBe(false);
  const loud = noise(0.8);
  expect(
    pressedFlat(
      made(0.5, () => Math.max(-0.7, Math.min(0.7, loud(0)))),
      RATE,
    ),
  ).toBe(true);
  expect(
    pressedFlat(
      made(0.5, (t) => Math.sin(2 * Math.PI * 440 * t)),
      RATE,
    ),
  ).toBe(false);
});

it('cuts nothing from a tape that is known to be crushed', () => {
  const cuts = [...animals, ...body, ...byHand, ...tools, ...world].map(({ file }) => file);
  const blends = [
    voices,
    smallVoices,
    mask,
    plunge,
    swallow,
    ground,
    heft,
    held,
    mouthfuls,
    rinsing,
    machines,
    knocks,
    settles,
  ]
    .flat()
    .flatMap(({ takes }) => takes.flat().map(({ from }) => from.file));
  for (const file of new Set([...cuts, ...blends].map(decodeURIComponent)))
    expect(crushed.filter((name) => file.includes(name))).toEqual([]);
});
