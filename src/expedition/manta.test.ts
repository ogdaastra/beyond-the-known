import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { CHART, Waves } from '../core';
import { lieOn } from './afloat';
import { crushing, FLOAT, Manta, type Helm, type Traits } from './manta';
import { swell } from './swell';

const dt = 1 / 60;
const traits: Traits = { depth: 45, speed: 7, drain: 0.4, noise: 1, wear: 1 };
const idle: Helm = {
  forward: 0,
  right: 0,
  rise: 0,
  boost: false,
  quiet: false,
  yaw: 0,
  pitch: 0,
};
const fine = { powered: true, sound: true };

function run(craft: Manta, helm: Helm, seconds: number, start = 20, state = fine) {
  const at: [number, number, number] = [0, -start, 0];
  const out: [number, number, number] = [0, 0, 0];
  let used = 0;
  for (let t = 0; t < seconds; t += dt) {
    used += craft.step(dt, helm, traits, { depth: -at[1], current: null }, state, out);
    for (const i of [0, 1, 2] as const) at[i] += out[i];
  }
  return { at, used };
}

it('flies where the pilot looks, and glides on when the motors stop', () => {
  const craft = new Manta();
  run(craft, { ...idle, forward: 1 }, 6);
  expect(craft.speed).toBeGreaterThan(6.8);
  expect(craft.velocity[2]).toBeLessThan(-6.8);
  // A quarter turn to the left and up.
  const turned = run(craft, { ...idle, forward: 1, yaw: Math.PI / 2, pitch: 0.4 }, 5);
  expect(craft.velocity[0]).toBeLessThan(-6);
  expect(turned.at[1]).toBeGreaterThan(-19);
  expect(Math.abs(craft.velocity[2])).toBeLessThan(0.4);
  const before = craft.speed;
  run(craft, { ...idle, yaw: Math.PI / 2 }, 1);
  expect(craft.speed).toBeGreaterThan(before * 0.45);
  run(craft, { ...idle, yaw: Math.PI / 2 }, 12);
  expect(craft.speed).toBe(0);
  expect(craft.pitch).toBeCloseTo(0, 2);
});

it('lets the pilot look about at rest before the hull turns to follow', () => {
  const craft = new Manta();
  run(craft, { ...idle, yaw: 0.9 }, 3);
  expect(craft.yaw).toBeCloseTo(0, 3);
  run(craft, { ...idle, yaw: 2 }, 6);
  expect(craft.yaw).toBeGreaterThan(0.7);
  expect(craft.yaw).toBeLessThan(1);
});

it('leans into a turn and comes level again', () => {
  const craft = new Manta();
  run(craft, { ...idle, forward: 1 }, 4);
  run(craft, { ...idle, forward: 1, yaw: 2.6 }, 0.8);
  expect(craft.roll).toBeGreaterThan(0.25);
  run(craft, { ...idle, forward: 1, yaw: 2.6 }, 5);
  expect(Math.abs(craft.roll)).toBeLessThan(0.05);
});

it('holds a depth, sinks and rises on its tanks, and never leaves the water', () => {
  const craft = new Manta();
  expect(run(craft, idle, 5).at[1]).toBe(-20);
  expect(run(craft, { ...idle, rise: -1 }, 4).at[1]).toBeLessThan(-28);
  expect(run(craft, { ...idle, rise: 1 }, 20, 12).at[1]).toBeCloseTo(-FLOAT, 1);
  const leap = run(craft, { ...idle, forward: 1, boost: true, pitch: 1 }, 6, 8);
  expect(leap.at[1]).toBeLessThan(-FLOAT + 0.05);
});

it('trades speed against charge and noise', () => {
  const cruise = new Manta();
  const quiet = new Manta();
  const boost = new Manta();
  const a = run(cruise, { ...idle, forward: 1 }, 10);
  const b = run(quiet, { ...idle, forward: 1, quiet: true }, 10);
  const c = run(boost, { ...idle, forward: 1, boost: true }, 10);
  const range = ({ at, used }: typeof a) => -at[2] / used;
  expect(-b.at[2]).toBeLessThan(-a.at[2] * 0.5);
  expect(-c.at[2]).toBeGreaterThan(-a.at[2] * 1.4);
  expect(range(b)).toBeGreaterThan(range(a) * 1.3);
  expect(range(c)).toBeLessThan(range(a) * 0.7);
  expect(quiet.noise).toBeLessThan(cruise.noise * 0.5);
  expect(boost.noise).toBeGreaterThan(cruise.noise * 1.4);
});

it('comes up with a flat cell or a broken hull', () => {
  const flat = new Manta();
  // Pedals: a slow way home that takes nothing from the cell.
  const none = run(flat, { ...idle, forward: 1, rise: 0 }, 10, 20, { powered: false, sound: true });
  expect(none.at[1]).toBeCloseTo(-20, 1);
  expect(-none.at[2]).toBeGreaterThan(8);
  expect(-none.at[2]).toBeLessThan(16);
  expect(none.used).toBe(0);
  const up = run(flat, { ...idle, rise: 1 }, 20, 20, { powered: false, sound: true });
  expect(up.at[1]).toBeCloseTo(-FLOAT, 1);
  // Nobody has to do anything for a broken one.
  const broken = run(new Manta(), idle, 20, 20, { powered: true, sound: false });
  expect(broken.at[1]).toBeCloseTo(-FLOAT, 1);
});

it('takes damage from a hard knock, not from a scrape, and stops against what it hit', () => {
  const craft = new Manta();
  run(craft, { ...idle, forward: 1 }, 6);
  const step: Vec3 = [0, 0, craft.velocity[2] * dt];
  expect(craft.meet(step, [0, 0, step[2] * 0.9])).toBe(0);
  expect(craft.meet(step, [0, 0, 0])).toBeGreaterThan(0.08);
  expect(craft.velocity[2]).toBeCloseTo(0);
});

it('is only crushed past the depth it is rated for', () => {
  expect(crushing(45, 45)).toBe(0);
  expect(crushing(46, 45)).toBeGreaterThan(0);
  // Long enough to notice and climb out again.
  expect(1 / crushing(55, 45)).toBeGreaterThan(20);
});

it('floats at its line, and dives from there', () => {
  const craft = new Manta();
  expect(run(craft, idle, 4, FLOAT).at[1]).toBeCloseTo(-FLOAT, 3);
  expect(run(craft, idle, 4, 0).at[1]).toBeCloseTo(-FLOAT, 2);
  expect(run(craft, { ...idle, rise: -1 }, 2, FLOAT).at[1]).toBeLessThan(-3);
  expect(run(craft, { ...idle, forward: 1, pitch: -0.6 }, 3, FLOAT).at[1]).toBeLessThan(-3);
});

/** Two whole beats in a sea that swells, after getting up to speed in one that does not. */
function ride(helm: Partial<Helm>, { state = fine, room = Infinity, swells = true } = {}) {
  const craft = new Manta();
  const out: [number, number, number] = [0, 0, 0];
  const asked = { ...idle, forward: 1, ...helm };
  let [gone, used, fastest, loudest] = [0, 0, 0, 0];
  for (let t = -6; t < 24; t += dt) {
    const push = swells && t >= 0 ? swell(t) : 0;
    const sea = { depth: 20, current: null, swell: push, room };
    const spent = craft.step(dt, asked, traits, sea, state, out);
    if (t < 0) continue;
    gone -= out[2];
    used += spent;
    fastest = Math.max(fastest, craft.speed);
    if (push > 0.9) loudest = Math.max(loudest, craft.noise);
  }
  return { gone, used, fastest, loudest };
}

it('is carried by a swell, further, for less charge and with less noise', () => {
  const calm = ride({}, { swells: false });
  const carried = ride({});
  expect(carried.gone - calm.gone).toBeGreaterThan(35);
  expect(carried.fastest).toBeGreaterThan(14);
  expect(carried.fastest).toBeLessThan(16.1);
  expect(carried.used).toBeLessThan(calm.used * 0.85);
  expect(carried.loudest).toBeLessThan(0.15);
  expect(ride({ quiet: true }).fastest).toBeLessThan(carried.fastest - 3);
  expect(ride({ boost: true }).fastest).toBeLessThan(16.1);
  // It takes a tired pilot home as well.
  const flat = { powered: false, sound: true };
  expect(ride({}, { state: flat }).gone).toBeGreaterThan(
    ride({}, { state: flat, swells: false }).gone * 1.8,
  );
});

it('lets a swell go by unless the pilot holds forward into clear water', () => {
  expect(ride({ forward: 0 }).gone).toBe(0);
  expect(ride({ forward: -1 }).gone).toBeCloseTo(ride({ forward: -1 }, { swells: false }).gone);
  expect(ride({}, { room: 8 }).gone).toBeCloseTo(ride({}, { swells: false }).gone, 5);
});

it('is no faster than its motors by the time it meets rock', () => {
  for (const wall of [20, 40, 60, 80, 100]) {
    const craft = new Manta();
    const out: [number, number, number] = [0, 0, 0];
    let left = wall;
    for (let t = -4; left > 0; t += dt) {
      const sea = { depth: 20, current: null, swell: t < 0 ? 0 : swell(t), room: left };
      craft.step(dt, { ...idle, forward: 1 }, traits, sea, fine, out);
      left += out[2];
    }
    expect(craft.speed).toBeLessThan(traits.speed + 0.8);
  }
});

/** Straight on for a while, and how high and how long it was out of the water. */
function hop(craft: Manta, helm: Helm, open: boolean, seconds = 9) {
  const at: [number, number, number] = [0, -9, 0];
  const out: [number, number, number] = [0, 0, 0];
  let [top, longest, slap] = [-9, 0, 0];
  for (let t = 0; t < seconds; t += dt) {
    craft.step(dt, helm, traits, { depth: -at[1], current: null, open }, fine, out);
    for (const i of [0, 1, 2] as const) at[i] += out[i];
    top = Math.max(top, at[1]);
    longest = Math.max(longest, craft.aloft ?? 0);
    slap = Math.max(slap, craft.slapped);
  }
  return { top, longest, slap };
}

it('leaps out of an open sea when it is fast enough, and its wings let go of it again', () => {
  const up = { ...idle, forward: 1, pitch: 0.5 };
  const leap = hop(new Manta(), { ...up, boost: true }, true);
  expect(leap.top).toBeGreaterThan(2);
  expect(leap.longest).toBeGreaterThan(1.5);
  expect(leap.longest).toBeLessThan(3);
  expect(leap.slap).toBeGreaterThan(3);
  // Not at cruise, and not with land ahead.
  expect(hop(new Manta(), up, true).top).toBeLessThan(0);
  expect(hop(new Manta(), { ...up, boost: true }, false).top).toBeLessThan(0);
});

it('falls when there is no sea under it, whatever the pilot asks for', () => {
  const craft = new Manta();
  const out: [number, number, number] = [0, 0, 0];
  const helm = { ...idle, forward: 1, rise: 1, boost: true, pitch: 0.9 };
  let y = 30;
  let seconds = 0;
  for (; y > 0 && seconds < 9; seconds += dt) {
    craft.step(dt, helm, traits, { depth: -y, current: null, open: true }, fine, out);
    y += out[1];
  }
  // As fast as anything falls from there.
  expect(seconds).toBeCloseTo(Math.sqrt(60 / 9.8), 1);
});

it('has nothing to push with on a bank, and slides back off it', () => {
  const craft = new Manta();
  const out: [number, number, number] = [0, 0, 0];
  const helm = { ...idle, forward: 1, boost: true };
  const push = (forward: number, seconds: number) => {
    let z = 0;
    for (let t = 0; t < seconds; t += dt) {
      const sea = { depth: FLOAT - 0.6, current: null, back: [0, 0, 1] as const };
      craft.step(dt, { ...helm, forward }, traits, sea, fine, out);
      z += out[2];
    }
    return z;
  };
  expect(push(1, 2)).toBeGreaterThan(1);
  expect(push(0, 2)).toBeGreaterThan(3);
});

it('rides the waves of a storm at its line, and lies on them without being thrown out', () => {
  const waves = new Waves();
  const points = Uint8Array.from({ length: 2 * CHART.size ** 2 }, (_, i) => (i % 2 ? 0 : 255));
  waves.chart = { points, size: CHART.size };
  /** How far it is off its line at most, how high it got, and how far it lay over. */
  const sail = (helm: Helm, height: number) => {
    const craft = new Manta();
    waves.set(height, 0);
    const at: [number, number, number] = [0, waves.rise(0, 0) - FLOAT, 0];
    const out: [number, number, number] = [0, 0, 0];
    const flow: [number, number, number] = [0, 0, 0];
    let [off, high, low, over, aloft] = [0, -9, 9, 0, 0];
    for (let t = 0; t < 60; t += dt) {
      waves.set(height, t);
      const depth = waves.rise(at[0], at[2]) - at[1];
      waves.flow(at, depth, flow);
      const lying = lieOn(waves, [at[0], -depth, at[2]], craft.yaw, false, {
        rise: 0,
        nod: 0,
        list: 0,
      });
      const { rate, slope } = waves.at(at[0], at[2]);
      const here = height ? { rate, slope, flow, lying } : null;
      craft.step(dt, helm, traits, { depth, current: null, waves: here }, fine, out);
      for (const i of [0, 1, 2] as const) at[i] += out[i];
      waves.set(height, t + dt);
      off = Math.max(off, Math.abs(waves.rise(at[0], at[2]) - at[1] - FLOAT));
      high = Math.max(high, at[1]);
      low = Math.min(low, at[1]);
      over = Math.max(over, Math.abs(craft.nod), Math.abs(craft.list));
      if (craft.aloft !== null) aloft += dt;
    }
    return { off, tall: high - low, over, aloft };
  };
  const drifting = sail(idle, 1);
  expect(drifting.tall).toBeGreaterThan(2.4);
  expect(drifting.off).toBeLessThan(0.45);
  expect(drifting.over).toBeGreaterThan(0.12);
  expect(drifting.over).toBeLessThan(0.45);
  expect(drifting.aloft).toBe(0);
  // Under way as well, however the pilot goes at them.
  for (const yaw of [0, 1.6, 3]) {
    const under = sail({ ...idle, forward: 1, yaw }, 1);
    expect(under.off).toBeLessThan(1.2);
    expect(under.aloft).toBe(0);
  }
  const calm = sail(idle, 0);
  expect(calm).toEqual({ off: 0, tall: 0, over: 0, aloft: 0 });
});
