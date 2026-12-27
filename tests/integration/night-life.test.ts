import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { apart } from '../../src/wildlife/sea';
import { creatures, stage } from './sea-stage';

const DAY = 28 * 60;
const beds = creatures.find(({ habit }) => habit === 'keeps_behind')?.grounds ?? [];
const NIGHT = 1010;

type Stage = Awaited<ReturnType<typeof stage>>;

function first({ night }: Stage) {
  const one = night.heelers[1];
  if (!one) throw new Error('Nobody lives there');
  return one;
}

/** Somebody who looks along `turn`, with a lamp in their hand or without one. */
function diver(here: Stage, eye: Vec3) {
  const { camera, lamps } = here;
  return (turn: number, lit = true) => {
    camera.position.set(...eye);
    camera.rotation.set(0, turn, 0);
    camera.updateMatrixWorld();
    lamps.length = 0;
    const direction = [-Math.sin(turn), 0, -Math.cos(turn)] as const;
    if (lit) lamps.push({ position: eye, direction, metres: 34 });
  };
}

describe('after dark', () => {
  it('comes along behind a lamp, gives way to a look, and passes once when the light is out', async () => {
    const [x = 0, , z = 0] = beds[1]?.at ?? [];
    const eye: Vec3 = [x + 18, -26, z + 12];
    const here = await stage(eye, NIGHT, 120);
    const one = first(here);
    const { sea } = here.living;
    const hold = diver(here, eye);
    const pushes = Math.max(...one.balls.map(({ girth }) => girth));
    let [turn, nearest] = [0, Infinity];
    const seen = new Set<string>();
    const go = (seconds: number, until: () => boolean, lit = true) => {
      for (let t = 0; t < seconds; t += 0.1) {
        hold(turn, lit);
        here.step(0.1);
        if (!one.about) {
          if (until()) return true;
          continue;
        }
        seen.add(one.mood);
        nearest = Math.min(nearest, one.far);
        // Never into rock, and never into anybody.
        const [px, py, pz] = one.rover.position;
        expect(py).toBeGreaterThan((sea.floor(px, pz) ?? -Infinity) + 0.8);
        expect(one.far).toBeGreaterThan(1.2);
        if (until()) return true;
      }
      return false;
    };
    // Not on every night. This is one of the others.
    const { sky } = here.services as unknown as { sky: { seconds: number } };
    for (let i = 0; i < 30; i++) {
      go(0.1, () => true);
      if (one.keen) break;
      sky.seconds += DAY;
    }
    expect(one.keen).toBe(true);
    expect(one.about).toBe(false);
    // It takes its time, and then it is out of sight.
    expect(go(170, () => one.following)).toBe(true);
    expect(one.far).toBeGreaterThan(30);
    expect(here.night.whereabouts()).toEqual(one.rover.position);
    expect(go(60, () => one.mood === 'edge')).toBe(true);
    expect(here.night.whereabouts()).toBeNull();
    expect(nearest).toBeGreaterThan(8);
    const angle = () => {
      const [px, , pz] = one.rover.position;
      const off = Math.atan2(eye[0] - px, eye[2] - pz) - turn;
      return Math.atan2(Math.sin(off), Math.cos(off));
    };
    expect(go(12, () => Math.abs(angle()) < 0.55)).toBe(true);
    // At the edge of the light, and not in it.
    expect(one.looks).toBe(0);
    turn += angle();
    expect(go(1, () => one.mood === 'backing')).toBe(true);
    const before = one.far;
    go(1.6, () => false);
    expect(one.eyes).toBeLessThan(-0.8);
    expect(one.far).toBeGreaterThan(before + 0.5);
    // Backwards, with its face to them.
    const { nose, velocity, position } = one.rover;
    const way = apart(eye, position);
    const towards = (v: Vec3) =>
      ((eye[0] - position[0]) * v[0] + (eye[2] - position[2]) * v[2]) / way;
    expect(towards(nose)).toBeGreaterThan(0.8);
    expect(towards(velocity)).toBeLessThan(-1);
    expect(go(20, () => one.mood === 'hidden')).toBe(true);
    expect(one.far).toBeGreaterThan(32);
    expect(go(60, () => one.mood === 'behind' && one.far < 25)).toBe(true);
    // Somebody who sits in the dark gets no more of it than the water that it moves.
    expect(go(30, () => one.mood === 'passing', false)).toBe(true);
    nearest = Infinity;
    go(16, () => one.mood !== 'passing', false);
    expect(nearest).toBeLessThan(4 + pushes);
    expect([...seen]).not.toContain('rousing');
    // It is home before it gets light.
    sky.seconds += DAY + 60 - (sky.seconds % DAY);
    expect(go(60, () => !one.about)).toBe(true);
  }, 60000);

  it('is nowhere to be seen without a lamp, or up where it is shallow', async () => {
    const [x = 0, , z = 0] = beds[1]?.at ?? [];
    for (const [deep, lit] of [
      [-26, false],
      [-9, true],
    ] as const) {
      const eye: Vec3 = [x + 18, deep, z + 12];
      const here = await stage(eye, NIGHT, 60);
      const hold = diver(here, eye);
      for (let t = 0; t < 180; t += 0.25) {
        hold(0, lit);
        here.step(0.25);
        expect(here.night.behind).toBeNull();
      }
    }
  }, 60000);
});

describe('by day', () => {
  it.each(beds.map(({ at }, i) => [i, at] as const))('sleeps on bed %i', async (i, at) => {
    const eye: Vec3 = [at[0] + 5, at[1] + 3.4, at[2]];
    const here = await stage(eye, 420, 20);
    const one = here.night.heelers[i];
    if (!one) throw new Error('Nobody lives there');
    here.camera.lookAt(...at);
    for (let t = 0; t < 3; t += 0.1) here.step(0.1);
    expect(one.mood).toBe('asleep');
    // All of it lies on the ground, none of it under it and none of it in the air.
    for (const { at: spot } of one.balls) {
      const over = spot[1] - (here.living.sea.floor(spot[0], spot[2], at[1] + 4) ?? 0);
      expect(over).toBeGreaterThan(0.2);
      expect(over).toBeLessThan(0.45);
    }
    // It has a look at whoever that is.
    expect(one.eyes).toBeGreaterThanOrEqual(0);
    here.camera.position.set(at[0] + 30, at[1] + 5, at[2]);
    for (let t = 0; t < 8; t += 0.1) here.step(0.1);
    expect(one.eyes).toBeLessThan(-0.9);
  });

  it('gets up and goes when somebody lies down on it', async () => {
    const at = beds[0]?.at ?? [0, 0, 0];
    const here = await stage([at[0] + 6, at[1] + 3, at[2]], 420, 60);
    const [one] = here.night.heelers;
    for (let t = 0; t < 1; t += 0.1) here.step(0.1);
    here.camera.position.set(...(one?.rover.position ?? at));
    for (let t = 0; t < 9; t += 0.1) here.step(0.1);
    expect(one?.mood).toBe('leaving');
    expect(one?.far).toBeGreaterThan(6);
  });
});
