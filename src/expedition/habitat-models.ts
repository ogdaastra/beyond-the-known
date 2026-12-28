import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { ModuleDefinition } from '../contracts';
import { Forge, type Lamp, type Paint, type Station } from './forge';
import { armour } from './habitat-armour';
import { fittings } from './habitat-fittings';
import { armchair, chartTable, floorLamp, hearth, pot, rug, tapePlayer } from './cabin-pieces';
import { holoTable, galley, garden, lab } from './habitat-furniture';
import { chime } from './habitat-chime';
import { dockSwitch } from './dock-switch';
import { bell, daylight, mast, pod, turbine } from './habitat-outposts';
import { floorAt, HATCH, shapeOf, STOREY } from './habitat-shapes';
import { vitrine } from './cabin-fittings';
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
const liner = 0xc2bca8;
const dado = 0x55646c;
const cove = 0x9ba19c;

export const warm: readonly Lamp[] = [
  { at: [0, 2.3, 0], colour: 0xffdcb2, power: 1.55, reach: 1.7 },
  // Strips over the four corners wash down the walls behind the furniture.
  ...[0, 1, 2, 3].map((i) => {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    return {
      at: [Math.cos(turn) * 2.72, 2.08, -Math.sin(turn) * 2.72] as Triple,
      colour: 0xffc27a,
      power: 1.7,
      reach: 0.42,
    };
  }),
  // Daylight through the round windows.
  ...[0, 1, 2, 3].map((i) => ({
    at: [Math.cos((i * Math.PI) / 2) * 2.6, 1.3, Math.sin((i * Math.PI) / 2) * 2.6] as Triple,
    colour: 0x9fdcec,
    power: 0.4,
    reach: 0.7,
  })),
];
export const fill = 0x69707a;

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
  inward: boolean,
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
      const rows = high.y - low.y > 0.6 ? (inward ? 4 : 2) : 1;
      sheet(f, inward ? [q, p, s, r] : [p, q, r, s], tint, cells, rows);
    };
    if (side && doorway) {
      const edge = (low.c - OPEN) / (2 * low.c);
      face(0, edge, 1);
      face(1 - edge, 1, 1);
    } else face(0, 1, inward ? 4 : 2);
  }
}

/** A level octagon, cut into rings so its centre can be lit differently from its edge. */
function level(
  f: Forge,
  { y, a, c }: Ring,
  tints: readonly number[],
  up: boolean,
  inner = 0,
): void {
  const steps = tints.length;
  for (const [n, tint] of tints.entries()) {
    const t0 = inner + ((1 - inner) * n) / steps;
    const t1 = inner + ((1 - inner) * (n + 1)) / steps;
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

/** The lining and the frame of every doorway in a room, one for each side. */
function doorways(hull: Forge, cabin: Forge, from: number, to: number): void {
  for (let side = 0; side < 4; side++) {
    const turn = (side * Math.PI) / 2;
    const place = (x: number, y: number, z: number): Triple => {
      const c = Math.round(Math.cos(turn));
      const s = Math.round(Math.sin(turn));
      return [x * c + z * s, y, z * c - x * s];
    };
    const line = (p: Triple, q: Triple, r: Triple, s: Triple, tint: number) => {
      sheet(cabin, [place(...p), place(...q), place(...r), place(...s)], tint);
    };
    line([from, 0, OPEN], [to, 0, OPEN], [to, 0, -OPEN], [from, 0, -OPEN], 0x6d787d);
    line([from, HEAD, -OPEN], [to, HEAD, -OPEN], [to, HEAD, OPEN], [from, HEAD, OPEN], cove);
    line([from, 0, -OPEN], [to, 0, -OPEN], [to, HEAD, -OPEN], [from, HEAD, -OPEN], orange);
    line([to, 0, OPEN], [from, 0, OPEN], [from, HEAD, OPEN], [to, HEAD, OPEN], orange);
    // The plate of a switch beside every opening. What is pressed on it is drawn by itself.
    cabin.box(dark, [0.02, 0.24, 0.13], {
      at: place(from - 0.012, 1.32, OPEN + 0.21),
      turn: [0, turn, 0],
      grain: 0,
    });
    for (const z of [-1, 1])
      cabin.box(0x8b938f, [0.05, HEAD + 0.1, 0.1], {
        at: place(from - 0.02, HEAD / 2 + 0.05, z * (OPEN + 0.05)),
        turn: [0, turn, 0],
        grain: 0,
      });
    cabin.box(0x8b938f, [0.05, 0.1, OPEN * 2 + 0.2], {
      at: place(from - 0.02, HEAD + 0.05, 0),
      turn: [0, turn, 0],
      grain: 0,
    });
    // The flange that the next module bolts to.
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

/** The bands of colour round a room up to the lintel, inside and out, and its dark undercut. */
function cladding(
  hull: Forge,
  cabin: Forge,
  inside: (y: number) => Ring,
  outside: (y: number, back?: number) => Ring,
  glazed = false,
): void {
  // Inside: skirting, a dark dado, one orange line, then pale panels.
  for (const [low, high, tint] of [
    [0, 0.1, dark],
    [0.1, 0.72, dado],
    [0.72, 1.02, liner],
    [1.02, 1.09, orange],
    [1.09, HEAD, liner],
  ] as const)
    walls(cabin, inside(low), inside(high), tint, true, glazed && low >= 0.72 ? 'corners' : 'none');
  walls(hull, outside(-0.06), outside(0), seam, false);
  for (const [low, high, tint] of [
    [0, 0.42, belly],
    [0.42, 0.5, seam],
    [0.5, 1.5, cream],
    [1.5, 1.86, orange],
    [1.86, HEAD, cream],
  ] as const)
    walls(
      hull,
      outside(low),
      outside(high),
      tint,
      false,
      glazed && low >= 0.5 ? 'corners' : 'none',
    );
}

function drum(half: number, glazed: boolean): Parts {
  const small = half < 2;
  const inset = small ? 0.2 : 0.28;
  const a = half - inset;
  const c = small ? 0.95 : 1.55;
  const hull = new Forge();
  const cabin = new Forge();
  const glow = new Forge(0);
  const glass = new Pane();
  const inside = (y: number, back = 0): Ring => ({ y, a: a - back, c: c - back * 0.6 });
  const outer = half - 0.06;
  const outside = (y: number, back = 0): Ring => ({
    y,
    a: outer - back,
    c: c + 0.04 - back * 0.5,
  });

  const roof = glazed ? 0 : small ? 0.24 : 0.34;
  cladding(hull, cabin, inside, outside, glazed);
  level(
    cabin,
    inside(0),
    // A woven mat in the middle of the big room, then plates to the walls.
    small ? [0x6d787d, 0x59666d] : [0xb0603e, 0xc98f5c, 0x8f4a35, 0x67747b, 0x5b686f, dado],
    true,
  );
  if (!small)
    for (let i = 0; i < 16; i++) {
      const turn = (i * Math.PI) / 8;
      cabin.box(0x4d5a62, [0.72, 0.012, 0.03], {
        at: [Math.cos(turn) * 2.02, 0.006, -Math.sin(turn) * 2.02],
        turn: [0, turn, 0],
        grain: 0,
      });
    }

  // A dark undercut. Above the lintel come a cove inside, and a shoulder and a low cap outside.
  walls(hull, outside(-0.28, 0.24), outside(-0.06), belly, false);
  level(hull, outside(-0.28, 0.24), [belly], false);

  if (glazed) {
    // Panes from the dado to the crown, held by eight bent ribs.
    const rings: Ring[] = [
      inside(0.72, -0.06),
      inside(HEAD, -0.06),
      { y: 2.86, a: a - 0.36, c: c - 0.2 },
      { y: 3.26, a: a - 1.12, c: c - 0.62 },
      { y: 3.44, a: 0.42, c: 0.18 },
    ];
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
        strut(cabin, cove, lift(p, 0.982), lift(s, 0.982), 0.07);
        if (row > 0) {
          strut(hull, steel, lift(p, 1.012), lift(q, 1.012), 0.06);
          strut(cabin, 0x7a868c, lift(p, 0.984), lift(q, 0.984), 0.045);
        }
      }
    }
    walls(cabin, inside(HEAD), inside(HEAD + 0.08, -0.04), cove, true, 'corners');
    hull.tube(orange, 0.36, 0.48, 0.14, 8, { at: [0, 3.5, 0], turn: [0, Math.PI / 8, 0] });
    cabin.tube(cove, 0.42, 0.42, 0.06, 12, { at: [0, 3.4, 0] });
    glow.tube(0xffe2b4, 0.26, 0.26, 0.03, 16, { at: [0, 3.36, 0], grain: 0 });
    for (let i = 1; i < 8; i += 2) {
      const [p, q] = [cornerAt(corners(inside(0.74)), i), cornerAt(corners(inside(0.74)), i + 1)];
      strut(cabin, 0x8b938f, p, q, 0.07);
      strut(hull, steel, lerp(p, [0, 0.74, 0], -0.03), lerp(q, [0, 0.74, 0], -0.03), 0.09);
    }
  } else {
    walls(cabin, inside(HEAD), inside(2.3), cove, true);
    walls(cabin, inside(2.3), inside(2.64, roof), 0xa9ada6, true);
    level(cabin, inside(2.64, roof), small ? [cove] : [cove, 0xa9ada6, cove], false);
    walls(hull, outside(HEAD), outside(2.5), cream, false);
    walls(hull, outside(2.5), outside(2.98, 0.42), pale, false);
    level(hull, outside(2.98, 0.42), [seam, pale, cream], true);
    if (small) {
      hull.tube(dark, 0.3, 0.36, 0.1, 10, { at: [0, 3.0, 0] });
      glow.tube(0xffe2b4, 0.34, 0.34, 0.03, 16, { at: [0, 2.62, 0], grain: 0 });
    } else {
      // Air handling on the roof, and a ladder of grab rails up one corner.
      hull.tube(belly, 0.86, 0.98, 0.16, 16, { at: [0, 3.04, 0], grain: 0.02 });
      hull.tube(steel, 0.34, 0.4, 0.2, 12, { at: [0.3, 3.2, 0.2] });
      hull.box(orange, [0.5, 0.12, 0.34], { at: [-0.4, 3.16, -0.2] });
      for (let i = 0; i < 6; i++)
        hull.box(steel, [0.03, 0.03, 0.42], {
          at: [2.29, 0.5 + i * 0.36, -2.29],
          turn: [0, Math.PI / 4, 0],
        });
      cabin.hoop(0x7a868c, 1.2, 0.07, 24, { at: [0, 2.6, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
      glow.hoop(0xffe2b4, 1.2, 0.045, 32, {
        at: [0, 2.545, 0],
        turn: [Math.PI / 2, 0, 0],
        grain: 0,
      });
      glow.hoop(0xffcf90, 0.34, 0.03, 20, { at: [0, 2.6, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
      for (let i = 0; i < 4; i++) {
        const turn = Math.PI / 4 + (i * Math.PI) / 2;
        glow.box(0xffcf90, [0.02, 0.03, 1.4], {
          at: [Math.cos(turn) * 2.94, 2.2, -Math.sin(turn) * 2.94],
          turn: [0, turn, 0],
          grain: 0,
        });
      }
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
  doorways(hull, cabin, a, half);
  const reach = small ? 0.62 : 1;
  const lamps = warm.map((lamp) => ({
    ...lamp,
    at: [lamp.at[0] * reach, lamp.at[1], lamp.at[2] * reach] as Triple,
    reach: lamp.reach * (small ? 0.75 : 1),
  }));
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(lamps, fill, {
      min: [-9, 0, -9],
      max: [9, glazed ? 6 : 2.64, 9],
    }),
    glow: glow.build(0.001),
    ...(glazed && { glass: glass.build() }),
  };
}

/** The upper floor of a shaft at one height, less its hatch, cut to the walls of the drum. */
function deck(f: Forge, { y, a, c }: Ring, tint: number, up: boolean): void {
  const { x0, x1, half } = HATCH;
  const face = (ax: number, bx: number, az: number, bz: number) => {
    const quad: readonly [Triple, Triple, Triple, Triple] = [
      [ax, y, bz],
      [bx, y, bz],
      [bx, y, az],
      [ax, y, az],
    ];
    const [p, q, r, s] = quad;
    sheet(f, up ? quad : [s, r, q, p], tint, 3, 3);
  };
  face(-a, x0, -c, c);
  face(x1, a, -c, c);
  face(x0, x1, -c, -half);
  face(x0, x1, half, c);
  face(-c, c, -a, -c);
  face(-c, c, c, a);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [p, q, r]: Triple[] = [
        [sx * c, y, sz * c],
        [sx * a, y, sz * c],
        [sx * c, y, sz * a],
      ];
      if (!p || !q || !r) continue;
      if (sx * sz > 0 !== up) f.quad(p, q, r, r, [tint]);
      else f.quad(p, r, q, q, [tint]);
    }
}

/** Two small rooms, one over the other, in a single tall drum. A ladder joins them. */
function shaft(): Parts {
  const [half, inset, c] = [1.75, 0.2, 1.12];
  const a = half - inset;
  const inside = (y: number, back = 0): Ring => ({ y, a: a - back, c: c - back * 0.6 });
  const outside = (y: number, back = 0): Ring => ({
    y,
    a: half - 0.06 - back,
    c: c + 0.04 - back * 0.5,
  });
  const under = STOREY - 0.24;
  const storey = () => {
    const parts = { hull: new Forge(), cabin: new Forge(), glow: new Forge(0) };
    cladding(parts.hull, parts.cabin, inside, outside);
    doorways(parts.hull, parts.cabin, a, half);
    return parts;
  };
  const [low, high] = [storey(), storey()];
  const { x0, x1, half: open } = HATCH;

  level(low.cabin, inside(0), [0x6d787d, 0x5b686f, dado], true);
  walls(low.cabin, inside(HEAD), inside(2.3), cove, true);
  walls(low.cabin, inside(2.3), inside(under), 0xa9ada6, true);
  deck(low.cabin, inside(under), cove, false);
  walls(low.hull, outside(-0.28, 0.24), outside(-0.06), belly, false);
  level(low.hull, outside(-0.28, 0.24), [belly], false);
  walls(low.hull, outside(HEAD), outside(STOREY - 0.06), cream, false);

  deck(high.cabin, inside(0), 0x93a0a2, true);
  walls(high.cabin, inside(HEAD), inside(2.3), cove, true);
  walls(high.cabin, inside(2.3), inside(2.64, 0.24), 0xa9ada6, true);
  level(high.cabin, inside(2.64, 0.24), [cove, 0xa9ada6], false);
  walls(high.hull, outside(HEAD), outside(2.5), cream, false);
  walls(high.hull, outside(2.5), outside(2.98, 0.42), pale, false);
  level(high.hull, outside(2.98, 0.42), [seam, pale, cream], true);
  high.hull.tube(dark, 0.3, 0.36, 0.1, 10, { at: [0, 3.0, 0] });

  // The lip of the hatch, seen from both floors.
  const middle = (x0 + x1) / 2;
  for (const side of [-1, 1])
    low.cabin.box(orange, [x1 - x0, 0.26, 0.03], {
      at: [middle, STOREY - 0.12, side * open],
      grain: 0,
    });
  low.cabin.box(orange, [0.03, 0.26, open * 2], { at: [x0, STOREY - 0.12, 0], grain: 0 });
  low.cabin.box(orange, [0.03, 0.26, open * 2], { at: [x1, STOREY - 0.12, 0], grain: 0 });
  // The ladder, and the spine it is fixed to. Its stiles run on up as something to hold.
  low.cabin.panel(0x8a968f, [0.12, under, 0.78], { at: [x1 + 0.12, under / 2, 0], grain: 0 });
  for (const z of [-0.22, 0, 0.22])
    low.cabin.tube(0x4d5a62, 0.03, 0.03, under - 0.1, 6, {
      at: [x1 + 0.19, under / 2, z],
      grain: 0,
    });
  for (const side of [-1, 1])
    low.cabin.tube(orange, 0.026, 0.026, STOREY, 8, {
      at: [x1 - 0.02, STOREY / 2, side * 0.3],
      grain: 0,
    });
  for (let y = 0.3; y < STOREY; y += 0.3)
    low.cabin.tube(pale, 0.02, 0.02, 0.6, 6, {
      at: [x1 - 0.02, y, 0],
      turn: [Math.PI / 2, 0, 0],
      grain: 0,
    });
  // Rails round the hatch, open where the ladder comes up.
  const rail = (p: Triple, q: Triple, tint: number, width: number) => {
    strut(high.cabin, tint, p, q, width);
  };
  const edge = open + 0.04;
  for (const side of [-1, 1]) {
    for (const x of [x0 - 0.04, x1 - 0.03])
      rail([x, 0, side * edge], [x, 1, side * edge], steel, 0.05);
    rail([x0 - 0.04, 1.02, side * edge], [x1, 1.02, side * edge], orange, 0.055);
    rail([x0 - 0.04, 0.52, side * edge], [x1, 0.52, side * edge], steel, 0.035);
  }
  rail([x0 - 0.04, 1.02, -edge], [x0 - 0.04, 1.02, edge], orange, 0.055);
  rail([x0 - 0.04, 0.52, -edge], [x0 - 0.04, 0.52, edge], steel, 0.035);

  // One bar beside the door on the lower floor and two on the upper, inside and out.
  for (const [n, { hull, cabin, glow }] of [low, high].entries()) {
    for (let i = 0; i <= n; i++) {
      hull.box(dark, [0.02, 0.34, 0.08], { at: [half - 0.05, 1.2, 0.99 + i * 0.12], grain: 0 });
      cabin.box(orange, [0.02, 0.26, 0.05], { at: [a - 0.012, 1.72, -0.98 - i * 0.09], grain: 0 });
    }
    // Strips up the four corners, and a lamp overhead.
    const tall = n ? 1.5 : 2.9;
    for (let i = 0; i < 4; i++) {
      const turn = Math.PI / 4 + (i * Math.PI) / 2;
      const out = (a + c) / Math.SQRT2 - 0.02;
      glow.box(0xffcf90, [0.025, tall, 0.045], {
        at: [Math.cos(turn) * out, 0.75 + tall / 2, -Math.sin(turn) * out],
        turn: [0, turn, 0],
        grain: 0,
      });
    }
  }
  high.glow.tube(0xffe2b4, 0.34, 0.34, 0.03, 16, { at: [0, 2.62, 0], grain: 0 });
  low.glow.box(0xffe2b4, [0.12, 0.03, 1.5], { at: [-1.12, under - 0.02, 0], grain: 0 });
  low.glow.box(0xffe2b4, [0.12, 0.03, 1.5], { at: [1.12, under - 0.02, 0], grain: 0 });
  const foot = corners(outside(0));
  const brow = corners(outside(STOREY + 2.5));
  for (let i = 0; i < 8; i++) strut(low.hull, seam, cornerAt(foot, i), cornerAt(brow, i), 0.06);

  const strips = [0, 1, 2, 3].flatMap((i) => {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    return [0, 1].map((n) => ({
      at: [Math.cos(turn) * 1.7, 1.5 + n * 1.3, -Math.sin(turn) * 1.7] as Triple,
      colour: 0xffc27a,
      power: 0.72,
      reach: 0.5,
    }));
  });
  const lamps = (y: number, power: number): Lamp[] => [
    { at: [-0.95, y, 0], colour: 0xffdcb2, power, reach: 1.25 },
    { at: [0.95, y, 0], colour: 0xffdcb2, power, reach: 1.25 },
    ...strips,
  ];
  const bake = ({ cabin }: typeof low, y: number, power: number, top: number) =>
    cabin.bakeRoom(lamps(y, power), fill, { min: [-9, 0, -9], max: [9, top, 9] });
  const lift = ([x, y, z]: Triple): Triple => [x, y + STOREY, z];
  const [ground, upper] = [bake(low, 3.2, 1.15, under), bake(high, 2.3, 0.9, 2.64)];
  const cabin = new Batch()
    .add(ground, new Matrix4(), new Matrix3())
    .add(upper, new Matrix4().makeTranslation(0, STOREY, 0), new Matrix3())
    .build();
  ground.dispose();
  upper.dispose();
  return {
    hull: low.hull.graft(high.hull, lift).buildSmooth(0),
    cabin,
    glow: low.glow.graft(high.glow, lift).build(0.001),
  };
}

// ------------------------------------------------------------------------------ Passages

export const around = Array.from({ length: 33 }, (_, i) => (i / 32) * Math.PI * 2);
const tube = (x: number, grow = 0): Station => ({
  x,
  half: 1 + grow,
  low: -grow,
  high: 2.38 + grow,
  square: 7,
});
const opening = (x: number): Station => ({ x, half: OPEN, low: 0, high: HEAD, square: 14 });
export const casing = (x: number, grow = 0): Station => ({
  x,
  half: 1.18 + grow,
  low: -0.22 - grow,
  high: 2.58 + grow,
  square: 5,
});

/** One skin of a passage, less the cells under its glass. */
function skin(
  f: Forge,
  stations: readonly Station[],
  paint: Paint,
  inward: boolean,
  light: number,
): void {
  for (let i = 0; i + 1 < stations.length; i++) {
    const pair = stations.slice(i, i + 2);
    const [a, b] = pair;
    if (!a || !b) continue;
    const clear = light > 0 && Math.max(Math.abs(a.x), Math.abs(b.x)) <= light + 0.01;
    if (!clear) f.loft(pair, around, paint, inward);
    else {
      f.loft(pair, around.slice(0, 5), paint, inward);
      f.loft(pair, around.slice(12), paint, inward);
    }
  }
}

interface Tube {
  readonly hull: Forge;
  readonly cabin: Forge;
  readonly glass: Pane;
}
/** `bends` are extra sections, for a passage that is raised out of the level afterwards. */
export function passage(reach: number, light: number, bends: readonly number[] = []): Tube {
  const hull = new Forge();
  const cabin = new Forge();
  const glass = new Pane();
  const inner = reach - 0.12;
  const cuts = [-inner, -1.2, -0.6, 0, 0.6, 1.2, inner, ...bends]
    .filter((x) => Math.abs(x) <= inner)
    .sort((a, b) => a - b);
  const lining: Paint = (x, y, z) => {
    if (y < 0.02) return Math.abs(z) > 0.85 ? dark : 0x6d787d;
    if (y < 0.72) return dado;
    if (y > 1.3 && y < 1.42) return orange;
    return y > 2.3 ? cove : Math.round(x / 0.6) % 2 ? 0xb7b19e : liner;
  };
  skin(
    cabin,
    cuts.map((x) => tube(x)),
    lining,
    true,
    light,
  );
  const plate: Paint = (_x, y, z) =>
    y < 0.35 ? belly : y < 0.5 ? seam : y > 2.4 && Math.abs(z) < 0.8 ? pale : cream;
  skin(
    hull,
    cuts.map((x) => casing(x)),
    plate,
    false,
    light,
  );
  for (const side of [-1, 1] as const) {
    const inward = side > 0 ? -1 : 1;
    cabin.collar(tube(side * inner), opening(side * inner), around, () => 0x8b9896, inward);
    // Closes the corners between this rounded opening and the square one it joins.
    cabin.collar(
      { x: side * reach, half: OPEN + 0.07, low: -0.07, high: HEAD + 0.07, square: 40 },
      opening(side * reach),
      around,
      () => 0x8b938f,
      side,
    );
    hull.collar(casing(side * inner), opening(side * inner), around, () => seam, side > 0 ? 1 : -1);
    const lip = [opening(side * inner), opening(side * reach)];
    cabin.loft(side > 0 ? lip : lip.reverse(), around, () => orange, true);
    // A bolted flange at each end.
    for (const z of [-1, 1])
      hull.box(steel, [0.1, HEAD + 0.36, 0.16], {
        at: [side * (reach - 0.055), HEAD / 2, z * (OPEN + 0.092)],
        grain: 0,
      });
    for (const y of [HEAD + 0.102, -0.102])
      hull.box(steel, [0.1, 0.18, OPEN * 2], { at: [side * (reach - 0.055), y, 0], grain: 0 });
  }
  for (let i = 0; !bends.length && i < Math.floor(inner / 0.3) * 2; i++)
    cabin.box(i % 4 ? 0x4d5a62 : 0x8d979b, [0.05, 0.02, 1.3], {
      at: [-inner + 0.2 + i * 0.3, 0.008, 0],
      grain: 0,
    });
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
        strut(cabin, cove, at(from, -0.03), at(to, -0.03), 0.06);
      }
  }
  return { hull, cabin, glass };
}

export const passageLamps = (reach: number): Lamp[] => [
  { at: [-reach * 0.55, 2.1, 0], colour: 0xffc98a, power: 1.05, reach: 1.1 },
  { at: [reach * 0.55, 2.1, 0], colour: 0xffc98a, power: 1.05, reach: 1.1 },
  { at: [0, 1.9, 0], colour: 0xa8dfe9, power: 0.5, reach: 1 },
];
export const passageRoom = { min: [-9, 0, -1], max: [9, 2.38, 1] } as const;

function corridor(): Parts {
  const { hull, cabin, glass } = passage(2, 1.2);
  const glow = new Forge(0);
  handrails(cabin, hull, glow, 3.4);
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(passageLamps(2), fill, passageRoom),
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

/** Rails, light strips and pipes along both sides of a passage. */
function handrails(cabin: Forge, hull: Forge, glow: Forge, length: number): void {
  for (const side of [-1, 1]) {
    glow.box(0xffe2b4, [length - 0.2, 0.03, 0.05], { at: [0, 1.36, side * 0.985], grain: 0 });
    cabin.tube(steel, 0.024, 0.024, length, 6, {
      at: [0, 1.02, side * 0.94],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    hull.tube(steel, 0.05, 0.05, length + 0.2, 6, {
      at: [0, 0.5, side * 1.2],
      turn: [0, 0, Math.PI / 2],
    });
  }
}

/** Height of a step. */
const RISER = 0.2;

/**
 * A passage between two levels. It is made and lit lying flat, then every point is raised by the
 * height of the floor there. Steps are the exception: they are laid level where they will end up.
 */
function climbing(name: 'slope' | 'stairs'): Parts {
  const { foot, climb } = shapeOf(name);
  if (!climb) throw new Error('A level passage');
  const { from, to, rise } = climb;
  const up = (x: number) => floorAt({ climb }, x);
  const steps = name === 'stairs' ? Math.round(rise / RISER) : 0;
  const flat = passage(foot.x1, 1.2, [from, to]);
  const hull = new Forge();
  const cabin = new Forge();
  const glow = new Forge(0);
  // A stairway has no lining underfoot. It would show through the back of every step.
  cabin.graft(flat.cabin, (point) => {
    const [x, y, z] = point;
    const bare = steps && y < 0.2 && Math.abs(z) < 0.96 && x > from - 0.01 && x < to + 0.01;
    return bare ? null : point;
  });
  handrails(cabin, flat.hull, glow, to - from - 0.1);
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
  const run = (to - from) / Math.max(1, steps);
  const laid = new Forge();
  for (let i = 0; i < steps; i++) {
    const x = from + run * (i + 0.5);
    const top = rise * ((i + 0.5) / steps);
    laid.box(0xa2aaa4, [run + 0.03, 0.05, 1.9], { at: [x - 0.015, top - 0.025, 0], grain: 0.02 });
    laid.box(orange, [0.05, 0.012, 1.5], { at: [x - run / 2 + 0.02, top + 0.004, 0], grain: 0 });
    laid.box(0x75828a, [0.03, RISER, 1.9], { at: [x - run / 2 + 0.03, top - 0.12, 0], grain: 0 });
  }
  laid.box(0x75828a, [0.03, 0.14, 1.9], { at: [to, rise - 0.075, 0], grain: 0 });
  cabin.graft(laid, ([x, y, z]) => [x, y - up(x), z]);
  if (steps) {
    for (const side of [-1, 1])
      cabin.box(dark, [to - from, 0.42, 0.05], { at: [(from + to) / 2, 0.06, side * 0.94] });
    // Where the lining starts again its corners are round, and the steps under them are square.
    const low = around.filter((angle) => Math.sin(angle) < 0.01);
    for (const x of [from, to])
      cabin.collar({ ...tube(x), square: 40 }, tube(x), low, () => 0x75828a, x === to ? -1 : 1);
  }
  // Bars across a slope, close enough together to hold a boot.
  else
    for (let x = from + 0.12; x < to; x += 0.24)
      cabin.box(0x8d979b, [0.05, 0.02, 1.3], { at: [x, 0.008, 0], grain: 0 });
  const raise = ([x, y, z]: Triple): Triple => [x, y + up(x), z];
  const baked = cabin.bakeRoom(passageLamps(foot.x1), fill, passageRoom);
  const position = baked.getAttribute('position');
  for (let i = 0; i < position.count; i++)
    position.setY(i, position.getY(i) + up(position.getX(i)));
  baked.computeBoundingSphere();
  return {
    hull: hull.graft(flat.hull, raise).buildSmooth(0),
    cabin: baked,
    glow: new Forge(0).graft(glow, raise).build(0.001),
    glass: flat.glass.lift(up).build(),
  };
}

function airlock(): Parts {
  const { hull, cabin } = passage(1.5, 0);
  const glow = new Forge(0);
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
    // Rails, a drain and pipework inside.
    cabin.tube(steel, 0.026, 0.026, 1.7, 6, {
      at: [0, 1.06, side * 0.93],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    cabin.tube(0x7a868c, 0.05, 0.05, 2.3, 8, {
      at: [0, 2.16, side * 0.8],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    glow.box(0xffe2b4, [1.7, 0.03, 0.05], { at: [0, 1.36, side * 0.985], grain: 0 });
  }
  hull.box(orange, [0.1, 0.1, 2.26], { at: [1.46, HEAD + 0.28, 0], grain: 0 });
  hull.box(dark, [0.5, 0.08, 1.7], { at: [1.36, -0.12, 0], grain: 0 });
  cabin.box(dark, [0.9, 0.01, 0.9], { at: [0, 0.006, 0], grain: 0 });
  for (let i = 0; i < 6; i++)
    cabin.box(steel, [0.05, 0.02, 0.86], { at: [-0.36 + i * 0.145, 0.014, 0], grain: 0 });
  glow.box(0xffe2b4, [1.4, 0.03, 0.3], { at: [0, 2.36, 0], grain: 0 });
  showerFitting(cabin, 'airlock');
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(passageLamps(1.4), fill, passageRoom),
    glow: glow.build(0.001),
  };
}

/** A short passage that ends in a hatch. Outside it, a lit cradle holds one small vehicle. */
function dock(): Parts {
  const { hull, cabin } = passage(1.5, 0);
  const glow = new Forge(0);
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
  // The hatch: a solid lower half and a wide pane above it, in both skins.
  for (const [part, x] of [
    [cabin, 1.4],
    [hull, 1.47],
  ] as const) {
    part.box(part === hull ? steel : 0x9aa49f, [0.05, 0.92, 1.6], { at: [x, 0.46, 0], grain: 0 });
    part.box(orange, [0.06, 0.07, 1.6], { at: [x, 0.95, 0], grain: 0 });
    part.box(part === hull ? steel : 0x9aa49f, [0.05, 0.28, 1.6], { at: [x, 2.06, 0], grain: 0 });
    for (const side of [-1, 1])
      part.box(part === hull ? steel : 0x9aa49f, [0.05, 1, 0.14], {
        at: [x, 1.45, side * 0.73],
        grain: 0,
      });
  }
  glass.add([1.44, 0.98, -0.66], [1.44, 0.98, 0.66], [1.44, 1.92, 0.66], [1.44, 1.92, -0.66]);
  cabin.hoop(steel, 0.13, 0.022, 16, { at: [1.35, 0.62, 0], turn: [0, Math.PI / 2, 0], grain: 0 });
  cabin.box(dark, [0.03, 0.05, 0.24], { at: [1.36, 0.62, 0], grain: 0 });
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
    glow.box(0xffe2b4, [1.7, 0.03, 0.05], { at: [-0.2, 1.36, side * 0.985], grain: 0 });
    cabin.tube(0x7a868c, 0.05, 0.05, 2.3, 8, {
      at: [0, 2.16, side * 0.8],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
    // A charging lead on its hook.
    if (side > 0)
      cabin.hoop(orange, 0.15, 0.028, 18, {
        at: [0.6, 1.62, 0.9],
        turn: [0, 0, 0],
        grain: 0,
      });
  }
  dockSwitch(cabin);
  cabin.box(dark, [0.9, 0.01, 1.3], { at: [0.7, 0.006, 0], grain: 0 });
  glow.box(0xffe2b4, [1.4, 0.03, 0.3], { at: [-0.1, 2.36, 0], grain: 0 });
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(passageLamps(1.4), fill, passageRoom),
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

/** A bay of curved glass, with a seat running along it. */
function windowSeat(): Parts {
  const hull = new Forge();
  const cabin = new Forge();
  const glow = new Forge(0);
  const glass = new Pane();
  const back = -0.8;
  // Floor, ceiling, the wall round the doorway and two short side walls.
  sheet(
    cabin,
    [
      [back, 0, 1.45],
      [0.5, 0, 1.45],
      [0.5, 0, -1.45],
      [back, 0, -1.45],
    ],
    0x6d787d,
    3,
    6,
  );
  sheet(
    cabin,
    [
      [back, 2.4, -1.45],
      [0.2, 2.4, -1.45],
      [0.2, 2.4, 1.45],
      [back, 2.4, 1.45],
    ],
    cove,
    2,
    5,
  );
  for (const side of [-1, 1] as const) {
    const wall = (y0: number, y1: number, tint: number) => {
      const quad: [Triple, Triple, Triple, Triple] =
        side < 0
          ? [
              [back, y0, -OPEN],
              [back, y0, -1.45],
              [back, y1, -1.45],
              [back, y1, -OPEN],
            ]
          : [
              [back, y0, 1.45],
              [back, y0, OPEN],
              [back, y1, OPEN],
              [back, y1, 1.45],
            ];
      // Facing into the bay, towards +X.
      sheet(cabin, [quad[1], quad[0], quad[3], quad[2]].reverse() as typeof quad, tint);
      const cheek: [Triple, Triple, Triple, Triple] = [
        [back, y0, side * 1.45],
        [0.3, y0, side * 1.45],
        [0.3, y1, side * 1.45],
        [back, y1, side * 1.45],
      ];
      const face: [Triple, Triple, Triple, Triple] =
        side < 0 ? cheek : [cheek[1], cheek[0], cheek[3], cheek[2]];
      sheet(cabin, face, tint, 3, 1);
      const skinned = cheek.map(([x, y, z]) => [x, y, z * 1.11] as Triple) as typeof cheek;
      sheet(
        hull,
        side < 0 ? [skinned[1], skinned[0], skinned[3], skinned[2]] : skinned,
        y1 < 0.75 ? belly : cream,
      );
    };
    wall(0, 0.72, dado);
    wall(0.72, 1.02, liner);
    wall(1.02, 1.09, orange);
    wall(1.09, 2.2, liner);
    wall(2.2, 2.4, cove);
  }
  cabin.quad([back, 2.2, OPEN], [back, 2.2, -OPEN], [back, 2.4, -OPEN], [back, 2.4, OPEN], [cove]);
  // The hull behind, above and below.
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
  // The glass leans out and round in seven panes.
  const steps = 7;
  const line = (i: number, y: number): Triple => {
    const angle = -Math.PI / 2 + (i / steps) * Math.PI;
    const bow = y < 0.5 ? 0.82 : y < 1.8 ? 0.94 : y < 2.3 ? 0.8 : 0.2;
    return [0.24 + bow * Math.cos(angle), y, 1.5 * Math.sin(angle)];
  };
  const rows = [0.42, 1.7, 2.24, 2.5];
  for (let i = 0; i < steps; i++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const [y0 = 0, y1 = 0] = [rows[r], rows[r + 1]];
      glass.add(line(i, y0), line(i + 1, y0), line(i + 1, y1), line(i, y1));
      if (i > 0) {
        strut(hull, cream, line(i, y0), line(i, y1), 0.055);
      }
      strut(hull, r ? steel : cream, line(i, y0), line(i + 1, y0), r ? 0.045 : 0.09);
    }
    const [p, q] = [line(i, 0.42), line(i + 1, 0.42)];
    hull.quad([q[0], -0.2, q[2]], [p[0], -0.2, p[2]], p, q, [belly]);
    // The seat: a plinth, a long cushion and a rug's worth of warmth.
    const tuck = ([x, y, z]: Triple, by: number, up: number): Triple => [
      0.24 + (x - 0.24) * by,
      y + up,
      z * by,
    ];
    const [a, b] = [tuck(p, 0.97, 0), tuck(q, 0.97, 0)];
    const [c, d] = [tuck(q, 0.3, 0), tuck(p, 0.3, 0)];
    cabin.quad(c, b, a, d, [i % 2 ? 0x4d7890 : 0x45708a]);
    cabin.quad([d[0], 0, d[2]], [c[0], 0, c[2]], c, d, [0x8d8468]);
  }
  // Its two ends face the room.
  for (const [z0, z1] of [
    [-1.455, -0.45],
    [0.45, 1.455],
  ] as const)
    sheet(
      cabin,
      [
        [0.24, 0, z0],
        [0.24, 0, z1],
        [0.24, 0.42, z1],
        [0.24, 0.42, z0],
      ],
      0x8d8468,
      2,
    );
  for (const [z, turn, tint] of [
    [-0.86, 0.5, orange],
    [0.92, -0.6, 0xe6dcc0],
  ] as const)
    cabin.panel(
      tint,
      [0.12, 0.36, 0.4],
      { at: [0.62, 0.64, z], turn: [0, turn, 0.25], grain: 0 },
      0.05,
    );
  strut(hull, orange, [0.24, 2.56, -1.55], [0.24, 2.56, 1.55], 0.12);
  glow.box(0xffcf90, [0.04, 0.03, 2.5], { at: [0.1, 2.37, 0], grain: 0 });
  const lamps: Lamp[] = [
    { at: [-0.3, 2.2, 0], colour: 0xffc98a, power: 1.1, reach: 1.2 },
    { at: [0.9, 1.4, 0], colour: 0x9fdcec, power: 0.7, reach: 1 },
  ];
  for (const z of [-1, 1])
    hull.box(steel, [0.14, HEAD + 0.36, 0.16], { at: [-0.925, HEAD / 2, z * 0.892], grain: 0 });
  for (const y of [HEAD + 0.102, -0.102])
    hull.box(steel, [0.14, 0.18, OPEN * 2], { at: [-0.925, y, 0], grain: 0 });
  const side = (p: Triple, q: Triple, r: Triple, s: Triple, tint: number) => {
    sheet(cabin, [p, q, r, s], tint);
  };
  side([-1, 0, OPEN], [back, 0, OPEN], [back, 0, -OPEN], [-1, 0, -OPEN], 0x6d787d);
  side([-1, HEAD, -OPEN], [back, HEAD, -OPEN], [back, HEAD, OPEN], [-1, HEAD, OPEN], cove);
  side([-1, 0, -OPEN], [back, 0, -OPEN], [back, HEAD, -OPEN], [-1, HEAD, -OPEN], orange);
  side([back, 0, OPEN], [-1, 0, OPEN], [-1, HEAD, OPEN], [back, HEAD, OPEN], orange);
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(lamps, fill, { min: [-9, 0, -1.45], max: [9, 2.4, 1.45] }),
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

// --------------------------------------------------------------------------- Port covers

/**
 * What closes an opening that leads nowhere yet: a panel with a big round window. Its origin is
 * on the floor in the port, with +X pointing out of the room.
 */
export function cover(): Parts {
  const hull = new Forge();
  const cabin = new Forge();
  const glow = new Forge(0);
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
    cabin.quad(hole(p, -0.16), rim(p, -0.16), rim(q, -0.16), hole(q, -0.16), [liner]);
    cabin.quad(hole(q, -0.08), hole(p, -0.08), hole(p, -0.16), hole(q, -0.16), [steel]);
    glass.slice([-0.12, middle, 0], hole(p, -0.12), hole(q, -0.12), 0.09);
  }
  // The bands of the wall carry on across the panel.
  for (const [low, high, tint, own] of [
    [0, 0.1, belly, dark],
    [0.1, sill, belly, dado],
  ] as const) {
    const edge = (x: number): [Triple, Triple, Triple, Triple] => [
      [x, low, OPEN],
      [x, low, -OPEN],
      [x, high, -OPEN],
      [x, high, OPEN],
    ];
    sheet(hull, edge(-0.08), tint, 2);
    const [a, b, c, d] = edge(-0.16);
    sheet(cabin, [b, a, d, c], own, 3, 2);
  }
  hull.hoop(orange, radius + 0.05, 0.05, 28, {
    at: [-0.07, middle, 0],
    turn: [0, Math.PI / 2, 0],
    grain: 0,
  });
  cabin.hoop(0x8b938f, radius + 0.04, 0.04, 28, {
    at: [-0.17, middle, 0],
    turn: [0, Math.PI / 2, 0],
    grain: 0,
  });
  for (let i = 0; i < 8; i++) {
    const [, y, z] = hole((i * Math.PI) / 4 + 0.39, 0, radius + 0.11);
    cabin.tube(steel, 0.022, 0.022, 0.03, 6, {
      at: [-0.175, y, z],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
  }
  glow.box(0xffcf90, [0.02, 0.025, 0.9], { at: [-0.18, 2.12, 0], grain: 0 });
  return {
    hull: hull.buildSmooth(0),
    cabin: cabin.bakeRoom(
      [
        { at: [-2.9, 2.45, 0], colour: 0xffc98a, power: 1.6, reach: 1.9 },
        { at: [-1.4, 1.2, 0], colour: 0xffd9a8, power: 0.5, reach: 1.6 },
      ],
      fill,
      { min: [-9, 0, -9], max: [9, 9, 9] },
    ),
    glow: glow.build(0.001),
    glass: glass.build(),
  };
}

/** One leaf of an airlock door. It hangs from its outer edge and slides towards it. */
export function doorLeaf(): BufferGeometry {
  const f = new Forge(0);
  f.box(cream, [0.07, HEAD - 0.02, OPEN], { at: [0, HEAD / 2, -OPEN / 2], grain: 0 });
  for (const x of [-1, 1]) {
    f.box(orange, [0.02, HEAD - 0.1, 0.07], { at: [x * 0.04, HEAD / 2, -OPEN + 0.05], grain: 0 });
    f.box(seam, [0.02, 0.08, OPEN - 0.1], { at: [x * 0.04, 0.55, -OPEN / 2], grain: 0 });
    f.box(0x2d5a6c, [0.02, 0.74, 0.3], {
      at: [x * 0.037, 1.45, -OPEN / 2],
      tip: 0x8fd8e8,
      grain: 0,
    });
    f.box(steel, [0.05, 0.3, 0.04], { at: [x * 0.055, 1.02, -OPEN + 0.18], grain: 0 });
  }
  return f.build(0.001);
}

// -------------------------------------------------------------------------------- Batches

const point = new Vector3();
const normal = new Vector3();

/** Gathers placed copies of shared shapes into one geometry, so a habitat costs a few draws. */
/** Triangles smaller than this, in square metres, are gone from 30 metres away. */
const SPECK = 4e-4;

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
  /** Triangle by triangle, those that can be made out from afar first. How many of those there are. */
  private sorted(): { order: number[]; large: number } {
    const { positions } = this;
    const [order, small]: [number[], number[]] = [[], []];
    for (let i = 0; i < positions.length; i += 9) {
      const at = (n: number) => positions[i + n] ?? 0;
      const [ax, ay, az] = [at(3) - at(0), at(4) - at(1), at(5) - at(2)];
      const [bx, by, bz] = [at(6) - at(0), at(7) - at(1), at(8) - at(2)];
      const twice = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      (twice > SPECK * 2 ? order : small).push(i / 9);
    }
    const large = order.length;
    for (const one of small) order.push(one);
    return { order, large };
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
    // Only rooms with a fine finish are made of enough parts for this to be worth it.
    const { order, large } = skins ? this.sorted() : { order: null, large: 0 };
    for (const [name, list, each] of lists) {
      let all: ArrayLike<number> = list;
      if (order) {
        const moved = new Float32Array(list.length);
        const wide = each * 3;
        for (const [to, from] of order.entries())
          for (let k = 0; k < wide; k++) moved[to * wide + k] = list[from * wide + k] ?? 0;
        all = moved;
      }
      geometry.setAttribute(name, new Float32BufferAttribute(all, each));
    }
    if (order) geometry.userData['large'] = large * 3;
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

/** The round room: the casing outside is as it was, and all that is seen from inside is its own. */
const roundRoom = (): Parts => {
  const { hull, cabin, glow } = drum(3, false);
  cabin?.dispose();
  glow?.dispose();
  return { ...(hull && { hull }), cabin: roomCabin(), glow: roomGlow() };
};
/** What closes an opening of it. */
const roundCover = (): Parts => {
  const { hull, glass, cabin, glow } = cover();
  cabin?.dispose();
  glow?.dispose();
  return { ...(hull && { hull }), ...(glass && { glass }), cabin: roomCover(), glow: coverGlow() };
};

const makers: Readonly<Record<string, () => Parts>> = {
  room: roundRoom,
  cover,
  'cover-room': roundCover,
  dome: () => drum(3, true),
  junction: () => drum(1.5, false),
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
  tape: tapePlayer,
  rug,
  ...fittings,
};

const ARMOURED = 'armoured-';
/** What the shop calls the model of a module. Those for the deep are cased versions of the rest. */
export const modelOf = ({ shape, armoured }: Pick<ModuleDefinition, 'shape' | 'armoured'>) =>
  armoured ? `${ARMOURED}${shape}` : shape;

/** What closes an opening of a module that leads nowhere. */
export const coverOf = ({ shape }: Pick<ModuleDefinition, 'shape'>) =>
  shape === 'room' ? 'cover-room' : 'cover';

/** Every shape is built once, the first time something needs it. */
export class ModelShop {
  private readonly made = new Map<string, Parts>();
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
    for (const parts of this.made.values()) for (const layer of layers) parts[layer]?.dispose();
    this.made.clear();
  }
}
