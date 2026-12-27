import { expect, it } from 'vitest';
import { itemId, type ItemDefinition } from '../../src/contracts';
import { heftRecordings } from '../../src/audio/recorded/heft';
import { recorded } from '../../src/audio/recorded';
import { HeavyInHand } from '../../src/expedition/heavy-in-hand';
import { drawHeavy, heavyNames, heldBy } from '../../src/expedition/printed/heavy';

const files = import.meta.glob<ItemDefinition[]>('../../content/items/*.json', {
  eager: true,
  import: 'default',
});
const items = new Set(
  Object.values(files)
    .flat()
    .map(({ id }) => id),
);

it('knows only heavy things that there are', () => {
  expect(heavyNames.filter((name) => !items.has(itemId(name)))).toEqual([]);
});

it.each(heavyNames)('%s lies in both hands, with its sides where the palms are', (name) => {
  const shape = drawHeavy(name);
  expect(Object.keys(shape.attributes).sort()).toEqual(['color', 'finish', 'normal', 'position']);
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox ?? {};
  if (!min || !max) throw new Error('Nothing there');
  const { half, low } = heldBy(name);
  expect(max.x - min.x).toBeGreaterThan(0.3);
  // Neither off it, nor deep inside it.
  expect(Math.abs(max.x - half)).toBeLessThan(0.03);
  expect(Math.abs(min.x + half)).toBeLessThan(0.03);
  expect(low).toBeLessThan(-min.y);
});

it('has them ready at once where nobody else can draw them, and leaves the rest alone', () => {
  const heavy = new HeavyInHand();
  expect(heavy.get(itemId('itm_grey_basalt'))?.ready).toBe(true);
  expect(heavy.get(itemId('itm_clean_water'))).toBeNull();
  heavy.dispose();
});

it('has a recording of everything that is heard of it', () => {
  expect([...heftRecordings.keys()].filter((cue) => !recorded.has(cue))).toEqual([]);
  expect(heftRecordings.size).toBe(6);
});
