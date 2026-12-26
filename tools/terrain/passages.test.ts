import { beforeAll, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { courses, wideAt } from '../../src/world/passages/flow';
import { fallen, plumes, posts } from '../../src/world/passages/plan';
import { readFaces, type Faces } from './faces';

let rock: Faces;
beforeAll(async () => {
  rock = await readFaces();
}, 30_000);

/** Whether a point is in the water: the first face under it looks up. */
const open = (x: number, y: number, z: number) =>
  rock.column(x, z).find((face) => face.y <= y)?.up ?? false;
const { cos, hypot, PI, sin, sqrt } = Math;
/** Directions all round a point. */
const about = Array.from({ length: 26 }, (_, i): Vec3 => {
  const y = 1 - (2 * (i + 0.5)) / 26;
  const r = sqrt(1 - y * y);
  return [r * cos(i * 2.39996), y, r * sin(i * 2.39996)];
});
const hits = ([x, y, z]: Vec3, r: number) =>
  about.filter(([u, v, w]) => !open(x + u * r, y + v * r, z + w * r)).length;

it.each(courses.map((course) => [course.stream.id, course] as const))(
  'has clear water all along the stream %s',
  (_, { stream, points }) => {
    const stuck = points.flatMap(({ at: [x, y, z, r] }) => {
      // Under the land it fills its bed to the sides, and somebody still has to get through it.
      const many = hits([x, y, z], stream.under ? 1.7 : 0.8 * r);
      return many ? [`${[x, y, z].map((v) => v.toFixed(0)).join(', ')}: ${String(many)}`] : [];
    });
    expect(stuck).toEqual([]);
  },
);

it('has the feet of the gas on the bed, and nothing over them', () => {
  const wrong: string[] = [];
  for (const {
    at: [x, foot, z],
    r,
  } of plumes) {
    const name = [x, foot, z].join(', ');
    if (!open(x, foot + 1.5, z)) wrong.push(`${name}: buried`);
    if (open(x, foot - 2, z)) wrong.push(`${name}: in open water`);
    // Somebody who goes up in the middle of one does not strike anything.
    for (let up = 6; foot + up < -2; up += 3) {
      const many = hits([x, foot + up, z], 0.45 * wideAt(r, up));
      if (many) wrong.push(`${name}: ${String(many)} at ${String(foot + up)}`);
    }
  }
  expect(wrong).toEqual([]);
});

it('has every post of the road in firm ground', () => {
  for (const {
    at: [x, y, z],
    high,
  } of posts) {
    for (let i = 0; i < 8; i++) {
      const [u, v] = [x + 1.6 * cos((i * PI) / 4), z + 1.1 * sin((i * PI) / 4)];
      expect(open(u, y - 1.5, v), `under ${String(x)}, ${String(z)}`).toBe(false);
      expect(open(u, y + 2.2, v), `over ${String(x)}, ${String(z)}`).toBe(true);
    }
    expect(hypot(0, y + high)).toBeGreaterThan(1.5);
    expect(y + high).toBeLessThan(-1.5);
  }
});

it('has what broke off the posts lie on the ground', () => {
  for (const { from, to } of fallen)
    for (const t of [0.1, 0.35, 0.6, 0.9]) {
      const [x, y, z] = from.map((a, i) => a + ((to[i] ?? 0) - a) * t) as [number, number, number];
      const where = `${x.toFixed(1)}, ${z.toFixed(1)}`;
      expect(open(x, y + 0.5, z), `over ${where}`).toBe(true);
      expect(open(x, y - 0.75, z), `under ${where}`).toBe(false);
    }
});
