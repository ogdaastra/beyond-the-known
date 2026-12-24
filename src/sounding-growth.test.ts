import { expect, it } from 'vitest';
import type { Vec3 } from './contracts';
import { soundingGrowth, soundingOpen } from './sounding-growth';
import {
  chimneys,
  cracks,
  domes,
  lakes,
  levelAt,
  levels,
  round,
  ways,
  well,
  within,
} from './world/sounding';

let eye: Vec3 = [0, 0, 0];
const rooms = soundingGrowth(() => eye);
const roomOf = (at: Vec3) => rooms.filter((room) => room.within(at));

it('has squares under every hall and every way, each on one level', () => {
  expect(rooms.map(({ id }) => id)).toEqual(levels.map(({ home }) => home));
  for (const [i, { halls, floor }] of levels.entries())
    for (const [x, z, r] of halls)
      for (let turn = 0; turn < 6.28; turn += 0.7) {
        const [px, pz] = [x + 0.95 * r * Math.cos(turn), z + 0.95 * r * Math.sin(turn)];
        expect(rooms[i]?.covers?.(px, pz)).toBe(true);
        expect(roomOf([px, floor + 4, pz])).toEqual([rooms[i]]);
      }
  for (const [x, y, z] of ways.flat()) {
    const [room] = roomOf([x, y + 2, z]);
    expect(room?.covers?.(x, z), `${x} ${y} ${z}`).toBe(true);
  }
  expect(roomOf([66, -300, -474])).toEqual([]);
});

it('knows every way into a room, so that it is planted before somebody comes', () => {
  for (const way of ways)
    for (const end of [way[0], way.at(-1)]) {
      if (!end) continue;
      const level = levelAt(end[1] + 2);
      const doors = rooms.find(({ id }) => id === level?.home)?.doors ?? [];
      const nearest = Math.min(...doors.map((d) => Math.hypot(d[0] - end[0], d[2] - end[2])));
      expect(nearest).toBeLessThan(90);
    }
  for (const { doors } of rooms) expect(doors?.length).toBeGreaterThan(1);
});

it('does not change rooms for whoever hangs in the water between two of them', () => {
  const border = levels[1].foot;
  const at = (up: number) => {
    eye = [well.x, border + up, well.z];
    return rooms.findIndex((room) => room.inside());
  };
  expect(at(8)).toBe(1);
  expect(at(-1)).toBe(1);
  expect(at(-8)).toBe(2);
  expect(at(1)).toBe(2);
  expect(at(8)).toBe(1);
});

it('keeps free the way of the great one, the gas, and what glows', () => {
  for (const [x, y, z] of round) {
    if (!within([x, y, z])) continue;
    const free = roomOf([x, y, z])[0]?.free ?? [];
    expect(free.some((b) => Math.hypot(b[0] - x, b[1] - y, b[2] - z) < 4)).toBe(true);
  }
  for (const { at, r } of domes)
    expect(roomOf(at)[0]?.free?.some((b) => b[0] === at[0] && b[3] > r)).toBe(true);
  for (const [x, z] of cracks.flat())
    expect(soundingOpen.some(({ at }) => Math.hypot(at[0] - x, at[1] - z) < 3)).toBe(true);
});

it('says what each room lives on', () => {
  const kilns = rooms[2];
  for (const [x, z, r] of lakes) {
    expect(kilns?.brim?.(x, z)).toBeLessThanOrEqual(-r);
    expect(kilns?.brim?.(x + 200, z)).toBeGreaterThan(20);
  }
  // Warm water goes by one side of a chimney, and that is where things grow.
  const [x, z, r] = chimneys[2] ?? [0, 0, 0];
  const [gx, , gz] = ways[1]?.at(-1) ?? [0, 0, 0];
  const far = Math.hypot(gx - x, gz - z);
  const beside = (on: number) =>
    kilns?.riches?.(x + (on * (gx - x)) / far, z + (on * (gz - z)) / far) ?? NaN;
  expect(beside(2 * r)).toBe(1);
  expect(beside(-3 * r)).toBeLessThan(0.3);
  expect(rooms[3]?.riches?.(well.x, well.z)).toBe(1);
});
