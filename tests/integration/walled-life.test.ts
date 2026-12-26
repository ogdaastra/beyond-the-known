import { InstancedMesh } from 'three';
import { expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { Structure, upright, type Block } from '../../src/core/walls';
import { creatures, stage } from './sea-stage';

/** Two rooms, a corridor, and a shaft on one of them, standing on the bed at `at`. */
function home([x, y, z]: Vec3): Structure {
  const block = (dx: number, up: number, dz: number, half: Vec3, cut?: number): Block => ({
    ...{ at: [x + dx, y + 0.4 + up, z + dz], half, axes: upright(0), cut },
  });
  return new Structure([
    block(0, 1.5, 0, [3, 1.8, 3], 4.4),
    block(5, 1.2, 0, [2, 1.5, 1.25]),
    block(10, 1.5, 0, [3, 1.8, 3], 4.4),
    block(0, 6.6, 0, [1.75, 3.3, 1.75], 2.78),
  ]);
}

type Stage = Awaited<ReturnType<typeof stage>>;
/** Each animal that is drawn, by what it is, and where. */
function* swimmers({ drawn, living, giants }: Stage): Generator<readonly [string, Vec3]> {
  for (const one of drawn) {
    if (!(one instanceof InstancedMesh) || !one.visible) continue;
    if (/traces|remains/.test(one.name)) continue;
    for (let i = 0; i < one.count; i++) {
      const [x = 0, y = 0, z = 0] = one.instanceMatrix.array.subarray(i * 16 + 12);
      yield [one.name, [x, y, z]];
    }
  }
  for (const { far, spine } of living.giants)
    if (far < Infinity) for (const at of spine) yield ['giant', at];
  for (const one of [...giants.hoopbacks, ...giants.overcasts])
    if (one.far < Infinity) for (const { at } of one.balls) yield ['giant', at];
}

/** The first ground of each habit, on the real bed. */
const places = [
  ['shoals', 'sea-glint'],
  ['keeps_ground', 'sea-warden'],
  ['mows_beds', 'open-thatchback'],
  ['clears_falls', 'open-picker'],
  ['furls', 'sea-fan'],
] as const;

it.each(places)(
  'keeps everybody out of a home that stands where the one that %s lived',
  async (habit, kind) => {
    const at = creatures.find((one) => one.habit === habit)?.grounds?.[0]?.at;
    if (!at) throw new Error('Nobody lives there');
    const eye: Vec3 = [at[0] + 14, at[1] + 5, at[2] + 14];
    let built: Structure[] = [];
    const here = await stage(eye, 300, 90, () => built);
    const { walls } = here.living.sea;
    const bed = here.living.sea.floor(at[0], at[2], at[1] + 3) ?? at[1];
    const early = [home([at[0], bed, at[2]])];
    built = early;
    let near = Infinity;
    const check = () => {
      for (const [name, spot] of swimmers(here)) {
        const gap = walls.gap(spot);
        if (gap < 0.05) throw new Error(`${name} is inside at ${spot.join(' ')}`);
        if (name === kind) near = Math.min(near, gap);
      }
    };
    // It stood there when they were first seen.
    for (let t = 0; t < 12; t += 0.05) {
      here.step(0.05);
      check();
    }
    // It is taken down, and built again on top of them.
    built = [];
    for (let t = 0; t < 8; t += 0.05) here.step(0.05);
    built = early;
    for (let t = 0; t < 16; t += 0.05) {
      here.step(0.05);
      if (t > 6) check();
    }
    // They are still about, close enough to look at through a window.
    expect(near).toBeLessThan(20);
  },
  20_000,
);
