import type { Matrix3, Matrix4 } from 'three';
import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3 } from 'three';
import type { ModuleDefinition } from '../contracts';
import { Forge, type Lamp, type Paint, type Station } from './forge';
import { armour } from './habitat-armour';
import { fittings } from './habitat-fittings';
import { warmNest } from './cabin-nest';
import { armchair, chartTable, floorLamp, hearth, pot, rug, tapePlayer } from './cabin-pieces';
import { holoTable, lab } from './cabin-benches';
import { withoutMugs, type Mug } from './cabin-bits';
import { bathPlug } from './cabin-plug';
import { galley, garden } from './cabin-kitchen';
import { chime } from './habitat-chime';
import { dockSwitch } from './dock-switch';
import { bell, daylight, mast, pod, turbine } from './habitat-outposts';
import { floorAt, shapeOf, STOREY } from './habitat-shapes';
import { vitrine } from './cabin-fittings';
import { airlockInside, climbingInside, corridorInside, dockInside } from './cabin-passages';
import { bayLine, bayRows, LEAVES, windowInside } from './cabin-bay';
import { domeInside, domeRings, junctionInside, shaftInside } from './cabin-rooms';
import { coverGlow, roomCabin, roomCover, roomGlow } from './round-room';
import { showerFitting } from './shower';

type Triple = readonly [number, number, number];

/** The four draws a habitat is made of. Any of them can be missing from one module. */
export interface Parts {
  /** Outside, lit by the sky and the sea. */
  readonly hull?: BufferGeometry;
  /** Inside, with its lamps baked in. */
  readonly cabin?: BufferGeometry;
  /** Lamps and dials. */
  readonly glow?: BufferGeometry;
  readonly glass?: BufferGeometry;
}
export type Layer = keyof Parts;
export const layers: readonly Layer[] = ['hull', 'cabin', 'glow', 'glass'];

const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const seam = 0x5c625f;
const belly = 0x36424d;
const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;

const lerp = (a: Triple, b: Triple, t: number): Triple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** A flat panel cut into cells, so that baked light has somewhere to fade. */
function sheet(
  f: Forge,
  [a, b, c, d]: readonly [Triple, Triple, Triple, Triple],
  tint: number,
  nu = 1,
  nv = 1,
): void {
  const at = (u: number, v: number) => lerp(lerp(a, b, u), lerp(d, c, u), v);
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++)
      f.quad(
        at(i / nu, j / nv),
        at((i + 1) / nu, j / nv),
        at((i + 1) / nu, (j + 1) / nv),
        at(i / nu, (j + 1) / nv),
        [tint],
      );
}

/**
 * Panes carry their own opacity: clear in the middle, with a soft diagonal sheen. Their corners go
 * round so that they face the room, because a window is a mirror on that side only.
 */
class Pane {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  add(
    a: Triple,
    b: Triple,
    c: Triple,
    d: Triple,
    alpha = 0.1,
    /** The sheen at each corner. Panes without a frame between them have to agree on it. */
    [at, bt, ct, dt]: readonly [number, number, number, number] = [0.7, 1.9, 0.7, 1.9],
  ): this {
    for (const [p, q, r, shades] of [
      [a, b, c, [at, bt, ct]],
      [a, c, d, [at, ct, dt]],
    ] as const)
      for (const [i, point] of [p, q, r].entries()) {
        this.positions.push(...point);
        this.colours.push(0.72, 0.93, 0.96, alpha * (shades[i] ?? 1));
      }
    return this;
  }
  /** One slice of a round pane. Its light goes round with the angle, so that no slice shows. */
  slice(middle: Triple, p: Triple, q: Triple, alpha = 0.1): this {
    const [, y0, z0] = middle;
    for (const [x, y, z] of [middle, p, q]) {
      const far = Math.hypot(y - y0, z - z0);
      const lit = far > 0 ? (y - y0 + 0.6 * (z - z0)) / far : 0;
      this.positions.push(x, y, z);
      this.colours.push(0.72, 0.93, 0.96, alpha * (0.95 + 0.5 * lit));
    }
    return this;
  }
  /** Raises each corner by whatever `by` says for its place along X. */
  lift(by: (x: number) => number): this {
    for (let i = 0; i < this.positions.length; i += 3)
      this.positions[i + 1] = (this.positions[i + 1] ?? 0) + by(this.positions[i] ?? 0);
    return this;
  }
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 4));
    geometry.computeVertexNormals();
    return geometry;
  }
}

const Z = new Vector3(0, 0, 1);
/** A square bar from one point to another. */
export function strut(f: Forge, tint: number, a: Triple, b: Triple, width: number): void {
  const from = new Vector3(...a);
  const to = new Vector3(...b);
  const along = to.clone().sub(from);
  const length = along.length();
  const turn = new Quaternion().setFromUnitVectors(Z, along.normalize());
  const geometry = new Forge(0)
    .box(0xffffff, [width, width, length], { grain: 0 })
    .build(0.001)
    .applyQuaternion(turn);
  f.part(geometry, tint, { at: [...from.add(to).multiplyScalar(0.5).toArray()], grain: 0.03 });
}

// --------------------------------------------------------------------------------- Rooms

interface Ring {
  readonly y: number;
  /** Middle of a side. */
  readonly a: number;
  /** Half the length of a side. The corners are cut between them. */
  readonly c: number;
}

/** Corner points in the order of increasing angle, starting on the +X side. */
function corners({ y, a, c }: Ring): Triple[] {
  return [
    [a, y, c],
    [a, y, -c],
    [c, y, -a],
    [-c, y, -a],
    [-a, y, -c],
    [-a, y, c],
    [-c, y, a],
    [c, y, a],
  ];
}
const cornerAt = (points: readonly Triple[], i: number): Triple => points[i % 8] ?? [0, 0, 0];

const OPEN = 0.8;
const HEAD = 2.2;

/** Walls between two rings, with the four doorways left out below the lintel. */
function walls(
  f: Forge,
  low: Ring,
  high: Ring,
  tint: number,
  skip: 'none' | 'sides' | 'corners' = 'none',
): void {
  const under = corners(low);
  const over = corners(high);
  const doorway = low.y >= 0 && high.y <= HEAD + 0.001;
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0;
    if (skip === (side ? 'sides' : 'corners')) continue;
    const [a, b, c, d] = [
      cornerAt(under, i),
      cornerAt(under, i + 1),
      cornerAt(over, i + 1),
      cornerAt(over, i),
    ];
    const face = (u0: number, u1: number, cells: number) => {
      const [p, q, r, s] = [lerp(a, b, u0), lerp(a, b, u1), lerp(d, c, u1), lerp(d, c, u0)];
      sheet(f, [p, q, r, s], tint, cells, high.y - low.y > 0.6 ? 2 : 1);
    };
    if (side && doorway) {
      const edge = (low.c - OPEN) / (2 * low.c);
      face(0, edge, 1);
      face(1 - edge, 1, 1);
    } else face(0, 1, 2);
  }
}

/** A level octagon, cut into rings so its centre can be lit differently from its edge. */
function level(f: Forge, { y, a, c }: Ring, tints: readonly number[], up: boolean): void {
  const steps = tints.length;
  for (const [n, tint] of tints.entries()) {
    const t0 = n / steps;
    const t1 = (n + 1) / steps;
    const near = corners({ y, a: a * t0, c: c * t0 });
    const far = corners({ y, a: a * t1, c: c * t1 });
    for (let i = 0; i < 8; i++) {
      const [p, q, r, s] = [
        cornerAt(near, i),
        cornerAt(far, i),
        cornerAt(far, i + 1),
        cornerAt(near, i + 1),
      ];
      sheet(f, up ? [p, q, r, s] : [s, r, q, p], tint, 1, 2);
    }
  }
}

/** The flanges that the next modules bolt to, one for each side. */
function flanges(hull: Forge, to: number): void {
  for (let side = 0; side < 4; side++) {
    const turn = (side * Math.PI) / 2;
    const place = (x: number, y: number, z: number): Triple => {
      const c = Math.round(Math.cos(turn));
      const s = Math.round(Math.sin(turn));
      return [x * c + z * s, y, z * c - x * s];
    };
    for (const z of [-1, 1])
      hull.box(steel, [0.14, HEAD + 0.36, 0.16], {
        at: place(to - 0.075, HEAD / 2, z * (OPEN + 0.092)),
        turn: [0, turn, 0],
        grain: 0,
      });
    for (const y of [HEAD + 0.102, -0.102])
      hull.box(steel, [0.14, 0.18, OPEN * 2], {
        at: place(to - 0.075, y, 0),
        turn: [0, turn, 0],
        grain: 0,
      });
  }
}

/** The bands of colour round the outside of a room up to the lintel, and its dark undercut. */
function cladding(hull: Forge, outside: (y: number, back?: number) => Ring, glazed = false): void {
  walls(hull, outside(-0.06), outside(0), seam);
  for (const [low, high, tint] of [
    [0, 0.42, belly],
    [0.42, 0.5, seam],
    [0.5, 1.5, cream],
    [1.5, 1.86, orange],
    [1.86, HEAD, cream],
  ] as const)
    walls(hull, outside(low), outside(high), tint, glazed && low >= 0.5 ? 'corners' : 'none');
}

/** The outside of a room with four doors. */
function drum(half: number, glazed: boolean): { hull: Forge; glass: Pane } {
  const small = half < 2;
  const c = small ? 0.95 : 1.55;
  const hull = new Forge();
  const glass = new Pane();
  const outer = half - 0.06;
  const outside = (y: number, back = 0): Ring => ({
    y,
    a: outer - back,
    c: c + 0.04 - back * 0.5,
  });
  cladding(hull, outside, glazed);
  // A dark undercut. Above the lintel come a shoulder and a low cap.
  walls(hull, outside(-0.28, 0.24), outside(-0.06), belly);
  level(hull, outside(-0.28, 0.24), [belly], false);

  if (glazed) {
    // Panes from the sill to the crown, held by eight bent ribs.
    const rings = domeRings.map(([y, a, c]): Ring => ({ y, a, c }));
    for (let row = 0; row + 1 < rings.length; row++) {
      const [low, high] = [rings[row], rings[row + 1]];
      if (!low || !high) continue;
      const [under, over] = [corners(low), corners(high)];
      for (let i = 0; i < 8; i++) {
        const [p, q, r, s] = [
          cornerAt(under, i),
          cornerAt(under, i + 1),
          cornerAt(over, i + 1),
          cornerAt(over, i),
        ];
        if (row > 0 || i % 2) glass.add(q, p, s, r);
        const lift = (point: Triple, by: number): Triple => [
          point[0] * by,
          point[1] + (by - 1) * 1.6,
          point[2] * by,
        ];
        strut(hull, cream, lift(p, 1.015), lift(s, 1.015), 0.1);
        if (!row) continue;
        // Over a door it stays clear of the lintel.
        const up = row === 1 && i % 2 === 0 ? 0.04 : 0;
        const [from, to] = [lift(p, 1.012), lift(q, 1.012)];
        strut(hull, steel, [from[0], from[1] + up, from[2]], [to[0], to[1] + up, to[2]], 0.06);
      }
    }
    hull.tube(orange, 0.36, 0.48, 0.14, 8, { at: [0, 3.5, 0], turn: [0, Math.PI / 8, 0] });
    const sill = corners({ y: 0.74, a: half - 0.28, c });
    for (let i = 1; i < 8; i += 2) {
      const [p, q] = [cornerAt(sill, i), cornerAt(sill, i + 1)];
      strut(hull, steel, lerp(p, [0, 0.74, 0], -0.03), lerp(q, [0, 0.74, 0], -0.03), 0.09);
    }
  } else {
    walls(hull, outside(HEAD), outside(2.5), cream);
    walls(hull, outside(2.5), outside(2.98, 0.42), pale);
    level(hull, outside(2.98, 0.42), [seam, pale, cream], true);
    if (small) hull.tube(dark, 0.3, 0.36, 0.1, 10, { at: [0, 3.0, 0] });
    else {
      // Air handling on the roof, and a ladder of grab rails up one corner.
      hull.tube(belly, 0.86, 0.98, 0.16, 16, { at: [0, 3.04, 0], grain: 0.02 });
      hull.tube(steel, 0.34, 0.4, 0.2, 12, { at: [0.3, 3.2, 0.2] });
      hull.box(orange, [0.5, 0.12, 0.34], { at: [-0.4, 3.16, -0.2] });
      for (let i = 0; i < 6; i++)
        hull.box(steel, [0.03, 0.03, 0.42], {
          at: [2.29, 0.5 + i * 0.36, -2.29],
          turn: [0, Math.PI / 4, 0],
        });
    }
  }
  if (!small) {
    // Ribs outside at each corner, and one dark panel number.
    const foot = corners(outside(0));
    const brow = corners(outside(2.5));
    if (!glazed)
      for (let i = 0; i < 8; i++) strut(hull, seam, cornerAt(foot, i), cornerAt(brow, i), 0.07);
    for (let i = 0; i < 3; i++)
      hull.box(dark, [0.02, i === 1 ? 0.2 : 0.34, 0.08], {
        at: [2.9, 1.16, 1.12 + i * 0.13],
        grain: 0,
      });
  }
  flanges(hull, half);
  return { hull, glass };
}
const room = (): Parts => ({
  hull: drum(3, false).hull.buildSmooth(0),
  cabin: roomCabin(),
  glow: roomGlow(),
});
const dome = (): Parts => {
  const { hull, glass } = drum(3, true);
  return { hull: hull.buildSmooth(0), glass: glass.build(), ...domeInside() };
};
const junction = (): Parts => ({
  hull: drum(1.5, false).hull.buildSmooth(0),
  ...junctionInside(),
});

/** Two small rooms, one over the other, in a single tall drum. */
function shaft(): Parts {
  const [half, c] = [1.75, 1.12];
  const outside = (y: number, back = 0): Ring => ({
    y,
    a: half - 0.06 - back,
    c: c + 0.04 - back * 0.5,
  });
  const [low, high] = [new Forge(), new Forge()];
  for (const [n, hull] of [low, high].entries()) {
    cladding(hull, outside);
    flanges(hull, half);
    // One bar beside the door on the lower floor, and two on the upper.
    for (let i = 0; i <= n; i++)
      hull.box(dark, [0.02, 0.34, 0.08], { at: [half - 0.05, 1.2, 0.99 + i * 0.12], grain: 0 });
  }
  walls(low, outside(-0.28, 0.24), outside(-0.06), belly);
  level(low, outside(-0.28, 0.24), [belly], false);
  walls(low, outside(HEAD), outside(STOREY - 0.06), cream);
  walls(high, outside(HEAD), outside(2.5), cream);
  walls(high, outside(2.5), outside(2.98, 0.42), pale);
  level(high, outside(2.98, 0.42), [seam, pale, cream], true);
  high.tube(dark, 0.3, 0.36, 0.1, 10, { at: [0, 3.0, 0] });
  const foot = corners(outside(0));
  const brow = corners(outside(STOREY + 2.5));
  for (let i = 0; i < 8; i++) strut(low, seam, cornerAt(foot, i), cornerAt(brow, i), 0.06);
  return {
    hull: low.graft(high, ([x, y, z]) => [x, y + STOREY, z]).buildSmooth(0),
    ...shaftInside(),
  };
}

// ------------------------------------------------------------------------------ Passages

export const around = Array.from({ length: 33 }, (_, i) => (i / 32) * Math.PI * 2);
const opening = (x: number): Station => ({ x, half: OPEN, low: 0, high: HEAD, square: 14 });
export const casing = (x: number, grow = 0): Station => ({
  x,
  half: 1.18 + grow,
  low: -0.22 - grow,
  high: 2.58 + grow,
  square: 5,
});

/** The casing of a passage, less the cells under its glass. */
function skin(f: Forge, stations: readonly Station[], paint: Paint, light: number): void {
  for (let i = 0; i + 1 < stations.length; i++) {
    const pair = stations.slice(i, i + 2);
    const [a, b] = pair;
    if (!a || !b) continue;
    const clear = light > 0 && Math.max(Math.abs(a.x), Math.abs(b.x)) <= light + 0.01;
    if (!clear) f.loft(pair, around, paint);
    else {
      f.loft(pair, around.slice(0, 5), paint);
      f.loft(pair, around.slice(12), paint);
    }
  }
}

interface Casing {
  readonly hull: Forge;
  readonly glass: Pane;
}
/**
 * The outside of a passage. Its inside is in cabin-passages.ts. `bends` are extra sections, for one
 * that is raised out of the level afterwards.
 */
export function passage(reach: number, light: number, bends: readonly number[] = []): Casing {
  const hull = new Forge();
  const glass = new Pane();
  const inner = reach - 0.12;
  const cuts = [-inner, -1.2, -0.6, 0, 0.6, 1.2, inner, ...bends]
    .filter((x) => Math.abs(x) <= inner)
    .sort((a, b) => a - b);
  const plate: Paint = (_x, y, z) =>
    y < 0.35 ? belly : y < 0.5 ? seam : y > 2.4 && Math.abs(z) < 0.8 ? pale : cream;
  skin(
    hull,
    cuts.map((x) => casing(x)),
    plate,
    light,
  );
  for (const side of [-1, 1] as const) {
    hull.collar(casing(side * inner), opening(side * inner), around, () => seam, side > 0 ? 1 : -1);
    // A bolted flange at each end.
    for (const z of [-1, 1])
      hull.box(steel, [0.1, HEAD + 0.36, 0.16], {
        at: [side * (reach - 0.055), HEAD / 2, z * (OPEN + 0.092)],
        grain: 0,
      });
    for (const y of [HEAD + 0.102, -0.102])
      hull.box(steel, [0.1, 0.18, OPEN * 2], { at: [side * (reach - 0.055), y, 0], grain: 0 });
  }
  if (light > 0) {
    const span = around.slice(4, 13);
    for (let i = 0; i + 1 < span.length; i++) {
      const [from = 0, to = 0] = [span[i], span[i + 1]];
      const at = (x: number, angle: number): Triple => {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const p = 2 / 6;
        return [x, 1.19 + 1.3 * Math.abs(s) ** p, 1.08 * Math.sign(c) * Math.abs(c) ** p];
      };
      // More of it to the sides, where the glass is seen at a slant.
      const [low, high] = [from, to].map((angle) => 0.9 + 0.8 * Math.abs(Math.cos(angle))) as [
        number,
        number,
      ];
      const sheen = [low, high, high, low] as const;
      for (const [x0, x1] of [
        [-light, 0],
        [0, light],
      ] as const)
        glass.add(at(x0, from), at(x0, to), at(x1, to), at(x1, from), 0.1, sheen);
    }
    for (const x of [-light, 0, light])
      for (let i = 0; i + 1 < span.length; i++) {
        const [from = 0, to = 0] = [span[i], span[i + 1]];
        const at = (angle: number, grow: number): Triple => {
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          return [
            x,
            1.19 + (1.26 + grow) * Math.abs(s) ** 0.33,
            (1.05 + grow) * Math.sign(c) * Math.abs(c) ** 0.33,
          ];
        };
        strut(hull, x ? cream : steel, at(from, 0.1), at(to, 0.1), 0.09);
      }
  }
  return { hull, glass };
}

/** The light in a passage, for what is made elsewhere to hang in one. */
export const passageLamps = (reach: number): Lamp[] => [
  { at: [-reach * 0.55, 2.1, 0], colour: 0xffc98a, power: 1.05, reach: 1.1 },
  { at: [reach * 0.55, 2.1, 0], colour: 0xffc98a, power: 1.05, reach: 1.1 },
  { at: [0, 1.9, 0], colour: 0xa8dfe9, power: 0.5, reach: 1 },
];
/** Light that comes from everywhere. */
export const fill = 0x69707a;
export const passageRoom = { min: [-9, 0, -1], max: [9, 2.38, 1] } as const;

function corridor(): Parts {
  const { hull, glass } = passage(2, 1.2);
  const { cabin, glow } = corridorInside();
  pipes(hull, 1.8);
  return {
    hull: hull.buildSmooth(0),
    cabin,
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

/** A pipe along the outside of a passage, on either side of it. */
function pipes(hull: Forge, length: number): void {
  for (const side of [-1, 1])
    hull.tube(steel, 0.05, 0.05, length + 0.2, 6, {
      at: [0, 0.5, side * 1.2],
      turn: [0, 0, Math.PI / 2],
    });
}

/** Height of a step. */
const RISER = 0.2;

/** A passage between two levels. It is made lying flat, then raised by the height of its floor. */
function climbing(name: 'slope' | 'stairs'): Parts {
  const { foot, climb } = shapeOf(name);
  if (!climb) throw new Error('A level passage');
  const { from, to, rise } = climb;
  const up = (x: number) => floorAt({ climb }, x);
  const steps = name === 'stairs' ? Math.round(rise / RISER) : 0;
  const flat = passage(foot.x1, 1.2, [from, to]);
  pipes(flat.hull, to - from - 0.1);
  // A collar outside covers each bend.
  for (const x of [from, to])
    flat.hull.loft(
      [
        casing(x - 0.16, 0.02),
        casing(x - 0.12, 0.08),
        casing(x + 0.12, 0.08),
        casing(x + 0.16, 0.02),
      ],
      around,
      () => seam,
    );
  const raise = ([x, y, z]: Triple): Triple => [x, y + up(x), z];
  const { cabin, glow } = climbingInside({ reach: foot.x1, from, to, rise, up, steps });
  return {
    hull: new Forge().graft(flat.hull, raise).buildSmooth(0),
    cabin,
    glow: new Forge(0).graft(glow, raise).build(0.001),
    glass: flat.glass.lift(up).build(),
  };
}

function airlock(): Parts {
  const { hull } = passage(1.5, 0);
  const { cabin, glow } = airlockInside((j) => {
    showerFitting(j, 'airlock');
  });
  // Heavy ribs, a pump on each flank and a lit frame round the outer door.
  for (const x of [-0.7, 0.1, 0.9])
    hull.loft(
      [
        casing(x - 0.07, 0.02),
        casing(x - 0.05, 0.1),
        casing(x + 0.05, 0.1),
        casing(x + 0.07, 0.02),
      ],
      around,
      () => (x > 0.5 ? orange : seam),
    );
  for (const side of [-1, 1]) {
    hull.tube(belly, 0.16, 0.16, 1.5, 10, {
      at: [-0.2, 0.42, side * 1.3],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    hull.tube(steel, 0.05, 0.05, 1.5, 8, { at: [0.4, 1.1, side * 1.27], grain: 0 });
    hull.box(orange, [0.1, HEAD + 0.5, 0.1], { at: [1.46, HEAD / 2, side * 1.08], grain: 0 });
    glow.box(0xffdca8, [0.03, 1.5, 0.05], { at: [1.515, 1.2, side * 1.08], grain: 0 });
  }
  hull.box(orange, [0.1, 0.1, 2.26], { at: [1.46, HEAD + 0.28, 0], grain: 0 });
  hull.box(dark, [0.5, 0.08, 1.7], { at: [1.36, -0.12, 0], grain: 0 });
  return {
    hull: hull.buildSmooth(0),
    cabin,
    glow: glow.build(0.001),
  };
}

/** A short passage that ends in a hatch. Outside it, a lit cradle holds one small vehicle. */
function dock(): Parts {
  const { hull } = passage(1.5, 0);
  const { cabin, glow } = dockInside(dockSwitch);
  const glass = new Pane();
  // A deep, padded ring round the hatch meets the nose of whatever comes in.
  for (const [x, grow, tint] of [
    [1.36, 0.16, seam],
    [1.5, 0.12, orange],
    [1.62, 0.05, dark],
  ] as const)
    hull.loft(
      [casing(x - 0.07, 0.02), casing(x - 0.04, grow), casing(x + 0.04, grow), casing(x + 0.07, 0)],
      around,
      () => tint,
    );
  hull.collar(casing(1.66, -0.02), opening(1.66), around, () => dark, 1);
  hull.loft([opening(1.48), opening(1.66)], around, () => orange, true);
  // The hatch as it is seen from the water. The room has a side of its own to it.
  const x = 1.47;
  hull.box(steel, [0.05, 0.92, 1.6], { at: [x, 0.46, 0], grain: 0 });
  hull.box(orange, [0.06, 0.07, 1.6], { at: [x, 0.95, 0], grain: 0 });
  hull.box(steel, [0.05, 0.28, 1.6], { at: [x, 2.06, 0], grain: 0 });
  for (const side of [-1, 1])
    hull.box(steel, [0.05, 1, 0.14], { at: [x, 1.45, side * 0.73], grain: 0 });
  glass.add([1.44, 0.98, -0.66], [1.44, 0.98, 0.66], [1.44, 1.92, 0.66], [1.44, 1.92, -0.66]);
  // The gantry, braced back to the roof, with a lamp bar under it.
  hull.box(steel, [3.1, 0.14, 0.26], { at: [2.94, 2.8, 0], grain: 0 });
  hull.box(orange, [0.16, 0.2, 0.34], { at: [4.46, 2.8, 0], grain: 0 });
  hull.box(dark, [2.5, 0.05, 0.16], { at: [3.0, 2.71, 0], grain: 0 });
  strut(hull, steel, [0.5, 2.62, -0.7], [2.4, 2.8, -0.08], 0.07);
  strut(hull, steel, [0.5, 2.62, 0.7], [2.4, 2.8, 0.08], 0.07);
  glow.box(0xffe6bd, [2.3, 0.025, 0.1], { at: [3.0, 2.68, 0], grain: 0 });
  for (const side of [-1, 1]) {
    // Arms under the belly, with pads and a row of guide lights along each.
    hull.box(steel, [1.8, 0.12, 0.16], { at: [2.32, 0.16, side * 0.5], grain: 0 });
    hull.box(dark, [0.9, 0.05, 0.2], { at: [2.62, 0.245, side * 0.5], grain: 0 });
    // A post at the end of each, with a cushion as steep as the belly is there.
    hull.box(steel, [0.12, 0.3, 0.08], { at: [2.95, 0.39, side * 0.5], grain: 0 });
    hull.panel(
      dark,
      [0.36, 0.07, 0.2],
      { at: [2.95, 0.555, side * 0.5], turn: [side * -0.43, 0, 0], grain: 0 },
      0.025,
    );
    strut(hull, steel, [1.3, -0.12, side * 0.9], [2.5, 0.1, side * 0.52], 0.07);
    for (let i = 0; i < 5; i++)
      glow.box(i === 4 ? 0xff9a4a : 0x8ff5e0, [0.09, 0.02, 0.04], {
        at: [1.7 + i * 0.36, 0.235, side * 0.62],
        grain: 0,
      });
    // Two tall markers that a pilot lines up with from far out.
    hull.box(dark, [0.1, HEAD + 0.5, 0.12], { at: [1.6, HEAD / 2, side * 1.3], grain: 0 });
    glow.box(0x8ff5e0, [0.03, 1.7, 0.06], { at: [1.665, 1.2, side * 1.3], grain: 0 });
  }
  return {
    hull: hull.buildSmooth(0),
    cabin,
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

/** A bay of curved glass, with a seat running along it. */
function windowSeat(): Parts {
  const hull = new Forge();
  const glass = new Pane();
  // Its two ends, darker at the foot.
  for (const side of [-1, 1] as const)
    for (const [y0, y1] of [
      [0, 0.72],
      [0.72, 1.09],
      [1.09, 2.4],
    ] as const) {
      const z = side * 1.61;
      const [a, b] = side < 0 ? [0.3, -0.8] : [-0.8, 0.3];
      const end: [Triple, Triple, Triple, Triple] = [
        [a, y0, z],
        [b, y0, z],
        [b, y1, z],
        [a, y1, z],
      ];
      sheet(hull, end, y1 < 0.75 ? belly : cream);
    }
  // Behind, above and below.
  for (const [y0, y1, z0, z1] of [
    [-0.2, 2.6, -1.61, -OPEN],
    [-0.2, 2.6, OPEN, 1.61],
    [HEAD, 2.6, -OPEN, OPEN],
    [-0.2, 0, -OPEN, OPEN],
  ] as const)
    sheet(
      hull,
      [
        [-0.92, y0, z0],
        [-0.92, y0, z1],
        [-0.92, y1, z1],
        [-0.92, y1, z0],
      ],
      seam,
    );
  sheet(
    hull,
    [
      [-0.92, 2.6, 1.61],
      [0.3, 2.6, 1.61],
      [0.3, 2.6, -1.61],
      [-0.92, 2.6, -1.61],
    ],
    pale,
  );
  sheet(
    hull,
    [
      [-0.92, -0.2, -1.61],
      [0.9, -0.2, -1.4],
      [0.9, -0.2, 1.4],
      [-0.92, -0.2, 1.61],
    ],
    belly,
  );
  // The glass leans out and round, one leaf after the other.
  for (let i = 0; i < LEAVES; i++) {
    for (let r = 0; r + 1 < bayRows.length; r++) {
      const [y0 = 0, y1 = 0] = [bayRows[r], bayRows[r + 1]];
      glass.add(bayLine(i, y0), bayLine(i + 1, y0), bayLine(i + 1, y1), bayLine(i, y1));
      if (i > 0) strut(hull, cream, bayLine(i, y0), bayLine(i, y1), 0.055);
      strut(hull, r ? steel : cream, bayLine(i, y0), bayLine(i + 1, y0), r ? 0.045 : 0.09);
    }
    const [p, q] = [bayLine(i, bayRows[0]), bayLine(i + 1, bayRows[0])];
    hull.quad([q[0], -0.2, q[2]], [p[0], -0.2, p[2]], p, q, [belly]);
  }
  strut(hull, orange, [0.24, 2.56, -1.55], [0.24, 2.56, 1.55], 0.12);
  for (const z of [-1, 1])
    hull.box(steel, [0.14, HEAD + 0.36, 0.16], { at: [-0.925, HEAD / 2, z * 0.892], grain: 0 });
  for (const y of [HEAD + 0.102, -0.102])
    hull.box(steel, [0.14, 0.18, OPEN * 2], { at: [-0.925, y, 0], grain: 0 });
  return { hull: hull.buildSmooth(0), glass: glass.build(), ...windowInside() };
}

// --------------------------------------------------------------------------- Port covers

/**
 * What closes an opening that leads nowhere yet: a panel with a big round window. Its origin is
 * on the floor in the port, with +X pointing out of the room.
 */
export function cover(): Parts {
  const hull = new Forge();
  const glass = new Pane();
  const radius = 0.6;
  const sill = 0.72;
  const middle = 1.38;
  const turns = [
    ...Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2),
    ...[-1, 1].flatMap((z) => [HEAD - middle, sill - middle].map((y) => Math.atan2(y, z * OPEN))),
  ]
    .map((angle) => (angle + Math.PI * 2) % (Math.PI * 2))
    .sort((a, b) => a - b);
  const rim = (angle: number, x: number): Triple => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = Math.min(
      OPEN / Math.max(1e-6, Math.abs(c)),
      (s > 0 ? HEAD - middle : middle - sill) / Math.max(1e-6, Math.abs(s)),
    );
    return [x, middle + s * t, c * t];
  };
  const hole = (angle: number, x: number, r = radius): Triple => [
    x,
    middle + Math.sin(angle) * r,
    Math.cos(angle) * r,
  ];
  for (let i = 0; i < turns.length; i++) {
    const [p = 0, q = 0] = [turns[i], turns[(i + 1) % turns.length]];
    hull.quad(rim(p, -0.08), hole(p, -0.08), hole(q, -0.08), rim(q, -0.08), [cream]);
    glass.slice([-0.12, middle, 0], hole(p, -0.12), hole(q, -0.12), 0.09);
  }
  for (const [low, high] of [
    [0, 0.1],
    [0.1, sill],
  ] as const)
    sheet(
      hull,
      [
        [-0.08, low, OPEN],
        [-0.08, low, -OPEN],
        [-0.08, high, -OPEN],
        [-0.08, high, OPEN],
      ],
      belly,
      2,
    );
  hull.hoop(orange, radius + 0.05, 0.05, 28, {
    at: [-0.07, middle, 0],
    turn: [0, Math.PI / 2, 0],
    grain: 0,
  });
  return { hull: hull.buildSmooth(0), glass: glass.build(), cabin: roomCover(), glow: coverGlow() };
}

// -------------------------------------------------------------------------------- Batches

const point = new Vector3();
const normal = new Vector3();

/** Gathers placed copies of shared shapes into one geometry, so a habitat costs a few draws. */
export class Batch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  /** What each point is made of (joinery.ts), once one of the shapes says so. */
  private skins: number[] | null = null;
  constructor(private readonly channels: 3 | 4 = 3) {}

  add(shape: BufferGeometry | undefined, matrix: Matrix4, turn: Matrix3): this {
    if (!shape) return this;
    const position = shape.getAttribute('position');
    const facing = shape.getAttribute('normal');
    const colour = shape.getAttribute('color');
    const skin = shape.hasAttribute('skin') ? shape.getAttribute('skin') : null;
    if (skin) this.skins ??= new Array<number>((this.positions.length / 3) * 4).fill(0);
    for (let i = 0; i < position.count; i++) {
      if (skin) this.skins?.push(skin.getX(i), skin.getY(i), skin.getZ(i), skin.getW(i));
      else this.skins?.push(0, 0, 0, 0);
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(facing, i).applyMatrix3(turn);
      this.positions.push(point.x, point.y, point.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colours.push(colour.getX(i), colour.getY(i), colour.getZ(i));
      if (this.channels === 4) this.colours.push(colour.getW(i));
    }
    return this;
  }
  get empty(): boolean {
    return !this.positions.length;
  }
  build(): BufferGeometry {
    const { positions, normals, colours, channels, skins } = this;
    const geometry = new BufferGeometry();
    const lists: [string, number[], number][] = [
      ['position', positions, 3],
      ['normal', normals, 3],
      ['color', colours, channels],
    ];
    if (skins) lists.push(['skin', skins, 4]);
    for (const [name, list, each] of lists)
      geometry.setAttribute(name, new Float32BufferAttribute(list, each));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

// ----------------------------------------------------------------------- Outdoor fixtures

function solar(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  for (let i = 0; i < 4; i++) {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    f.box(steel, [0.9, 0.07, 0.12], {
      at: [Math.cos(turn) * 0.45, 0.06, -Math.sin(turn) * 0.45],
      turn: [0, turn, 0],
    });
    f.tube(dark, 0.12, 0.15, 0.1, 8, { at: [Math.cos(turn) * 0.86, 0.04, -Math.sin(turn) * 0.86] });
  }
  f.tube(steel, 0.07, 0.1, 1.5, 10, { at: [0, 0.8, 0], grain: 0 });
  f.box(orange, [0.3, 0.3, 0.24], { at: [0.02, 0.5, 0] });
  f.tube(dark, 0.1, 0.1, 0.5, 10, { at: [0, 1.6, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  // Two leaves of cells on a frame that leans to the south-west, where the light comes from.
  const lean = -0.5;
  const place = (x: number, y: number, z: number): Triple => [
    x * Math.cos(lean) - y * Math.sin(lean),
    1.7 + x * Math.sin(lean) + y * Math.cos(lean),
    z,
  ];
  for (const side of [-1, 1]) {
    f.box(steel, [1.7, 0.05, 1.18], { at: place(0, 0, side * 0.62), turn: [0, 0, lean], grain: 0 });
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        f.box(0x1d3f60, [0.38, 0.03, 0.35], {
          at: place(-0.6 + i * 0.4, 0.035, side * 0.62 + (j - 1) * 0.37),
          turn: [0, 0, lean],
          tip: 0x3f7fae,
          grain: 0.16,
        });
  }
  glow.box(0x86f3c8, [0.02, 0.05, 0.12], { at: [0.18, 0.54, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

function thermal(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  f.tube(belly, 0.62, 0.8, 0.34, 14, { at: [0, 0.17, 0] });
  f.tube(cream, 0.5, 0.6, 0.9, 14, { at: [0, 0.76, 0], tip: pale, grain: 0.02 });
  for (let i = 0; i < 5; i++)
    f.hoop(i % 2 ? 0x8a5a41 : seam, 0.6 - i * 0.015, 0.05, 18, {
      at: [0, 0.42 + i * 0.17, 0],
      turn: [Math.PI / 2, 0, 0],
      grain: 0,
    });
  f.tube(orange, 0.36, 0.5, 0.2, 14, { at: [0, 1.3, 0], grain: 0 });
  for (let i = 0; i < 6; i++)
    f.box(steel, [0.32, 0.6, 0.03], {
      at: [Math.cos(i * 1.047) * 0.2, 1.68, -Math.sin(i * 1.047) * 0.2],
      turn: [0, i * 1.047, 0],
    });
  f.tube(dark, 0.09, 0.09, 1.2, 8, { at: [0.72, 0.3, 0.1], turn: [0, 0, 1.1] });
  f.tube(dark, 0.16, 0.2, 0.14, 10, { at: [0.74, 0.06, 0.1] });
  glow.hoop(0xffa04a, 0.44, 0.03, 20, { at: [0, 1.42, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  glow.box(0x86f3c8, [0.02, 0.05, 0.12], { at: [-0.6, 0.9, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Lamps lean down and forward along +X. `habitat.ts` draws the light itself. */
export const beamFrom: Triple = [0.24, 2.7, 0];
function floodlight(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  for (let i = 0; i < 3; i++) {
    const turn = (i * Math.PI * 2) / 3;
    f.tube(steel, 0.022, 0.03, 0.9, 6, {
      at: [Math.cos(turn) * 0.24, 0.38, -Math.sin(turn) * 0.24],
      turn: [Math.sin(turn) * 0.55, 0, Math.cos(turn) * 0.55],
    });
  }
  f.tube(steel, 0.035, 0.05, 2.5, 8, { at: [0, 1.4, 0], grain: 0 });
  f.box(orange, [0.18, 0.3, 0.18], { at: [0, 0.9, 0] });
  f.box(dark, [0.1, 0.1, 0.9], { at: [0.03, 2.68, 0], grain: 0 });
  for (const side of [-1, 1]) {
    const at: Triple = [0.14, 2.7, side * 0.27];
    f.tube(cream, 0.17, 0.11, 0.24, 12, { at, turn: [0, 0, -Math.PI / 2 - 0.42], grain: 0 });
    glow.tube(0xfff0d0, 0.145, 0.145, 0.02, 14, {
      at: [at[0] + 0.115, at[1] - 0.052, at[2]],
      turn: [0, 0, -Math.PI / 2 - 0.42],
      grain: 0,
    });
  }
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

const makers: Readonly<Record<string, () => Parts>> = {
  room,
  cover,
  dome,
  junction,
  corridor,
  slope: () => climbing('slope'),
  stairs: () => climbing('stairs'),
  shaft,
  airlock,
  dock,
  window: windowSeat,
  solar,
  thermal,
  floodlight,
  // These borrow from this file, so they are only looked up when one is needed.
  pod: () => pod(),
  bell: () => bell(),
  mast: () => mast(),
  turbine: () => turbine(),
  daylight: () => daylight(),
  chime: () => chime(),
  garden,
  galley,
  lab,
  vitrine,
  armchair,
  chart: chartTable,
  holo: holoTable,
  lamp: floorLamp,
  hearth,
  pot,
  nest: warmNest,
  tape: tapePlayer,
  rug,
  plug: bathPlug,
  ...fittings,
};

/** Whatever somebody left a mug on. */
export const mugged: ReadonlySet<string> = new Set(['bunk', 'chart', 'plug', 'shelf']);

const ARMOURED = 'armoured-';
/** What the shop calls the model of a module. Those for the deep are cased versions of the rest. */
export const modelOf = ({ shape, armoured }: Pick<ModuleDefinition, 'shape' | 'armoured'>) =>
  armoured ? `${ARMOURED}${shape}` : shape;

/** Every shape is built once, the first time something needs it. */
export class ModelShop {
  private readonly made = new Map<string, Parts>();
  /** A home that rocks has every mug on the loose. The rest of its furniture is drawn without them. */
  private readonly bare = new Map<
    string,
    { readonly made: Parts; readonly mugs: readonly Mug[] }
  >();
  without(shape: string): { readonly made: Parts; readonly mugs: readonly Mug[] } {
    const maker = mugged.has(shape) && makers[shape];
    if (!maker) return { made: this.get(shape), mugs: [] };
    let found = this.bare.get(shape);
    if (!found) this.bare.set(shape, (found = withoutMugs(maker)));
    return found;
  }
  get(shape: string): Parts {
    let parts = this.made.get(shape);
    if (!parts && shape.startsWith(ARMOURED)) {
      const bare = shape.slice(ARMOURED.length);
      this.made.set(shape, (parts = armour(bare, this.get(bare))));
    }
    if (!parts) {
      const maker = makers[shape];
      if (!maker) throw new Error(`No model for ${shape}`);
      this.made.set(shape, (parts = maker()));
    }
    return parts;
  }
  dispose(): void {
    for (const { made } of this.bare.values()) for (const layer of layers) made[layer]?.dispose();
    this.bare.clear();
    for (const parts of this.made.values()) for (const layer of layers) parts[layer]?.dispose();
    this.made.clear();
  }
}
