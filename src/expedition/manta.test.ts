import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { crushing, FLOAT, Manta, type Helm, type Traits } from './manta';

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
