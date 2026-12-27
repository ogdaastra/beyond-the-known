import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { EMPTIEST, distanceOf, echoes, emptied, freePath, shareOf, sizeOf, sized } from './answers';

/** Feels the walls of a box from somewhere in it. */
const box = (size: Vec3, at: Vec3) => (way: Vec3) => {
  let far = Infinity;
  for (const k of [0, 1, 2] as const) {
    if (!way[k]) continue;
    far = Math.min(far, ((way[k] > 0 ? size[k] : 0) - at[k]) / way[k]);
  }
  return far < 40 ? far : null;
};
const decibels = (level: number) => 20 * Math.log10(level);
const { stone, room, cavern, water } = echoes;

it('hears how large a place is, and the same from everywhere in it', () => {
  const crawl = freePath(box([3, 2.5, 60], [1.5, 1.7, 30]));
  const cave = freePath(box([12, 6, 60], [6, 1.7, 30]));
  const great = freePath(box([32, 14, 70], [16, 1.7, 35]));
  expect([crawl, cave, great].map((free) => sizeOf(free, stone.free ?? 0))).toEqual([-1, 0, 2]);
  const corner = freePath(box([12, 6, 60], [1.5, 1.7, 9]));
  expect(Math.abs(corner / cave - 1)).toBeLessThan(0.35);
  expect(sizeOf(corner, stone.free ?? 0, 0)).toBe(0);
});

it('does not go to and fro between two sizes', () => {
  // Halfway from one to the next.
  const between = 6 * 1.7 ** 0.5;
  expect(sizeOf(between * 1.03, 6, 0)).toBe(0);
  expect(sizeOf(between * 0.97, 6, 1)).toBe(1);
  expect(sizeOf(between * 1.2, 6, 0)).toBe(1);
});

it('lets a larger place ring for longer, and answer later and softer', () => {
  for (const echo of [stone, room, cavern]) {
    const [small, usual, large] = [-1, 0, 1].map((size) => sized(echo, size));
    if (!small || !usual || !large) throw new Error('Three sizes were asked for');
    expect(usual).toBe(echo);
    expect(small.seconds).toBeLessThan(usual.seconds);
    expect(large.seconds).toBeGreaterThan(usual.seconds);
    expect(large.wall).toBeGreaterThan(small.wall);
    expect(large.level).toBeLessThan(small.level);
  }
});

it('makes more of a sound answer the further off it is, and less right beside the ear', () => {
  for (const { fades } of [stone, room, cavern, water]) {
    const answered = [1, 5, 20, 80].map((away) =>
      decibels(shareOf(away, 5, fades) / (5 / Math.max(5, away))),
    );
    expect(answered).toEqual([...answered].sort((a, b) => a - b));
    // It never gets louder by going away.
    expect(shareOf(80, 5, fades)).toBeLessThan(shareOf(20, 5, fades));
  }
});

it('leaves what is near in the open alone', () => {
  expect(distanceOf(9, 5, 0.75)).toBe(0);
  expect(distanceOf(30, 5, 0.75)).toBeGreaterThan(0);
});

it('lets a bare room ring, and the first rug take more of that than the last chair', () => {
  const steps = Array.from({ length: EMPTIEST + 1 }, (_, step) => emptied(room, step).seconds);
  expect(emptied(room, 0)).toBe(room);
  const lost = steps.slice(1).map((seconds, i) => seconds - (steps[i] ?? 0));
  expect(Math.min(...lost)).toBeGreaterThan(0);
  expect(lost).toEqual([...lost].sort((a, b) => a - b));
});
