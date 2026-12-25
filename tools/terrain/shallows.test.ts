import { beforeAll, describe, expect, it } from 'vitest';
import { trails } from '../../src/world/shallows/plan';
import { readFaces, type Faces } from './faces';

let rock: Faces;
beforeAll(async () => {
  rock = await readFaces();
}, 30_000);

const { ceil, cos, hypot, sin } = Math;
/** Whether a point is in the water: the first face under it looks up. */
const open = (x: number, y: number, z: number) =>
  rock.column(x, z).find((face) => face.y <= y)?.up ?? false;
/** Metres of a diver's shoulders, with room to turn. */
const ROOM = 1;

describe.each(Object.entries(trails))('the cave %s', (_, { points }) => {
  const steps = points.slice(1).flatMap(([bx, by, bz, , bh], i) => {
    const [ax = 0, ay = 0, az = 0, , ah = 0] = points[i] ?? [];
    const n = ceil(hypot(bx - ax, bz - az) / 2);
    return Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n;
      const high = ah + (bh - ah) * t;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t + 0.42 * high, z: az + (bz - az) * t };
    });
  });

  it('can be swum from the one end to the other', () => {
    const stuck = steps.filter(({ x, y, z }) =>
      [0, 1, 2, 3, 4, 5, 6, 7].some(
        (i) => !open(x + ROOM * cos(i * 0.785), y, z + ROOM * sin(i * 0.785)),
      ),
    );
    expect(stuck.map(({ x, y, z }) => [x, y, z].map((v) => v.toFixed(0)).join(', '))).toEqual([]);
  });

  it('goes under rock, and has a floor all the way', () => {
    const under = steps.filter(({ x, y, z }) => rock.column(x, z).some((face) => face.y > y));
    expect(under.length / steps.length).toBeGreaterThan(0.3);
    for (const { x, y, z } of steps) {
      const floor = rock.column(x, z).find((face) => face.y <= y)?.y ?? -Infinity;
      expect(y - floor, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThan(9);
    }
  });
});
