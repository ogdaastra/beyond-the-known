import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { DeepCurrents, spout, type DeepWaterPlan } from './deep-currents';
import { gasAt } from './roof-gas';

/** One of everything, far enough apart that none of them reaches another. */
const plan = {
  mouth: { x: 0, z: 0, lip: 20, throat: 12 },
  lipY: -300,
  coneY: -400,
  draught: (seconds) => (seconds % 10 < 5 ? 1 : 0),
  lifts: [
    [
      [200, -500, 0, 10],
      [200, -300, 0, 10],
    ],
  ],
  sandfalls: [{ at: [400, -350, 0], r: 3 }],
  chimneys: [
    [0, 500, 5, 30],
    [60, 500, 5, 30],
  ],
  eruptions: [{ chimney: 1 }],
  boiling: (_, seconds) =>
    seconds < 7 ? seconds / 7 - 1 : seconds < 13 ? (seconds - 7) / 6 : null,
  roofY: -570,
  brineY: -650,
  lakes: [[0, 800, 20]],
  ambient: () => -6,
} satisfies DeepWaterPlan;
const make = () => {
  const water = new DeepCurrents(plan);
  water.tops.splice(0, 2, -620, -620);
  return water;
};
const flow = (at: Vec3, seconds = 0) => {
  const out: [number, number, number] = [9, 9, 9];
  return { any: make().flow(at, seconds, out), out };
};
const soak = (at: Vec3, seconds = 0) => ({ ...make().soak(at, seconds) });

describe('the draught', () => {
  it('takes somebody in from the side and then down, faster than they can swim', () => {
    const [x, y] = flow([15, -299, 0]).out;
    expect(x).toBeLessThan(-0.5);
    expect(y).toBeLessThan(-1);
    expect(flow([0, -330, 0]).out[1]).toBeLessThan(-3);
  });

  it('lets go in its rests, and never reaches far over the hole or away from it', () => {
    expect(flow([0, -330, 0], 6)).toEqual({ any: false, out: [0, 0, 0] });
    for (const at of [
      [0, -280, 0],
      [45, -299, 0],
      [0, -405, 0],
    ] as const)
      expect(flow(at).any, at.join()).toBe(false);
  });
});

it('carries upwards all the way along warm water, and keeps to the middle of it', () => {
  for (let y = -495; y < -304; y += 10) {
    const { out } = flow([204, y, 0]);
    expect(out[1], String(y)).toBeGreaterThan(3);
    expect(out[0]).toBeLessThan(0);
  }
  expect(flow([211, -400, 0]).any).toBe(false);
  expect(soak([200, -400, 0])).toMatchObject({ lifted: true, scald: 0 });
  expect(soak([200, -400, 0]).degrees).toBeGreaterThan(5);
  expect(soak([240, -400, 0])).toMatchObject({ lifted: false, degrees: -6 });
});

it('buries only whoever is under the sand', () => {
  expect(soak([401, -380, 0]).sand).toBe(0);
  expect(soak([404, -380, 0]).sand).toBeNull();
  expect(soak([400, -340, 0]).sand).toBeNull();
  expect(flow([400, -380, 0]).out[1]).toBeLessThan(-2);
});

describe('a chimney', () => {
  it('scalds at its mouth and against its side, and not from a few metres off', () => {
    expect(soak([0, -617, 500]).scald).toBeGreaterThan(0.8);
    expect(soak([5.2, -630, 500]).scald).toBeGreaterThan(0.4);
    const off = soak([9, -630, 500]);
    expect(off.scald).toBe(0);
    expect(off.degrees).toBeGreaterThan(0);
    expect(soak([0, -606, 500]).scald).toBe(0);
  });

  it('only boils over once it has worked up to it, and climbs instead of being everywhere', () => {
    const over: Vec3 = [60, -585, 500];
    expect(soak(over, 6.9).jet).toBeNull();
    expect(soak(over, 7.1).jet).toBeNull();
    expect(soak(over, 9)).toMatchObject({ jet: 0 });
    expect(soak(over, 9).scald).toBeGreaterThan(3);
    expect(soak(over, 14).jet).toBeNull();
    // Out from over it is far enough.
    expect(soak([74, -600, 500], 9).jet).toBeNull();
    expect(flow(over, 9).out[1]).toBeGreaterThan(4);
  });

  it('has no jet before and after', () => {
    expect([-0.1, 0, 1, 1.1].map(spout)).toEqual([0, 0, 0, 0]);
    expect(spout(0.5)).toBe(1);
  });

  it('does nothing until the ground says how high it stands', () => {
    const water = new DeepCurrents(plan);
    expect(water.soak([0, -617, 500], 9).scald).toBe(0);
    expect(water.flow([60, -600, 500], 9, [0, 0, 0])).toBe(false);
  });
});

it('floats somebody up out of brine, which is only in the hollows', () => {
  expect(soak([0, -652, 800]).brine).toBe(1);
  expect(soak([0, -649, 800]).brine).toBe(0);
  expect(soak([60, -652, 800]).brine).toBe(0);
  expect(flow([0, -652, 800]).out[1]).toBeGreaterThan(1);
});

it('has air above the skin of the water under a roof, and only there', () => {
  const domes = [{ at: [10, -360, 20], r: 8, top: -350 }] as const;
  expect(gasAt(domes, [10, -355, 20])).toEqual({ level: -360, stale: false });
  // Just under it the eye is still in the water, and the surface is the one that it comes up to.
  expect(gasAt(domes, [12, -361, 20])).toEqual({ level: -360, stale: false });
  for (const at of [
    [10, -364, 20],
    [10, -340, 20],
    [19, -355, 20],
  ] as const)
    expect(gasAt(domes, at), at.join()).toBeNull();
});
