import { beforeAll, describe, expect, it } from 'vitest';
import {
  BRINE,
  chimneys,
  denAt,
  dens,
  domes,
  drawn,
  field,
  lakes,
  levelAt,
  levels,
  LIP,
  mouth,
  outlet,
  post,
  rise,
  round,
  sandfalls,
  wallsOf,
  ways,
  well,
} from '../../src/world/sounding/plan';
import type { Vec3 } from '../../src/contracts';
import { readFaces, type Faces } from './faces';

let rock: Faces;
beforeAll(async () => {
  rock = await readFaces();
}, 30_000);

/** Whether a point is in the water: the first face under it looks up, or the first over it looks down. */
function open(x: number, y: number, z: number): boolean {
  const below = rock.column(x, z).find((face) => face.y <= y);
  return below ? below.up : false;
}
const floorAt = (x: number, z: number, y: number) =>
  rock.column(x, z).find((face) => face.up && face.y <= y)?.y ?? -Infinity;
const roofAt = (x: number, z: number, y: number) =>
  rock.column(x, z).findLast((face) => !face.up && face.y >= y)?.y ?? Infinity;

const { cos, hypot, PI, sin } = Math;
/** Directions all round a point. */
const about = Array.from({ length: 26 }, (_, i): Vec3 => {
  const y = 1 - (2 * (i + 0.5)) / 26;
  const r = Math.sqrt(1 - y * y);
  return [r * cos(i * 2.39996), y, r * sin(i * 2.39996)];
});
/** Points every two metres along a line, with whatever else goes with them. */
function* along(line: readonly (readonly number[])[]): Generator<number[]> {
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    if (!a) continue;
    const n = Math.ceil(hypot(...[0, 1, 2].map((k) => (b[k] ?? 0) - (a[k] ?? 0))) / 2);
    for (let t = 0; t <= n; t++) yield b.map((v, k) => (a[k] ?? 0) + ((v - (a[k] ?? 0)) * t) / n);
  }
}
/** Where a ball of this radius would be in the rock. */
const stuck = (points: Iterable<number[]>, radius: (point: number[]) => number) => {
  const found: string[] = [];
  for (const point of points) {
    const [x = 0, y = 0, z = 0] = point;
    const r = radius(point);
    const hits = about.filter(([u, v, w]) => !open(x + u * r, y + v * r, z + w * r)).length;
    if (hits) found.push(`${[x, y, z].map((v) => v.toFixed(0)).join(', ')}: ${String(hits)}`);
  }
  return found;
};

describe('the rooms under the trench', () => {
  it.each(levels.map((level) => [level.id, level] as const))(
    'has room and a floor all over %s',
    (_, { halls, floor, roof, foot }) => {
      let [inside, clear] = [0, 0];
      for (let x = field.minX; x < field.maxX; x += 7)
        for (let z = field.minZ; z < field.maxZ; z += 7) {
          if (wallsOf(halls, x, z) > -16) continue;
          inside++;
          const y = floor + 0.45 * (roof - floor);
          if (!open(x, y, z)) continue;
          const [under, over] = [floorAt(x, z, y), roofAt(x, z, y)];
          clear++;
          // Holes go on from some places.
          if (under < foot || over > roof + 40) continue;
          expect(Math.abs(under - floor), `${String(x)}, ${String(z)}`).toBeLessThan(42);
          expect(levelAt(under + 1)?.floor).toBe(floor);
        }
      expect(clear / inside).toBeGreaterThan(0.86);
    },
  );

  it('lets somebody down from each to the next, and a hull as well', () => {
    for (const way of ways)
      expect(
        stuck(along(way.map(([x, y, z, , high]) => [x, y + high * 0.45, z])), () => 4),
      ).toEqual([]);
    const down = [
      [mouth.x, LIP + 6, mouth.z],
      [mouth.x, levels[0].roof - 12, mouth.z],
    ];
    expect(stuck(along(down), () => 9)).toEqual([]);
  });

  it('lets them up again with the warm water, right out into the trench', () => {
    for (const pipe of rise) expect(stuck(along(pipe), ([, , , r = 0]) => 0.5 * r)).toEqual([]);
    expect(open(outlet.x, LIP + 8, outlet.z)).toBe(true);
    expect(roofAt(outlet.x, outlet.z, LIP - 20)).toBeGreaterThan(LIP);
  });

  it('is wide enough for the great one all the way round', () => {
    expect(stuck(along([...round, round[0] ?? []]), () => 6.5)).toEqual([]);
  });

  it('goes straight down through the hole in the second room', () => {
    const line = [
      [well.x, well.top + 8, well.z],
      [well.x, well.foot - 12, well.z],
    ];
    expect(stuck(along(line), () => well.r * 0.7)).toEqual([]);
  });

  it('holds gas under every dome, and salt in every lake', () => {
    for (const { at, r, top, id } of domes) {
      expect(open(at[0], at[1] + 1, at[2]), id).toBe(true);
      expect(roofAt(at[0], at[2], at[1] + 1), id).toBeGreaterThan(top - 3);
      // Nothing can get out at the side: there is rock all the way round.
      for (let i = 0; i < 24; i++) {
        const [u, v] = [cos((i * PI) / 12), sin((i * PI) / 12)];
        const shut = [1, 2, 3, 4, 5, 6].some(
          (k) => !open(at[0] + (r + k) * u, at[1] + 1, at[2] + (r + k) * v),
        );
        expect(shut, `${id} at ${String(i)}`).toBe(true);
      }
    }
    for (const [x, z, r] of lakes) {
      expect(floorAt(x, z, BRINE + 6)).toBeLessThan(BRINE - 3);
      for (let i = 0; i < 16; i++) {
        const [u, v] = [cos((i * PI) / 8), sin((i * PI) / 8)];
        // Two of them are one.
        const on = [x + u * (r + 4), z + v * (r + 4)] as const;
        if (lakes.some(([lx, lz, lr]) => lr !== r && hypot(on[0] - lx, on[1] - lz) < lr + 3))
          continue;
        // Somewhere on the way out there is a rim that it cannot run over.
        const shut = [0, 1, 2, 3, 4, 5, 6].some(
          (k) => !open(x + u * (r - 2 + k * 1.5), BRINE + 0.1, z + v * (r - 2 + k * 1.5)),
        );
        expect(shut, `${String(x)}, ${String(z)} at ${String(i)}`).toBe(true);
      }
    }
  });

  it('has a chimney at every place that one is said to be', () => {
    for (const [x, z, r, high] of chimneys)
      expect(floorAt(x + 0.4 * r, z, levels[2].roof)).toBeGreaterThan(levels[2].floor + high - 14);
  });

  it('has a small room behind the wall at every place that one is said to be', () => {
    for (const den of dens) {
      const [x, z] = denAt(den);
      const { floor, roof } = levels.find(({ id }) => id === den.level) ?? levels[0];
      const bed = rock.column(x, z).find(({ y, up }) => up && y < floor + 30 && y > floor - 12)?.y;
      const name = `${den.level} ${String(den.hall)}`;
      expect(bed, name).toBeDefined();
      if (bed === undefined) continue;
      const high = roofAt(x, z, bed + 1) - bed;
      expect(high, name).toBeGreaterThan(3.5);
      expect(bed + high, name).toBeLessThan(roof);
      // Level enough to put something down on, and open towards the great room.
      for (const out of [4, 6, 10, 12]) {
        const [u, v] = denAt(den, out);
        expect(Math.abs(floorAt(u, v, bed + 3) - bed), name).toBeLessThan(1);
      }
      const way = [8, 4, 0, -4, -8].map((out) => {
        const [u, v] = denAt(den, out);
        return [u, bed + 3, v];
      });
      expect(
        stuck(along(way), () => 1.2),
        name,
      ).toEqual([]);
    }
  });

  it('has a level shelf for what stands on it', () => {
    const [x, y, z] = post.at;
    for (const [u, v] of [
      [0, 0],
      [3, 0],
      [-3, 0],
      [0, 3],
      [0, -3],
    ] as const)
      expect(Math.abs(floorAt(x + u, z + v, y + 4) - y)).toBeLessThan(1);
  });

  it('lets sand fall from the roof to the floor', () => {
    for (const { at } of sandfalls) {
      expect(open(...at)).toBe(true);
      expect(levelAt(floorAt(at[0], at[2], at[1]))?.id).toBe('fall');
    }
  });

  it('shows only what can be seen from where somebody is', () => {
    expect(drawn([66, -300, -430])).toEqual({ over: true, under: true });
    expect(drawn([-300, -300, -400])).toEqual({ over: true, under: false });
    expect(drawn([66, -400, -480])).toEqual({ over: true, under: true });
    expect(drawn([-150, -500, -600])).toEqual({ over: false, under: true });
  });
});
