import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import { breathAt, SHUT } from './bellows';
import { describeEffects, describeModule, describeUse } from './item-words';
import { SUIT_METRES } from './survival';

const items = Object.values(
  import.meta.glob<ItemDefinition[]>('../../content/items/*.json', {
    eager: true,
    import: 'default',
  }),
).flat();
const item = (id: string) => items.find((one) => one.id === id);
const does = ({ equipment, fits, use }: ItemDefinition, needs = true) => [
  ...(equipment ? describeEffects(equipment.effects) : []),
  ...(fits ? describeModule(fits.effects) : []),
  ...(use ? describeUse(use, needs) : []),
];

it('says what a suit does in plain words, with the depth that it is safe to', () => {
  const suit = item('itm_pressure_suit');
  const { ratedMetres = 0 } = suit?.equipment?.effects ?? {};
  expect(suit && does(suit)).toEqual([
    `Safe down to ${String(SUIT_METRES + ratedMetres)} metres`,
    'Heat and depth hurt 50% less',
    'Keeps you warm 20% longer',
  ]);
});

it('counts in times from twice on, and in minutes from two on', () => {
  expect(describeEffects({ gatherSpeed: 1.6, airCapacity: 2, insulation: 2.5 })).toEqual([
    'You gather 60% faster',
    'Your air lasts twice as long',
    'Keeps you warm 2.5× as long',
  ]);
  expect(describeEffects({ driveSeconds: 80, cutSeconds: 180 })).toEqual([
    'Lasts 80 seconds on a charge',
    'Lasts 3 minutes on a charge',
  ]);
});

it('says what every supply gives, and nothing of food where nobody gets hungry', () => {
  expect(describeUse({ food: 0.4 }, true)).toEqual(['Restores 40% of your food']);
  expect(describeUse({ food: 0.4 }, false)).toEqual([]);
  expect(describeUse({ breath: 0.5, mend: 1 }, true)).toEqual([
    'Refills 50% of your air',
    'Restores all of your health',
  ]);
  expect(describeUse({ bellows: true }, true)).toEqual([
    `Up to ${String(100 * breathAt(5))}% air every 12 seconds`,
    `Works down to ${String(SHUT)} metres`,
  ]);
});

it('has a line for everything that is fitted, and none too long for the hologram', () => {
  for (const one of items) {
    const lines = does(one);
    if (one.equipment || one.fits) expect(lines, one.id).not.toEqual([]);
    for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(32);
  }
});
