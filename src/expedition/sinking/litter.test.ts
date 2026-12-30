import { expect, it } from 'vitest';
import { moduleDefinitionSchema } from '../../contracts';
import { withoutMugs } from '../cabin-bits';
import { ModelShop, mugged } from '../habitat-models';
import { shapeNames } from '../habitat-shapes';
import { Habitats, homeSchema } from '../habitats';
import { Litter } from './litter';
import { casting, falling, level } from './ride';

const files = import.meta.glob<unknown[]>('../../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));
function cosy() {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const room = { x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 40 };
  const corner = (id: number, module: string, bay: number) => ({
    ...{ ...room, id, module, host: 1, bay },
  });
  habitats.restore([
    homeSchema.parse({
      ...{ id: 1, origin: [50, -40, 9], heading: 0.4, charge: 60, storage: [] },
      pieces: [
        { ...room, id: 1, module: 'hab_room' },
        ...[corner(2, 'hab_plug', 0), corner(3, 'hab_shelf', 1), corner(4, 'hab_bunk', 2)],
        { ...room, id: 5, module: 'hab_chart', host: 1, x: 0.8, z: 0.3 },
      ],
    }),
  ]);
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  return new Litter(habitats, home, new ModelShop());
}

it('knows everything that a mug stands on', () => {
  const shop = new ModelShop();
  for (const shape of shapeNames.filter((name) => mugged.has(name)))
    expect(shop.without(shape).mugs.length, shape).toBeGreaterThan(0);
  // Whatever else is made has none.
  const { mugs } = withoutMugs(() => {
    for (const shape of shapeNames) if (!mugged.has(shape)) shop.get(shape);
  });
  expect(mugs).toEqual([]);
}, 20_000);

it('sends every mug to the floor, and none of them through a wall', () => {
  for (let seed = 1; seed < 9; seed++) {
    const litter = cosy();
    expect(litter.count).toBe(4);
    const before = litter.places;
    const heard: number[] = [];
    let least = 0;
    for (const leg of [casting(seed, false), falling(seed, 150, false)]) {
      for (let t = 0; t < leg.seconds; t += 1 / 60) {
        const jolt = leg.moments.reduce(
          (sum, { at, jolt = 0 }) => (t > at && t < at + 0.3 ? sum + jolt : sum),
          0,
        );
        litter.step(1 / 60, leg.pose(t, level()), jolt, (_, force) => heard.push(force));
        for (const [x, y, z] of litter.places) {
          expect(Math.hypot(x, z)).toBeLessThan(3.4);
          expect(y).toBeGreaterThan(0.03);
          if (![x, y, z].every(Number.isFinite)) throw new Error('Not a number');
        }
      }
      least = litter.places.filter(([, y]) => y < 0.1).length;
    }
    expect(least, String(seed)).toBeGreaterThanOrEqual(3);
    expect(heard.length).toBeGreaterThan(2);
    // Then they lie still.
    for (let i = 0; i < 400; i++) litter.step(1 / 60, level(), 0, () => undefined);
    const resting = litter.places;
    for (let i = 0; i < 60; i++) litter.step(1 / 60, level(), 0, () => undefined);
    expect(litter.places).toEqual(resting);
    expect(resting).not.toEqual(before);
    litter.dispose();
  }
});
