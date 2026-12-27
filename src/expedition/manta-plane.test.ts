import { Quaternion, Euler, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { FLOAT, Manta, PITCH, type Helm, type Sea, type Stick, type Traits } from './manta';

const dt = 1 / 60;
const traits: Traits = { depth: 45, speed: 7, drain: 0.4, noise: 1, wear: 1 };
const fine = { powered: true, sound: true };

/** Flies it by hand and reads off how it lies and where it went, one entry for each step. */
function hand(depth = 20, sea: Partial<Sea> = {}, state = fine, levels = false) {
  const craft = new Manta();
  const at: [number, number, number] = [0, -depth, 0];
  const out: [number, number, number] = [0, 0, 0];
  let used = 0;
  const go = (
    forward: number,
    stick: Partial<Stick>,
    seconds: number,
    helm: Partial<Helm> = {},
  ) => {
    const track: { up: number; roll: number; y: number; aloft: boolean }[] = [];
    const [x, y, z] = at;
    const before = used;
    for (let t = 0; t < seconds; t += dt) {
      used += craft.step(
        dt,
        {
          forward,
          right: 0,
          rise: 0,
          boost: 0,
          quiet: false,
          yaw: 0,
          pitch: 0,
          stick: { pitch: 0, roll: 0, yaw: 0, levels, ...stick },
          ...helm,
        },
        traits,
        { depth: -at[1], current: null, ...sea },
        state,
        out,
      );
      for (const i of [0, 1, 2] as const) at[i] += out[i];
      track.push({ up: over(craft), roll: craft.roll, y: at[1], aloft: craft.aloft !== null });
    }
    return { track, moved: [at[0] - x, at[1] - y, at[2] - z] as const, used: used - before };
  };
  return { craft, at, go };
}
/** How far its back faces the sky, from 1 to -1. */
function over({ yaw, pitch, roll }: Manta): number {
  const turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
  return new Vector3(0, 1, 0).applyQuaternion(turn).y;
}

it('flies on by its throttle with nobody touching the stick', () => {
  const { craft, go } = hand();
  go(1, {}, 6);
  expect(craft.velocity[2]).toBeLessThan(-6.8);
  expect([craft.yaw, craft.pitch, craft.roll].map(Math.abs)).toEqual([0, 0, 0]);
  go(0, {}, 14);
  expect(craft.speed).toBe(0);
});

it('stays the way it was left, on its side and on its back, and turns on from there', () => {
  const { craft, go } = hand(40);
  go(1, {}, 4);
  go(1, { roll: 1 }, 0.5);
  go(1, {}, 1);
  const side = craft.roll;
  expect(side).toBeLessThan(-0.8);
  go(1, {}, 20);
  expect(craft.roll).toBeCloseTo(side, 2);
  while (over(craft) > -0.95) go(1, { roll: 1 }, dt);
  go(1, {}, 1);
  const back = over(craft);
  expect(back).toBeLessThan(-0.7);
  // At rest as well, with the nose where it is.
  go(1, { pitch: 1 }, 0.4);
  go(1, {}, 1);
  const { pitch } = craft;
  expect(pitch).toBeLessThan(-0.2);
  go(0, {}, 15);
  expect(craft.speed).toBeLessThan(0.05);
  expect(over(craft)).toBeCloseTo(back * Math.cos(pitch), 0);
  expect(craft.pitch).toBeCloseTo(pitch, 1);
  // Up is still up for the tanks.
  const { moved } = go(0, {}, 3, { rise: 1 });
  expect(moved[1]).toBeGreaterThan(3);
});

it('rudders round without a lean', () => {
  const { craft, go } = hand();
  go(1, {}, 4);
  go(1, { yaw: -1 }, 2);
  expect(craft.yaw).toBeGreaterThan(1.1);
  expect(Math.abs(craft.roll)).toBeLessThan(0.02);
});

it('comes level when it is let go, for somebody who wants that', () => {
  const { craft, go } = hand(20, {}, fine, true);
  go(1, {}, 4);
  go(1, { roll: 1 }, 0.6);
  // The right wing hangs, and the hull goes round to the right with it.
  expect(craft.roll).toBeLessThan(-0.8);
  expect(craft.yaw).toBeLessThan(-0.05);
  go(1, {}, 2.5);
  expect(Math.abs(craft.roll)).toBeLessThan(0.04);
  // A slower one gets there as well.
  go(0, { roll: -1 }, 0.6);
  expect(craft.roll).toBeGreaterThan(0.5);
});

it('goes all the way round, with the stick held over', () => {
  const { go } = hand();
  go(1, {}, 4);
  const { track } = go(1, { roll: 1 }, 3.2);
  expect(Math.min(...track.map(({ up }) => up))).toBeLessThan(-0.98);
  expect(track.at(-1)?.up).toBeGreaterThan(0);
});

it('flies a loop when the stick is held back, and rights itself wherever that is given up', () => {
  const { craft, go } = hand(60, {}, fine, true);
  go(1, {}, 4);
  const { track, moved } = go(1, { pitch: 1 }, 6);
  expect(Math.min(...track.map(({ up }) => up))).toBeLessThan(-0.95);
  expect(
    Math.max(...track.map(({ y }) => y)) - Math.min(...track.map(({ y }) => y)),
  ).toBeGreaterThan(5);
  expect(Math.abs(moved[0])).toBeLessThan(0.2);
  // Half of one more, and it hangs there upside down.
  while (over(craft) > -0.9) go(1, { pitch: 1 }, dt);
  go(1, {}, 4);
  expect(over(craft)).toBeGreaterThan(Math.cos(craft.pitch) - 0.02);
});

it('keeps the nose where it was put while it is under way, and levels it at rest', () => {
  const { craft, go } = hand(40, {}, fine, true);
  go(1, { pitch: 1 }, 0.5);
  const { pitch } = craft;
  expect(pitch).toBeGreaterThan(0.25);
  const { moved } = go(1, {}, 3);
  expect(craft.pitch).toBeGreaterThan(pitch - 0.02);
  expect(moved[1]).toBeGreaterThan(3);
  go(0, {}, 12);
  expect(Math.abs(craft.pitch)).toBeLessThan(0.03);
});

it('banks into a turn that is pulled, and turns on its rudder with the wings almost level', () => {
  const pulled = hand();
  pulled.go(1, {}, 4);
  pulled.go(1, { roll: 1 }, 0.6);
  pulled.go(1, { pitch: 1 }, 1);
  expect(pulled.craft.yaw).toBeLessThan(-1);
  expect(pulled.craft.roll).toBeLessThan(-0.6);
  const flat = hand(20, {}, fine, true);
  flat.go(1, {}, 4);
  flat.go(1, { yaw: -1 }, 2);
  expect(flat.craft.yaw).toBeGreaterThan(1.1);
  expect(flat.craft.roll).toBeGreaterThan(0.1);
  expect(flat.craft.roll).toBeLessThan(0.4);
  // Standing still as well.
  const still = hand();
  still.go(0, { yaw: 1 }, 1.5);
  expect(still.craft.yaw).toBeLessThan(-1.2);
  expect(still.craft.speed).toBe(0);
});

it('is quiet and thrifty at a low throttle by itself', () => {
  const cruise = hand();
  const slow = hand();
  const full = cruise.go(1, {}, 10);
  const low = slow.go(0.4, {}, 10);
  expect(slow.craft.noise).toBeLessThan(cruise.craft.noise * 0.5);
  expect(low.moved[2] / low.used).toBeLessThan((1.25 * full.moved[2]) / full.used);
});

it('goes a little faster, and uses a little more, for every bit of throttle past full', () => {
  const runs = [0, 0.02, 0.25, 0.5, 0.75, 1].map((boost) => {
    const one = hand(40);
    one.go(1, {}, 8, { boost });
    const { used } = one.go(1, {}, 1, { boost });
    return { speed: one.craft.speed, used, noise: one.craft.noise };
  });
  for (const key of ['speed', 'used', 'noise'] as const) {
    const all = runs.map((run) => run[key]);
    expect([...all].sort((a, b) => a - b)).toEqual(all);
    const [none = 0, first = 0] = all;
    expect((first - none) / ((all.at(-1) ?? 0) - none)).toBeLessThan(0.03);
  }
  expect(runs.at(-1)?.speed).toBeGreaterThan(1.5 * (runs[0]?.speed ?? 0));
});

it('answers to pedals at half the pace, and comes level by itself when nothing works', () => {
  const pedals = hand(20, {}, { powered: false, sound: true });
  const { used } = pedals.go(1, { yaw: 1 }, 2);
  expect(used).toBe(0);
  expect(pedals.craft.yaw).toBeLessThan(-0.8);
  const craft = hand();
  craft.go(1, { roll: 1, pitch: 1 }, 1.2);
  const lost = new Manta();
  Object.assign(lost, { yaw: craft.craft.yaw, pitch: craft.craft.pitch, roll: craft.craft.roll });
  const out: [number, number, number] = [0, 0, 0];
  const stick = { pitch: 1, roll: 1, yaw: 0 };
  const helm = {
    forward: 1,
    right: 0,
    rise: 0,
    boost: 0,
    quiet: false,
    yaw: 0,
    pitch: 0,
    stick,
  };
  for (let t = 0; t < 6; t += dt)
    lost.step(dt, helm, traits, { depth: 20, current: null }, { powered: true, sound: false }, out);
  expect(Math.abs(lost.roll)).toBeLessThan(0.05);
  expect(Math.abs(lost.pitch)).toBeLessThan(0.05);
});

it('comes down in time for somebody who climbs out with it on its back', () => {
  const { craft, go } = hand();
  while (over(craft) > -0.95) go(1, { roll: 1 }, dt);
  const out: [number, number, number] = [0, 0, 0];
  for (let t = 0; t < 0.6; t += dt)
    craft.step(dt, null, traits, { depth: 20, current: null }, fine, out);
  expect(over(craft)).toBeGreaterThan(0.95);
});

it('leaps with a whole roll in the air, and comes down the right way up', () => {
  const { craft, go } = hand(9, { open: true }, fine, true);
  go(1, {}, 3);
  go(1, { pitch: 1 }, 0.55, { boost: 1 });
  while (craft.aloft === null && craft.pitch > 0.1) go(1, {}, dt, { boost: 1 });
  expect(craft.aloft).not.toBeNull();
  const { track } = go(1, { roll: 1 }, 1.65);
  track.push(...go(1, {}, 1.4).track);
  const air = track.filter(({ aloft }) => aloft);
  expect(air.length).toBeGreaterThan(110);
  expect(Math.max(...air.map(({ roll }) => Math.abs(roll)))).toBeGreaterThan(3);
  expect(air.at(-1)?.up).toBeGreaterThan(0.8);
  go(1, {}, 3);
  expect(over(craft)).toBeGreaterThan(0.9);
});

it('puts its nose down by itself where the surface holds it', () => {
  const { craft, at, go } = hand(6);
  go(1, { pitch: 1 }, 0.8);
  go(1, {}, 6);
  expect(at[1]).toBeLessThan(-FLOAT + 0.05);
  expect(craft.pitch).toBeLessThan(0.3);
  // And it can always be put down again.
  go(1, { pitch: -1 }, 2.5);
  expect(at[1]).toBeLessThan(-3);
});

it('never tips over for somebody who asked for less motion', () => {
  const { craft, go } = hand(60);
  go(1, {}, 3);
  const calm = true;
  const { track } = go(1, { pitch: 1, roll: 1, calm }, 6);
  expect(Math.max(...track.map(({ roll }) => Math.abs(roll)))).toBeLessThan(0.6);
  expect(craft.pitch).toBeLessThan(PITCH + 0.05);
  // The roll stick is what they turn with.
  const { yaw } = craft;
  go(1, { roll: 1, calm }, 1);
  expect(Math.sin(craft.yaw - yaw)).toBeLessThan(-0.4);
});
