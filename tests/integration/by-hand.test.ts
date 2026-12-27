import { expect, it } from 'vitest';
import { audioCueId, type ItemDefinition } from '../../src/contracts';
import { recorded } from '../../src/audio/recorded';
import { drawInHand, isSupply } from '../../src/expedition/printed/in-hand';
import { deedItems, deedOf, isDeed, suiting } from '../../src/player/deeds';
import { habits } from '../../src/player/habits';

const files = import.meta.glob<ItemDefinition[]>('../../content/items/*.json', {
  eager: true,
  import: 'default',
});
/** Everything that is eaten, drunk, breathed or put on a wound. */
const used = Object.values(files)
  .flat()
  .filter(({ use }) => use && ['breath', 'warmth', 'mend', 'food', 'water'].some((k) => k in use));

it('has a movement and a shape in the hand for everything that is used up', () => {
  expect(used.length).toBeGreaterThan(10);
  expect(used.filter(({ id }) => !isDeed(id) || !isSupply(id)).map(({ id }) => id)).toEqual([]);
  for (const { id } of used)
    if (isSupply(id)) expect(Object.keys(drawInHand(id)).length).toBeGreaterThan(0);
});

it('does good soon, and lets go of the thing before it is over', () => {
  for (const item of deedItems)
    for (const wet of [false, true])
      for (const right of [false, true]) {
        const { lands, long, holds, cues, gesture } = deedOf(item, wet, right);
        expect(lands).toBeLessThan(1.3);
        expect(long).toBeLessThan(3.5);
        expect(holds[0]).toBeLessThan(lands);
        expect(holds[1]).toBeLessThanOrEqual(long);
        const times = cues.map(([time]) => time);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        expect(gesture.left ?? gesture.right).toBeTruthy();
      }
});

it('has a recording of every sound that belongs to it', () => {
  const cues = [
    ...deedItems.flatMap((item) => [false, true].flatMap((wet) => deedOf(item, wet, false).cues)),
    ...suiting.cues,
    ...Object.values(habits).flatMap(({ cues }) => cues),
  ].map(([, cue]) => cue);
  expect([...new Set(cues)].filter((cue) => !recorded.has(audioCueId(cue)))).toEqual([]);
});
