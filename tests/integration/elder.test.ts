import { expect, it } from 'vitest';
import { ConeGeometry } from 'three';
import type { Lodger } from '../../src/expedition/reef/plan';
import { GiantsReef } from '../../src/giants-reef';
import { createRapierPhysics } from '../../src/physics';
import { ElderLife, type Lodging } from '../../src/wildlife';
import { DAY } from '../../src/wildlife/last-night';
import { restings } from '../../src/wildlife/resting';
import type { ColliderDesc, GameServices, GroundSample, Vec3 } from '../../src/contracts';
import { bedAt, lay, stage } from './sea-stage';

const form = new ConeGeometry(0.4, 1, 8).translate(0, 0.5, 0);

/** Somebody who swims, as large as they are to everything solid. */
const SWIMMER = { height: 0.72, radius: 0.32, stepHeight: 0, maxSlope: Math.PI / 4 };
/** Level ground, as steep as nothing. */
const groundAt = (x: number, z: number): GroundSample => ({
  ...{ y: bedAt(x, z) ?? 0, up: 1, toward: [0, 0], kind: 'sand', damp: 0, open: 1 },
});
const watch = () => () => undefined;

/** With somebody on the bed beside it, so many days after it fell. */
async function beside(days: number, place = restings[1]) {
  if (!place) throw new Error('There is nowhere for it to lie');
  const { at, heading } = place;
  const eye: Vec3 = [at[0] + 9 * Math.cos(heading), at[1] + 3, at[2] - 9 * Math.sin(heading)];
  const sea = await stage(eye, 40 * DAY + 400, 60);
  const solid: ColliderDesc[] = [];
  const physics = {
    ...sea.services.physics,
    addCollider: (one: ColliderDesc) => solid.push(one),
    removeCollider: () => solid.pop(),
  };
  const services = { ...sea.services, physics } as unknown as GameServices;
  const life = new ElderLife(
    { watch, rated: () => 200, busy: () => false, parked: () => [] },
    sea.living,
  );
  life.init(services);
  const [x, y, z] = at;
  const provider = life.one.saveProvider();
  provider.restore(
    provider.parse({ fell: { x, y, z, heading, hour: sea.hour - days * DAY }, found: true }),
  );
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      sea.step(0.05);
      life.update(0.05);
    }
  };
  const shown = () =>
    [...sea.drawn].filter(({ name, visible }) => visible && name.startsWith('elder')).map(({ name }) => name); // prettier-ignore
  return { ...sea, services, at, eye, life, solid, run, shown };
}

it('has a bed under all of it, wherever it may come to lie', async () => {
  for (const { at, heading } of restings) {
    await lay(at, 30);
    const heights = [-17, -10, -3, 4, 11, 17].map((along) =>
      bedAt(at[0] + along * Math.sin(heading), at[2] + along * Math.cos(heading)),
    );
    for (const height of heights) expect(Math.abs((height ?? 0) - at[1]), String(at)).toBeLessThan(2.4);
  }
}, 20_000); // prettier-ignore

it('is emptied, then lit, and what is solid of it changes with that', async () => {
  const { life, run, shown, solid } = await beside(1);
  run(3);
  expect(shown()).toEqual(expect.arrayContaining(['elder', 'elder-clearer']));
  expect(shown()).not.toContain('elder-tenant');
  expect(solid.every(({ shape }) => shape.kind === 'hull')).toBe(true);
  expect(solid.length).toBeGreaterThan(6);
  life.dispose();
  const later = await beside(12);
  later.run(3);
  expect(later.shown().sort()).toEqual(['elder-bones', 'elder-tenant']);
  expect(later.solid.map(({ shape }) => shape.kind)).toEqual(['trimesh']);
  // From far away there is nothing of it to draw.
  later.camera.position.x += 400;
  later.run(1);
  expect(later.shown()).toEqual([]);
  expect(later.solid).toEqual([]);
  later.life.dispose();
}, 20_000);

it('leaves room to swim through between its ribs', async () => {
  const { life, run, solid } = await beside(12);
  run(3);
  // The physics would ask the window of the stage for the time, and that has no clock.
  Reflect.deleteProperty(globalThis, 'window');
  const physics = await createRapierPhysics();
  for (const one of solid) physics.addCollider(one);
  const { spine } = life.one.pose;
  // From behind its shoulders to the last of its ribs, low over the bed.
  const way = [5, 6, 7, 8, 9, 10].map((i): Vec3 => {
    const [x, , z] = spine[i] ?? [0, 0, 0];
    return [x, (bedAt(x, z) ?? 0) + 1.35, z];
  });
  const [from, ...on] = way;
  if (!from) throw new Error('There is no way in');
  const body = physics.createCharacter({ ...SWIMMER, position: from });
  physics.step(1 / 60);
  for (const to of on)
    for (let i = 0; i < 90; i++) {
      const by = to.map((v, k) => v - (body.position[k] ?? 0));
      const far = Math.hypot(...by);
      if (far < 0.1) break;
      const step = Math.min(1, 0.05 / far);
      body.move([(by[0] ?? 0) * step, (by[1] ?? 0) * step, (by[2] ?? 0) * step]);
      physics.step(1 / 60);
    }
  const end = on.at(-1) ?? from;
  expect(Math.hypot(...end.map((v, k) => v - (body.position[k] ?? 0)))).toBeLessThan(0.4);
  // And they are all round, on either side and overhead.
  const heading = life.one.fell?.heading ?? 0;
  const round = [0, 0.25, 0.5, 0.75, 1].map((turn) => {
    const [out, up] = [Math.cos(turn * Math.PI), Math.sin(turn * Math.PI)];
    const ray: Vec3 = [out * Math.cos(heading), up, -out * Math.sin(heading)];
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      const [a, b] = [way[Math.floor(k / 12)] ?? from, way[Math.floor(k / 12) + 1] ?? from];
      const at = a.map((v, n) => v + ((b[n] ?? v) - v) * ((k % 12) / 12)) as unknown as Vec3;
      if (physics.raycast(at, ray, 5)) hits++;
    }
    return hits / 60;
  });
  expect(Math.min(...round)).toBeGreaterThan(0.1);
  physics.dispose();
  life.dispose();
}, 20_000);

it('grows into a reef of what is there anyway, a little at a time, and lets go of all of it', async () => {
  const { life, run, services, at } = await beside(8);
  run(3);
  const grafts = new Map<string, number>();
  const homes = new Map<string, Lodging>();
  const garden = {
    graft: (id: string, rows: ReadonlyMap<string, Float32Array> | null) => {
      if (rows)
        grafts.set(
          id,
          [...rows.values()].reduce((all, { length }) => all + length / 16, 0),
        );
      else grafts.delete(id);
    },
    lodger: (): Lodger => ({ stance: 'up', girth: [0.9, 1.3], form, weight: 600 }),
    neighbours: () => new Map([['polyps', 40], ['tables', 25], ['starlet', 12]]), // prettier-ignore
  };
  const neighbours = {
    house: (id: string, one: Lodging | null) => {
      if (one) homes.set(id, one);
      else homes.delete(id);
    },
  };
  const reef = new GiantsReef(life, garden, neighbours);
  reef.init({ ...services, world: { ...services.world, groundAt } });
  const grow = () => {
    for (let i = 0; i < 4000; i++) reef.update(0.05);
    return [...grafts.values()].reduce((all, one) => all + one, 0);
  };
  const young = grow();
  const ages = (more: number) => {
    const { fell } = life.one;
    if (fell) life.one.fell = { ...fell, hour: fell.hour - more * DAY };
  };
  ages(6);
  const older = grow();
  ages(20);
  const whole = grow();
  expect(older).toBeGreaterThan(young);
  expect(whole).toBeGreaterThan(older + 100);
  expect(whole).toBeLessThan(1500);
  expect(homes.get('fall')?.share).toBe(1);
  for (const { at: walk } of homes.get('fall')?.walks ?? [])
    expect(Math.abs(walk[1] - at[1])).toBeLessThan(2.5);
  life.one.clear();
  reef.update(1);
  expect([grafts.size, homes.size]).toEqual([0, 0]);
  reef.dispose();
  life.dispose();
}, 30_000);
