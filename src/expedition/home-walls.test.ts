import { expect, it } from 'vitest';
import { moduleDefinitionSchema, type Vec3 } from '../contracts';
import { Walls } from '../core/walls';
import { Habitats, type Aim, type Ground } from './habitats';
import { shapeOf } from './habitat-shapes';
import { HomeWalls } from './home-walls';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));
const FLOOR = -30;
const ground: Ground = {
  heightAt: () => FLOOR,
  depthAt: ([, y]) => Math.max(0, -y),
  blocked: () => false,
  sites: () => [],
};
const aim = (eye: Vec3, at: Vec3): Aim => {
  const [x, y, z] = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
  const far = Math.hypot(x, y, z);
  return {
    ...{ eye, look: [x / far, y / far, z / far], feet: [eye[0], eye[1] - 1.6, eye[2]] },
    ...{ reach: 9, turns: 0 },
  };
};

it.each(modules.filter(({ shape }) => shapeOf(shape).inside).map(({ id }) => id))(
  'takes %s for a wall wherever somebody can stand in it, and little else',
  (id) => {
    const habitats = new Habitats(
      modules,
      () => 10,
      () => 0,
    );
    const homes = new HomeWalls(habitats);
    const build = (module: string, look: Aim) => {
      const proposal = habitats.propose(habitats.module(module), look, ground);
      if (proposal.problem === null) habitats.add(proposal);
      return proposal.problem === null;
    };
    // A pod stands by itself, and everything else is built on to a room.
    const alone = ['pod', 'bell'].includes(habitats.module(id).shape);
    const spot = aim([0, FLOOR + 1.6, 0], [6, FLOOR, 0]);
    expect(build(alone ? id : 'hab_room', spot)).toBe(true);
    const [first] = homes.all();
    expect([...homes.all()][0]).toBe(first);
    const [home] = habitats.homes;
    if (!home || !first) throw new Error('No home');
    let more = alone;
    for (const { port } of alone ? [] : habitats.openPorts()) {
      const at = home.toWorld(port.x, 1.25, port.z);
      const [dx, dz] = [at[0] - home.origin[0], at[2] - home.origin[2]];
      const out = 7 / Math.hypot(dx, dz);
      const eye: Vec3 = [at[0] + dx * out, at[1] + 0.5, at[2] + dz * out];
      if ((more = build(id, aim(eye, at)))) break;
    }
    const walls = new Walls();
    walls.update([...homes.all()]);
    expect(more).toBe(true);
    if (!alone) expect([...homes.all()][0]).not.toBe(first);
    let inside = 0;
    for (let i = 0; i < 6000; i++) {
      const [a, b, c] = [(i * 0.754877) % 1, (i * 0.569841) % 1, (i * 0.3247) % 1];
      const spot: Vec3 = [
        home.origin[0] + (a - 0.5) * 24,
        FLOOR + b * 9,
        home.origin[2] + (c - 0.5) * 24,
      ];
      if (habitats.roomAt(spot)) {
        inside++;
        expect(walls.gap(spot)).toBeLessThan(0.02);
      }
    }
    expect(inside).toBeGreaterThan(50);
    // Right up to the glass, there is water.
    const { at, reach } = [...homes.all()][0] ?? first;
    expect(walls.holds([at[0] + reach + 0.1, at[1], at[2]])).toBe(false);
  },
);

it('takes an array far out on its cable for a thing of its own', () => {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const place = (id: string, look: Aim) =>
    habitats.add(habitats.propose(habitats.module(id), look, ground));
  const { home } = place('hab_room', aim([0, FLOOR + 1.6, 0], [6, FLOOR, 0]));
  const [x, , z] = home.origin;
  for (const out of [10, 150, 156])
    place('hab_solar', aim([x, FLOOR + 1.6, z + out + 5], [x, FLOOR, z + out]));
  expect(home.pieces).toHaveLength(4);
  const all = [...new HomeWalls(habitats).all()];
  expect(all).toHaveLength(2);
  for (const { reach } of all) expect(reach).toBeLessThan(12);
});
