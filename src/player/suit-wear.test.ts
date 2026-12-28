import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GroundSample, Vec3 } from '../contracts';
import { Body } from './body';
import { LIMBS, SuitMarks, type Limb } from './suit-marks';
import { SuitWear, type Moment } from './suit-wear';

const STEP = 1 / 30;
const idle = { kind: 'lies', held: false, landed: false, rough: false } as const;

/** Somebody in a suit of their own, on ground of their choice, with nothing but the sea around. */
function diver(kind: GroundSample['kind'] = 'sand') {
  const air = { sun: 1, rain: 0, indoors: false };
  const around = { floor: 0, sea: -100, wall: false };
  const wear = new SuitWear(() => air);
  wear.don(null);
  const { motion } = new Body();
  const now = {
    ...{ dt: STEP, motion, yaw: 0, under: false },
    ...{ eye: new Vector3(0, 1.62, 0), course: new Vector3() },
    feet: [0, 0, 0] as Vec3 | null,
    palms: [idle, idle] as Moment['palms'],
  };
  const services = {
    world: {
      sampleWater: ([, y]: Vec3) => ({
        ...{ submerged: y < around.sea, depth: Math.max(0, around.sea - y) },
        ...{ surfaceY: around.sea, current: null },
      }),
      groundAt: () =>
        ({ y: around.floor, up: 1, toward: [0, 0], kind, damp: 0.5, open: 1 }) as GroundSample,
    },
    physics: {
      raycast: () =>
        around.wall
          ? {
              ...{ point: [0, 0, 0], normal: [1, 0, 0], distance: 0.4 },
              ...{ group: 'terrain', userData: null },
            }
          : null,
    },
  } as unknown as Parameters<SuitWear['update']>[1];
  const go = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      each?.();
      wear.update(now, services);
    }
  };
  const cuts = () =>
    LIMBS.flatMap((limb) => wear.marks.sheets[limb].cuts).map(({ kind, limb }) => ({ kind, limb }));
  const much = (what: 'silt' | 'salt', limb: Limb) => wear.marks.sheets[limb].share(what);
  return { wear, now, motion, air, around, services, go, cuts, much };
}

it('stays clean on somebody who only stands about', () => {
  const { wear, go } = diver();
  go(60);
  expect(wear.marks.capture()).toBeNull();
});

it('gets salty where the sea has dried on it, and nowhere else', () => {
  const { now, go, much, around } = diver();
  // Up to the knees in it, and then a long while in the sun.
  around.sea = 0.5;
  go(3);
  around.sea = -100;
  go(240);
  expect(much('salt', 'left-leg')).toBeGreaterThan(0.05);
  expect(much('salt', 'left-arm')).toBe(0);
  now.under = true;
  go(3);
  now.under = false;
  go(240);
  expect(much('salt', 'left-arm')).toBeGreaterThan(0.1);
  // The next swim takes it off again.
  now.under = true;
  go(40);
  expect(much('salt', 'left-arm')).toBeLessThan(0.01);
});

it('gets dirty at the knees of somebody who kneels, in the colour of the ground', () => {
  const { wear, now, motion, go, much } = diver('mud');
  motion.mode = 'crouching';
  now.eye.y = 0.95;
  go(6);
  expect(wear.marks.sheets['left-leg'].at({ turn: 0.25, along: -0.42 }).silt).toBeGreaterThan(0.4);
  expect(much('silt', 'left-arm')).toBe(0);
  const [red, , blue] = wear.marks.earth;
  expect(red).toBeGreaterThan(blue);
  const { now: low, motion: bare, go: on, wear: clean } = diver('rock');
  bare.mode = 'crouching';
  low.eye.y = 0.95;
  on(6);
  expect(clean.marks.capture()).toBeNull();
});

it('is scraped on the side where the rock is, by somebody who passes it fast', () => {
  const { now, around, cuts, go } = diver();
  around.wall = true;
  now.course.set(0, 0, -0.6);
  go(4);
  expect(cuts()).toEqual([]);
  now.course.set(0, 0, -4);
  go(12);
  expect(cuts()).toHaveLength(1);
  expect(cuts()[0]?.kind).toBe('scrape');
  // Nobody comes home in rags.
  go(120);
  expect(cuts().length).toBeLessThan(8);
});

it('shows where teeth went in, and what has shut on a hand', () => {
  const { wear, go, cuts } = diver();
  go(0.1);
  // North is ahead of them, so the east is on their right.
  wear.hurt([4, 1.5, -1], 'bite');
  wear.hurt([-4, 1.5, -1], 'rake');
  wear.hurt([-0.5, -4, 0], 'bite');
  wear.hurt([0, 1, 4], 'numb');
  for (let i = 0; i < 5; i++) wear.shutOn();
  expect(cuts()).toEqual([
    ...Array.from({ length: 3 }, () => ({ kind: 'scrape', limb: 'left-arm' })),
    ...Array.from({ length: 2 }, () => ({ kind: 'clamp', limb: 'left-arm' })),
    { kind: 'bite', limb: 'right-arm' },
    { kind: 'bite', limb: 'left-leg' },
  ]);
});

it('keeps to the suit that it happened to, in a save too', () => {
  const { wear } = diver();
  wear.hurt([4, 1.5, -1], 'bite');
  wear.don('pressure-suit');
  expect(wear.marks.capture()).toBeNull();
  wear.hurt([-4, 1.5, -1], 'bite');
  const provider = wear.saveProvider();
  const saved: unknown = JSON.parse(JSON.stringify(provider.capture()));
  const { wear: other } = diver();
  other.saveProvider().restore(provider.parse(saved));
  other.don(null);
  expect(other.marks.sheets['right-arm'].cuts).toHaveLength(1);
  other.don('pressure-suit');
  expect(other.marks.sheets['left-arm'].cuts).toHaveLength(1);
  expect(other.marks.sheets['right-arm'].cuts).toHaveLength(0);
  expect(() => provider.parse({ suits: { own: { earth: -1, film: {}, cuts: [] } } })).toThrow();
});

it('takes little room in a save, whatever a suit has been through', () => {
  const marks = new SuitMarks();
  for (const limb of LIMBS) marks.sheets[limb].smear({ turn: 0.5, along: 0.1 }, 2, 0.8);
  for (let i = 0; i < 200; i++)
    marks.cut({
      ...{ kind: 'scrape', limb: LIMBS[i % 5] ?? 'trunk', turn: i / 200, along: 0.1 },
      ...{ lean: 0, long: 0.1, deep: (i % 10) / 10, seed: i / 200 },
    });
  const saved = marks.capture();
  expect(saved?.cuts.length).toBeLessThanOrEqual(40);
  expect(JSON.stringify(saved).length).toBeLessThan(3000);
  const again = new SuitMarks();
  if (saved) again.restore(saved);
  expect(again.capture()).toEqual(saved);
});

it('comes clean under running water, except for what went deep', () => {
  const marks = new SuitMarks();
  const sheet = marks.sheets['left-arm'];
  sheet.smear({ turn: 0.5, along: 0.2 }, 0.2, 0.9);
  const cut = { turn: 0.5, along: 0.2, lean: 0, long: 0.08, seed: 0.3 } as const;
  marks.cut({ ...cut, kind: 'scuff', limb: 'left-arm', deep: 0.3 });
  marks.cut({ ...cut, kind: 'bite', limb: 'left-arm', deep: 0.9 });
  const first = sheet.rinse(0.2, 0.1, 0.2);
  expect(first).toBeGreaterThan(0);
  for (let along = 0.6; along > -0.2; along -= 0.01) sheet.rinse(along, 0.1, 0.35);
  expect(sheet.share('silt')).toBe(0);
  expect(sheet.cuts.map(({ kind }) => kind)).toEqual(['bite']);
});

it('keeps on gloves and boots what they dig out with them, and nowhere else', () => {
  const sand = diver();
  sand.wear.worked('scoop', 0, 0.6);
  for (const arm of ['left-arm', 'right-arm'] as const)
    expect(sand.much('silt', arm)).toBeGreaterThan(0);
  expect(sand.much('silt', 'left-leg') + sand.much('silt', 'right-leg')).toBe(0);
  const salt = diver();
  salt.wear.worked('smash', 1, 1);
  expect(salt.much('silt', 'right-arm')).toBeGreaterThan(0);
  expect(salt.much('silt', 'left-arm')).toBe(0);
  const clay = diver();
  clay.wear.worked('stomp', -1, 1);
  expect(clay.much('silt', 'left-leg')).toBeGreaterThan(0);
  expect(clay.much('silt', 'right-leg') + clay.much('silt', 'right-arm')).toBe(0);
  // Time does not take it off.
  const before = clay.much('silt', 'left-leg');
  clay.go(30);
  expect(clay.much('silt', 'left-leg')).toBeCloseTo(before, 2);
});
