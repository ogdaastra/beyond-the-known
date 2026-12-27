import { expect, it } from 'vitest';
import { Walls } from '../core/walls';
import { nobody } from './neighbours';
import { PATIENCE, Pod, STROKE } from './pod';
import { apart, type Sea } from './sea';

const DT = 1 / 30;

/** A pod over a flat bed, somebody to meet it, and a clock. */
function scene(still = false) {
  let bed: number | null = -24;
  const visitor: Sea['visitor'] = {
    position: [0, -19, 30],
    velocity: [0, 0, 0],
    speed: 0,
    near: true,
    under: true,
    craft: false,
    noise: 0,
    cover: 0,
    quiet: 1,
  };
  const sea: Sea = {
    visitor,
    around: nobody,
    lamps: [],
    dark: 0,
    night: 0,
    time: 0,
    still,
    walls: new Walls(),
    floor: () => bed,
    stir: () => undefined,
    halo: () => undefined,
  };
  const pod = new Pod('test_pod', [0, -20, 0], 8);
  let now = 1;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT;
      pod.update(sea, now, visitor.position);
      each?.();
    }
  };
  return {
    pod,
    sea,
    visitor,
    run,
    ground: (height: number | null) => {
      bed = height;
    },
  };
}
const spots = (pod: Pod) => pod.members.map(({ rover }) => [...rover.position] as const);

it('waits for water, keeps to its course, and is gone when nobody is near', () => {
  const { pod, visitor, run, ground } = scene();
  ground(null);
  run(0.1);
  expect(pod.awake).toBe(false);
  ground(-1);
  run(0.1);
  expect(pod.members.every(({ position }) => position[0] === Infinity)).toBe(true);
  ground(-24);
  run(DT);
  const from = spots(pod);
  let length = 0;
  let last = spots(pod);
  run(60, () => {
    const next = spots(pod);
    length += apart(next[0] ?? [0, 0, 0], last[0] ?? [0, 0, 0]);
    last = next;
    for (const [x, y, z] of next) {
      expect(Math.abs(x)).toBeLessThan(5);
      expect(Math.abs(z)).toBeLessThan(11);
      expect(y).toBeGreaterThan(-23.2);
      expect(y).toBeLessThan(-17);
    }
  });
  // About half a metre a second, however unevenly.
  expect(length / 60).toBeGreaterThan(0.38);
  expect(length / 60).toBeLessThan(0.75);
  expect(from).not.toEqual(last);
  for (const { rover, position } of pod.members)
    expect(position[1] + 0.9).toBeCloseTo(rover.position[1]);
  visitor.position[0] = 99;
  run(DT);
  expect(pod.awake).toBe(false);
  expect(pod.members.some(({ position }) => Number.isFinite(position[0]))).toBe(false);
});

it('pushes off together on the shared beat, and glides in between', () => {
  const { pod, run } = scene();
  let strokes = 0;
  const fast: number[] = [];
  const slow: number[] = [];
  let t = 1;
  run(STROKE * 3, () => {
    t += DT;
    if (pod.stroke) strokes++;
    const speeds = pod.members.map(({ rover }) => rover.speed);
    if (t > STROKE && t % STROKE > 0.4 && t % STROKE < 1.2) fast.push(...speeds);
    if (t > STROKE && t % STROKE > 8 && t % STROKE < 11) slow.push(...speeds);
  });
  expect(strokes).toBe(3);
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  expect(mean(fast)).toBeGreaterThan(mean(slow) * 2.5);
});

it('stops for a scan, then goes on', () => {
  const { pod, run } = scene();
  run(5);
  pod.rest();
  run(1.6);
  const held = spots(pod);
  run(1);
  expect(pod.members.every(({ mood }) => mood === 'resting')).toBe(true);
  spots(pod).forEach((at, i) => {
    expect(apart(at, held[i] ?? [0, 0, 0])).toBeLessThan(0.12);
  });
  run(8);
  expect(pod.members.every(({ mood }) => mood === 'cruising')).toBe(true);
});

it('sends one to look at somebody who keeps still, and never closer than arm’s length', () => {
  const { pod, visitor, run } = scene();
  visitor.position[2] = 8;
  run(PATIENCE - 0.5);
  expect(pod.members.some(({ mood }) => mood === 'visiting')).toBe(false);
  let nearest = Infinity;
  let most = 0;
  run(16, () => {
    most = Math.max(most, pod.members.filter(({ mood }) => mood === 'visiting').length);
    for (const { rover } of pod.members)
      nearest = Math.min(nearest, apart(rover.position, visitor.position));
  });
  expect(most).toBe(1);
  expect(nearest).toBeLessThan(2.8);
  expect(nearest).toBeGreaterThan(1.3);

  // Haste ends the visit, without a panic.
  visitor.speed = 4;
  let top = 0;
  run(4, () => {
    top = Math.max(top, ...pod.members.map(({ rover }) => rover.speed));
  });
  expect(pod.members.every(({ mood }) => mood === 'cruising')).toBe(true);
  expect(top).toBeLessThan(3);
});

it('goes dark and silent for a motor, stays where it is, and opens again', () => {
  const { pod, visitor, run } = scene();
  visitor.position[2] = 8;
  visitor.craft = true;
  run(1);
  expect(pod.members.every(({ voice }) => Number.isFinite(voice.position[0]))).toBe(true);
  visitor.noise = 0.8;
  const before = spots(pod);
  run(3);
  for (const one of pod.members) {
    expect(one.mood).toBe('hushed');
    expect(one.light).toBeLessThan(0.2);
    expect(one.squeeze).toBeGreaterThan(0.7);
    expect(one.voice.position[0]).toBe(Infinity);
  }
  spots(pod).forEach((at, i) => {
    expect(apart(at, before[i] ?? [0, 0, 0])).toBeLessThan(2.5);
  });
  // Quiet running does not trouble them.
  visitor.noise = 0.12;
  run(9);
  expect(pod.members.every(({ light, mood }) => light > 0.8 && mood !== 'hushed')).toBe(true);
});

it('turns to follow something enormous', () => {
  const { pod, sea, visitor, run } = scene();
  run(2);
  let now = 3;
  for (let i = 0; i < 180; i++) {
    now += DT;
    pod.update(sea, now, visitor.position, [-18, -16, 0]);
  }
  for (const { mood, rover } of pod.members) {
    expect(mood).toBe('watching');
    expect(rover.nose[0]).toBeLessThan(-0.6);
  }
});

it('holds a steady pace where motion is reduced', () => {
  const { pod, run } = scene(true);
  const speeds: number[] = [];
  run(4);
  run(STROKE, () => {
    expect(pod.stroke).toBe(false);
    speeds.push(pod.members[0]?.rover.speed ?? 0);
  });
  expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(0.35);
});

it('loses every focus and voice when a tile goes away during a visit', () => {
  const { pod, visitor, run, ground } = scene();
  visitor.position[2] = 8;
  run(PATIENCE + 1);
  expect(pod.members.some(({ mood }) => mood === 'visiting')).toBe(true);
  for (const bed of [null, -1.6]) {
    ground(bed);
    run(DT);
    expect(pod.awake).toBe(false);
    for (const { position, voice } of pod.members) {
      expect(position[0]).toBe(Infinity);
      expect(voice.position[0]).toBe(Infinity);
    }
    ground(-24);
    run(DT);
    expect(pod.awake).toBe(true);
  }
});

it('settles even a visitor through a shared stroke, then lets the whole group go', () => {
  const { pod, visitor, run } = scene();
  visitor.position[2] = 8;
  run(STROKE - 2);
  expect(pod.members.some(({ mood }) => mood === 'visiting')).toBe(true);
  pod.rest();
  run(1, () => {
    expect(pod.stroke).toBe(false);
  });
  const held = spots(pod);
  run(1.95);
  for (const [i, one] of pod.members.entries()) {
    expect(one.mood).toBe('resting');
    expect(apart(one.rover.position, held[i] ?? [0, 0, 0])).toBeLessThan(0.01);
  }
  run(0.1);
  expect(pod.members.every(({ mood }) => mood === 'cruising')).toBe(true);
  run(2.9);
  for (const [i, one] of pod.members.entries())
    expect(apart(one.rover.position, held[i] ?? [0, 0, 0])).toBeGreaterThan(0.45);
});

it('keeps the sound and scan on each body even where two meet', () => {
  const { pod, run } = scene();
  run(1);
  const at = pod.members[0]?.rover.position;
  const other = pod.members[1];
  if (!at || !other) throw new Error('Missing pair');
  other.rover.place([at[0] + 0.5, at[1], at[2]]);
  run(DT);
  expect(apart(at, other.rover.position)).toBeGreaterThanOrEqual(1.69);
  for (const { position, voice, rover, yields } of pod.members) {
    expect(yields).toBe(true);
    expect(voice.position).toEqual(position);
    expect(position[0]).toBe(rover.position[0]);
    expect(position[1] + 0.9).toBeCloseTo(rover.position[1]);
    expect(position[2]).toBe(rover.position[2]);
  }
});
