import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../../src/contracts';
import { Tenants } from '../../src/wildlife';
import { creatures, stage } from './sea-stage';

/** Where somebody of that habit lives already, and a place a little way off that was built on. */
async function beside(habit: string) {
  const at = creatures.find((one) => one.habit === habit)?.grounds?.[0]?.at;
  if (!at) throw new Error('Nobody lives there');
  const spot: Vec3 = [at[0] + 30, at[1], at[2] + 10];
  const sea = await stage([spot[0] + 20, spot[1] + 4, spot[2]], 300, 120);
  const tenants = new Tenants(sea.living, sea.open);
  tenants.init({
    content: { bundle: { creatures } },
    render: { camera: sea.camera },
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.1) {
      tenants.update(0.1);
      sea.step(0.1);
    }
  };
  return { sea, spot, tenants, run };
}

it.each(['shoals', 'stops_dead', 'hears_all'])(
  'gives a reef a school of the kind that %s nearby, and more of them as it grows',
  async (habit) => {
    const { sea, spot, tenants, run } = await beside(habit);
    const { living, open } = sea;
    const all = () => [
      ...living.shoals,
      ...[...open.folding, ...open.hearing].map(({ shoal }) => shoal),
    ];
    const before = all();
    const lodging = { swim: [spot[0], spot[1] + 3, spot[2]] as Vec3, walks: [], share: 0 };
    tenants.house('1', lodging);
    const [school, ...others] = all().filter((one) => !before.includes(one));
    if (!school) throw new Error('Nobody came');
    expect(others).toEqual([]);
    const here = () => [...school.here].filter((one) => one > 0).length;
    run(2);
    expect(here()).toBe(0);
    lodging.share = 0.4;
    run(8);
    const few = here();
    expect(few).toBeGreaterThan(0);
    lodging.share = 1;
    run(8);
    expect(here()).toBeGreaterThan(few);
    // They stay about the place.
    expect(Math.hypot(school.middle[0] - spot[0], school.middle[2] - spot[2])).toBeLessThan(9);
    tenants.house('1', { ...lodging });
    expect(all()).toContain(school);
    tenants.house('1', null);
    expect(all()).toEqual(before);
  },
);

it('lets the ones that clear up walk about on a roof, and never lets them fall off it', async () => {
  const { sea, spot, tenants, run } = await beside('clears_falls');
  const { pickers } = sea.open;
  const count = pickers.length;
  const top = spot[1] + 3;
  const land = {
    floor: () => top,
    clear: (x: number, z: number) => Math.hypot(x - spot[0], z - spot[2]) < 2.5,
  };
  const at: Vec3 = [spot[0], top, spot[2]];
  tenants.house('1', { swim: null, walks: [{ at, radius: 2.1, land }], share: 0.2 });
  run(1);
  expect(pickers).toHaveLength(count);
  tenants.house('1', { swim: null, walks: [{ at, radius: 2.1, land }], share: 1 });
  run(1);
  const [walker] = pickers.slice(count);
  if (!walker) throw new Error('Nobody came');
  for (let i = 0; i < 60; i++) {
    run(1);
    const [x, y, z] = walker.walker.position;
    expect(Math.hypot(x - spot[0], z - spot[2])).toBeLessThan(2.8);
    expect(Math.abs(y - top)).toBeLessThan(0.4);
  }
  // It goes along when the place is taken down.
  tenants.house('1', null);
  expect(pickers).toHaveLength(count);
});

it('gets round the hatch in the middle of its roof, and is heard only now and then', async () => {
  const { sea, spot, tenants, run } = await beside('clears_falls');
  const top = spot[1] + 3;
  sea.camera.position.set(spot[0], spot[1] + 1.6, spot[2]);
  const land = {
    floor: () => top,
    clear: (x: number, z: number) => {
      const off = Math.hypot(x - spot[0], z - spot[2]);
      return off > 0.9 && off < 2.5;
    },
  };
  const at: Vec3 = [spot[0], top, spot[2]];
  const feet = [-5, 5].map((dx) => ({ at: [spot[0] + dx, spot[1], spot[2]] as Vec3, radius: 3 }));
  const count = sea.open.pickers.length;
  tenants.house('1', { swim: null, walks: [{ at, radius: 2.1, land }, ...feet], share: 1 });
  run(1);
  const walker = sea.open.pickers.slice(count).find((one) => one.land)?.walker;
  if (!walker) throw new Error('Nobody came');
  const sides = new Set<string>();
  const seconds = 240;
  for (let i = 0; i < seconds; i++) {
    run(1);
    const [x, , z] = walker.position;
    sides.add(`${String(x > spot[0])} ${String(z > spot[2])}`);
  }
  expect(sides.size).toBeGreaterThan(2);
  const steps = sea.heard.filter(({ name }) => name.startsWith('picker_patter'));
  expect(steps.length).toBeLessThanOrEqual(seconds / 14 + 1);
}, 20_000);

it('leaves a place alone that is too far from anybody', async () => {
  const { sea, tenants, run } = await beside('shoals');
  const [shoals, pickers] = [sea.living.shoals.length, sea.open.pickers.length];
  const far: Vec3 = [9000, -20, 9000];
  tenants.house('1', { swim: far, walks: [{ at: far, radius: 2 }], share: 1 });
  run(1);
  expect(sea.living.shoals).toHaveLength(shoals);
  expect(sea.open.pickers).toHaveLength(pickers);
});
