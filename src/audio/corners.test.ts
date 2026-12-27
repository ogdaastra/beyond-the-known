import { expect, it, vi } from 'vitest';
import type { Vec3 } from '../contracts';
import { Corners, toll, type Around, type Led } from './corners';

const RIDGE = 60;
const ROOF = 5;
/** A ridge from north to south, eight metres thick, with one low tunnel through it. */
const solid = ([x, y, z]: Vec3) =>
  y < 0 || (Math.abs(x) < 4 && y < RIDGE && !(z > 18 && z < 24 && y < ROOF));
const sight = (from: Vec3, to: Vec3) => {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const far = Math.hypot(dx, dy, dz);
  for (let at = 0; at <= far; at += 0.1) {
    const k = at / (far || 1);
    if (solid([from[0] + dx * k, from[1] + dy * k, from[2] + dz * k])) return at;
  }
  return Infinity;
};
const floor = (x: number, z: number, below: number) => {
  if (Math.abs(x) < 4 && below > RIDGE) return RIDGE;
  return Math.abs(x) < 4 && !(z > 18 && z < 24) ? null : 0;
};
const land: Around = {
  sight,
  rock: sight,
  between: () => null,
  floor: (x, z, below) => (below > 0 ? floor(x, z, below) : null),
};
const evenly = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const begin = (source: Vec3, ear: Vec3, around = land, manner = {}) => {
  const corners = new Corners(around, evenly());
  const led = corners.find(source, { carry: 10, ...manner }, ear, false);
  corners.follow(led);
  return { corners, led };
};
const direction = (led: Led, ear: Vec3) => {
  const at = led.where(ear);
  const way = [at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]];
  const far = Math.hypot(...way);
  return way.map((metres) => metres / far) as unknown as Vec3;
};
const angle = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));

/** Two nodes that remember what they were told. */
const nodes = () => {
  const param = () => ({ value: 1, setTargetAtTime: vi.fn(), automationRate: 'a-rate' });
  const [frequency, gain] = [param(), param()];
  const context = {
    sampleRate: 48000,
    currentTime: 0,
    createBiquadFilter: () => ({ context, frequency, Q: param(), connect: vi.fn() }),
    createGain: () => ({ gain, connect: vi.fn() }),
  };
  return { context: context as unknown as BaseAudioContext, frequency, gain };
};

it('leaves whatever is in plain sight exactly as it is', () => {
  const [source, ear]: readonly [Vec3, Vec3] = [
    [30, 2, 0],
    [10, 2, 5],
  ];
  const { corners, led } = begin(source, ear);
  const { context, frequency, gain } = nodes();
  led.connect(context);
  for (let n = 0; n < 60; n++) corners.update(1 / 60, n / 60, ear, false);
  expect(led.plain).toBe(true);
  expect(led.where(ear)).toEqual(source);
  // At half the sample rate a filter lets everything through untouched.
  expect(frequency.value).toBe(24000);
  expect(frequency.setTargetAtTime).not.toHaveBeenCalled();
  expect(gain.value).toBe(1);
  expect(gain.setTargetAtTime).not.toHaveBeenCalled();
});

it('brings a sound behind a ridge through the tunnel, and slides it home as it comes into sight', () => {
  const source: Vec3 = [16, 2, 0];
  const ear: [number, number, number] = [-14, 2, 0];
  const { corners, led } = begin(source, ear);
  for (let n = 0; n < 120; n++) corners.update(1 / 60, n / 60, ear, false);
  expect(led.plain).toBe(false);
  // Straight ahead is rock. The mouth of the tunnel is far to one side.
  const mouth: Vec3 = [10 / Math.hypot(10, 18), 0, 18 / Math.hypot(10, 18)];
  expect(angle(direction(led, ear), mouth)).toBeLessThan(0.25);

  let before = direction(led, ear);
  let fastest = 0;
  for (let n = 0; n < 60 * 9; n++) {
    // Along the ridge to the tunnel, and then through it.
    ear[ear[2] < 21 ? 2 : 0] += 5 / 60;
    corners.update(1 / 60, n / 60, ear, false);
    const now = direction(led, ear);
    fastest = Math.max(fastest, angle(before, now));
    before = now;
  }
  expect(led.plain).toBe(true);
  expect(led.where(ear)).toEqual(source);
  // Never more than a few degrees from one frame to the next.
  expect(fastest).toBeLessThan(0.08);
});

it('takes less from a warning, however far round it comes', () => {
  const heard = { bend: 6, far: 120, rock: 40 };
  const other = toll(heard, 20, { carry: 10 });
  const warning = toll(heard, 20, { carry: 10, danger: true });
  expect(warning.loss).toBeLessThan(4);
  expect(warning.octaves).toBeLessThanOrEqual(3);
  expect(other.loss).toBeGreaterThan(10);
  expect(toll({ bend: 0, far: 20, rock: 0 }, 20, { carry: 10 })).toEqual({ octaves: 0, loss: 0 });
});

it('lets a voice without a body be where it likes, except under rock', () => {
  const [source, ear]: readonly [Vec3, Vec3] = [
    [16, -20, 0],
    [-14, 2, 0],
  ];
  expect(begin(source, ear, land, { loose: true }).led.plain).toBe(true);
  const corners = new Corners(land, evenly());
  expect(corners.find([0, 20, 0], { carry: 10, loose: true }, ear, true).plain).toBe(false);
});

it('comes through a wall only while every door is shut', () => {
  let open = true;
  // A long house with one door, and the ear outside round the corner from it.
  const house: Around = {
    ...land,
    between: () => 'wall',
    doors: () => [[20, 1, 8]],
    sight: ([ax, , az], [bx, , bz]) => {
      if ((az - 8) * (bz - 8) > 0) return Infinity;
      const x = az === bz ? ax : ax + ((bx - ax) * (8 - az)) / (bz - az);
      return open && Math.abs(x - 20) < 0.8 ? Infinity : 1;
    },
  };
  const ear: Vec3 = [28, 1, 12];
  const { corners, led } = begin([21, 1, 2], ear, house);
  expect(led.plain).toBe(false);
  expect(led.walled).toBe(false);
  expect(direction(led, ear)[0]).toBeLessThan(-0.7);
  open = false;
  for (let n = 0; n < 120; n++) corners.update(1 / 60, n / 60, ear, false);
  expect(led.walled).toBe(true);
  expect(led.plain).toBe(true);
});

it('takes nearly everything from what a cold layer lies under, but not its place', () => {
  const [source, ear]: readonly [Vec3, Vec3] = [
    [30, 40, 0],
    [10, 2, 5],
  ];
  let cold = 0;
  const around = { ...land, veil: () => cold };
  const hears = (manner: object) => {
    const { corners, led } = begin(source, ear, around, manner);
    const { context, gain } = nodes();
    led.connect(context);
    let now = 0;
    const listen = () => {
      for (let n = 0; n < 90; n++) corners.update(1 / 60, (now += 1 / 60), ear, false);
      return (gain.setTargetAtTime.mock.lastCall?.[0] as number | undefined) ?? 1;
    };
    return { led, listen };
  };
  for (const [manner, least, most] of [
    [{}, 0.02, 0.05],
    [{ danger: true }, 0.2, 0.4],
    [{ deep: true }, 1, 1],
  ] as const) {
    cold = 0;
    const { led, listen } = hears(manner);
    expect(listen()).toBe(1);
    cold = 1;
    const left = listen();
    expect(left).toBeGreaterThanOrEqual(least);
    expect(left).toBeLessThanOrEqual(most);
    expect(
      angle(direction(led, ear), direction({ where: () => source } as unknown as Led, ear)),
    ).toBeLessThan(0.02);
    // Out of it again, and it is as if nothing had been there.
    cold = 0;
    expect(listen()).toBeCloseTo(1);
    expect(led.plain).toBe(true);
  }
});
