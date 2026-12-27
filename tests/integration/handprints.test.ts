import { Vector3 } from 'three';
import { beforeEach, expect, it } from 'vitest';
import type { GameServices, GroundSample, RaycastHit, Vec3 } from '../../src/contracts';
import { digits } from '../../src/player/arm-model';
import { seam } from '../../src/world/hollow/plan';
import { HandPrints } from '../../src/world/handprints';
import { keeps, old } from '../../src/world/handprints/plan';
import { MOST, pack, Prints, unpack, type Print } from '../../src/world/handprints/prints';
import { oldPads, ownPads, press, TILE } from '../../src/world/handprints/shape';

const inside: Vec3 = [seam.foot[0], seam.foot[1] + 1.5, seam.foot[2]];
const print = (at: Vec3): Print => ({
  at,
  normal: [0.6, 0, 0.8],
  up: [0, 1, 0],
  side: -1,
  bends: [0, 0.1, 0.2, 0.3],
  warm: 1,
});
const away = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A wall of rock behind z = 0.6 from `inside`, and one hand that may lie on it. */
function stage() {
  const palm = {
    at: new Vector3(inside[0], inside[1], inside[2] - 0.6),
    normal: new Vector3(0, 0, 1),
    points: new Vector3(0, 1, 0),
    bends: [0, 0, 0, 0],
    side: -1 as const,
    kind: 'lies' as 'lies' | 'trails',
    held: true,
    landed: true,
    rough: true,
  };
  let rays = 0;
  const wall = inside[2] - 0.6;
  const services = {
    clock: { elapsed: 0, paused: false },
    render: { camera: { position: new Vector3(...inside) }, add: () => 0, remove: () => 0 },
    world: { groundAt: () => null, firmAt: () => true },
    physics: {
      raycast: ([x, y, z]: Vec3, way: Vec3, metres: number): RaycastHit | null => {
        rays++;
        const distance = way[2] < 0 ? z - wall : Infinity;
        return distance >= 0 && distance <= metres
          ? ({
              distance,
              point: [x, y, wall],
              normal: [0, 0, 1],
              group: 'terrain',
            } as unknown as RaycastHit)
          : null;
      },
    },
  };
  const hands = new HandPrints({ palms: () => [palm], digits });
  hands.init(services as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      services.clock.elapsed += 0.05;
      hands.update(0.05);
    }
  };
  return { palm, services, hands, run, rays: () => rays };
}

let s: ReturnType<typeof stage>;
beforeEach(() => {
  s = stage();
});

it('leaves one print where a hand rested, and shows it once', () => {
  s.run(6);
  expect(s.hands.prints.list).toHaveLength(1);
  s.palm.held = false;
  s.run(1);
  const [left] = s.hands.prints.list;
  expect(left?.at).toEqual(s.palm.at.toArray());
  expect(left?.warm).toBeGreaterThan(0.7);
  expect(s.hands.near).toBe(1);
  // Then there is nothing more to work out.
  const before = s.rays();
  s.run(3);
  expect(s.rays()).toBe(before);
});

it('leaves none in passing, on what somebody built, or where nothing grows', () => {
  s.palm.kind = 'trails';
  s.run(4);
  s.palm.kind = 'lies';
  s.palm.rough = false;
  s.run(4);
  s.palm.rough = true;
  s.palm.held = false;
  s.run(0.1);
  s.palm.held = true;
  s.palm.at.set(0, 40, 0);
  s.run(4);
  expect(s.hands.prints.list).toHaveLength(0);
});

it('keeps them with the save, in few letters', () => {
  s.run(3);
  s.palm.held = false;
  s.run(0.1);
  const provider = s.hands.prints.saveProvider();
  const saved: unknown = JSON.parse(JSON.stringify(provider.capture()));
  const other = new Prints();
  other.saveProvider().restore(provider.parse(saved));
  const [was, is] = [s.hands.prints.list[0], other.list[0]];
  if (!was || !is) throw new Error('No print');
  expect(away(was.at, is.at)).toBeLessThan(0.01);
  expect(away(was.normal, is.normal)).toBeLessThan(0.03);
  expect(away(was.up, is.up)).toBeLessThan(0.03);
  expect(is.side).toBe(-1);
  expect(pack(is)).toHaveLength(20);
  expect(() => provider.parse({ hands: ['no hand'] })).toThrow();
  provider.reset?.();
  expect(s.hands.prints.list).toHaveLength(0);
});

it('packs a print on any wall', () => {
  for (const normal of [
    [1, 0, 0],
    [-0.6, 0.5, -0.62],
    [0, -0.4, 0.92],
  ] as const) {
    const [x, y, z] = normal;
    const flat = Math.hypot(x, z);
    const up: Vec3 = [(-x * y) / flat, flat, (-z * y) / flat];
    const one = { ...print([-163.21, -196.4, 326.07]), normal, up, side: 1 as const };
    const back = unpack(pack(one));
    expect(away(back.normal, normal)).toBeLessThan(0.04);
    expect(away(back.up, up)).toBeLessThan(0.05);
    expect(back.side).toBe(1);
    back.bends.forEach((bend, i) => {
      expect(bend).toBeCloseTo(one.bends[i] ?? 0, 1);
    });
  }
});

it('forgets no place when there are too many', () => {
  const prints = new Prints();
  prints.add(print([500, -20, 0]));
  for (let n = 0; n < MOST + 20; n++) prints.add(print([n * 0.01, -20, 0]));
  expect(prints.list).toHaveLength(MOST);
  expect(prints.list.some(({ at }) => at[0] === 500)).toBe(true);
});

it('grows where it is dark and damp, and not on open rock', () => {
  const world = (open: number) => ({
    groundAt: () => ({ y: -30, open }) as unknown as GroundSample,
  });
  expect(keeps(inside, world(1))).toBe(true);
  expect(keeps([-132, -26, -56], world(0.1))).toBe(true);
  expect(keeps([-132, -26, -56], world(1))).toBe(false);
  expect(keeps([-132, 2, -56], world(0.1))).toBe(false);
  for (const { from } of old) expect(keeps(from, world(1))).toBe(true);
});

it('draws every hand clear of the rim of its picture', () => {
  const { across, up } = TILE;
  const hands = [
    ownPads(digits, [0, 0, 0, 0]),
    ...Array.from({ length: 10 }, (_, n) => oldPads(n)),
  ];
  for (const [n, pads] of hands.entries()) {
    const out = new Uint8Array(across * up);
    press(pads, n ? 1.04 : 1.2, out);
    const rim = out.filter((_, k) => {
      const [i, j] = [k % across, Math.floor(k / across)];
      return i === 0 || j === 0 || i === across - 1 || j === up - 1;
    });
    expect(Math.max(...rim)).toBe(0);
    // A hand covers a good part of it, and by far not all.
    const covered = out.filter((v) => v > 90).length / out.length;
    expect(covered).toBeGreaterThan(0.1);
    expect(covered).toBeLessThan(0.45);
  }
});
