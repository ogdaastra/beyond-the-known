import { BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';
import type { Placing } from './forge';
import {
  NOSE,
  Rigging,
  Shade,
  Slipway,
  between,
  box,
  evenly,
  eyeAt,
  halfAt,
  outward,
  ports,
  repeats,
  rimOf,
  round,
  roundAt,
  roundTo,
  skin,
  tints,
  wheel,
  type Knot,
  type Port,
  type Triple,
} from './horizon-hull';
import { CEILING, FLOOR, built, doors, place, pool, rooms, sections } from './horizon-plan';

type Pair = readonly [number, number];
const { ivory, pale, accent, slate, deep, seal, steel, cloth, cream, brass } = tints;
/** Warm wood for a home, and the darker wood that edges it. */
const oak = 0xa8825a;
const walnut = 0x6b4a33;
const leather = 0x9a5233;
const felt = 0x2f4d5b;

const mixed = (a: number, b: number, t: number) => a + (b - a) * t;

// ------------------------------------------------------------------------------------- Light

/** What is painted with these shines by itself: with the lamps, with the backup lamps, or always. */
export const LAMP = 0xfff1d2;
export const BACKUP = 0xff4a30;
export const GLOW = 0x86f2e2;
const own = [
  [LAMP, -0.25],
  [BACKUP, -0.5],
  [GLOW, -0.75],
] as const;
/** What takes a polish, and how much of one. */
const polish = [
  [steel, 0.75],
  [brass, 1],
  [oak, 0.42],
  [walnut, 0.5],
  [leather, 0.4],
  [cloth, 0.04],
  [felt, 0.02],
] as const;
const linear = (hex: number): Triple => {
  const channel = (value: number) => {
    const c = value / 255;
    return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(hex >> 16), channel((hex >> 8) & 255), channel(hex & 255)];
};
const surfaces = [...own, ...polish].map(([hex, how]) => ({ tone: linear(hex), how }));

/** A lamp in a room, and how strong it is. */
export interface Lamp {
  readonly at: Triple;
  readonly power: number;
}
/** A piece of a window: the middle of it, which way it lets light in, and its square metres. */
export interface Pane {
  readonly at: Triple;
  readonly into: Triple;
  readonly size: number;
}
export interface Lighting {
  readonly lamps: readonly Lamp[];
  readonly backups: readonly Lamp[];
  readonly panes: readonly Pane[];
}

/**
 * Bakes the light of a room into whatever stands in it. Each corner is given how much reaches it
 * from the lamps, from the windows and from the red backup lamps, so that the view can turn any of
 * them up and down without baking again. The fourth number is its own light or its polish.
 */
export function lightRoom(
  geometry: BufferGeometry,
  shade: Shade,
  { lamps, backups, panes }: Lighting,
): BufferGeometry {
  const p = geometry.getAttribute('position').array;
  const n = geometry.getAttribute('normal').array;
  const c = geometry.getAttribute('color').array;
  const count = p.length / 3;
  const lit = new Float32Array(count * 4);
  const flat = (from: readonly Lamp[]) =>
    new Float64Array(from.flatMap(({ at, power }) => [...at, power]));
  const [bright, dim] = [flat(lamps), flat(backups)];
  const shining = (from: Float64Array, x: number, y: number, z: number, i: number) => {
    let sum = 0;
    const [nx = 0, ny = 0, nz = 0] = [n[i], n[i + 1], n[i + 2]];
    for (let one = 0; one < from.length; one += 4) {
      const dx = (from[one] ?? 0) - x;
      const dy = (from[one + 1] ?? 0) - y;
      const dz = (from[one + 2] ?? 0) - z;
      const power = from[one + 3] ?? 0;
      const square = dx * dx + dy * dy + dz * dz;
      if (square > 36) continue;
      const far = Math.sqrt(square) || 1e-6;
      const facing = (dx * nx + dy * ny + dz * nz) / far;
      if (facing < -0.25) continue;
      const strength = (power * (0.2 + 0.8 * facing)) / (0.75 + 0.42 * square);
      if (strength < 0.012) continue;
      sum += strength * shade.clear(x, y, z, dx / far, dy / far, dz / far, far - 0.24);
    }
    return sum;
  };
  const first = repeats(geometry);
  let how = 0;
  for (let v = 0; v < count; v++) {
    const i = v * 3;
    if (v % 3 === 0) {
      const [r = 0, g = 0, b = 0] = [c[i], c[i + 1], c[i + 2]];
      const surface = surfaces.find(
        ({ tone }) =>
          Math.abs(tone[0] - r) < 2e-3 &&
          Math.abs(tone[1] - g) < 2e-3 &&
          Math.abs(tone[2] - b) < 2e-3,
      );
      how = surface?.how ?? 0.12;
    }
    const same = first[v] ?? v;
    lit[v * 4 + 3] = how;
    if (same < v) {
      for (let k = 0; k < 3; k++) lit[v * 4 + k] = lit[same * 4 + k] ?? 0;
      continue;
    }
    const [x = 0, y = 0, z = 0] = [p[i], p[i + 1], p[i + 2]];
    const [nx = 0, ny = 0, nz = 0] = [n[i], n[i + 1], n[i + 2]];
    // Light that has been round the room already comes from everywhere, a little more from above.
    const open = 0.12 + 0.88 * shade.open(x, y, z, nx, ny, nz) ** 1.25;
    const around = open * (0.27 + 0.07 * ny);
    let day = 0;
    for (const { at, into, size } of panes) {
      const dx = at[0] - x;
      const dy = at[1] - y;
      const dz = at[2] - z;
      const square = dx * dx + dy * dy + dz * dz;
      const far = Math.sqrt(square) || 1e-6;
      const falls = -(dx * into[0] + dy * into[1] + dz * into[2]) / far;
      const facing = (dx * nx + dy * ny + dz * nz) / far;
      if (falls <= 0 || facing < -0.2) continue;
      const strength = (size * falls * (0.2 + 0.8 * facing)) / (0.35 + 0.8 * square);
      if (strength < 0.01) continue;
      day += strength * shade.clear(x, y, z, dx / far, dy / far, dz / far, far - 0.3);
    }
    lit[v * 4] = around + shining(bright, x, y, z, i) * (0.35 + 0.65 * open);
    lit[v * 4 + 1] = around * 0.62 + day * (0.4 + 0.6 * open);
    lit[v * 4 + 2] = around * 0.3 + shining(dim, x, y, z, i) * (0.35 + 0.65 * open);
  }
  geometry.setAttribute('lit', new Float32BufferAttribute(lit, 4));
  return geometry;
}

// ------------------------------------------------------------------------------------ Lining

/** Half the width of the room at `x`, at the height of somebody's shoulder. */
const wide = (x: number): number => {
  if (x < -14.75) return rooms.engines[5];
  if (x < 9.35) return rooms.saloon[5];
  const t = Math.max(0, Math.min(1, (x - 11.3) / 1.1));
  return mixed(rooms.bridge[5], 2.72, t * t * (3 - 2 * t));
};
/** The lining turns into the ceiling with a bend of this radius. */
const BEND = 0.3;
/** Half the width of the lining at a height. It follows her side wherever that comes in further. */
export function inner(x: number, y: number): number {
  const start = CEILING - BEND;
  const base = Math.min(wide(x), halfAt(x, Math.max(-0.6, Math.min(y, start))) - 0.2);
  const up = y - start;
  return up <= 0 ? base : base - BEND + Math.sqrt(Math.max(0, BEND * BEND - up * up));
}

/** The lining overhead comes down with her back towards the stern, a hand's width under it. */
const roofed = ([x, y, z]: Triple): Triple => [
  x,
  Math.min(y, skin(x, roundTo(x, Math.abs(z), 1))[1] - 0.12),
  z,
];

/** From wall to wall across the floor. */
const width = (x: number): Pair => [-inner(x, FLOOR), inner(x, FLOOR)];

/** What a room is lined with, from the floor up. */
interface Dress {
  readonly low: number;
  readonly rail: number;
  readonly high: number;
  readonly over: number;
  /** Boards that stand on end under the rail, a hand apart. */
  readonly boarded?: boolean;
}
/** Heights at which the lining changes from one of them to the next. */
const RAIL = -0.09;
const HIGH = -0.02;
const WALL = CEILING - BEND;
const skirting = FLOOR + 0.1;
const upright = [
  ...evenly(skirting, RAIL, 3),
  HIGH,
  ...evenly(HIGH, WALL, 5).slice(1),
] as readonly number[];
const toneAt = (dress: Dress, y: number) =>
  y < RAIL ? dress.low : y < HIGH ? dress.rail : y < WALL ? dress.high : dress.over;

/** Both sides and the ceiling between two places along her, with holes for the windows. */
function lining(
  f: Slipway,
  dress: Dress,
  aft: number,
  fore: number,
  { sides = [1, -1] as readonly (1 | -1)[], to = 0, roof = true } = {},
): void {
  const across = Math.max(1, Math.round((fore - aft) / 0.34));
  const along = (u: number) => mixed(fore, aft, u);
  for (const side of sides) {
    const hole = ports.find((one) => one.side === side && one.x > aft && one.x < fore);
    const wall = (from: number, till: number, x0: number, x1: number) => {
      const rows = [from, ...upright.filter((y) => y > from + 0.01 && y < till - 0.01), till];
      const n = Math.max(1, Math.round((x1 - x0) / 0.34));
      f.sheet(
        (_u, v) => {
          const i = Math.floor(v * (rows.length - 1));
          return toneAt(dress, ((rows[i] ?? 0) + (rows[i + 1] ?? 0)) / 2);
        },
        n,
        rows.length - 1,
        (u, v) => {
          const x = mixed(x1, x0, u);
          const y = rows[Math.round(v * (rows.length - 1))] ?? 0;
          return [x, y, inner(x, y)];
        },
      );
    };
    f.within({ scale: [1, 1, side] }, () => {
      if (hole) {
        const [x0, x1] = [
          Math.max(aft, hole.x - hole.wide - 0.26),
          Math.min(fore, hole.x + hole.wide + 0.26),
        ];
        const [low, high] = [
          Math.max(HIGH, hole.y - hole.tall - 0.26),
          Math.min(WALL, hole.y + hole.tall + 0.26),
        ];
        if (x0 > aft) wall(skirting, WALL, aft, x0);
        if (x1 < fore) wall(skirting, WALL, x1, fore);
        wall(skirting, low, x0, x1);
        if (high < WALL - 0.01) wall(high, WALL, x0, x1);
        opening(f, dress, { ...hole, plate: [x0, x1] }, low, high);
        // A strip behind each joint round it, so that no light finds its way between them.
        for (const x of [x0, x1])
          f.sheet(dress.high, 1, 8, (u, v) => {
            const y = mixed(low - 0.05, WALL + 0.05, v);
            const at = x + (0.5 - u) * 0.16;
            return [at, y, inner(at, Math.min(y, WALL)) + 0.024];
          });
        if (high < WALL - 0.01)
          f.sheet(dress.high, 8, 1, (u, v) => {
            const [x, y] = [mixed(x1, x0, u), mixed(high - 0.05, WALL + 0.02, v)];
            return [x, y, inner(x, Math.min(y, WALL)) + 0.024];
          });
      } else wall(skirting, WALL, aft, fore);
      // The bend, and half of the ceiling.
      f.sheet(dress.over, across, 6, (u, v) => {
        const x = along(u);
        const base = inner(x, WALL);
        // It starts a little way down behind the wall, so that no light gets in between them.
        if (v < 0.01) return [x, WALL - 0.05, base + 0.035];
        const a = ((v * 6 - 1) / 5) * (Math.PI / 2);
        return roofed([x, WALL + Math.sin(a) * BEND, base - BEND + Math.cos(a) * BEND]);
      });
      if (roof) {
        const steps = Math.max(1, Math.round((3 - to) / 0.4));
        f.sheet(dress.over, across, steps, (u, v) => {
          const x = along(u);
          return roofed([x, CEILING, mixed(inner(x, WALL) - BEND, to, v)]);
        });
      }
      // A skirting that keeps boots and water off the lining.
      const foot = evenly(fore, aft, across).map((x): Knot => ({
        at: [x, FLOOR + 0.05, inner(x, FLOOR) - 0.012],
        up: [0, 1, 0],
      }));
      f.sweep(seal, foot, box(0.045, 0.11, 0.014));
      if (dress.boarded)
        for (let x = fore - 0.12; x > aft; x -= 0.23) batten(f, [x, 0, inner(x, -0.4)], [0, 0, -1]);
    });
  }
}
/** The joint between two of those boards, and which way the wall looks there. */
function batten(f: Slipway, [x, , z]: Triple, [nx, , nz]: Triple): void {
  const [low, high] = [skirting, RAIL];
  const at = (along: number, out: number, y: number): Triple => [
    x + nz * along + nx * out,
    y,
    z - nx * along + nz * out,
  ];
  for (const side of [-1, 1]) {
    const [a, b] = [at(side * 0.011, 0, low), at(0, 0.011, low)];
    const [c, d]: [Triple, Triple] = [
      [b[0], high, b[2]],
      [a[0], high, a[2]],
    ];
    if (side > 0) f.quad(b, a, d, c, [walnut]);
    else f.quad(a, b, c, d, [walnut]);
  }
}
/** A window from inside: a deep splayed frame with a lip round it, back to the glass. */
function opening(f: Slipway, dress: Dress, hole: Port, low: number, high: number): void {
  const list = rimOf(hole, low, high);
  const count = list.length;
  const small = hole.square <= 2;
  const splay = small ? 0.05 : 0.045;
  const pick = (u: number) => list[Math.round(u * count) % count] ?? { edge: [0, 0], rim: [0, 0] };
  const lip = (u: number): Pair => {
    const [x, y] = pick(u).rim;
    return [
      hole.x + (x - hole.x) * (1 + splay / hole.wide),
      hole.y + (y - hole.y) * (1 + splay / hole.tall),
    ];
  };
  f.sheet(dress.high, count, 3, (u, v) => {
    const [ex, ey] = pick(u).edge;
    const [lx, ly] = lip(u);
    if (v < 0.9) {
      const [x, y] = [mixed(lx, ex, v * 1.5), mixed(ly, ey, v * 1.5)];
      return [x, y, inner(x, y)];
    }
    // Its edge goes on for two fingers behind the wall round it.
    const [x, y] = [ex + Math.sign(ex - hole.x) * 0.03, ey + Math.sign(ey - hole.y) * 0.03];
    return [x, y, inner(x, y) + 0.03];
  });
  f.sheet(
    (_u, v) => (v < 0.34 ? seal : small ? oak : pale),
    count,
    3,
    (u, v) => {
      const [x, y] = pick(u).rim;
      const [lx, ly] = lip(u);
      const t = v < 0.2 ? 0 : v < 0.5 ? 0.14 : v < 0.8 ? 0.9 : 1;
      const [ax, ay] = [mixed(x, lx, t), mixed(y, ly, t)];
      return [ax, ay, mixed(halfAt(ax, ay) - 0.13, inner(ax, ay), t)];
    },
  );
  const frame = evenly(0, 1, count)
    .slice(0, -1)
    .map((u): Knot => {
      const [x, y] = lip(u);
      return { at: [x, y, inner(x, y) - 0.008], up: [0, 0, -1] };
    });
  f.sweep(small ? brass : oak, frame, box(small ? 0.05 : 0.06, 0.036, 0.012), true);
  if (small)
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const [x, y] = [hole.x + Math.cos(a) * 0.36, hole.y + Math.sin(a) * 0.36];
      f.stud(steel, 0.011, { at: [x, y, inner(x, y) - 0.024], turn: [-Math.PI / 2, 0, 0] });
    }
}

/** A rib over the room from floor to floor, or only over the windows. */
function rib(
  f: Slipway,
  x: number,
  tint: number,
  {
    from = FLOOR,
    sides = [1, -1] as readonly (1 | -1)[],
    to = 0,
    size = [0.1, 0.075] as Pair,
  } = {},
): void {
  for (const side of sides)
    f.within({ scale: [1, 1, side] }, () => {
      const path: Knot[] = [];
      for (const y of from < WALL ? evenly(from, WALL, 4) : [])
        path.push({ at: [x, y, inner(x, y) - size[1] / 2 + 0.012], up: [0, 0, -1] });
      const base = inner(x, WALL) - BEND;
      for (const a of evenly(0, Math.PI / 2, 6).slice(path.length ? 1 : 0)) {
        const r = BEND - size[1] / 2 + 0.012;
        path.push({
          at: [x, WALL + Math.sin(a) * r, base + Math.cos(a) * r],
          up: [0, -Math.sin(a), -Math.cos(a)],
        });
      }
      path.push({ at: [x, CEILING - size[1] / 2 + 0.012, to], up: [0, -1, 0] });
      f.sweep(
        tint,
        path.map((knot) => ({ ...knot, at: roofed(knot.at) })),
        box(size[0], size[1], 0.02),
      );
      // Where it ends over a window it stands on a shoe.
      if (path[0] && from >= WALL)
        f.block(
          tint,
          [size[0] + 0.07, 0.09, size[1] + 0.04],
          { at: [x, path[0].at[1] - 0.01, path[0].at[2] + 0.012] },
          0.022,
        );
    });
}

/** One face of a wall across her, with a doorway of this half width in it. */
function bulkhead(
  f: Slipway,
  dress: Dress,
  x: number,
  /** Which way it looks: 1 forward and -1 aft. */
  facing: 1 | -1,
  door: number,
  { from = -99, till = 99, trim = oak }: { from?: number; till?: number; trim?: number } = {},
): void {
  // Over the rail it follows the same bend as the lining, a finger behind it.
  const bend = evenly(0, Math.PI / 2, 5).slice(1);
  const rows = [skirting, ...upright.slice(1), ...bend.map((a) => WALL + Math.sin(a) * BEND)];
  const head = FLOOR + 2.1;
  for (const side of [1, -1] as const) {
    const [a, b] = side > 0 ? [Math.max(door, from), till] : [Math.max(door, -till), -from];
    if (b <= a || (side > 0 ? till <= door : from >= -door)) continue;
    const n = Math.max(2, Math.round((Math.min(b, 3.7) - a) / 0.36));
    f.within({ scale: [facing, 1, side], at: [x, 0, 0] }, () => {
      f.sheet(
        (_u, v) => {
          const i = Math.floor(v * (rows.length - 1));
          return toneAt(dress, ((rows[i] ?? 0) + (rows[i + 1] ?? 0)) / 2);
        },
        n,
        rows.length - 1,
        (u, v) => {
          const y = rows[Math.round(v * (rows.length - 1))] ?? 0;
          const [, high, z] = roofed([x, y, mixed(Math.min(b, inner(x, y) + 0.03), a, u)]);
          return [0, high, z];
        },
      );
      f.block(
        seal,
        [0.04, 0.11, Math.min(b, inner(x, 0)) - a],
        { at: [0.015, FLOOR + 0.05, (Math.min(b, inner(x, 0)) + a) / 2] },
        0.012,
      );
      if (dress.boarded)
        for (let z = a + 0.2; z < Math.min(b, inner(x, 0)) - 0.05; z += 0.23)
          batten(f, [0, 0, z], [1, 0, 0]);
    });
  }
  if (from > -door || till < door) return;
  f.within({ scale: [facing, 1, 1], at: [x, 0, 0] }, () => {
    f.sheet(dress.over, Math.max(2, Math.round(door * 5)), 1, (u, v) => [
      0,
      mixed(head, CEILING, v),
      mixed(door, -door, u),
    ]);
    doorframe(f, trim, door, head);
  });
}
/** Round a doorway, standing out a little from the wall: +X is out into the room. */
function doorframe(f: Slipway, tint: number, half: number, head: number): void {
  const r = 0.14;
  const path: Knot[] = [{ at: [0.02, FLOOR, half + 0.02], up: [1, 0, 0] }];
  for (const a of evenly(0, Math.PI / 2, 5))
    path.push({
      at: [0.02, head + 0.02 - r + Math.sin(a) * r, half + 0.02 - r + Math.cos(a) * r],
      up: [1, 0, 0],
    });
  for (const a of evenly(Math.PI / 2, 0, 5))
    path.push({
      at: [0.02, head + 0.02 - r + Math.sin(a) * r, -(half + 0.02 - r + Math.cos(a) * r)],
      up: [1, 0, 0],
    });
  path.push({ at: [0.02, FLOOR, -half - 0.02], up: [1, 0, 0] });
  f.sweep(tint, path, box(0.09, 0.06, 0.018));
}

type Doorway = readonly [number, number];
/** One face of a wall beside the passage: `facing` is 1 when it looks to starboard. */
function partition(
  f: Slipway,
  dress: Dress,
  z: number,
  facing: 1 | -1,
  aft: number,
  fore: number,
  ways: readonly Doorway[] = [],
  trim: number = oak,
): void {
  const rows = [skirting, ...upright.slice(1), CEILING];
  const head = FLOOR + 2.1;
  const piece = (x0: number, x1: number, y0: number) => {
    const list = y0 > 0 ? [y0, CEILING] : rows;
    f.sheet(
      (_u, v) => {
        const i = Math.floor(v * (list.length - 1));
        const y = ((list[i] ?? 0) + (list[i + 1] ?? 0)) / 2;
        return y > WALL ? dress.high : toneAt(dress, y);
      },
      Math.max(1, Math.round((x1 - x0) / 0.36)),
      list.length - 1,
      (u, v) => [mixed(x0, x1, u), list[Math.round(v * (list.length - 1))] ?? 0, 0],
    );
    if (y0 < 0)
      f.block(seal, [x1 - x0, 0.11, 0.04], { at: [(x0 + x1) / 2, FLOOR + 0.05, 0.015] }, 0.012);
    if (y0 < 0 && dress.boarded)
      for (let x = x0 + 0.15; x < x1 - 0.05; x += 0.23) batten(f, [x, 0, 0], [0, 0, 1]);
  };
  f.within({ at: [0, 0, z], scale: [1, 1, facing] }, () => {
    let from = aft;
    for (const [open, shut] of ways) {
      piece(from, open, FLOOR);
      piece(open, shut, head);
      f.within({ at: [(open + shut) / 2, 0, 0], turn: [0, -Math.PI / 2, 0] }, () => {
        doorframe(f, trim, (shut - open) / 2, head);
      });
      from = shut;
    }
    piece(from, fore, FLOOR);
  });
}
/** The thickness of a wall, where a doorway goes through it. */
function reveal(
  f: Slipway,
  tint: number,
  { at, half, thick, turn = 0 }: { at: Triple; half: number; thick: number; turn?: number },
): void {
  const head = FLOOR + 2.1;
  f.within({ at, turn: [0, turn, 0] }, () => {
    for (const side of [1, -1])
      f.within({ scale: [1, 1, side] }, () =>
        f.sheet(tint, 1, 5, (u, v) => [
          mixed(thick / 2, -thick / 2, u),
          mixed(FLOOR, head, v),
          half,
        ]),
      );
    f.sheet(tint, 1, 2, (u, v) => [mixed(-thick / 2, thick / 2, u), head, mixed(half, -half, v)]);
    f.block(steel, [thick + 0.08, 0.02, half * 2], { at: [0, FLOOR + 0.004, 0] }, 0.006);
  });
}

// ------------------------------------------------------------------------------------- Floors

/** Boards that lie along her, no two quite alike. */
function boards(
  f: Slipway,
  [x0, x1]: Pair,
  half: (x: number) => Pair,
  tint: number = oak,
  plank = 0.145,
): void {
  const [low, high] = [Math.min(half(x0)[0], half(x1)[0]), Math.max(half(x0)[1], half(x1)[1])];
  let row = 0;
  for (let z = low; z < high - 0.01; z += plank, row++) {
    let x = x0 - ((row * 0.77) % 1.7);
    while (x < x1) {
      const [from, to] = [Math.max(x, x0), Math.min(x + 1.7, x1)];
      x += 1.7;
      if (to - from < 0.03) continue;
      const tone = shadeOf(tint, 0.84 + 0.26 * f.random());
      const n = Math.max(1, Math.round((to - from) / 0.42));
      f.sheet(tone, 1, n, (u, v) => {
        const at = mixed(from + 0.004, to - 0.004, v);
        const [a, b] = half(at);
        return [at, FLOOR, Math.max(a, Math.min(b, z + (u ? plank - 0.006 : 0)))];
      });
    }
  }
  f.sheet(walnut, 1, 1, (u, v) => [mixed(x0, x1, v), FLOOR - 0.006, mixed(low, high, u)]);
}
const shaded = new Map<number, number>();
/** The same colour a little lighter or darker. */
function shadeOf(hex: number, by: number): number {
  const step = Math.round(by * 24);
  const key = hex * 64 + step;
  let known = shaded.get(key);
  if (known === undefined) {
    const c = (shift: number) =>
      Math.min(255, Math.round((((hex >> shift) & 255) * step) / 24)) << shift;
    shaded.set(key, (known = c(16) | c(8) | c(0)));
  }
  return known;
}
/** A floor in one piece, in squares small enough for lamps to make pools on it. */
function floor(
  f: Slipway,
  tint: number | ((u: number, v: number) => number),
  [x0, x1]: Pair,
  [z0, z1]: Pair,
  y: number = FLOOR,
): void {
  const [n, m] = [
    Math.max(1, Math.round((x1 - x0) / 0.3)),
    Math.max(1, Math.round((z1 - z0) / 0.3)),
  ];
  f.sheet(tint, m, n, (u, v) => [mixed(x0, x1, v), y, mixed(z0, z1, u)]);
}
/** Bars with the bilge under them. */
function grating(f: Slipway, [x0, x1]: Pair, [z0, z1]: Pair, tint: number = steel): void {
  const [n, m] = [Math.round((x1 - x0) / 0.075), Math.max(1, Math.round((z1 - z0) / 0.5))];
  for (let i = 0; i <= n; i++) {
    const x = mixed(x0, x1, i / n);
    // Seen only from above, so a bar is a top and two sides.
    f.sheet(tint, 3, m, (u, v) => {
      const at = Math.round(u * 3);
      return [
        x + (at === 0 || at === 1 ? -0.011 : 0.011),
        at === 1 || at === 2 ? FLOOR : FLOOR - 0.05,
        mixed(z0, z1, v),
      ];
    });
  }
  for (let j = 0; j <= m; j++) {
    const z = mixed(z0, z1, j / m);
    f.block(tint, [x1 - x0, 0.04, 0.02], { at: [(x0 + x1) / 2, FLOOR - 0.026, z] }, 0.004);
  }
}

// --------------------------------------------------------------------------- Small carpentry

/** Something stuffed: a cushion or a pillow. */
function cushion(
  f: Slipway,
  tint: number,
  [x, y, z]: Triple,
  placing: Placing,
  { square = 5, piping = 0, sides = 16 } = {},
): void {
  const power = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square);
  f.within(placing, () => {
    f.sheet(tint, sides, 6, (u, v) => {
      const a = -Math.round(u * sides) * ((Math.PI * 2) / sides);
      const b = (v - 0.5) * Math.PI;
      const r = Math.abs(Math.cos(b)) ** 0.42;
      return [
        (power(Math.cos(a)) * r * x) / 2,
        (Math.sign(Math.sin(b)) * Math.abs(Math.sin(b)) ** 0.8 * y) / 2,
        (power(Math.sin(a)) * r * z) / 2,
      ];
    });
    if (piping) {
      const path = evenly(0, 1, sides)
        .slice(0, -1)
        .map((t): Knot => {
          const a = t * Math.PI * 2;
          return {
            at: [(power(Math.cos(a)) * x) / 2, 0, (power(Math.sin(a)) * z) / 2],
            up: [0, 1, 0],
          };
        });
      f.sweep(piping, path, round(0.009, 4), true);
    }
  });
}

/** A lamp in the ceiling: a deep ring with a dome of warm glass in it. */
function dome(f: Slipway, x: number, z: number, r = 0.17, ring: number = brass): void {
  f.within({ at: [x, CEILING, z], scale: [1, -1, 1] }, () => {
    f.turned(
      [ring, ring, ring, LAMP, LAMP, LAMP, LAMP],
      [
        r + 0.05,
        0,
        r + 0.045,
        0.03,
        r + 0.01,
        0.045,
        r,
        0.02,
        r * 0.92,
        0.05,
        r * 0.7,
        0.078,
        r * 0.36,
        0.094,
        0,
        0.098,
      ],
      20,
    );
  });
}
/** A long lamp behind ribbed glass, along her. */
function strip(f: Slipway, x: number, z: number, long: number, y: number = CEILING): void {
  f.block(slate, [long + 0.1, 0.05, 0.17], { at: [x, y - 0.022, z] }, 0.018);
  f.block(LAMP, [long, 0.045, 0.1], { at: [x, y - 0.052, z] }, 0.018);
  for (let i = 0; i <= 3; i++)
    f.block(
      slate,
      [0.02, 0.065, 0.13],
      { at: [x - long / 2 + (i * long) / 3, y - 0.052, z] },
      0.006,
    );
}
/** A red lamp in a cage on a wall. +Y is out from the wall. */
function backup(f: Slipway, placing: Placing): void {
  f.within(placing, () => {
    f.turned(
      [seal, seal, BACKUP, BACKUP, BACKUP],
      [0.075, 0, 0.07, 0.03, 0.05, 0.035, 0.048, 0.07, 0.03, 0.095, 0, 0.1],
      12,
    );
    for (const turn of [0, Math.PI / 2])
      f.within({ turn: [0, turn, 0] }, () =>
        f.pipe(
          steel,
          [-0.062, 0.02, 0, -0.058, 0.115, 0, 0.058, 0.115, 0, 0.062, 0.02, 0],
          0.006,
          5,
          0.04,
        ),
      );
  });
}
/** Doors and drawers on the front of something: +Z is out, and X runs along it. */
function front(
  f: Slipway,
  tint: number,
  [x0, x1]: Pair,
  [y0, y1]: Pair,
  across: number,
  down = 1,
  handle: 'ring' | 'bar' | 'cup' = 'bar',
): void {
  const [w, h] = [(x1 - x0) / across, (y1 - y0) / down];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < down; j++) {
      const [x, y] = [x0 + (i + 0.5) * w, y0 + (j + 0.5) * h];
      f.block(tint, [w - 0.016, h - 0.016, 0.03], { at: [x, y, 0.012] }, 0.012);
      if (handle === 'ring') {
        f.turned([seal, brass, brass], [0.042, 0, 0.04, 0.012, 0.028, 0.012, 0, 0.004], 12, {
          at: [x + (i % 2 ? -1 : 1) * (w / 2 - 0.09), y + h / 2 - 0.1, 0.026],
          turn: [Math.PI / 2, 0, 0],
        });
      } else if (handle === 'bar')
        f.block(
          brass,
          [Math.min(0.16, w * 0.4), 0.014, 0.022],
          { at: [x, y + h * 0.26, 0.038] },
          0.005,
        );
      else f.block(brass, [Math.min(0.065, w * 0.4), 0.026, 0.02], { at: [x, y, 0.034] }, 0.008);
    }
}
/** A row of books between two places on a shelf, of all sizes, with one that leans. */
function books(f: Slipway, x0: number, x1: number, tall: number, deepness: number): void {
  const covers = [0x8c3b2e, cloth, 0xc9a227, ivory, 0x4d6b50, accent, 0x5a4a63, 0x2f4d5b, 0xb9724a];
  let x = x0;
  while (x < x1 - 0.03) {
    const w = 0.022 + 0.03 * f.random();
    const h = tall * (0.68 + 0.3 * f.random());
    const d = deepness * (0.7 + 0.25 * f.random());
    const cover = shadeOf(
      covers[Math.floor(f.random() * covers.length)] ?? cloth,
      0.8 + 0.3 * f.random(),
    );
    f.box(cover, [w - 0.002, h, d], { at: [x + w / 2, h / 2, d / 2] });
    if (f.random() < 0.6)
      for (const y of [0.2, 0.8]) {
        const [a, b, z] = [x + 0.002, x + w - 0.003, d + 0.001];
        f.quad([a, h * y, z], [b, h * y, z], [b, h * y + 0.008, z], [a, h * y + 0.008, z], [brass]);
      }
    x += w;
  }
}
/** A stoppered jar with something in it. */
function jar(
  f: Slipway,
  at: Triple,
  r: number,
  tall: number,
  inside: number,
  lid: number = brass,
): void {
  f.turned(
    [0xb9d3cf, inside, inside, 0xb9d3cf, lid, lid],
    [
      0,
      0,
      r,
      0.004,
      r,
      tall * 0.32,
      r,
      tall * 0.7,
      r * 0.82,
      tall * 0.8,
      r * 0.86,
      tall * 0.84,
      r * 0.86,
      tall,
      0,
      tall,
    ],
    12,
    { at },
  );
}
/** Leaves out of a pot: long ones that hang over, or a tuft that stands up. */
function plant(
  f: Slipway,
  at: Triple,
  size: number,
  leaves: number,
  droop: number,
  tint = 0x4f7f4a,
): void {
  f.within({ at, scale: size }, () => {
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + 0.5 * f.random();
      const reach = 0.65 + 0.45 * f.random();
      const lift = 0.9 + 0.5 * f.random();
      const tone = shadeOf(tint, 0.8 + 0.4 * f.random());
      for (const face of [1, -1])
        f.within({ turn: [0, a, 0] }, () =>
          f.sheet(tone, 2, 5, (u, v) => {
            const w = 0.1 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) * (u - 0.5) * 2 * face;
            return [reach * v, lift * v * (1 - v * droop) + Math.abs(u - 0.5) * 0.05, w];
          }),
        );
    }
  });
}
/** Runs of pipe and cable that keep together: each bundle has its own colour. */
function runs(
  f: Slipway,
  path: readonly number[],
  tones: readonly number[],
  gap: number,
  r: number,
  aside: Triple = [0, 0, 1],
): void {
  for (const [i, tint] of tones.entries()) {
    const by = (i - (tones.length - 1) / 2) * gap;
    f.pipe(
      tint,
      path.map((value, k) => value + (aside[k % 3] ?? 0) * by),
      r,
      6,
      0.12,
    );
  }
}
/** A flat thing cut out along this outline, anticlockwise in X and Y, and as thick as this along Z. */
function cutout(
  f: Slipway,
  tint: number,
  outline: readonly Pair[],
  thick: number,
  placing: Placing = {},
  edge: number = tint,
): void {
  const count = outline.length;
  const middle: Pair = [
    outline.reduce((sum, [x]) => sum + x, 0) / count,
    outline.reduce((sum, [, y]) => sum + y, 0) / count,
  ];
  const at = (u: number) => outline[Math.round(u * count) % count] ?? middle;
  const h = thick / 2;
  f.within(placing, () => {
    f.sheet(tint, count, 1, (u, v) => (v ? [...middle, h] : [...at(u), h]));
    f.sheet(tint, count, 1, (u, v) => (v ? [...at(u), -h] : [...middle, -h]));
    f.sheet(edge, count, 1, (u, v) => [...at(u), v ? h : -h] as Triple);
  });
}
/** A dial with a pale face, a ring and marks. The needle is somebody else's. +Z looks at you. */
function dial(
  f: Slipway,
  r: number,
  placing: Placing,
  face: number = pale,
  ring: number = brass,
): void {
  f.within(placing, () => {
    f.within({ turn: [Math.PI / 2, 0, 0] }, () =>
      f.turned(
        [seal, ring, ring, ring, face],
        [r * 1.16, -0.012, r * 1.16, 0.012, r * 1.08, 0.022, r, 0.016, r * 0.99, 0.006, 0, 0.006],
        20,
      ),
    );
    for (let i = 0; i <= 8; i++) {
      const a = mixed(-2.2, 2.2, i / 8);
      const [s, c] = [Math.sin(a), Math.cos(a)];
      f.beam(
        i > 6 ? accent : seal,
        [s * r * 0.74, c * r * 0.74, 0.008],
        [s * r * 0.92, c * r * 0.92, 0.008],
        r * 0.05,
        0.002,
        [0, 0, 1],
      );
    }
  });
}
/** What goes round on a dial, from its own middle. */
const needle = (f: Slipway, r: number, tint = accent) => {
  f.quad(
    [-r * 0.05, -r * 0.2, 0],
    [r * 0.05, -r * 0.2, 0],
    [r * 0.012, r * 0.86, 0],
    [-r * 0.012, r * 0.86, 0],
    [tint],
  );
  f.turned(seal, [r * 0.1, -0.002, r * 0.09, 0.006, 0, 0.006], 8, { turn: [Math.PI / 2, 0, 0] });
};
/** A bottle that puts out fires, on its bracket. +Z is out from the wall. */
function extinguisher(f: Slipway, placing: Placing): void {
  f.within(placing, () => {
    f.turned(
      [0xc23a22, 0xc23a22, 0xc23a22, 0xc23a22, seal, seal],
      [0, 0, 0.055, 0.004, 0.06, 0.03, 0.06, 0.3, 0.03, 0.36, 0.02, 0.4, 0, 0.4],
      14,
      { at: [0, 0, 0.075] },
    );
    f.pipe(seal, [0.02, 0.39, 0.075, 0.08, 0.38, 0.09, 0.085, 0.16, 0.1], 0.008, 5, 0.06);
    f.block(steel, [0.15, 0.02, 0.02], { at: [0, 0.2, 0.01] }, 0.005);
    f.hoop(steel, 0.062, 0.006, 12, { at: [0, 0.2, 0.075], turn: [Math.PI / 2, 0, 0] });
    f.block(pale, [0.05, 0.07, 0.004], { at: [0, 0.14, 0.136] }, 0.001);
  });
}

// ------------------------------------------------------------------------------------ Bridge

const [DASH_X, , , , , DASH_HALF] = built.dash;
/** The console from its foot, over its face and down behind: metres forward of its edge, and up. */
const desk: readonly Pair[] = [
  [0.24, FLOOR],
  [0.22, -0.74],
  [0.08, -0.3],
  [0.0, -0.21],
  [-0.015, -0.17],
  [0.0, -0.13],
  [0.05, -0.115],
  [0.52, 0.115],
  [0.545, 0.17],
  [0.6, 0.19],
  [0.72, 0.185],
  [0.95, 0.06],
  [0.99, 0.0],
  [1, FLOOR],
];
const deskTones = [
  seal,
  slate,
  slate,
  oak,
  oak,
  oak,
  0x1b2831,
  ivory,
  ivory,
  ivory,
  ivory,
  slate,
  slate,
];
/** It wraps round whoever sits at it. */
const wrap = (z: number) => 0.3 * (z / DASH_HALF) ** 2;
/** On the sloping face of the console: X to the right, Y up it and Z out of it. */
const onDesk = (z: number, up = 0.5): Matrix4 => {
  const [a, b] = [desk[6] ?? [0, 0], desk[7] ?? [0, 0]];
  const across = new Vector3((-0.6 * z) / DASH_HALF ** 2, 0, 1).normalize();
  const slope = new Vector3(b[0] - a[0], b[1] - a[1], 0).normalize();
  const out = new Vector3().crossVectors(across, slope).normalize();
  slope.crossVectors(out, across);
  return new Matrix4()
    .makeBasis(across, slope, out)
    .setPosition(DASH_X - wrap(z) + mixed(a[0], b[0], up), mixed(a[1], b[1], up), z);
};
/** The levers for the engines, on an arm in front of the console: a hand reaches no further. */
const LEVERS = onDesk(0, 0.5).setPosition(DASH_X - 0.42, -0.04, 0.4);
/** The screens: where each hangs, how wide and how tall it is, and its part of the picture. */
const BOARD_AT = new Matrix4()
  .makeRotationY(Math.PI)
  .multiply(new Matrix4().makeRotationX(-0.5))
  .setPosition(10.33, 0.085, 2.8);
const shown: readonly {
  readonly frame: Matrix4;
  readonly size: Pair;
  readonly uv: readonly [number, number, number, number];
}[] = [
  { frame: onDesk(0, 0.55), size: [0.66, 0.37], uv: [0, 0.5, 0.5, 1] },
  { frame: onDesk(-0.92, 0.55), size: [0.54, 0.36], uv: [0.5, 0.5, 1, 1] },
  { frame: onDesk(0.92, 0.55), size: [0.54, 0.36], uv: [0, 0, 0.5, 0.5] },
  { frame: BOARD_AT, size: [0.62, 0.32], uv: [0.5, 0, 1, 0.5] },
];
/** The faces of the screens, each on its own quarter of one canvas. */
export function screenFaces(): BufferGeometry {
  const [corners, uvs]: [number[], number[]] = [[], []];
  const at = new Vector3();
  for (const { frame, size, uv } of shown)
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      at.set((i - 0.5) * size[0], (j - 0.5) * size[1], 0.012).applyMatrix4(frame);
      corners.push(at.x, at.y, at.z);
      uvs.push(i ? uv[2] : uv[0], j ? uv[3] : uv[1]);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}
/** Black glass in a raised frame. */
function bezel(f: Slipway, [w, h]: Pair, tint: number = slate): void {
  f.block(0x0a1418, [w, h, 0.02], {}, 0.004);
  for (const side of [1, -1]) {
    f.block(tint, [w + 0.075, 0.036, 0.034], { at: [0, side * (h / 2 + 0.018), 0.006] }, 0.011);
    f.block(tint, [0.036, h + 0.02, 0.034], { at: [side * (w / 2 + 0.018), 0, 0.006] }, 0.011);
  }
}
/** Switches in a row, with a light over every second one. */
function switches(f: Slipway, count: number, pitch: number, placing: Placing): void {
  f.within(placing, () => {
    f.block(slate, [count * pitch + 0.02, 0.066, 0.012], { at: [0, 0.008, 0] }, 0.004);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * pitch;
      f.turned([steel, steel], [0.008, 0, 0.007, 0.008, 0, 0.008], 6, {
        at: [x, -0.004, 0.006],
        turn: [Math.PI / 2, 0, 0],
      });
      f.rod(pale, [x, -0.004, 0.012], [x, i % 3 ? 0.008 : -0.016, 0.032], 0.003, 5, 0.0045);
      if (i % 2)
        f.block(
          [GLOW, accent, LAMP][i % 3] ?? GLOW,
          [0.009, 0.009, 0.006],
          { at: [x, 0.028, 0.006] },
          0.002,
        );
    }
  });
}

/** What she is steered with: it comes with the works, before anybody has lined a room. */
function bridgeWorks(f: Slipway): void {
  const across = 24;
  f.sheet(
    (_u, v) => deskTones[Math.floor(v * deskTones.length)] ?? slate,
    across,
    desk.length - 1,
    (u, v) => {
      const [x, y] = desk[Math.round(v * (desk.length - 1))] ?? [0, 0];
      const z = mixed(-DASH_HALF, DASH_HALF, u);
      return [DASH_X + x - wrap(z) * (1 - Math.max(0, x - 0.6)), y, z];
    },
  );
  for (const side of [1, -1])
    cutout(
      f,
      walnut,
      (side > 0 ? desk : [...desk].reverse()).map(([x, y]): Pair => [
        x + (x > 0.5 ? 0.02 : -0.02),
        y + (y > 0 ? 0.02 : 0),
      ]),
      0.05,
      {
        at: [DASH_X - wrap(DASH_HALF), 0, side * (DASH_HALF + 0.01)],
        ...(side < 0 && { scale: [1, 1, -1] }),
      },
      oak,
    );
  // A lip of wood to rest a wrist on, worn pale in the middle, and a brass rail under it.
  const rail = evenly(-DASH_HALF, DASH_HALF, 20).map((z): Knot => ({
    at: [DASH_X - 0.055 - wrap(z), -0.3, z],
    up: [0, 1, 0],
  }));
  f.sweep(brass, rail, round(0.013, 7));
  for (const z of [-1.2, -0.62, 0.62, 1.2])
    f.rod(brass, [DASH_X - 0.055 - wrap(z), -0.3, z], [DASH_X + 0.06 - wrap(z), -0.27, z], 0.01, 6);
  for (const [i, { frame, size }] of shown.entries())
    f.on(frame, () => {
      bezel(f, size, i === 3 ? ivory : slate);
    });
  // The levers stand on an arm that brings them to whoever sits here.
  f.sweep(
    slate,
    [
      { at: [DASH_X + 0.12, -0.36, 0.4], up: [0, 1, 0] },
      { at: [DASH_X - 0.12, -0.34, 0.4], up: [0, 1, 0] },
      { at: [DASH_X - 0.3, -0.24, 0.4], up: [0.4, 1, 0] },
      { at: [DASH_X - 0.4, -0.1, 0.4], up: [1, 0.4, 0] },
    ],
    round(0.035, 9),
  );
  f.on(LEVERS, () => {
    f.block(ivory, [0.2, 0.36, 0.07], { at: [0, 0, -0.04] }, 0.03);
    f.block(slate, [0.17, 0.33, 0.03], {}, 0.012);
    for (const x of [-0.045, 0.045])
      f.block(0x0a1418, [0.018, 0.29, 0.034], { at: [x, 0, 0] }, 0.004);
    for (let i = 0; i < 7; i++)
      f.block(
        i === 3 ? accent : pale,
        [0.03, i === 3 ? 0.007 : 0.004, 0.002],
        { at: [0, (i - 3) * 0.045, 0.0155] },
        0.0005,
      );
  });
  // Between the screens: two dials on the right, the lamps and the horn on the left.
  f.on(onDesk(0.47, 0.5), () => {
    f.block(slate, [0.2, 0.44, 0.03], {}, 0.012);
    dial(f, 0.07, { at: [0, 0.12, 0.016] });
    dial(f, 0.07, { at: [0, -0.04, 0.016] });
    f.block(accent, [0.09, 0.02, 0.006], { at: [0, -0.16, 0.016] }, 0.002);
  });
  f.on(onDesk(-0.47, 0.5), () => {
    f.block(slate, [0.2, 0.44, 0.03], {}, 0.012);
    for (let i = 0; i < 6; i++) {
      const [x, y] = [(i % 2 ? 1 : -1) * 0.045, 0.14 - Math.floor(i / 2) * 0.1];
      f.turned(
        [seal, brass, [GLOW, accent, pale][i % 3] ?? pale],
        [0.03, 0, 0.03, 0.014, 0.022, 0.016, 0, 0.022],
        12,
        { at: [x, y, 0.014], turn: [Math.PI / 2, 0, 0] },
      );
    }
    f.turned(
      [seal, steel, accent, accent],
      [0.03, 0, 0.026, 0.012, 0.03, 0.02, 0.024, 0.036, 0, 0.038],
      12,
      { at: [0, -0.16, 0.014], turn: [Math.PI / 2, 0, 0] },
    );
  });
  for (const [z, count] of [
    [0, 12],
    [-0.92, 9],
    [0.92, 9],
  ] as const)
    f.on(onDesk(z, 0.045), () => {
      switches(f, count, 0.046, { at: [0, -0.01, 0.004] });
    });
  for (const side of [1, -1])
    f.on(onDesk(side * 1.33, 0.5), () => {
      dial(f, 0.066, { at: [0, 0.11, 0.01] });
      dial(f, 0.066, { at: [0, -0.05, 0.01] });
      f.block(accent, [0.09, 0.02, 0.006], { at: [0, -0.165, 0.002] }, 0.002);
    });
  // A compass in a brass bowl on the hood. Its card is hung in it and always finds north.
  f.within({ at: [DASH_X + 0.66, 0.185, 0] }, () => {
    f.turned(
      [seal, brass, brass, brass, seal],
      [0.13, 0, 0.12, 0.03, 0.09, 0.045, 0.1, 0.085, 0.09, 0.09, 0, 0.06],
      22,
    );
  });
  f.block(slate, [0.3, 0.02, 1.9], { at: [DASH_X + 0.62, 0.196, 0] }, 0.008);
  for (const z of [-0.72, 0.72]) {
    f.turned([slate, slate, seal], [0.075, 0, 0.07, 0.05, 0.055, 0.052, 0, 0.03], 14, {
      at: [DASH_X + 0.58, 0.235, z],
      turn: [0, 0, 1.1],
    });
  }
  // Under it: feet, and what feeds it.
  for (const z of [-0.16, 0.16]) {
    f.block(seal, [0.05, 0.2, 0.13], { at: [DASH_X + 0.1, -0.76, z], turn: [0, 0, -0.5] }, 0.012);
    for (let i = 0; i < 3; i++)
      f.block(
        steel,
        [0.012, 0.012, 0.11],
        { at: [DASH_X + 0.052 + i * 0.03, -0.8 + i * 0.05, z], turn: [0, 0, -0.5] },
        0.003,
      );
  }
  // Pillars either side of the seat, for the course that she keeps and for the anchor.
  for (const side of [1, -1])
    f.within({ at: [12.425, 0, side * 0.74], scale: [1, 1, side] }, () => {
      f.turned(
        [seal, slate, slate],
        [0.13, FLOOR, 0.12, FLOOR + 0.04, 0.06, FLOOR + 0.1, 0.05, -0.32],
        14,
      );
      f.block(ivory, [0.33, 0.1, 0.23], { at: [0, -0.28, 0] }, 0.035);
      f.within({ at: [0, -0.17, 0], turn: [0, 0, 0.42] }, () => {
        f.block(ivory, [0.34, 0.16, 0.24], {}, 0.035);
        f.block(slate, [0.28, 0.02, 0.18], { at: [0, 0.078, 0] }, 0.008);
      });
    });
  f.on(podTop(1), () => {
    dial(f, 0.082, { at: [0, 0.012, 0.004] }, 0x16323a);
    f.letters('COURSE', pale, 0.016, { at: [0, -0.1, 0.0045] }, 0.2);
  });
  f.on(podTop(-1), () => {
    f.block(0x0a1418, [0.024, 0.2, 0.006], { at: [0, 0.01, 0.002] }, 0.002);
    f.letters('ANCHOR', pale, 0.016, { at: [0, -0.115, 0.0045] }, 0.2);
    for (const [y, tint] of [
      [0.085, 0x67c08a],
      [-0.065, accent],
    ] as const)
      f.block(tint, [0.03, 0.02, 0.004], { at: [0.035, y, 0.002] }, 0.001);
  });
  // The board: her shape in brass, a lamp for every room, and the screen that says what is wrong.
  const [bx0, bx1, , , bz0, bz1] = built.board;
  const [bx, bw] = [(bx0 + bx1) / 2, bx1 - bx0];
  f.block(slate, [bw, 0.7, bz1 - bz0 - 0.12], { at: [bx, -0.52, (bz0 + bz1) / 2 + 0.06] }, 0.03);
  f.within({ at: [bx, -0.52, bz0 + 0.12], turn: [0, Math.PI, 0] }, () => {
    front(f, 0x476170, [-bw / 2 + 0.02, bw / 2 - 0.02], [-0.3, 0.32], 3);
    for (let i = 0; i < 7; i++)
      f.block(seal, [bw * 0.28, 0.012, 0.01], { at: [bw * 0.32, -0.24 + i * 0.03, 0.03] }, 0.003);
  });
  f.on(BOARD_AT, () => {
    f.block(ivory, [bw + 0.02, 0.42, 0.06], { at: [0.32, 0, -0.035] }, 0.02);
  });
  f.on(BOARD_AT, () => {
    f.within({ at: [0.66, 0.0, 0] }, () => {
      for (const [i, x] of [-0.21, -0.07, 0.07, 0.21].entries()) {
        f.block(slate, [0.11, 0.24, 0.014], { at: [x, 0.01, 0] }, 0.005);
        f.block(0x0a1418, [0.014, 0.13, 0.018], { at: [x, -0.02, 0] }, 0.003);
        f.block(steel, [0.03, 0.022, 0.05], { at: [x, i === 2 ? -0.05 : 0.015, 0.02] }, 0.006);
      }
      switches(f, 11, 0.045, { at: [0, -0.16, 0] });
    });
  });
  f.within({ at: [bx, 0.72, bz1 - 0.12], turn: [0.0, Math.PI, 0] }, () => {
    f.block(walnut, [bw + 0.04, 0.72, 0.06], {}, 0.02);
    f.block(0x14313a, [bw - 0.06, 0.62, 0.02], { at: [0, 0, 0.026] }, 0.006);
    f.letters('HORIZON', brass, 0.05, { at: [-0.44, 0.255, 0.037] });
    const s = (bw - 0.2) / 38;
    const hull = [
      ...sections.map(({ x, high }): Pair => [x, high]),
      ...[...sections].reverse().map(({ x, low }): Pair => [x, low]),
    ];
    // Seen from starboard, with her bow to the right.
    cutout(
      f,
      0x9c7b48,
      hull.map(([x, y]): Pair => [(x + 1.5) * s, (y + 1) * s]).reverse(),
      0.012,
      { at: [0, -0.03, 0.04] },
      brass,
    );
    cutout(
      f,
      0x9c7b48,
      (
        [
          [-1.2, 2],
          [-1.6, 4.9],
          [-5, 4.9],
          [-5.4, 2],
        ] as const
      ).map(([x, y]): Pair => [(x + 1.5) * s, (y + 1) * s]),
      0.012,
      { at: [0, -0.03, 0.04] },
      brass,
    );
    for (const [x0, x1, y0, y1] of [
      rooms.bridge,
      rooms.saloon,
      rooms.laboratory,
      rooms.workshop,
      rooms.bay,
      rooms.engines,
    ]) {
      const [cx, cy] = [((x0 + x1) / 2 + 1.5) * s, ((y0 + y1) / 2 + 1) * s - 0.03];
      f.block(
        0x14313a,
        [(x1 - x0) * s - 0.012, (y1 - y0) * s, 0.008],
        { at: [cx, cy, 0.047] },
        0.003,
      );
      f.block(GLOW, [0.03, 0.014, 0.006], { at: [cx, cy, 0.053] }, 0.002);
    }
    for (let i = 0; i < 12; i++)
      f.block(
        i === 4 ? accent : 0x3d6d70,
        [0.05, 0.012, 0.004],
        { at: [-0.55 + i * 0.1, -0.26, 0.038] },
        0.001,
      );
  });
}
/** The sloping top of the pillar on this side of the seat: X to the right, Y away and Z up out of it. */
const podTop = (side: 1 | -1): Matrix4 =>
  new Matrix4()
    .makeBasis(
      new Vector3(0, 0, 1),
      new Vector3(Math.cos(0.42), Math.sin(0.42), 0),
      new Vector3(-Math.sin(0.42), Math.cos(0.42), 0),
    )
    .setPosition(12.425 - 0.09 * Math.sin(0.42), -0.17 + 0.09 * Math.cos(0.42), side * 0.74);

const helmDress: Dress = { low: 0x3c5767, rail: accent, high: cream, over: pale };

/** The lining from the last full rib to the frame of the great window, and the well under it. */
function prow(f: Slipway, dress: Dress): void {
  const from = 12.25;
  const rows = 26;
  // Up the wall, round the bend and along the ceiling, by how far along that way.
  const base = inner(from, WALL) - BEND;
  const arch: Pair[] = [
    ...evenly(FLOOR, WALL, 14).map((y): Pair => [inner(from, y), y]),
    ...evenly(0, Math.PI / 2, 6)
      .slice(1)
      .map((a): Pair => [base + Math.cos(a) * BEND, WALL + Math.sin(a) * BEND]),
    ...evenly(base, 0, rows - 20)
      .slice(1)
      .map((z): Pair => [z, CEILING]),
  ];
  const foot = roundAt(14.75, FLOOR);
  f.sides(() => {
    f.sheet(
      (_u, v) => toneAt(dress, arch[Math.floor(v * (arch.length - 1))]?.[1] ?? 2),
      9,
      arch.length - 1,
      (u, v) => {
        const [z, y] = arch[Math.round(v * (arch.length - 1))] ?? [0, 0];
        // By height on the wall, and after that by how far round the ceiling has come.
        const turn = mixed(
          foot,
          Math.PI / 2,
          y < WALL ? ((y - FLOOR) / (WALL - FLOOR)) * 0.5 : 0.5 + 0.5 * (1 - z / (base + BEND)),
        );
        const x = Math.min(14.75, eyeAt(turn) - 0.05);
        const [, ty, tz] = skin(x, turn, -0.17);
        const s = 1 - u;
        const ease = s * s * (3 - 2 * s);
        return [mixed(from, x, s), mixed(y, Math.max(ty, FLOOR), ease), mixed(z, tz, ease)];
      },
    );
    // Padding round the window, in the orange of the seats.
    const pad = evenly(foot, Math.PI / 2, 26).map((turn): Knot => {
      const x = Math.min(14.75, eyeAt(turn) - 0.07);
      const [px, py, pz] = skin(x, turn, -0.18);
      const [ox, oy, oz] = outward(x, turn);
      return { at: [px, Math.max(py, FLOOR), pz], up: [-ox, -oy, -oz] };
    });
    f.sweep(leather, pad, box(0.17, 0.08, 0.03));
  });
  // Under the floor in front of the console the hull is open down to the glass of the chin.
  const sill = roundAt(14.75, FLOOR - 0.02);
  f.sheet(
    (u) => (Math.abs(u - 0.5) < 0.12 ? deep : slate),
    30,
    6,
    (u, v) => {
      const turn = mixed(sill, -Math.PI - sill, u);
      const end = Math.min(16.95, eyeAt(turn) + 0.02);
      return skin(mixed(end, 14.75, v), turn, -0.13);
    },
  );
  for (const x of [15.3, 15.9])
    f.sweep(
      deep,
      evenly(-0.35, -Math.PI + 0.35, 18).flatMap((turn): Knot[] => {
        if (eyeAt(turn) < x + 0.05) return [];
        const [ox, oy, oz] = outward(x, turn);
        return [{ at: skin(x, turn, -0.17), up: [-ox, -oy, -oz] }];
      }),
      box(0.08, 0.09, 0.02),
    );
  f.sheet(slate, 10, 4, (u, v) => {
    const y = mixed(FLOOR - 2.35, FLOOR - 0.01, v);
    const half = Math.max(0.2, halfAt(14.75, y) - 0.12);
    return [14.77, y, mixed(half, -half, 1 - u)];
  });
  for (const z of [-1.7, 1.7])
    f.block(LAMP, [0.03, 0.05, 0.5], { at: [14.8, FLOOR - 0.16, z] }, 0.012);
  f.block(seal, [0.12, 0.05, 5.3], { at: [14.73, FLOOR - 0.012, 0] }, 0.015);
  // A brass rail to lean on, either side of the console.
  for (const side of [1, -1]) {
    f.pipe(
      brass,
      [
        14.62,
        FLOOR,
        side * 1.62,
        14.62,
        0.06,
        side * 1.62,
        14.62,
        0.06,
        side * 2.42,
        14.62,
        FLOOR,
        side * 2.42,
      ],
      0.019,
      8,
      0.1,
    );
    f.pipe(brass, [14.62, -0.42, side * 1.62, 14.62, -0.42, side * 2.42], 0.011, 7);
  }
}

/** Everything on the bridge that somebody made for somebody else to be comfortable in. */
function bridgeHome(f: Slipway): void {
  const dress = helmDress;
  lining(f, dress, 9.5, 12.25);
  prow(f, dress);
  bulkhead(f, dress, 9.5, 1, 1.5);
  for (const x of [10.35, 11.3, 12.22]) rib(f, x, oak);
  boards(f, [9.5, 14.72], width, 0x9c7a54);
  // A thick carpet from the door to the console, bound with brass.
  floor(
    f,
    (u) => (u < 0.05 || u > 0.95 ? accent : 0x2c4a5a),
    [9.75, 13.72],
    [-1.18, 1.18],
    FLOOR + 0.012,
  );
  for (const side of [1, -1])
    f.block(brass, [3.97, 0.016, 0.018], { at: [11.735, FLOOR + 0.008, side * 1.185] }, 0.005);
  seat(f);
  chartTable(f);
  // Overhead: a spine with the lamps in it, and switches that nobody has ever counted.
  f.block(ivory, [2.5, 0.06, 0.5], { at: [10.77, CEILING - 0.03, 0] }, 0.025);
  dome(f, 10.05, 0, 0.15);
  dome(f, 11.25, 0, 0.15);
  for (const side of [1, -1]) dome(f, 11.0, side * 1.95, 0.11);
  f.within({ at: [12.12, CEILING - 0.1, 0], turn: [0, Math.PI / 2, 0] }, () => {
    f.block(slate, [1.35, 0.17, 0.36], { at: [0, 0.03, 0] }, 0.04);
    for (const [i, z] of [-0.11, 0, 0.11].entries())
      f.within({ at: [0, -0.056, z], turn: [Math.PI / 2, 0, 0] }, () => {
        switches(f, 20 - i * 2, 0.058, { at: [0, 0, 0] });
      });
  });
  f.pipe(
    oak,
    [
      12.0,
      CEILING - 0.02,
      -1.0,
      12.0,
      CEILING - 0.1,
      -1.0,
      12.0,
      CEILING - 0.1,
      -1.75,
      12.0,
      CEILING - 0.02,
      -1.75,
    ],
    0.018,
    7,
    0.05,
  );
  f.pipe(
    oak,
    [
      12.0,
      CEILING - 0.02,
      1.0,
      12.0,
      CEILING - 0.1,
      1.0,
      12.0,
      CEILING - 0.1,
      1.75,
      12.0,
      CEILING - 0.02,
      1.75,
    ],
    0.018,
    7,
    0.05,
  );
  // On the wall by the door: a clock, a glass that tells the weather, and a coat for the deck.
  for (const [z, r] of [
    [-1.95, 0.1],
    [-2.28, 0.1],
  ] as const)
    f.within({ at: [9.515, 0.72, z], turn: [0, Math.PI / 2, 0] }, () => {
      f.turned(
        [walnut, walnut, walnut],
        [r + 0.055, 0, r + 0.045, 0.026, r + 0.01, 0.03, 0, 0.03],
        22,
        { turn: [Math.PI / 2, 0, 0] },
      );
      dial(f, r, { at: [0, 0, 0.036] });
    });
  extinguisher(f, { at: [9.52, -0.66, -1.72], turn: [0, Math.PI / 2, 0] });
  f.within({ at: [9.52, 0.62, 2.35], turn: [0, Math.PI / 2, 0] }, () => {
    f.block(oak, [0.7, 0.07, 0.025], {}, 0.01);
    for (const x of [-0.24, 0, 0.24])
      f.pipe(brass, [x, 0, 0.01, x, 0.0, 0.07, x, 0.05, 0.09], 0.008, 6, 0.03);
    coat(f, 0xd9a428, { at: [0.24, -0.02, 0.09] });
  });
  // Glasses in their box, and a word with the engine room.
  f.within({ at: [11.75, 0.25, -inner(11.75, 0.2) + 0.02] }, () => {
    f.block(walnut, [0.3, 0.16, 0.14], { at: [0, 0, 0.07] }, 0.012);
    for (const x of [-0.06, 0.06])
      f.turned([seal, seal, brass], [0.034, 0, 0.04, 0.1, 0.03, 0.105, 0, 0.09], 12, {
        at: [x, 0.05, 0.08],
      });
  });
  f.within({ at: [11.75, 0.28, inner(11.75, 0.2) - 0.02], turn: [0, Math.PI, 0] }, () => {
    f.block(slate, [0.2, 0.3, 0.05], { at: [0, 0, 0.02] }, 0.015);
    f.pipe(
      seal,
      [-0.05, 0.1, 0.05, -0.05, 0.1, 0.1, -0.05, -0.08, 0.1, -0.05, -0.08, 0.05],
      0.022,
      7,
      0.04,
    );
    f.pipe(
      seal,
      [-0.05, -0.1, 0.09, -0.04, -0.3, 0.09, 0.06, -0.3, 0.08, 0.06, -0.12, 0.04],
      0.007,
      5,
      0.06,
    );
    f.block(GLOW, [0.02, 0.02, 0.01], { at: [0.06, 0.09, 0.045] }, 0.004);
  });
}
/** Oilskins, on whatever they hang from. */
function coat(f: Slipway, tint: number, placing: Placing): void {
  f.within(placing, () => {
    f.sheet(tint, 14, 8, (u, v) => {
      const a = -u * Math.PI * 2;
      const wideAt =
        [0.03, 0.12, 0.17, 0.18, 0.185, 0.19, 0.2, 0.21, 0.2][Math.round(v * 8)] ?? 0.1;
      const fold = 1 + 0.12 * Math.sin(a * 5) * v;
      return [
        Math.cos(a) * wideAt * fold,
        -0.02 - v * 0.95,
        Math.sin(a) * (0.03 + 0.045 * Math.sqrt(v)) * fold,
      ];
    });
    for (const side of [1, -1])
      f.pipe(
        tint,
        [side * 0.13, -0.16, 0, side * 0.2, -0.35, 0.01, side * 0.19, -0.66, 0.03],
        0.045,
        8,
        0.1,
      );
    f.block(shadeOf(tint, 0.8), [0.012, 0.7, 0.01], { at: [0, -0.52, 0.075] }, 0.003);
    for (let i = 0; i < 4; i++)
      f.stud(brass, 0.01, { at: [0.02, -0.28 - i * 0.16, 0.078], turn: [Math.PI / 2, 0, 0] });
  });
}
/** Where she is steered from. */
function seat(f: Slipway): void {
  const x = 12.42;
  f.turned(
    [seal, slate, steel, steel, slate],
    [
      0.3,
      FLOOR,
      0.29,
      FLOOR + 0.035,
      0.12,
      FLOOR + 0.07,
      0.075,
      FLOOR + 0.1,
      0.075,
      -0.32,
      0.2,
      -0.27,
    ],
    22,
    { at: [x, 0, 0] },
  );
  for (let i = 0; i < 8; i++)
    f.stud(steel, 0.016, {
      at: [x + Math.cos(i * 0.785) * 0.24, FLOOR + 0.045, Math.sin(i * 0.785) * 0.24],
    });
  f.block(slate, [0.52, 0.05, 0.46], { at: [x + 0.02, -0.25, 0] }, 0.02);
  cushion(
    f,
    cloth,
    [0.55, 0.17, 0.52],
    { at: [x + 0.04, -0.17, 0], turn: [0, 0, 0.05] },
    { piping: accent },
  );
  // The back is a shell of bent wood with cushions buttoned into it.
  f.within({ at: [x - 0.25, 0.13, 0], turn: [0, 0, 0.14] }, () => {
    f.sheet(oak, 10, 8, (u, v) => shellOfSeat(u, v, -0.045));
    f.sheet(walnut, 10, 8, (u, v) => shellOfSeat(1 - u, v, -0.075));
    cushion(
      f,
      cloth,
      [0.44, 0.15, 0.44],
      { at: [0.035, -0.09, 0], turn: [0, 0, Math.PI / 2] },
      { piping: accent },
    );
    cushion(
      f,
      leather,
      [0.17, 0.1, 0.28],
      { at: [0.0, 0.26, 0], turn: [0, 0, Math.PI / 2] },
      { square: 6 },
    );
  });
  for (const side of [1, -1]) {
    f.pipe(
      steel,
      [x - 0.2, -0.24, side * 0.27, x - 0.22, 0.04, side * 0.31, x + 0.18, 0.04, side * 0.31],
      0.014,
      7,
      0.08,
    );
    cushion(
      f,
      leather,
      [0.36, 0.05, 0.075],
      { at: [x + 0.03, 0.065, side * 0.31] },
      { square: 4, sides: 14 },
    );
  }
}
const shellOfSeat = (u: number, v: number, back: number): Triple => {
  const y = mixed(-0.32, 0.4, v);
  const half = v > 0.62 ? mixed(0.25, 0.16, ((v - 0.62) / 0.38) ** 2) : 0.25;
  const z = mixed(half, -half, u);
  return [back + 0.55 * z * z, y, z];
};
/** Charts in thin drawers, and a tray on top that is left flat for whatever is set into it. */
function chartTable(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.chart;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(walnut, [w - 0.06, top - FLOOR - 0.1, d - 0.06], { at: [x, (top + FLOOR) / 2, z] }, 0.02);
  f.block(seal, [w - 0.12, 0.08, d - 0.1], { at: [x, FLOOR + 0.04, z] }, 0.01);
  // A lip all round it, a hand's width of wood and then the tray, sunk by two fingers.
  for (const side of [1, -1]) {
    f.block(oak, [w, 0.06, 0.09], { at: [x, top - 0.02, z + side * (d / 2 - 0.045)] }, 0.018);
    f.block(
      oak,
      [0.09, 0.06, d - 0.16],
      { at: [x + side * (w / 2 - 0.045), top - 0.02, z] },
      0.018,
    );
    f.block(
      brass,
      [w - 0.18, 0.012, 0.01],
      { at: [x, top + 0.008, z + side * (d / 2 - 0.094)] },
      0.003,
    );
    f.block(
      brass,
      [0.01, 0.012, d - 0.18],
      { at: [x + side * (w / 2 - 0.094), top + 0.008, z] },
      0.003,
    );
  }
  f.sheet(0x24414d, 6, 6, (u, v) => [
    mixed(x0 + 0.08, x1 - 0.08, v),
    top - 0.045,
    mixed(z0 + 0.08, z1 - 0.08, u),
  ]);
  f.within({ at: [x, 0, z1 - 0.03] }, () => {
    front(f, oak, [-w / 2 + 0.06, w / 2 - 0.06], [FLOOR + 0.12, top - 0.08], 1, 6, 'cup');
  });
  f.within({ at: [x1 - 0.03, 0, z], turn: [0, Math.PI / 2, 0] }, () => {
    front(f, oak, [-d / 2 + 0.06, d / 2 - 0.06], [FLOOR + 0.12, top - 0.08], 2, 1, 'ring');
  });
  // Rolled charts in a rack on the wall, and a lamp on a long arm.
  const wall = inner(x, 0.6);
  for (let i = 0; i < 7; i++)
    f.rod(
      [0xe8dcc0, 0xd8c8a4, 0xc9d4cf][i % 3] ?? pale,
      [x - 0.45 + 0.03 * (i % 2), 0.62 + (i % 4) * 0.072, -wall + 0.07 + 0.06 * Math.floor(i / 4)],
      [x + 0.42, 0.62 + (i % 4) * 0.072, -wall + 0.07 + 0.06 * Math.floor(i / 4)],
      0.03,
      10,
    );
  for (const dx of [-0.32, 0.32])
    f.pipe(
      brass,
      [
        x + dx,
        0.95,
        -wall + 0.01,
        x + dx,
        0.56,
        -wall + 0.02,
        x + dx,
        0.56,
        -wall + 0.18,
        x + dx,
        0.7,
        -wall + 0.2,
      ],
      0.01,
      6,
      0.05,
    );
  f.within({ at: [x1 - 0.12, top, z0 + 0.12] }, () => {
    f.turned([brass, brass], [0.05, 0, 0.045, 0.02, 0, 0.022], 14);
    f.pipe(brass, [0, 0.01, 0, 0, 0.5, 0, -0.2, 0.62, 0.22], 0.01, 7, 0.1);
    f.within({ at: [-0.2, 0.6, 0.22], turn: [0.35, 0, 0.2] }, () =>
      f.turned(
        [LAMP, 0x2e6b52, 0x2e6b52, 0x2e6b52],
        [0, 0.0, 0.07, -0.02, 0.1, -0.035, 0.06, 0.03, 0.0, 0.05],
        16,
      ),
    );
  });
  // A pair of dividers and a pencil, where they were put down.
  f.rod(brass, [x1 - 0.045, top + 0.014, z + 0.1], [x1 - 0.045, top + 0.014, z + 0.26], 0.004, 5);
  f.rod(brass, [x1 - 0.045, top + 0.014, z + 0.1], [x1 - 0.07, top + 0.014, z + 0.25], 0.004, 5);
  f.rod(accent, [x0 + 0.04, top + 0.014, z - 0.2], [x0 + 0.05, top + 0.014, z - 0.04], 0.005, 6);
}

/** Between the knobs of the two throttles, from the foot of the one to starboard. */
export const throttleKnobs = (): Triple => {
  const at = new Vector3(-0.045, 0, 0.17).applyMatrix4(LEVERS.clone().setPosition(0, 0, 0));
  return place([at.x, at.y, at.z]);
};

/** What moves on the bridge. */
function bridgeRig(rig: Rigging): void {
  const y = -0.13;
  rig.limb('column', 3, [DASH_X, y, 0], (f) => {
    f.turned([seal, seal, steel], [0.075, -0.02, 0.07, 0.05, 0.045, 0.06, 0.04, 0.09], 14, {
      turn: [0, 0, Math.PI / 2],
    });
    f.rod(steel, [0.35, -0.13, 0], [-0.53, 0.12, 0], 0.026, 10);
  });
  rig.limb('yoke', 3, [DASH_X - 0.54, y + 0.12, 0], yoke, 'column');
  for (const [name, z] of [
    ['throttle-port', -0.045],
    ['throttle-starboard', 0.045],
  ] as const) {
    const at = new Vector3(z, 0, -0.03).applyMatrix4(LEVERS);
    rig.limb(name, 3, [at.x, at.y, at.z], (f) => {
      f.on(LEVERS.clone().setPosition(0, 0, 0), () => {
        f.rod(steel, [0, 0, 0], [0, 0, 0.15], 0.009, 7);
        f.block(z < 0 ? 0xc23a22 : 0x4c9a68, [0.05, 0.05, 0.05], { at: [0, 0, 0.17] }, 0.018);
        f.block(steel, [0.09, 0.018, 0.018], { at: [0, 0, 0.17] }, 0.006);
      });
    });
  }
  rig.limb('card', 4, [DASH_X + 0.66, 0.265, 0], (f) => {
    f.turned(
      [seal, pale, pale, pale],
      [0, -0.03, 0.082, -0.012, 0.085, 0.004, 0.05, 0.014, 0, 0.02],
      20,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      f.beam(
        i ? seal : accent,
        [Math.cos(a) * 0.045, 0.017, Math.sin(a) * 0.045],
        [Math.cos(a) * 0.078, 0.009, Math.sin(a) * 0.078],
        i % 2 ? 0.004 : 0.01,
        0.003,
      );
    }
  });
  const spin = new Vector3(0, 0.012, 0.012).applyMatrix4(podTop(1));
  rig.limb('course', 3, [spin.x, spin.y, spin.z], (f) => {
    f.on(podTop(1).setPosition(0, 0, 0), () => {
      f.within({ turn: [Math.PI / 2, 0, 0] }, () =>
        f.turned(
          [brass, brass, seal, seal],
          [0.036, 0, 0.034, 0.03, 0.026, 0.034, 0.024, 0.04, 0, 0.04],
          14,
        ),
      );
      f.block(accent, [0.012, 0.05, 0.006], { at: [0, 0.035, 0.022] }, 0.002);
    });
  });
  const drop = new Vector3(0, 0.01, -0.02).applyMatrix4(podTop(-1));
  rig.limb('drop', 3, [drop.x, drop.y, drop.z], (f) => {
    f.on(podTop(-1).setPosition(0, 0, 0), () => {
      f.rod(steel, [0, 0, 0], [0, 0, 0.15], 0.009, 7);
      f.turned([seal, accent, accent], [0, -0.03, 0.026, -0.015, 0.026, 0.015, 0, 0.03], 12, {
        at: [0, 0, 0.17],
        turn: [0, 0, Math.PI / 2],
      });
      f.rod(accent, [-0.05, 0, 0.17], [0.05, 0, 0.17], 0.013, 8);
    });
  });
  // On the end of a spring: somebody who has crossed the plain has one of these looking ahead.
  rig.limb('charm', 4, [11.9, CEILING - 0.13, 0.52], (f) => {
    f.rod(seal, [0, 0, 0], [0, -0.16, 0], 0.003, 4);
    f.turned(
      [brass, accent, pale, accent],
      [0, -0.26, 0.026, -0.24, 0.035, -0.21, 0.02, -0.175, 0, -0.16],
      10,
    );
  });
}
/** A wheel with its top and its bottom cut away, two grips and a hub. */
function yoke(f: Slipway): void {
  const half = (side: 1 | -1) =>
    (
      [
        [0.02, 0],
        [0.06, -0.01],
        [0.13, -0.04],
        [0.185, -0.03],
        [0.205, 0.02],
        [0.21, 0.08],
        [0.2, 0.13],
        [0.175, 0.16],
      ] as const
    ).map(([z, y]): Knot => ({ at: [-0.02, y, z * side], up: [1, 0, 0] }));
  f.sweep((t) => (t > 0.5 ? seal : walnut), half(1), round(0.019, 9));
  f.sweep((t) => (t > 0.5 ? seal : walnut), half(-1), round(0.019, 9));
  f.block(slate, [0.05, 0.1, 0.13], { at: [-0.01, 0, 0] }, 0.02);
  f.turned([brass, accent, accent], [0.036, 0, 0.034, 0.012, 0.024, 0.014, 0, 0.014], 14, {
    at: [-0.034, 0.005, 0],
    turn: [0, 0, Math.PI / 2],
  });
  for (const side of [1, -1])
    f.block(accent, [0.03, 0.02, 0.022], { at: [-0.025, 0.155, side * 0.176] }, 0.006);
}

// ------------------------------------------------------------------------------------ Saloon

const saloonDress: Dress = { low: oak, rail: walnut, high: cream, over: pale, boarded: true };

/** The long room between the bridge and the passage: everything happens here. */
function saloonHome(f: Slipway): void {
  const dress = saloonDress;
  const [aft, fore] = [3.4, 9.2];
  lining(f, dress, aft, fore);
  bulkhead(f, dress, fore, -1, 1.5);
  bulkhead(f, dress, aft, 1, 0.65);
  reveal(f, walnut, { at: [9.35, 0, 0], half: 1.5, thick: 0.3 });
  reveal(f, walnut, { at: [3.25, 0, 0], half: 0.65, thick: 0.3 });
  for (const x of [3.62, 9.02]) rib(f, x, oak);
  for (const x of [4.9, 6.35, 7.8]) rib(f, x, oak, { from: WALL });
  boards(f, [aft - 0.15, fore + 0.3], width, 0xa07a50);
  rug(f, [4.9, 7.55], [-2.62, -0.75]);
  sofa(f);
  table(f);
  galley(f);
  tapes(f);
  bench(f);
  for (const side of [1, -1] as const) shelves(f, side);
  // The ceiling has a long raised light in it, with frosted glass and thin bars.
  f.block(oak, [4.7, 0.05, 0.92], { at: [6.3, CEILING - 0.02, 0] }, 0.018);
  f.block(pale, [4.58, 0.05, 0.8], { at: [6.3, CEILING - 0.032, 0] }, 0.012);
  for (let i = 0; i < 4; i++) {
    const x = 4.72 + i * 1.05;
    f.block(LAMP, [0.92, 0.02, 0.62], { at: [x, CEILING - 0.056, 0] }, 0.008);
    f.block(oak, [0.02, 0.03, 0.66], { at: [x, CEILING - 0.062, 0] }, 0.006);
    f.block(oak, [0.96, 0.03, 0.02], { at: [x, CEILING - 0.062, 0] }, 0.006);
  }
  for (const side of [1, -1]) for (const x of [4.25, 8.4]) dome(f, x, side * 2.3, 0.1);
  // Air comes in quietly through long slots.
  for (const side of [1, -1]) {
    f.block(oak, [5.3, 0.03, 0.16], { at: [6.3, CEILING - 0.008, side * 1.25] }, 0.01);
    for (const z of [-0.035, 0.035])
      f.block(seal, [5.2, 0.012, 0.03], { at: [6.3, CEILING - 0.024, side * 1.25 + z] }, 0.004);
  }
  // Pictures by the way out, straight after every storm because somebody sees to it.
  f.within({ at: [aft + 0.012, 0, 0], turn: [0, Math.PI / 2, 0] }, () => {
    picture(f, [-1.05, 0.78], [0.42, 0.32], 'sea');
    picture(f, [-1.55, 0.62], [0.26, 0.34], 'shell');
    picture(f, [-1.55, 1.02], [0.26, 0.2], 'boat');
    f.within({ at: [-2.05, 0.8, 0] }, () => {
      f.turned([walnut, brass, brass], [0.17, 0, 0.165, 0.03, 0.12, 0.034, 0, 0.034], 22, {
        turn: [Math.PI / 2, 0, 0],
      });
      dial(f, 0.115, { at: [0, 0, 0.038] });
    });
    extinguisher(f, { at: [0.95, -0.7, 0] });
  });
  backup(f, { at: [fore - 0.01, 1.38, -1.85], turn: [0, 0, Math.PI / 2] });
  backup(f, { at: [aft + 0.01, 1.38, 0.95], turn: [0, 0, -Math.PI / 2] });
}
/** A woven rug with a border, laid over the boards. */
function rug(f: Slipway, [x0, x1]: Pair, [z0, z1]: Pair): void {
  const [n, m] = [Math.round((z1 - z0) * 19), Math.round((x1 - x0) * 19)];
  f.sheet(
    (u, v) => {
      // Knots counted from the nearest edge, so that the pattern is the same at all four corners.
      const [i, j] = [Math.floor(Math.min(u, 1 - u) * n), Math.floor(Math.min(v, 1 - v) * m)];
      const edge = Math.min(i, j);
      if (edge < 1) return 0x7a3327;
      if (edge < 2) return 0xd9c9a0;
      if (edge < 4) return (i + j) % 3 ? 0x7a3327 : 0xd9a24a;
      if (edge < 5) return 0xd9c9a0;
      const [a, b] = [Math.abs(i - Math.floor(n / 2) + 1), Math.abs(((j + 4) % 14) - 7)];
      const step = a + b;
      if (step < 2) return 0xd9a24a;
      if (step < 4) return 0xd9c9a0;
      if (step < 7) return 0x9e4632;
      if (step === 8) return 0xd9c9a0;
      return (a + 2 * b) % 11 === 3 ? 0x9e4632 : 0x2f4b58;
    },
    n,
    m,
    (u, v) => [mixed(x0, x1, v), FLOOR + 0.012, mixed(z0, z1, u)],
  );
  for (const [x, out] of [
    [x0, -0.05],
    [x1, 0.05],
  ] as const)
    for (let z = z0 + 0.02; z < z1; z += 0.045) {
      const [a, b] = [Math.min(x, x + out), Math.max(x, x + out)];
      const y = FLOOR + 0.007;
      f.quad([a, y, z], [a, y, z + 0.014], [b, y, z + 0.014], [b, y, z], [0xd9c9a0]);
    }
}
/** Something in a frame. X and Y are on the wall, and +Z is out of it. */
function picture(
  f: Slipway,
  [x, y]: Pair,
  [w, h]: Pair,
  of: 'sea' | 'shell' | 'boat' | 'face',
): void {
  f.within({ at: [x, y, 0] }, () => {
    for (const side of [1, -1]) {
      f.block(walnut, [w + 0.05, 0.028, 0.03], { at: [0, side * (h / 2 + 0.01), 0.012] }, 0.008);
      f.block(walnut, [0.028, h, 0.03], { at: [side * (w / 2 + 0.01), 0, 0.012] }, 0.008);
    }
    f.block(0xf1ead6, [w, h, 0.012], { at: [0, 0, 0.004] }, 0.001);
    const [a, b] = [w * 0.78, h * 0.76];
    const z = 0.0115;
    const wash = (x0: number, x1: number, y0: number, y1: number, tint: number) =>
      f.quad(
        [x0 * a, y0 * b, z],
        [x1 * a, y0 * b, z],
        [x1 * a, y1 * b, z],
        [x0 * a, y1 * b, z],
        [tint],
      );
    if (of === 'sea') {
      wash(-0.5, 0.5, -0.5, -0.08, 0x2d6b78);
      wash(-0.5, 0.5, -0.08, 0.5, 0xe9b98c);
      f.turned(0xf6e3b8, [0.05, 0, 0, 0.001], 16, {
        at: [0.05, 0.02, z + 0.001],
        turn: [Math.PI / 2, 0, 0],
      });
      f.quad(
        [-0.5 * a, -0.08 * b, z + 0.002],
        [-0.1 * a, -0.08 * b, z + 0.002],
        [-0.2 * a, 0.12 * b, z + 0.002],
        [-0.38 * a, 0.2 * b, z + 0.002],
        [0x4c5b58],
      );
    } else if (of === 'boat') {
      wash(-0.5, 0.5, -0.5, 0.5, 0x3d6f80);
      f.quad(
        [-0.3 * a, -0.2 * b, z + 0.001],
        [0.25 * a, -0.2 * b, z + 0.001],
        [0.35 * a, 0.0, z + 0.001],
        [-0.36 * a, 0.0, z + 0.001],
        [ivory],
      );
      f.quad(
        [-0.08 * a, 0, z + 0.001],
        [0.1 * a, 0, z + 0.001],
        [0.07 * a, 0.24 * b, z + 0.001],
        [-0.07 * a, 0.24 * b, z + 0.001],
        [accent],
      );
    } else if (of === 'face') {
      wash(-0.5, 0.5, -0.5, 0.5, 0x9cb0a4);
      f.turned(0xc98f6a, [0.055, 0, 0, 0.002], 14, { at: [0, 0.03, z], turn: [Math.PI / 2, 0, 0] });
      f.quad(
        [-0.34 * a, -0.5 * b, z + 0.001],
        [0.34 * a, -0.5 * b, z + 0.001],
        [0.16 * a, -0.1 * b, z + 0.001],
        [-0.16 * a, -0.1 * b, z + 0.001],
        [cloth],
      );
    } else {
      wash(-0.5, 0.5, -0.5, 0.5, 0xe6dcc0);
      for (let i = 0; i < 9; i++) {
        const t = -1.1 + (i / 8) * 2.2;
        f.beam(
          i % 2 ? 0xb0573c : 0xd58a62,
          [0, -0.28 * b, z + 0.002],
          [Math.sin(t) * 0.36 * a, (-0.28 + Math.cos(t) * 0.6) * b, z + 0.002],
          0.016,
          0.002,
          [0, 0, 1],
        );
      }
    }
  });
}
function sofa(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.sofa;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(seal, [w - 0.1, 0.08, d - 0.12], { at: [x, FLOOR + 0.04, z - 0.03] }, 0.01);
  f.block(oak, [w, 0.2, d - 0.03], { at: [x, FLOOR + 0.18, z] }, 0.02);
  f.within({ at: [x, 0, z1 - 0.015] }, () => {
    front(f, 0xb8925f, [-w / 2 + 0.05, w / 2 - 0.05], [FLOOR + 0.1, FLOOR + 0.27], 4, 1, 'cup');
  });
  const n = 4;
  const each = (w - 0.3) / n;
  for (let i = 0; i < n; i++) {
    const at = x0 + 0.15 + (i + 0.5) * each;
    cushion(
      f,
      cloth,
      [each - 0.012, 0.21, d - 0.22],
      { at: [at, top - 0.09, z + 0.07] },
      { square: 7, piping: 0x26424f, sides: 24 },
    );
    cushion(
      f,
      cloth,
      [each - 0.012, 0.2, 0.5],
      { at: [at, top + 0.2, z0 + 0.2], turn: [1.36, 0, 0] },
      { square: 6, piping: 0x26424f, sides: 24 },
    );
    f.stud(accent, 0.016, { at: [at, top + 0.22, z0 + 0.305], turn: [1.36, 0, 0] });
  }
  for (const side of [1, -1]) {
    f.block(oak, [0.13, 0.42, d - 0.02], { at: [x + side * (w / 2 - 0.065), top - 0.03, z] }, 0.03);
    cushion(
      f,
      leather,
      [0.13, 0.07, d - 0.14],
      { at: [x + side * (w / 2 - 0.065), top + 0.2, z + 0.02] },
      { square: 6, sides: 18 },
    );
  }
  cushion(
    f,
    accent,
    [0.42, 0.14, 0.4],
    { at: [x0 + 0.45, top + 0.2, z0 + 0.4], turn: [1.12, 0, 0.18] },
    { square: 4, piping: pale },
  );
  cushion(
    f,
    0xe8dcc0,
    [0.38, 0.13, 0.36],
    { at: [x0 + 0.78, top + 0.17, z0 + 0.42], turn: [1.05, 0, -0.22] },
    { square: 4, piping: 0x9e4632 },
  );
  cushion(
    f,
    0x5d8a86,
    [0.42, 0.14, 0.4],
    { at: [x1 - 0.48, top + 0.19, z0 + 0.4], turn: [1.1, 0, -0.12] },
    { square: 4, piping: pale },
  );
  // A blanket over the arm, that has been slept under.
  f.sheet(
    (_u, v) =>
      Math.floor(v * 14) % 5 === 1 ? accent : Math.floor(v * 14) % 5 === 3 ? 0x7a3327 : 0xe3d6b6,
    8,
    14,
    (u, v) => {
      const across = mixed(-0.42, 0.42, v);
      const over = Math.max(0, Math.abs(across) - 0.075);
      return [
        x1 - 0.065 + Math.sign(across) * Math.min(Math.abs(across), 0.08 + 0.02 * Math.sin(u * 9)),
        top + 0.245 - over * 0.98 - 0.006 * Math.sin(u * 14 + v * 5),
        mixed(z + 0.36, z - 0.16, u) + 0.015 * Math.sin(v * 8),
      ];
    },
  );
}
function table(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.table;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  const rim = evenly(0, 1, 32)
    .slice(0, -1)
    .map((t): Pair => {
      const a = t * Math.PI * 2;
      const p = (value: number) => Math.sign(value) * Math.abs(value) ** 0.5;
      return [(p(Math.cos(a)) * w) / 2, (p(Math.sin(a)) * d) / 2];
    });
  cutout(f, oak, rim, 0.045, { at: [x, top - 0.024, z], turn: [-Math.PI / 2, 0, 0] }, walnut);
  // Three planks of a darker wood let into the top, and a rail that keeps plates on it at sea.
  for (const dz of [-0.2, 0, 0.2])
    f.block(0x916b45, [w - 0.3, 0.004, 0.17], { at: [x, top, z + dz] }, 0.001);
  f.sweep(
    brass,
    rim.map(([px, pz]): Knot => ({
      at: [x + px * 0.985, top + 0.028, z - pz * 0.97],
      up: [0, 1, 0],
    })),
    round(0.008, 6),
    true,
  );
  for (const [i, [px, pz]] of rim.entries())
    if (i % 4 === 0)
      f.rod(
        brass,
        [x + px * 0.985, top, z - pz * 0.97],
        [x + px * 0.985, top + 0.028, z - pz * 0.97],
        0.006,
        5,
      );
  for (const dx of [-0.5, 0.5])
    f.turned(
      [seal, slate, brass, slate, slate],
      [
        0.17,
        FLOOR,
        0.16,
        FLOOR + 0.03,
        0.05,
        FLOOR + 0.06,
        0.042,
        top - 0.14,
        0.05,
        top - 0.12,
        0.15,
        top - 0.045,
      ],
      16,
      { at: [x + dx, 0, z] },
    );
  // What was left on it this morning.
  mug(f, [x - 0.62, top + 0.003, z + 0.12], accent, 0.6);
  mug(f, [x + 0.58, top + 0.003, z - 0.14], cloth, -1.2);
  f.within({ at: [x + 0.62, top + 0.003, z + 0.16], turn: [0, 0.4, 0] }, () => {
    f.block(0x8c3b2e, [0.17, 0.02, 0.23], { at: [0, 0.011, 0] }, 0.005);
    f.block(0xefe6cf, [0.16, 0.012, 0.22], { at: [0.004, 0.011, 0] }, 0.002);
    f.block(0x2f4d5b, [0.15, 0.018, 0.2], { at: [0.0, 0.03, 0.005], turn: [0, 0.35, 0] }, 0.005);
  });
  f.within({ at: [x - 0.6, top + 0.003, z - 0.18] }, () => {
    f.turned(
      [0xc7a66d, 0xc7a66d, 0x8d6b3d, 0x8d6b3d],
      [0, 0, 0.09, 0.004, 0.15, 0.06, 0.14, 0.06, 0, 0.012],
      18,
    );
    for (const [px, pz, tint] of [
      [0.03, 0.03, 0xd8572a],
      [-0.05, 0.02, 0xd9a428],
      [0.0, -0.05, 0x9db04a],
    ] as const)
      cushion(f, tint, [0.08, 0.075, 0.08], { at: [px, 0.05, pz] }, { square: 2, sides: 10 });
  });
}
function mug(f: Slipway, at: Triple, tint: number, turn: number): void {
  f.within({ at, turn: [0, turn, 0] }, () => {
    f.turned(
      [tint, tint, pale, 0x3a2418],
      [0.032, 0, 0.038, 0.01, 0.038, 0.088, 0.032, 0.088, 0.031, 0.07, 0, 0.07],
      12,
    );
    f.pipe(
      tint,
      [0.036, 0.07, 0, 0.066, 0.066, 0, 0.066, 0.026, 0, 0.036, 0.02, 0],
      0.006,
      6,
      0.016,
    );
  });
}
/** Two rings, an oven that swings, a sink and somewhere to put things. */
function galley(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.galley;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(seal, [w - 0.06, 0.1, d - 0.1], { at: [x, FLOOR + 0.05, z + 0.04] }, 0.01);
  f.block(
    walnut,
    [w - 0.02, top - FLOOR - 0.15, d - 0.05],
    { at: [x, (top + FLOOR) / 2 + 0.03, z + 0.02] },
    0.015,
  );
  f.block(0xe6e0cf, [w, 0.05, d + 0.02], { at: [x, top - 0.025, z] }, 0.016);
  f.block(brass, [w - 0.02, 0.012, 0.012], { at: [x, top - 0.026, z0 - 0.012] }, 0.004);
  f.within({ at: [0, 0, z0 + 0.03], turn: [0, Math.PI, 0] }, () => {
    front(f, 0x87a093, [-x1 + 0.03, -x0 - 1.62], [FLOOR + 0.12, -0.12], 1, 3, 'cup');
    front(f, 0x87a093, [-x0 - 0.78, -x0 - 0.03], [FLOOR + 0.12, -0.12], 2, 1, 'ring');
    // The oven hangs in gimbals, so that nothing slops over at sea.
    f.within({ at: [-x0 - 1.2, -0.42, 0] }, () => {
      f.block(seal, [0.8, 0.72, 0.02], {}, 0.01);
      f.block(ivory, [0.66, 0.54, 0.06], { at: [0, -0.03, 0.015] }, 0.03);
      f.block(0x141d21, [0.44, 0.26, 0.01], { at: [0, -0.06, 0.046] }, 0.004);
      f.block(0xff9a4a, [0.36, 0.05, 0.004], { at: [0, -0.14, 0.05] }, 0.001);
      f.pipe(
        brass,
        [-0.26, 0.14, 0.04, -0.26, 0.14, 0.09, 0.26, 0.14, 0.09, 0.26, 0.14, 0.04],
        0.01,
        7,
        0.03,
      );
      for (const dx of [-0.21, -0.07, 0.07, 0.21])
        f.turned([seal, seal, pale], [0.024, 0, 0.02, 0.022, 0, 0.024], 10, {
          at: [dx, 0.2, 0.044],
          turn: [Math.PI / 2, 0, 0],
        });
      for (const side of [1, -1])
        f.turned(brass, [0.03, 0, 0.026, 0.02, 0, 0.022], 10, {
          at: [side * 0.36, 0.1, 0.012],
          turn: [Math.PI / 2, 0, 0],
        });
    });
  });
  // The hob: two rings, a rail to keep pots on them, a kettle and something that has been on all day.
  const hx = x0 + 1.2;
  f.block(0x20292d, [0.7, 0.014, 0.44], { at: [hx, top + 0.006, z] }, 0.005);
  for (const dx of [-0.17, 0.17]) {
    f.turned([seal, steel, 0x3a2620], [0.13, 0, 0.125, 0.01, 0.1, 0.012, 0, 0.008], 18, {
      at: [hx + dx, top + 0.013, z],
    });
    f.hoop(0x9e3a1f, 0.06, 0.006, 16, { at: [hx + dx, top + 0.023, z], turn: [Math.PI / 2, 0, 0] });
  }
  for (const dz of [-0.23, 0.23])
    f.pipe(
      steel,
      [
        hx - 0.36,
        top,
        z + dz,
        hx - 0.36,
        top + 0.07,
        z + dz,
        hx + 0.36,
        top + 0.07,
        z + dz,
        hx + 0.36,
        top,
        z + dz,
      ],
      0.007,
      6,
      0.03,
    );
  f.within({ at: [hx - 0.17, top + 0.022, z], turn: [0, 0.7, 0] }, () => {
    f.turned(
      [accent, accent, accent, accent, seal],
      [0.09, 0, 0.115, 0.03, 0.11, 0.1, 0.06, 0.15, 0.03, 0.156, 0, 0.18],
      18,
    );
    f.pipe(accent, [0.1, 0.05, 0, 0.16, 0.09, 0, 0.18, 0.14, 0], 0.014, 7, 0.04);
    f.pipe(walnut, [-0.08, 0.13, 0, -0.07, 0.24, 0, 0.07, 0.24, 0, 0.08, 0.13, 0], 0.009, 6, 0.05);
  });
  f.within({ at: [hx + 0.17, top + 0.022, z] }, () => {
    f.turned(
      [steel, steel, steel, 0x8c4a26],
      [0.1, 0, 0.115, 0.012, 0.115, 0.15, 0.106, 0.15, 0.104, 0.11, 0, 0.115],
      20,
    );
    for (const s of [1, -1])
      f.pipe(
        seal,
        [s * 0.11, 0.12, -0.03, s * 0.15, 0.12, -0.03, s * 0.15, 0.12, 0.03, s * 0.11, 0.12, 0.03],
        0.007,
        5,
        0.02,
      );
    f.rod(oak, [0.03, 0.1, 0.02], [0.13, 0.3, 0.06], 0.007, 6);
  });
  // The sink, with a tap that has to be pumped, and a board with a loaf on it.
  const sx = x0 + 0.42;
  f.block(steel, [0.5, 0.01, 0.4], { at: [sx, top + 0.003, z] }, 0.004);
  f.turned(
    [0x55636a, 0x55636a, 0x55636a],
    [0, top - 0.15, 0.12, top - 0.14, 0.165, top - 0.02, 0.17, top + 0.01],
    20,
    { at: [sx, 0, z] },
  );
  f.turned(steel, [0.166, top + 0.008, 0.17, top + 0.014, 0.18, top + 0.008], 20, {
    at: [sx, 0, z],
  });
  f.pipe(
    brass,
    [
      sx - 0.12,
      top,
      z + 0.24,
      sx - 0.12,
      top + 0.26,
      z + 0.24,
      sx - 0.06,
      top + 0.28,
      z + 0.06,
      sx - 0.06,
      top + 0.22,
      z + 0.05,
    ],
    0.013,
    8,
    0.07,
  );
  f.rod(brass, [sx + 0.12, top, z + 0.24], [sx + 0.12, top + 0.12, z + 0.24], 0.014, 8);
  f.pipe(brass, [sx + 0.12, top + 0.11, z + 0.24, sx + 0.12, top + 0.16, z + 0.1], 0.008, 6);
  // Along the back, under the window: what is used every day.
  const back = z1 - 0.12;
  for (const [i, tint] of [0xc9a227, 0x8c3b2e, 0x4d6b50, 0xe8dcc0].entries())
    jar(f, [x0 + 0.72 + i * 0.105, top, back], 0.045, 0.15 - i * 0.012, tint, oak);
  f.within({ at: [x0 + 1.75, top, back - 0.02] }, () => {
    f.turned([0x9e5a3c, 0x9e5a3c, 0x5a3a26], [0.05, 0, 0.07, 0.1, 0.075, 0.1, 0, 0.09], 12);
    plant(f, [0, 0.09, 0], 0.17, 13, 0.35, 0x5f8f4c);
  });
}
/** A machine that plays reels of tape, in a wooden case with a glass over its needles. */
function tapes(f: Slipway): void {
  const top = built.galley[3];
  f.within({ at: [5.7, top, 3.4], turn: [0, Math.PI, 0] }, () => {
    f.block(walnut, [0.42, 0.44, 0.2], { at: [0, 0.225, 0] }, 0.018);
    f.block(0xcfc9b8, [0.38, 0.4, 0.02], { at: [0, 0.225, 0.098] }, 0.008);
    f.block(0x141d21, [0.12, 0.07, 0.01], { at: [-0.09, 0.09, 0.108] }, 0.003);
    f.block(0x141d21, [0.12, 0.07, 0.01], { at: [0.06, 0.09, 0.108] }, 0.003);
    for (const x of [-0.09, 0.06]) {
      f.block(LAMP, [0.105, 0.052, 0.003], { at: [x, 0.092, 0.113] }, 0.001);
      f.rod(accent, [x + 0.01, 0.07, 0.116], [x + 0.03, 0.112, 0.116], 0.0015, 4);
    }
    for (let i = 0; i < 5; i++)
      f.block(
        i === 2 ? accent : seal,
        [0.034, 0.018, 0.02],
        { at: [-0.11 + i * 0.045, 0.036, 0.11] },
        0.004,
      );
    f.turned([seal, steel], [0.02, 0, 0.017, 0.02, 0, 0.021], 12, {
      at: [0.155, 0.08, 0.108],
      turn: [Math.PI / 2, 0, 0],
    });
    f.block(slate, [0.09, 0.05, 0.03], { at: [0, 0.16, 0.112] }, 0.008);
  });
  // A few reels in their boxes beside it.
  for (const [i, tint] of [0x9e4632, 0xd8c8a4, 0x2f4d5b, 0xc9a227, 0x5d8a86].entries())
    f.block(
      tint,
      [0.026, 0.17, 0.17],
      { at: [5.46 - i * 0.029, top + 0.086, 3.56], turn: [0, 0, i === 4 ? 0.14 : 0] },
      0.004,
    );
}
/** Somewhere to sit with a book and look out, with the books under it. */
function bench(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.window_bench;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(seal, [w - 0.06, 0.06, d - 0.1], { at: [x, FLOOR + 0.03, z + 0.03] }, 0.01);
  f.block(oak, [w, 0.035, d], { at: [x, top - 0.13, z] }, 0.012);
  f.block(oak, [w, 0.035, d], { at: [x, FLOOR + 0.075, z] }, 0.012);
  f.block(walnut, [w - 0.02, 0.3, 0.03], { at: [x, FLOOR + 0.21, z + 0.1] }, 0.004);
  const cells = 4;
  for (let i = 0; i <= cells; i++)
    f.block(
      oak,
      [0.032, 0.3, d - 0.02],
      { at: [x0 + 0.016 + (i * (w - 0.032)) / cells, FLOOR + 0.21, z] },
      0.008,
    );
  f.within({ at: [0, FLOOR + 0.094, z + 0.08], turn: [0, Math.PI, 0] }, () => {
    for (const i of [0, 1, 3]) {
      const from = -x1 + 0.05 + (i * w) / cells;
      books(f, from, from + w / cells - (i === 1 ? 0.24 : 0.09), 0.24, 0.3);
    }
    const at = -x1 + (2.5 * w) / cells;
    f.within({ at: [at, 0, 0.18] }, () => {
      f.block(0xb99a6a, [0.44, 0.17, 0.26], { at: [0, 0.09, 0] }, 0.03);
      for (let k = 0; k < 6; k++)
        f.block(0x9c7d50, [0.45, 0.012, 0.27], { at: [0, 0.03 + k * 0.026, 0] }, 0.004);
      f.pipe(
        leather,
        [-0.06, 0.12, 0.13, -0.05, 0.14, 0.16, 0.05, 0.14, 0.16, 0.06, 0.12, 0.13],
        0.008,
        5,
        0.03,
      );
    });
  });
  const n = 3;
  for (let i = 0; i < n; i++)
    cushion(
      f,
      0x9e4632,
      [w / n - 0.012, 0.15, d - 0.06],
      { at: [x0 + ((i + 0.5) * w) / n, top - 0.05, z] },
      { square: 8, piping: 0xe8dcc0, sides: 24 },
    );
  cushion(
    f,
    0xe8dcc0,
    [0.44, 0.15, 0.42],
    { at: [x1 - 0.2, top + 0.19, z + 0.05], turn: [0, 0, 1.2] },
    { square: 4, piping: accent },
  );
  cushion(
    f,
    cloth,
    [0.4, 0.14, 0.38],
    { at: [x1 - 0.42, top + 0.15, z + 0.12], turn: [0.1, 0.3, 0.95] },
    { square: 4, piping: pale },
  );
  // A book left open on its face, and half a cup of something.
  f.within({ at: [x - 0.35, top + 0.04, z - 0.08], turn: [0, 0.5, 0] }, () => {
    for (const s of [1, -1])
      f.block(
        0x4d6b50,
        [0.13, 0.008, 0.19],
        { at: [s * 0.058, 0.018, 0], turn: [0, 0, -s * 0.28] },
        0.003,
      );
  });
}
/** Shelves on the forward wall, with rails that hold everything in. */
function shelves(f: Slipway, side: 1 | -1): void {
  const [z0, z1] = [1.72, 3.42];
  const across = z1 - z0;
  // On this wall +Z of the shelf is aft, and X runs across her.
  f.within({ at: [9.185, 0, (side * (z0 + z1)) / 2], turn: [0, -Math.PI / 2, 0] }, () => {
    const levels = [0.12, 0.5, 0.88, 1.26];
    f.block(0x8b6844, [across, 1.16, 0.02], { at: [0, 0.69, 0.008] }, 0.004);
    for (const s of [1, -1])
      f.block(oak, [0.034, 1.2, 0.27], { at: [s * (across / 2), 0.69, 0.13] }, 0.012);
    for (const [i, y] of levels.entries()) {
      f.block(oak, [across, 0.028, 0.27], { at: [0, y, 0.13] }, 0.009);
      if (i < 3)
        f.rod(brass, [-across / 2, y + 0.075, 0.255], [across / 2, y + 0.075, 0.255], 0.006, 6);
    }
    const on = (i: number, work: () => void) =>
      f.within({ at: [0, (levels[i] ?? 0) + 0.014, 0.02] }, work);
    on(0, () => {
      books(f, -across / 2 + 0.03, side > 0 ? 0.25 : -0.1, 0.3, 0.22);
      for (let k = 0; k < 4; k++)
        jar(
          f,
          [(side > 0 ? 0.36 : 0.05) + k * 0.14, 0, 0.12],
          0.055,
          0.2,
          [0x6f9f8f, 0xc77b3c, 0x7b5a80, 0xd6c27a][k] ?? pale,
          brass,
        );
      if (side < 0) books(f, 0.6, across / 2 - 0.03, 0.29, 0.22);
    });
    on(1, () => {
      if (side > 0) {
        model(f, { at: [-0.32, 0, 0.13] });
        books(f, 0.2, across / 2 - 0.03, 0.3, 0.22);
      } else {
        books(f, -across / 2 + 0.03, 0.05, 0.31, 0.22);
        globe(f, { at: [0.42, 0, 0.13] });
      }
    });
    on(2, () => {
      if (side > 0) books(f, -across / 2 + 0.03, 0.2, 0.29, 0.22);
      else
        for (let k = 0; k < 5; k++)
          jar(
            f,
            [-0.66 + k * 0.15, 0, 0.12],
            0.058,
            0.23 - (k % 3) * 0.03,
            [0xd6c27a, 0x8fb7a2, 0xb5583a, 0xe5d7b2, 0x55808c][k] ?? pale,
            oak,
          );
      // Shells and a stone that had a hole in it already.
      for (const [k, tint] of [0xe7cdb0, 0xd49a7c, 0xf1e6d2].entries()) {
        const x = (side > 0 ? 0.38 : 0.3) + k * 0.16;
        f.within({ at: [x, 0, 0.13], turn: [0, k, 0] }, () => {
          f.turned(
            [tint, shadeOf(tint, 0.85), tint, shadeOf(tint, 0.9), tint],
            [0.02, 0, 0.055, 0.015, 0.048, 0.035, 0.038, 0.05, 0.022, 0.075, 0, 0.1],
            11,
            { turn: [0.4, 0, 0.5], at: [0, 0.02, 0] },
          );
        });
      }
    });
  });
}
/** A little ship of their own first boat, on a stand. */
function model(f: Slipway, placing: Placing): void {
  f.within(placing, () => {
    f.block(walnut, [0.34, 0.02, 0.1], { at: [0, 0.01, 0] }, 0.006);
    for (const x of [-0.1, 0.1]) f.rod(brass, [x, 0.02, 0], [x, 0.07, 0], 0.005, 6);
    f.sheet(
      (_u, v) => (v > 0.7 ? oak : 0x9e4632),
      16,
      6,
      (u, v) => {
        const t = mixed(-1, 1, u);
        const beam = 0.05 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6));
        const a = (v - 0.5) * Math.PI;
        return [
          t * 0.19,
          0.12 - Math.cos(a) * 0.05 * (1 - 0.3 * t * t) + 0.01 * t * t,
          Math.sin(a) * beam,
        ];
      },
    );
    f.block(ivory, [0.09, 0.03, 0.05], { at: [-0.03, 0.135, 0] }, 0.008);
    f.rod(oak, [0.05, 0.11, 0], [0.05, 0.3, 0], 0.004, 5);
    f.sheet(pale, 4, 4, (u, v) => [
      mixed(0.045, -0.13 * (1 - v * 0.85), u),
      0.14 + v * 0.15,
      0.02 * Math.sin(u * Math.PI),
    ]);
    f.sheet(pale, 4, 4, (u, v) => [
      mixed(-0.13 * (1 - v * 0.85), 0.045, u),
      0.14 + v * 0.15,
      0.02 * Math.sin(u * Math.PI),
    ]);
    f.sheet(0xe0cfa8, 3, 3, (u, v) => [
      mixed(0.17 * (1 - v), 0.055, u),
      0.13 + v * 0.13,
      0.012 * Math.sin(u * Math.PI),
    ]);
  });
}
function globe(f: Slipway, placing: Placing): void {
  f.within(placing, () => {
    f.turned([walnut, brass], [0.075, 0, 0.07, 0.018, 0.012, 0.025, 0.01, 0.055, 0, 0.055], 14);
    f.within({ at: [0, 0.16, 0], turn: [0, 0.6, 0.4] }, () => {
      f.sheet(
        (u, v) =>
          Math.sin(u * 17 + Math.sin(v * 9) * 2) + Math.sin(v * 13 + u * 5) > 0.65 &&
          v > 0.12 &&
          v < 0.88
            ? 0xb79a5f
            : 0x3f7c8a,
        20,
        12,
        (u, v) => {
          const [a, b] = [-u * Math.PI * 2, (v - 0.5) * Math.PI];
          return [
            Math.cos(a) * Math.cos(b) * 0.095,
            Math.sin(b) * 0.095,
            Math.sin(a) * Math.cos(b) * 0.095,
          ];
        },
      );
      f.hoop(brass, 0.108, 0.005, 24, {});
    });
  });
}

/** What swings, spins and slides in the saloon. */
function saloonRig(rig: Rigging): void {
  for (const side of [1, -1] as const)
    rig.limb(side > 0 ? 'saloon-right' : 'saloon-left', 4, [9.35, FLOOR, side * 0.75], (f) => {
      slidingDoor(f, 0.755, side > 0 ? 'right' : 'left');
    });
  rig.limb('passage', 2, [3.25, FLOOR, 0], (f) => {
    tightDoor(f, 0.65, 1);
  });
  // A lamp over the table, on a long flex.
  const [x0, x1, , , z0, z1] = built.table;
  rig.limb('lamp', 4, [(x0 + x1) / 2, CEILING - 0.02, (z0 + z1) / 2], (f) => {
    f.turned([brass, brass], [0, -0.03, 0.045, -0.02, 0.05, 0.02, 0, 0.02], 12);
    f.rod(seal, [0, -0.02, 0], [0, -0.62, 0], 0.005, 5);
    f.turned(
      [LAMP, LAMP, 0x9e4632, 0x9e4632, 0x9e4632, brass, brass],
      [
        0, -0.83, 0.05, -0.81, 0.17, -0.795, 0.215, -0.8, 0.2, -0.76, 0.09, -0.655, 0.03, -0.63, 0,
        -0.6,
      ],
      22,
    );
  });
  cups(rig);
  rig.limb('trailing', 4, [8.55, CEILING - 0.03, 3.05], (f) => {
    for (const a of [0, 2.1, 4.2])
      f.rod(0xd9c9a0, [0, 0, 0], [Math.cos(a) * 0.11, -0.42, Math.sin(a) * 0.11], 0.003, 4);
    f.turned(
      [0xb5674a, 0xb5674a, 0xc77d5c, 0x3a2a1e],
      [0, -0.58, 0.07, -0.58, 0.115, -0.45, 0.125, -0.42, 0.11, -0.42, 0, -0.44],
      14,
    );
    plant(f, [0, -0.45, 0], 0.34, 22, 1.55, 0x5d9150);
  });
  for (const [name, x] of [
    ['reel-left', 5.8],
    ['reel-right', 5.6],
  ] as const)
    rig.limb(name, 4, [x, built.galley[3] + 0.31, 3.285], (f) => {
      f.within({ turn: [-Math.PI / 2, 0, 0] }, () => {
        f.turned([0x3a2418, 0x3a2418], [0.058, -0.002, 0.058, 0.008, 0, 0.008], 20);
        f.turned([steel, seal], [0.02, 0.008, 0.018, 0.018, 0, 0.018], 10);
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3;
          f.block(
            steel,
            [0.075, 0.004, 0.03],
            { at: [Math.cos(a) * 0.05, 0.011, Math.sin(a) * 0.05], turn: [0, -a, 0] },
            0.001,
          );
        }
        f.hoop(steel, 0.086, 0.005, 22, { at: [0, 0.011, 0], turn: [Math.PI / 2, 0, 0] });
      });
    });
}
/** Cups on hooks, from a rail over the galley. */
function cups(rig: Rigging): void {
  for (let i = 0; i < 4; i++) {
    const x = 3.98 + i * 0.13;
    rig.limb(`cup-${String(i)}`, 4, [x, 1.31, inner(x, 1.31) - 0.07], (f) => {
      f.pipe(brass, [0, 0.03, 0.07, 0, 0.03, 0, 0, 0, 0], 0.005, 5, 0.02);
      f.within({ at: [0, -0.05, 0], turn: [0, 0, 1.35] }, () => {
        mug(f, [-0.055, -0.045, 0], [accent, 0xe8dcc0, 0x5d8a86, 0xc9a227][i] ?? pale, 0);
      });
    });
  }
}
/** One leaf of a door inside the ship: wood, with a round light in it. It stands at its own middle. */
function slidingDoor(
  f: Slipway,
  half: number,
  way: 'left' | 'right' | 'none',
  tint = 0xc49c6c,
): void {
  const h = 2.08;
  f.block(tint, [0.05, h, half * 2], { at: [0, h / 2 + 0.01, 0] }, 0.014);
  const s = way === 'left' ? 1 : -1;
  for (const face of [1, -1])
    f.within({ at: [face * 0.026, 0, 0], scale: [face, 1, 1] }, () => {
      f.block(shadeOf(tint, 0.86), [0.014, 0.72, half * 2 - 0.26], { at: [0, 0.46, 0] }, 0.006);
      f.within({ at: [0, 1.52, 0], turn: [0, 0, -Math.PI / 2] }, () => {
        f.turned(
          [brass, brass, 0x35606b, 0x35606b],
          [0.21, 0, 0.2, 0.018, 0.16, 0.02, 0.155, 0.004, 0, 0.004],
          22,
        );
      });
      f.block(accent, [0.008, 0.03, half * 2 - 0.04], { at: [0, 0.95, 0] }, 0.002);
      f.block(brass, [0.018, 0.2, 0.05], { at: [0.004, 1.05, s * (half - 0.09)] }, 0.008);
      f.block(seal, [0.012, 0.12, 0.022], { at: [0.012, 1.05, s * (half - 0.09)] }, 0.004);
    });
  for (const side of [1, -1])
    f.block(seal, [0.034, h, 0.016], { at: [0, h / 2 + 0.01, side * (half + 0.004)] }, 0.005);
}
/** A door that holds the sea back: ivory steel with ribs, dogs and a window as thick as a fist. */
function tightDoor(f: Slipway, half: number, way: 1 | -1): void {
  const h = 2.08;
  f.block(ivory, [0.075, h, half * 2], { at: [0, h / 2 + 0.01, 0] }, 0.03);
  for (const face of [1, -1])
    f.within({ at: [face * 0.038, 0, 0], scale: [face, 1, 1] }, () => {
      for (const y of [0.3, 0.95, 2.0])
        f.block(0xd6ccb0, [0.03, 0.07, half * 2 - 0.1], { at: [0, y, 0] }, 0.012);
      f.block(accent, [0.012, 0.13, half * 2 - 0.02], { at: [0, 1.12, 0] }, 0.003);
      f.within({ at: [0, 1.56, 0], turn: [0, 0, -Math.PI / 2] }, () => {
        f.turned(
          [slate, slate, brass, 0x35606b],
          [0.24, 0, 0.23, 0.03, 0.185, 0.034, 0.17, 0.012, 0, 0.008],
          22,
        );
        for (let i = 0; i < 8; i++)
          f.stud(steel, 0.013, {
            at: [Math.cos(i * 0.785) * 0.207, 0.032, Math.sin(i * 0.785) * 0.207],
          });
      });
      f.within({ at: [0.02, 0.66, way * 0.05], turn: [0, 0, -Math.PI / 2] }, () => {
        f.hoop(slate, 0.13, 0.014, 20, { at: [0, 0.06, 0], turn: [Math.PI / 2, 0, 0] });
        f.rod(steel, [0, -0.02, 0], [0, 0.07, 0], 0.022, 8);
        for (const a of [0.3, 1.35, 2.4])
          f.rod(
            slate,
            [Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13],
            [-Math.cos(a) * 0.13, 0.06, -Math.sin(a) * 0.13],
            0.009,
            5,
          );
      });
      f.rod(steel, [0.02, 0.66, -half + 0.05], [0.02, 0.66, half - 0.05], 0.014, 6);
    });
  for (const side of [1, -1])
    f.block(seal, [0.05, h, 0.018], { at: [0, h / 2 + 0.01, side * (half + 0.004)] }, 0.006);
}

// ------------------------------------------------------------------------ Along the passage

const passageDress: Dress = { low: 0x46606d, rail: accent, high: cream, over: pale };
const quartersDress: Dress = { low: oak, rail: walnut, high: 0xdcd2b4, over: pale, boarded: true };
const laboratoryDress: Dress = { low: 0x6f938b, rail: pale, high: 0xe4e6da, over: pale };
const workDress: Dress = { low: slate, rail: accent, high: 0xc9c4b0, over: 0xd9d4c2 };

/** The wall between one room and the next: a face on each side of it. */
const [HULL_WALL, SHORT_WALL] = [-2.3, -2.6];

function cabinsHome(f: Slipway): void {
  passage(f);
  quarters(f);
  laboratory(f);
  workshop(f);
  stores(f);
  stair(f);
  for (const [name, side, dress] of [
    ['workshop', -1, workDress],
    ['stores', 1, workDress],
    ['quarters', -1, quartersDress],
    ['laboratory', 1, laboratoryDress],
  ] as const) {
    const [open, shut] = doors[name];
    reveal(f, dress === quartersDress ? walnut : slate, {
      at: [(open + shut) / 2, 0, side * 0.91],
      half: (shut - open) / 2,
      thick: 0.12,
      turn: Math.PI / 2,
    });
  }
  reveal(f, slate, { at: [-7.55, 0, 0], half: 0.65, thick: 0.3 });
}
/** Lamps, pipes and handrails, and the names of the rooms over their doors. */
function passage(f: Slipway): void {
  const [aft, fore] = [-7.4, 3.1];
  partition(f, passageDress, -0.85, 1, aft, fore, [doors.workshop, doors.quarters]);
  partition(f, passageDress, 0.85, -1, aft, -4.35, [doors.stores], steel);
  partition(f, passageDress, 0.85, -1, SHORT_WALL, fore, [doors.laboratory]);
  floor(
    f,
    (u) => (u < 0.17 || u > 0.83 ? 0x8d6a48 : u < 0.34 || u > 0.66 ? 0x2c4a5a : 0x35566a),
    [aft, fore],
    [-0.85, 0.85],
  );
  for (const z of [-0.56, 0.56])
    f.block(brass, [fore - aft, 0.012, 0.014], { at: [(aft + fore) / 2, FLOOR + 0.004, z] }, 0.004);
  // The ceiling is dropped in the middle, and everything that has to get from bow to stern runs beside it.
  f.sheet(pale, 30, 4, (u, v) => [mixed(aft, fore, u), CEILING, mixed(-0.86, 0.86, v)]);
  f.block(
    cream,
    [fore - aft - 0.1, 0.07, 0.62],
    { at: [(aft + fore) / 2, CEILING - 0.035, 0] },
    0.03,
  );
  for (const x of [2.3, 0.2, -1.9, -4.0, -6.1]) dome(f, x, 0, 0.12);
  runs(
    f,
    [aft, CEILING - 0.07, 0.6, fore, CEILING - 0.07, 0.6],
    [brass, 0x9e4632, 0x55808c],
    0.075,
    0.026,
  );
  runs(
    f,
    [aft, CEILING - 0.06, -0.62, fore, CEILING - 0.06, -0.62],
    [0x2b3338, accent, 0x2b3338, 0xd6c27a],
    0.036,
    0.013,
  );
  for (let x = aft + 0.4; x < fore; x += 1.05) {
    f.block(steel, [0.05, 0.025, 0.24], { at: [x, CEILING - 0.035, 0.6] }, 0.006);
    f.block(steel, [0.05, 0.02, 0.17], { at: [x, CEILING - 0.045, -0.62] }, 0.005);
  }
  // Something to hold on to, all the way along.
  const rail = (z: number, x0: number, x1: number) => {
    f.rod(oak, [x0, 0.02, z * 0.79], [x1, 0.02, z * 0.79], 0.021, 9);
    for (
      let x = x0 + 0.08;
      x <= x1;
      x += Math.max(0.3, (x1 - x0 - 0.16) / Math.max(1, Math.round((x1 - x0) / 0.9)))
    )
      f.pipe(brass, [x, -0.04, z * 0.85, x, -0.03, z * 0.79, x, 0.02, z * 0.79], 0.009, 6, 0.02);
  };
  for (const [z, x0, x1] of [
    [-1, -7.3, -5.8],
    [-1, -4.4, -0.5],
    [-1, 0.9, 3.0],
    [1, -7.3, -6.7],
    [1, -5.3, -4.42],
    [1, -2.4, -0.5],
    [1, 0.9, 3.0],
  ] as const)
    rail(z, x0, x1);
  for (const [word, x, side] of [
    ['WORKSHOP', -5.1, -1],
    ['STORES', -6.0, 1],
    ['QUARTERS', 0.2, -1],
    ['LAB', 0.2, 1],
  ] as const) {
    if (word === 'QUARTERS') f.block(walnut, [0.62, 0.1, 0.016], { at: [x, 1.4, -0.842] }, 0.004);
    else f.block(slate, [0.62, 0.1, 0.016], { at: [x, 1.4, side * 0.842] }, 0.004);
    f.letters(word.replace('Q', 'O'), pale, 0.052, {
      at: [x, 1.4, side * 0.832],
      ...(side > 0 && { turn: [0, Math.PI, 0] }),
    });
    if (word === 'QUARTERS')
      f.beam(pale, [x - 0.157, 1.386, -0.832], [x - 0.143, 1.372, -0.832], 0.007, 0.002, [0, 0, 1]);
  }
  // A hose on its reel, faces that somebody misses, and the chart of who sleeps when.
  f.within({ at: [-3.55, 0, -0.85] }, () => {
    f.block(slate, [0.5, 0.56, 0.05], { at: [0, 0.55, 0.02] }, 0.02);
    f.within({ at: [0, 0.55, 0.05], turn: [Math.PI / 2, 0, 0] }, () => {
      f.turned(
        [0xc23a22, 0xc23a22, 0xd8cdb0, 0xd8cdb0, 0xc23a22, 0xc23a22],
        [0.05, 0, 0.21, 0, 0.21, 0.012, 0.17, 0.014, 0.17, 0.07, 0.21, 0.075, 0, 0.09],
        22,
      );
    });
    f.pipe(brass, [0.13, 0.3, 0.06, 0.16, 0.12, 0.06, 0.16, 0.02, 0.05], 0.016, 7, 0.05);
  });
  f.within({ at: [1.75, 0, -0.85] }, () => {
    picture(f, [-0.42, 0.75], [0.22, 0.28], 'face');
    picture(f, [-0.06, 0.78], [0.3, 0.22], 'boat');
    picture(f, [0.34, 0.75], [0.22, 0.28], 'shell');
  });
  f.within({ at: [1.9, 0, 0.85], turn: [0, Math.PI, 0] }, () => {
    f.block(0xb98d5c, [0.8, 0.5, 0.02], { at: [0, 0.78, 0.006] }, 0.004);
    for (const [i, tint] of [pale, 0xe9d9a6, 0xbfd6cf, pale, 0xe3b79a, pale].entries())
      f.box(tint, [0.17 + 0.04 * (i % 2), 0.15 + 0.05 * (i % 3), 0.003], {
        at: [-0.27 + (i % 3) * 0.26, 0.9 - Math.floor(i / 3) * 0.24, 0.018],
        turn: [0, 0, 0.08 * Math.sin(i * 5)],
      });
  });
  extinguisher(f, { at: [-4.75, -0.6, 0.85], turn: [0, Math.PI, 0] });
  for (const [x, side] of [
    [2.75, 1],
    [-2.0, -1],
    [-6.95, 1],
  ] as const)
    backup(f, { at: [x, 1.36, side * 0.845], turn: [(-side * Math.PI) / 2, 0, 0] });
}

/** Somewhere to sleep, and a door to shut. */
function quarters(f: Slipway): void {
  const dress = quartersDress;
  const [aft, fore, , , , z1] = rooms.quarters;
  lining(f, dress, aft, fore, { sides: [-1], to: 0.97 });
  partition(f, dress, z1, -1, aft, fore, [doors.quarters], walnut);
  bulkhead(f, dress, fore, -1, 0, { till: z1 });
  bulkhead(f, dress, HULL_WALL, 1, 0, { till: z1 });
  for (const x of [aft + 0.06, 0.2, fore - 0.06]) rib(f, x, oak, { sides: [-1], to: 0.97 });
  boards(f, [aft, fore], (x) => [-inner(x, FLOOR), z1], 0x8f6a46);
  rug(f, [0.05, 2.05], [-2.4, -1.35]);
  // The bunk stands in an alcove of its own, with lockers over it and a board that keeps you in.
  const [x0, x1, , top, b0, b1] = built.bunk;
  const [x, z] = [(x0 + x1) / 2, (b0 + b1) / 2];
  const [w, d] = [x1 - x0, b1 - b0];
  f.block(oak, [w, 0.46, d - 0.03], { at: [x, FLOOR + 0.27, z - 0.01] }, 0.02);
  f.block(seal, [w - 0.06, 0.07, d - 0.1], { at: [x, FLOOR + 0.035, z - 0.03] }, 0.01);
  f.within({ at: [x, 0, b1 - 0.02] }, () => {
    front(f, 0xb8925f, [-w / 2 + 0.04, w / 2 - 0.04], [FLOOR + 0.09, FLOOR + 0.42], 3, 1, 'ring');
  });
  f.block(walnut, [w * 0.52, 0.16, 0.035], { at: [x0 + w * 0.27, top + 0.0, b1 - 0.03] }, 0.012);
  f.block(walnut, [0.045, 1.05, d], { at: [x1 + 0.0, FLOOR + 0.52, z] }, 0.016);
  cushion(
    f,
    0xe9e2cf,
    [w - 0.09, 0.19, d - 0.12],
    { at: [x, top - 0.1, z - 0.02] },
    { square: 10, sides: 28 },
  );
  cushion(
    f,
    0xf3ecdc,
    [0.36, 0.15, 0.62],
    { at: [x0 + 0.29, top + 0.045, z - 0.03], turn: [0, 0, -0.08] },
    { square: 5 },
  );
  // The blanket is tucked in, turned down at the top, and there is a second one folded at the foot.
  f.sheet(
    (_u, v) => (v > 0.9 ? pale : Math.floor(v * 30) % 9 === 4 ? accent : cloth),
    12,
    20,
    (u, v) => {
      const along = mixed(x1 - 0.06, x0 + 0.66, v);
      const across = mixed(0.5, -0.5, u) * (d - 0.05);
      const drop = Math.max(0, Math.abs(u - 0.5) - 0.42) * 2.1;
      const puff = 0.02 * Math.sin(v * 7 + u * 5) + 0.014 * Math.sin(u * 11 - v * 3);
      return [along, top + 0.012 + puff * (1 - drop * 5) - drop, z - 0.02 + across];
    },
  );
  for (const [i, tint] of [0x9e4632, 0x9e4632, 0xe3d6b6, 0x9e4632].entries())
    cushion(
      f,
      tint,
      [0.42 - i * 0.008, 0.04, 0.7 - i * 0.01],
      { at: [x1 - 0.32, top + 0.055 + i * 0.03, z + 0.01] },
      { square: 9, sides: 18 },
    );
  // Lockers along the wall above, with room under them for a shelf of books and a lamp.
  const wall = -inner(x, 1.1);
  f.block(oak, [w, 0.34, 0.36], { at: [x, 1.34, wall + 0.24] }, 0.02);
  f.within({ at: [x, 0, wall + 0.42] }, () => {
    front(f, 0xb8925f, [-w / 2 + 0.03, w / 2 - 0.03], [1.19, 1.49], 3, 1, 'cup');
  });
  f.block(oak, [0.72, 0.025, 0.18], { at: [x1 - 0.38, 0.22, wall + 0.1] }, 0.008);
  f.rod(brass, [x1 - 0.73, 0.29, wall + 0.18], [x1 - 0.03, 0.29, wall + 0.18], 0.005, 5);
  f.within({ at: [x1 - 0.72, 0.233, wall + 0.02] }, () => {
    books(f, 0, 0.5, 0.22, 0.15);
  });
  f.within({ at: [x0 + 0.2, 0.42, wall + 0.03] }, () => {
    f.turned([brass, brass], [0.045, 0, 0.04, 0.02, 0, 0.022], 12, { turn: [Math.PI / 2, 0, 0] });
    f.pipe(brass, [0, 0, 0.01, 0, 0.02, 0.09, 0.08, 0.05, 0.16], 0.008, 6, 0.05);
    f.within({ at: [0.09, 0.04, 0.17], turn: [0.5, 0, -0.4] }, () =>
      f.turned(
        [LAMP, 0x2e6b52, 0x2e6b52],
        [0, -0.05, 0.05, -0.055, 0.07, -0.06, 0.035, 0.03, 0, 0.04],
        14,
      ),
    );
  });
  f.rod(brass, [x0 + 0.05, 1.12, b1 + 0.02], [x1, 1.12, b1 + 0.02], 0.011, 7);
  writingDesk(f);
  wardrobe(f);
  // Hooks by the door, with what was worn yesterday.
  f.within({ at: [-1.45, 0.72, z1 - 0.005], turn: [0, Math.PI, 0] }, () => {
    f.block(walnut, [0.8, 0.07, 0.022], {}, 0.008);
    for (const dx of [-0.28, 0, 0.28])
      f.pipe(brass, [dx, 0, 0.01, dx, 0, 0.06, dx, 0.045, 0.075], 0.008, 6, 0.025);
    coat(f, 0x3f6b72, { at: [-0.28, -0.02, 0.08] });
    f.sheet(0xc9a227, 8, 5, (u, v) => [
      mixed(-0.09, 0.09, u) * (0.5 + v),
      -0.01 - v * 0.62,
      0.085 + 0.02 * Math.sin(u * 16) * v,
    ]);
  });
  f.within({ at: [1.55, 0, z1], turn: [0, Math.PI, 0] }, () => {
    picture(f, [0, 0.72], [0.5, 0.36], 'sea');
  });
  for (const px of [0.6, 2.2]) dome(f, px, -2.0, 0.12);
  backup(f, { at: [aft + 0.01, 1.36, -1.35], turn: [0, 0, -Math.PI / 2] });
  // Slippers. Nobody wears boots in here.
  for (const [dx, a] of [
    [0, 0.2],
    [0.14, 0.05],
  ] as const)
    cushion(
      f,
      0x9e4632,
      [0.1, 0.07, 0.25],
      { at: [-0.45 + dx, FLOOR + 0.03, -2.42], turn: [0, a, 0] },
      { square: 3, sides: 12 },
    );
}
function writingDesk(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.desk;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(oak, [w, 0.04, d], { at: [x, top - 0.02, z] }, 0.014);
  f.block(
    walnut,
    [0.36, top - FLOOR - 0.06, d - 0.06],
    { at: [x1 - 0.2, (top + FLOOR) / 2 - 0.01, z] },
    0.014,
  );
  f.block(
    walnut,
    [0.04, top - FLOOR - 0.04, d - 0.06],
    { at: [x0 + 0.03, (top + FLOOR) / 2, z] },
    0.012,
  );
  f.within({ at: [x1 - 0.2, 0, z1 - 0.04] }, () => {
    front(f, oak, [-0.165, 0.165], [FLOOR + 0.06, top - 0.06], 1, 3, 'cup');
  });
  f.block(0x35566a, [0.44, 0.006, 0.3], { at: [x0 + 0.34, top + 0.003, z + 0.13] }, 0.002);
  f.block(
    0xefe6cf,
    [0.2, 0.012, 0.27],
    { at: [x0 + 0.3, top + 0.01, z + 0.12], turn: [0, 0.12, 0] },
    0.002,
  );
  f.rod(accent, [x0 + 0.4, top + 0.02, z + 0.04], [x0 + 0.44, top + 0.02, z + 0.2], 0.005, 6);
  // The lamp on it, bent over the page, and something alive in a pot.
  f.within({ at: [x0 + 0.13, top, z - 0.15] }, () => {
    f.turned([brass, brass], [0.06, 0, 0.055, 0.02, 0, 0.022], 14);
    f.pipe(brass, [0, 0.01, 0, -0.03, 0.26, 0, 0.12, 0.36, 0.12], 0.008, 6, 0.08);
    f.within({ at: [0.13, 0.35, 0.13], turn: [0.3, 0, -0.3] }, () =>
      f.turned(
        [LAMP, accent, accent],
        [0, -0.04, 0.06, -0.045, 0.085, -0.055, 0.03, 0.03, 0, 0.035],
        14,
      ),
    );
  });
  f.within({ at: [x1 - 0.14, top, z - 0.14] }, () => {
    f.turned([0xc9d4cf, 0xc9d4cf, 0x3a2a1e], [0.05, 0, 0.065, 0.09, 0.055, 0.09, 0, 0.08], 12);
    plant(f, [0, 0.08, 0], 0.15, 10, 0.2, 0x7ba05a);
  });
  // A stool with a round top, pushed under.
  f.within({ at: [x0 + 0.4, 0, z1 + 0.05] }, () => {
    f.turned(
      [seal, steel, steel],
      [0.16, FLOOR, 0.15, FLOOR + 0.025, 0.028, FLOOR + 0.05, 0.028, -0.44],
      14,
    );
    cushion(
      f,
      leather,
      [0.36, 0.1, 0.36],
      { at: [0, -0.41, 0] },
      { square: 2, piping: brass, sides: 18 },
    );
  });
}
function wardrobe(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.wardrobe;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(walnut, [w, top - FLOOR, d - 0.03], { at: [x, (top + FLOOR) / 2, z] }, 0.025);
  f.within({ at: [x, 0, z1 - 0.025] }, () => {
    front(f, oak, [-w / 2 + 0.02, w / 2 - 0.02], [FLOOR + 0.42, top - 0.03], 2, 1, 'ring');
    front(f, oak, [-w / 2 + 0.02, w / 2 - 0.02], [FLOOR + 0.08, FLOOR + 0.4], 1, 1, 'cup');
    for (const dx of [-0.18, 0.18])
      for (let i = 0; i < 6; i++)
        f.block(walnut, [0.24, 0.012, 0.012], { at: [dx, 0.1 + i * 0.05, 0.03] }, 0.003);
  });
  // A case and a rolled blanket on top of it.
  f.block(leather, [0.56, 0.16, 0.4], { at: [x, top + 0.082, z - 0.05] }, 0.03);
  for (const dx of [-0.18, 0.18])
    f.block(0x5a3222, [0.035, 0.168, 0.41], { at: [x + dx, top + 0.082, z - 0.05] }, 0.008);
}

/** Glass, drawers, and good light to look at small things by. */
function laboratory(f: Slipway): void {
  const dress = laboratoryDress;
  const [aft, fore, , , z0] = rooms.laboratory;
  lining(f, dress, aft, fore, { sides: [1], to: 0.97 });
  partition(f, dress, z0, 1, aft, fore, [doors.laboratory], steel);
  bulkhead(f, dress, fore, -1, 0, { from: z0, trim: steel });
  bulkhead(f, dress, HULL_WALL, 1, 0, { from: z0, trim: steel });
  // Tiles, easy to wash.
  const [n, m] = [18, 9];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const [a, b] = [mixed(aft, fore, i / n), mixed(z0, 3.7, j / m)];
      f.sheet((i + j) % 2 ? 0xcfd3c4 : 0x7d9a92, 1, 1, (u, v) => [
        a + 0.004 + v * ((fore - aft) / n - 0.008),
        FLOOR,
        b + 0.004 + u * ((3.7 - z0) / m - 0.008),
      ]);
    }
  f.quad(
    [aft, FLOOR - 0.004, z0],
    [aft, FLOOR - 0.004, 3.7],
    [fore, FLOOR - 0.004, 3.7],
    [fore, FLOOR - 0.004, z0],
    [0x5a6b66],
  );
  const [x0, x1, , top, b0, b1] = built.lab_bench;
  const [x, z] = [(x0 + x1) / 2, (b0 + b1) / 2];
  const [w, d] = [x1 - x0, b1 - b0];
  f.block(seal, [w - 0.04, 0.09, d - 0.12], { at: [x, FLOOR + 0.045, z + 0.05] }, 0.01);
  f.block(
    0x55706a,
    [w - 0.02, top - FLOOR - 0.13, d - 0.05],
    { at: [x, (top + FLOOR) / 2 + 0.03, z + 0.02] },
    0.015,
  );
  f.block(0x1f2c30, [w, 0.045, d], { at: [x, top - 0.022, z] }, 0.014);
  f.within({ at: [x, 0, b0 + 0.03], turn: [0, Math.PI, 0] }, () => {
    // Forty little drawers, and a label on every one.
    front(f, 0xd8d3bf, [-w / 2 + 0.04, -0.35], [FLOOR + 0.12, top - 0.09], 7, 5, 'cup');
    front(f, 0x87a89f, [0.5, w / 2 - 0.04], [FLOOR + 0.12, top - 0.09], 4, 1, 'ring');
    f.block(0x141d21, [0.8, 0.7, 0.01], { at: [0.08, -0.46, 0.005] }, 0.003);
  });
  const on = (px: number, pz: number, work: () => void, turn = 0) =>
    f.within({ at: [px, top, pz], turn: [0, turn, 0] }, work);
  on(
    1.05,
    3.28,
    () => {
      microscope(f);
    },
    0.4,
  );
  on(0.55, 3.4, () => {
    glassware(f);
  });
  // A sink let into the bench, with two tall taps.
  on(-1.75, z, () => {
    f.block(steel, [0.62, 0.01, 0.48], { at: [0, 0.004, 0] }, 0.003);
    f.block(0x39474c, [0.5, 0.012, 0.36], { at: [0, 0.006, 0] }, 0.003);
    for (const side of [1, -1])
      f.block(0xb9c2c0, [0.52, 0.02, 0.02], { at: [0, 0.014, side * 0.19] }, 0.005);
    f.pipe(steel, [0, 0, 0.27, 0, 0.36, 0.27, 0, 0.36, 0.05, 0, 0.27, 0.03], 0.013, 8, 0.1);
    for (const side of [1, -1]) {
      f.rod(steel, [side * 0.12, 0, 0.27], [side * 0.12, 0.08, 0.27], 0.012, 7);
      f.block(
        side > 0 ? 0xc23a22 : cloth,
        [0.08, 0.014, 0.02],
        { at: [side * 0.12, 0.085, 0.27] },
        0.005,
      );
    }
  });
  // A tank with a light over it, and things that glow back.
  on(2.45, 3.4, () => {
    f.block(slate, [0.66, 0.04, 0.36], { at: [0, 0.02, 0] }, 0.012);
    f.block(0x2a5f66, [0.6, 0.012, 0.3], { at: [0, 0.046, 0] }, 0.003);
    f.block(0x16414a, [0.6, 0.34, 0.008], { at: [0, 0.21, 0.148] }, 0.002);
    for (const sx of [1, -1])
      for (const sz of [1, -1])
        f.rod(steel, [sx * 0.31, 0.03, sz * 0.155], [sx * 0.31, 0.4, sz * 0.155], 0.01, 5);
    f.block(slate, [0.66, 0.05, 0.34], { at: [0, 0.42, 0] }, 0.014);
    f.block(GLOW, [0.54, 0.012, 0.2], { at: [0, 0.392, 0] }, 0.004);
    for (let i = 0; i < 9; i++) {
      const [px, pz] = [-0.25 + i * 0.062, 0.06 * Math.sin(i * 2.3)];
      f.pipe(
        [0xe07a5a, 0x7fc4b0, 0xd6a24a][i % 3] ?? accent,
        [px, 0.05, pz, px + 0.02, 0.12, pz, px - 0.01, 0.17 + 0.05 * Math.sin(i * 1.7), pz + 0.02],
        0.008,
        5,
        0.03,
      );
      if (i % 3 === 0)
        f.rock(GLOW, 0.012, { at: [px - 0.01, 0.19 + 0.05 * Math.sin(i * 1.7), pz + 0.02] });
    }
    for (let i = 0; i < 12; i++)
      f.rock(0x8a7f66, 0.02 + 0.012 * Math.sin(i * 4), {
        at: [-0.26 + i * 0.047, 0.055, 0.08 * Math.sin(i * 3.1)],
      });
  });
  // Between the ports: shelves of what has been found so far.
  for (const [a, b] of [
    [-0.86, -0.04],
    [0.84, 1.66],
  ] as const) {
    const wall = inner((a + b) / 2, 0.8);
    for (const [k, y] of [0.44, 0.78, 1.1].entries()) {
      f.block(steel, [b - a, 0.016, 0.17], { at: [(a + b) / 2, y, wall - 0.085] }, 0.005);
      f.rod(steel, [a, y + 0.05, wall - 0.165], [b, y + 0.05, wall - 0.165], 0.004, 5);
      for (let i = 0; i < 6; i++) {
        const tone =
          [0x8fd0b8, 0xd6a24a, 0xb0573c, 0x6f8fb0, 0xcfd6a0, 0x9a6f9c][
            (i + k * 2 + (a > 0 ? 3 : 0)) % 6
          ] ?? pale;
        jar(
          f,
          [a + 0.08 + i * 0.131, y + 0.008, wall - 0.09],
          0.042,
          0.15 + 0.05 * ((i * 7 + k) % 3) * 0.5,
          tone,
          i % 2 ? steel : seal,
        );
      }
    }
  }
  // On the long wall opposite: a chart of the life that lives at each depth.
  f.within({ at: [1.85, 0.62, z0 + 0.012] }, () => {
    f.block(0xe8dfc6, [1.05, 0.95, 0.008], {}, 0.002);
    f.rod(walnut, [-0.56, 0.48, 0.01], [0.56, 0.48, 0.01], 0.018, 8);
    f.rod(walnut, [-0.56, -0.48, 0.01], [0.56, -0.48, 0.01], 0.018, 8);
    for (const [i, tint] of [0x9fd0cf, 0x6fb0b8, 0x3f8496, 0x235a72, 0x143a52].entries())
      f.quad(
        [-0.46, 0.4 - (i + 1) * 0.155, 0.006],
        [0.46, 0.4 - (i + 1) * 0.155, 0.006],
        [0.46, 0.4 - i * 0.155, 0.006],
        [-0.46, 0.4 - i * 0.155, 0.006],
        [tint],
      );
    for (let i = 0; i < 14; i++) {
      const [px, py, s] = [
        -0.38 + ((i * 0.37) % 0.78),
        0.34 - ((i * 0.23) % 0.7),
        0.03 + 0.02 * ((i * 3) % 4) * 0.5,
      ];
      f.turned([0xe0a070, 0xf0e2b8, accent][i % 3] ?? accent, [s, 0, 0, 0.001], 8, {
        at: [px, py, 0.008],
        turn: [Math.PI / 2, 0, 0],
        scale: [1.7, 1, 0.8],
      });
      f.quad(
        [px - s * 1.5, py, 0.0085],
        [px - s * 2.6, py - s * 0.7, 0.0085],
        [px - s * 2.3, py, 0.0085],
        [px - s * 2.6, py + s * 0.7, 0.0085],
        [[0xe0a070, 0xf0e2b8, accent][i % 3] ?? accent],
      );
    }
  });
  f.within({ at: [0.2, 0, 2.55] }, () => {
    f.turned(
      [seal, steel, steel],
      [0.19, FLOOR, 0.18, FLOOR + 0.025, 0.028, FLOOR + 0.05, 0.028, -0.3],
      14,
    );
    f.hoop(steel, 0.15, 0.01, 18, { at: [0, FLOOR + 0.24, 0], turn: [Math.PI / 2, 0, 0] });
    cushion(f, 0x2f4d5b, [0.36, 0.09, 0.36], { at: [0, -0.28, 0] }, { square: 2, sides: 18 });
  });
  for (const px of [-1.2, 0.4, 2.0]) strip(f, px, 2.35, 1.1);
  backup(f, { at: [aft + 0.01, 1.36, 1.4], turn: [0, 0, -Math.PI / 2] });
}
function microscope(f: Slipway): void {
  f.block(seal, [0.2, 0.035, 0.24], { at: [0, 0.018, 0] }, 0.012);
  f.pipe(seal, [0, 0.03, 0.09, 0, 0.26, 0.1, 0, 0.34, 0.02], 0.022, 8, 0.12);
  f.block(slate, [0.15, 0.014, 0.14], { at: [0, 0.15, -0.02] }, 0.005);
  f.turned(LAMP, [0.02, 0.155, 0.018, 0.162, 0, 0.163], 10, { at: [0, 0, -0.02] });
  f.within({ at: [0, 0.31, -0.02], turn: [-0.35, 0, 0] }, () => {
    f.turned(
      [brass, seal, seal, ivory, ivory, brass, seal],
      [
        0.012, -0.13, 0.016, -0.1, 0.036, -0.08, 0.036, -0.03, 0.03, 0, 0.03, 0.13, 0.034, 0.15, 0,
        0.15,
      ],
      14,
    );
  });
  for (const side of [1, -1])
    f.turned([brass, seal], [0, 0, 0.032, 0, 0.032, 0.03, 0, 0.03], 12, {
      at: [side * 0.022, 0.13, 0.1],
      turn: [0, 0, (-side * Math.PI) / 2],
    });
}
/** Flasks, a coil, a rack of tubes and a flame that is not lit. */
function glassware(f: Slipway): void {
  const glass = 0xb9dcd8;
  f.turned(
    [glass, 0x7fd0b0, 0x7fd0b0, glass, glass],
    [0, 0, 0.07, 0.006, 0.058, 0.04, 0.03, 0.1, 0.018, 0.13, 0.02, 0.18],
    14,
    { at: [-0.4, 0, 0.05] },
  );
  f.turned(
    [glass, 0xe0a24a, 0xe0a24a, glass, glass],
    [0, 0, 0.05, 0.004, 0.068, 0.05, 0.045, 0.1, 0.017, 0.12, 0.018, 0.2],
    14,
    { at: [-0.2, 0.12, 0.08] },
  );
  f.pipe(steel, [-0.29, 0, 0.12, -0.29, 0.42, 0.12, -0.2, 0.42, 0.12], 0.007, 6, 0.02);
  f.hoop(steel, 0.05, 0.005, 14, { at: [-0.2, 0.13, 0.08], turn: [Math.PI / 2, 0, 0] });
  f.pipe(
    glass,
    [-0.2, 0.31, 0.08, -0.2, 0.38, 0.08, -0.08, 0.4, 0.08, 0.0, 0.24, 0.08, 0.02, 0.17, 0.08],
    0.008,
    7,
    0.04,
  );
  f.turned(
    [glass, 0x7db7c9, glass],
    [0, 0, 0.045, 0.003, 0.045, 0.07, 0.045, 0.13, 0.048, 0.135],
    14,
    { at: [0.02, 0, 0.08] },
  );
  f.turned([seal, brass], [0.04, 0, 0.035, 0.012, 0.01, 0.018, 0.01, 0.1, 0, 0.1], 12, {
    at: [-0.2, 0, 0.08],
  });
  f.block(oak, [0.3, 0.012, 0.07], { at: [0.24, 0.05, 0.12] }, 0.004);
  f.block(oak, [0.3, 0.02, 0.08], { at: [0.24, 0.01, 0.12] }, 0.005);
  for (const s of [1, -1])
    f.block(oak, [0.012, 0.08, 0.07], { at: [0.24 + s * 0.144, 0.04, 0.12] }, 0.004);
  for (let i = 0; i < 6; i++) {
    const tone = [0xc7543a, 0x7fd0b0, 0xe0c24a, 0x6f8fc0, 0xd98ab0, 0x9fd070][i] ?? pale;
    f.turned(
      [tone, tone, glass, glass],
      [0, 0.015, 0.012, 0.022, 0.012, 0.07 + 0.01 * (i % 3), 0.012, 0.12, 0.014, 0.122],
      8,
      { at: [0.12 + i * 0.048, 0, 0.12] },
    );
  }
}

/** Where everything that breaks is mended. */
function workshop(f: Slipway): void {
  const dress = workDress;
  const [aft, fore, , , , z1] = rooms.workshop;
  lining(f, dress, aft, fore, { sides: [-1], to: 0.97 });
  partition(f, dress, z1, -1, aft, fore, [doors.workshop], steel);
  bulkhead(f, dress, SHORT_WALL, -1, 0, { till: z1, trim: steel });
  bulkhead(f, dress, aft, 1, 0, { till: z1, trim: steel });
  for (const x of [-6.2, -5.0, -3.8]) rib(f, x, slate, { from: WALL, sides: [-1], to: 0.97 });
  tread(f, [aft, fore], (x) => [-inner(x, FLOOR), z1]);
  const [x0, x1, , top, b0, b1] = built.tool_bench;
  const [x, z] = [(x0 + x1) / 2, (b0 + b1) / 2];
  const [w, d] = [x1 - x0, b1 - b0];
  // A bench of thick maple, scarred along the front, on steel legs with drawers between them.
  for (let i = 0; i < 5; i++)
    f.block(
      shadeOf(0xc09a68, 0.9 + 0.05 * (i % 3)),
      [w, 0.075, d / 5 - 0.004],
      { at: [x, top - 0.037, b0 + ((i + 0.5) * d) / 5] },
      0.008,
    );
  for (const px of [x0 + 0.08, x - 0.4, x1 - 0.08])
    for (const pz of [b0 + 0.1, b1 - 0.08])
      f.beam(slate, [px, FLOOR, pz], [px, top - 0.07, pz], 0.08);
  f.block(slate, [w - 0.1, 0.03, d - 0.12], { at: [x, FLOOR + 0.2, z] }, 0.008);
  f.within({ at: [0, 0, b1 - 0.05] }, () => {
    f.block(slate, [1.2, 0.62, 0.5], { at: [x1 - 0.72, -0.42, -0.26] }, 0.015);
    front(f, accent, [x1 - 1.3, x1 - 0.14], [-0.72, -0.13], 1, 4, 'bar');
  });
  for (const [i, tint] of [0x9e4632, 0x4d6b50, 0xc9a227].entries())
    f.block(tint, [0.42, 0.24, 0.42], { at: [x0 + 0.4 + i * 0.5, FLOOR + 0.335, z] }, 0.03);
  // The board over it, with the shape of every tool painted where that tool lives.
  const wall = -inner(x, 0.7);
  f.within({ at: [x - 0.15, 0.72, wall + 0.025] }, () => {
    f.block(0xb98d5c, [2.7, 0.98, 0.03], {}, 0.008);
    f.block(seal, [2.76, 0.03, 0.05], { at: [0, 0.5, 0] }, 0.008);
    f.block(seal, [2.76, 0.03, 0.05], { at: [0, -0.5, 0] }, 0.008);
    tools(f);
  });
  f.within({ at: [-6.75, top, b1 - 0.1] }, () => {
    vice(f);
  });
  // A lamp on a jointed arm, a pump in pieces, and a tin of the screws that were left over.
  f.within({ at: [-5.75, top, b0 + 0.16] }, () => {
    f.turned([slate, slate], [0.06, 0, 0.055, 0.03, 0, 0.03], 12);
    f.pipe(slate, [0, 0.03, 0, -0.12, 0.42, 0.06, 0.12, 0.6, 0.26], 0.011, 6, 0.02);
    f.within({ at: [0.13, 0.58, 0.28], turn: [0.4, 0, -0.2] }, () =>
      f.turned(
        [LAMP, slate, slate],
        [0, -0.05, 0.07, -0.055, 0.09, -0.06, 0.04, 0.04, 0, 0.05],
        14,
      ),
    );
  });
  f.within({ at: [-5.1, top, z + 0.12], turn: [0, 0.5, 0] }, () => {
    f.turned(
      [steel, slate, slate, steel, steel],
      [0.1, 0, 0.11, 0.02, 0.09, 0.05, 0.07, 0.12, 0.09, 0.13, 0, 0.14],
      16,
    );
    for (let i = 0; i < 6; i++)
      f.stud(brass, 0.012, {
        at: [Math.cos(i * 1.047) * 0.078, 0.135, Math.sin(i * 1.047) * 0.078],
      });
    f.hoop(brass, 0.05, 0.012, 14, { at: [0.22, 0.013, 0.05], turn: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 7; i++)
      f.rod(
        steel,
        [0.16 + i * 0.02, 0.006, -0.1 + 0.02 * Math.sin(i * 4)],
        [0.19 + i * 0.02, 0.006, -0.06],
        0.005,
        5,
      );
  });
  jar(f, [-4.6, top, b0 + 0.14], 0.05, 0.13, brass, seal);
  jar(f, [-4.47, top, b0 + 0.14], 0.05, 0.13, steel, seal);
  drill(f, [-4.18, top, z - 0.02]);
  maker(f);
  for (const px of [-6.3, -4.3]) strip(f, px, -2.2, 1.3);
  extinguisher(f, { at: [aft + 0.01, -0.6, -1.5], turn: [0, Math.PI / 2, 0] });
  backup(f, { at: [aft + 0.01, 1.36, -1.6], turn: [0, 0, -Math.PI / 2] });
  // Stock against the wall by the door: bar, tube and sheet.
  for (const [i, tint] of [steel, brass, 0x9e5a3c, steel, slate].entries())
    f.rod(
      tint,
      [-4.2 + i * 0.09, FLOOR, -1.12 - 0.03 * (i % 2)],
      [-4.26 + i * 0.1, 0.75 + 0.16 * (i % 3), -1.0],
      0.018 + 0.006 * (i % 2),
      7,
    );
}
/** A steel floor with raised lozenges on it that boots hold on to. */
export function tread(
  f: Slipway,
  [x0, x1]: Pair,
  half: (x: number) => Pair,
  tint = 0x5f707a,
  pitch = 0.17,
): void {
  const ends = [half(x0), half((x0 + x1) / 2), half(x1)];
  const [a, b] = [Math.min(...ends.map(([z]) => z)), Math.max(...ends.map(([, z]) => z))];
  floor(f, tint, [x0, x1], [a, b]);
  let row = 0;
  for (let x = x0 + 0.08; x < x1 - 0.04; x += pitch, row++)
    for (let z = a + 0.08 + (row % 2) * pitch * 0.5; z < b - 0.04; z += pitch) {
      const turn = row % 2 ? 0.6 : -0.6;
      const [c, s] = [Math.cos(turn) * 0.045, Math.sin(turn) * 0.045];
      const y = FLOOR + 0.003;
      f.quad(
        [x - c, y, z - s],
        [x - s * 0.22, y, z + c * 0.22],
        [x + c, y, z + s],
        [x + s * 0.22, y, z - c * 0.22],
        [0x7c8d96],
      );
    }
}
function tools(f: Slipway): void {
  const shadow = 0x6b4a33;
  const z = 0.017;
  /** Everything twice: once as a flat dark shape, a finger to one side, and once in steel. */
  const hung = (x: number, y: number, work: () => void, wide: number, tall: number) => {
    f.quad(
      [x - wide / 2 + 0.012, y - tall / 2 - 0.012, z],
      [x + wide / 2 + 0.012, y - tall / 2 - 0.012, z],
      [x + wide / 2 + 0.012, y + tall / 2 - 0.012, z],
      [x - wide / 2 + 0.012, y + tall / 2 - 0.012, z],
      [shadow],
    );
    f.within({ at: [x, y, z + 0.022] }, work);
  };
  for (let i = 0; i < 7; i++) {
    const long = 0.4 - i * 0.034;
    hung(
      -1.2 + i * 0.1,
      0.24,
      () => {
        f.block(steel, [0.02, long, 0.01], {}, 0.004);
        for (const end of [1, -1])
          f.turned(steel, [0.028 - i * 0.001, -0.005, 0.028 - i * 0.001, 0.005, 0.012, 0.005], 8, {
            at: [0, (end * long) / 2, 0],
            turn: [Math.PI / 2, 0, 0],
          });
      },
      0.035,
      long + 0.04,
    );
  }
  for (const [i, x] of [-0.4, -0.22].entries())
    hung(
      x,
      0.2,
      () => {
        f.rod(0xc9a56d, [0, -0.2, 0], [0, 0.13, 0], 0.014, 7, 0.011);
        f.block(
          i ? seal : steel,
          [0.13 - i * 0.02, 0.05 + i * 0.02, 0.045],
          { at: [0, 0.15, 0] },
          0.012,
        );
      },
      0.1,
      0.4,
    );
  hung(
    0.08,
    0.26,
    () => {
      f.block(steel, [0.3, 0.07, 0.006], { at: [0.06, 0, 0] }, 0.002);
      f.block(oak, [0.13, 0.1, 0.03], { at: [-0.15, 0, 0] }, 0.02);
    },
    0.42,
    0.1,
  );
  for (let i = 0; i < 6; i++)
    hung(
      0.42 + i * 0.075,
      0.26,
      () => {
        f.block(
          [accent, 0x4d6b50, 0xc9a227][i % 3] ?? accent,
          [0.026, 0.1, 0.026],
          { at: [0, 0.07, 0] },
          0.009,
        );
        f.rod(steel, [0, 0.03, 0], [0, -0.13, 0], 0.005, 5);
      },
      0.03,
      0.25,
    );
  for (const x of [1.0, 1.18])
    hung(
      x,
      0.22,
      () => {
        for (const s of [1, -1]) {
          f.pipe(accent, [0, 0.04, 0, s * 0.035, -0.06, 0, s * 0.026, -0.17, 0], 0.011, 6, 0.05);
          f.beam(steel, [s * 0.004, 0.03, 0], [s * 0.01, 0.15, 0], 0.02, 0.014, [0, 0, 1]);
        }
      },
      0.1,
      0.34,
    );
  // The lower row: reels of wire, a square, clamps, and one empty shape for whatever is in the vice.
  for (const [i, tint] of [accent, 0x4d6b50, brass, 0x9e4632].entries())
    f.within({ at: [-1.15 + i * 0.17, -0.26, z], turn: [Math.PI / 2, 0, 0] }, () => {
      f.turned(
        [oak, tint, oak, oak],
        [0.07, 0, 0.07, 0.012, 0.05, 0.02, 0.05, 0.07, 0.07, 0.08, 0, 0.082],
        14,
      );
    });
  hung(
    -0.3,
    -0.25,
    () => {
      f.block(steel, [0.26, 0.03, 0.006], { at: [0, -0.1, 0] }, 0.002);
      f.block(steel, [0.03, 0.26, 0.006], { at: [-0.12, 0, 0] }, 0.002);
    },
    0.28,
    0.28,
  );
  for (const x of [0.05, 0.3])
    hung(
      x,
      -0.25,
      () => {
        f.pipe(
          slate,
          [-0.05, 0.12, 0, 0.06, 0.12, 0, 0.06, -0.12, 0, -0.05, -0.12, 0],
          0.014,
          6,
          0.03,
        );
        f.rod(steel, [-0.045, -0.06, 0], [-0.045, 0.1, 0], 0.008, 6);
      },
      0.15,
      0.28,
    );
  f.quad([0.5, -0.38, z], [0.82, -0.38, z], [0.74, -0.14, z], [0.56, -0.14, z], [shadow]);
  for (let i = 0; i < 4; i++)
    f.block(
      [cloth, 0x9e4632, ivory, slate][i] ?? cloth,
      [0.085, 0.24, 0.05],
      { at: [0.98 + i * 0.1, -0.28, z + 0.025] },
      0.012,
    );
}
function vice(f: Slipway): void {
  f.turned([slate, slate, slate], [0.1, 0, 0.1, 0.03, 0.06, 0.05, 0.05, 0.09], 14);
  f.block(slate, [0.15, 0.11, 0.16], { at: [0, 0.14, -0.03] }, 0.025);
  f.block(slate, [0.16, 0.12, 0.06], { at: [0, 0.145, 0.13] }, 0.02);
  for (const z of [0.053, 0.095]) f.block(steel, [0.16, 0.045, 0.014], { at: [0, 0.19, z] }, 0.003);
  f.rod(steel, [0, 0.12, 0.14], [0, 0.12, 0.27], 0.016, 8);
  f.rod(steel, [-0.1, 0.12, 0.25], [0.1, 0.12, 0.25], 0.008, 6);
  f.block(brass, [0.05, 0.13, 0.026], { at: [0, 0.23, 0.074], turn: [0, 0, 0.12] }, 0.006);
}
function drill(f: Slipway, at: Triple): void {
  f.within({ at }, () => {
    f.block(slate, [0.28, 0.035, 0.36], { at: [0, 0.018, 0.02] }, 0.01);
    f.rod(steel, [0, 0.03, -0.1], [0, 0.72, -0.1], 0.026, 10);
    f.block(0x4c7d6b, [0.17, 0.22, 0.34], { at: [0, 0.58, 0] }, 0.05);
    f.turned(
      [seal, steel, steel, seal],
      [0.0, 0.26, 0.006, 0.27, 0.008, 0.36, 0.024, 0.37, 0.03, 0.44, 0.03, 0.48],
      10,
      { at: [0, 0, 0.11] },
    );
    f.turned([steel, steel], [0.1, 0.22, 0.1, 0.245, 0, 0.245], 16, { at: [0, 0, 0.1] });
    f.block(steel, [0.05, 0.03, 0.2], { at: [0, 0.232, 0] }, 0.01);
    for (const a of [0, 2.1, 4.2]) {
      f.rod(
        steel,
        [0.09, 0.56, 0.02],
        [0.1, 0.56 + Math.sin(a) * 0.14, 0.02 + Math.cos(a) * 0.14],
        0.007,
        6,
      );
      f.rock(accent, 0.018, { at: [0.1, 0.56 + Math.sin(a) * 0.14, 0.02 + Math.cos(a) * 0.14] });
    }
  });
}
/**
 * The hatch in the maker's hood that its projector folds away behind, from the middle of the foot
 * of her front. Only the side away from the bulkhead has one.
 */
export const makerHatch = { face: -0.012, up: 1.76, aside: 0.42 } as const;

/** Her fabricator from the middle of its foot: the middle of its bed, and the top of that. */
const makerMiddle = [
  (built.maker[0] + built.maker[1]) / 2,
  (built.maker[4] + built.maker[5]) / 2,
] as const;
export const makerBed: Triple = [makerMiddle[0], -0.086, makerMiddle[1] + 0.02];
/** Where the arm hangs at rest, and how high its nozzle is then. */
const armAt = [makerMiddle[0] + 0.12, 0.55, makerMiddle[1] - 0.08] as const;
const [ARM, NOZZLE] = [0.22, 0.434];
/** What brings the nozzle of the arm to the middle of the bed. */
export const makerReach = place([
  makerBed[0] - armAt[0],
  makerBed[1] - (armAt[1] - NOZZLE),
  makerBed[2] - (armAt[2] + ARM),
]);
/** Where there is room to put something down, and the way that whoever stands there is. */
export const serveries: Record<
  'galley' | 'bench',
  { readonly at: Triple; readonly angle: number }
> = {
  galley: { at: [built.galley[0] + 1.86, built.galley[3], built.galley[4] + 0.24], angle: Math.PI },
  bench: {
    at: [built.tool_bench[0] + 1.7, built.tool_bench[3], built.tool_bench[5] - 0.26],
    angle: 0,
  },
};

/** A cabinet with a window in it, a bed that shines and an arm that builds what it is told to. */
function maker(f: Slipway): void {
  const [x0, x1, , top, z0, z1] = built.maker;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  f.block(ivory, [w, 0.72, d], { at: [x, FLOOR + 0.4, z] }, 0.05);
  f.block(seal, [w - 0.08, 0.06, d - 0.1], { at: [x, FLOOR + 0.03, z] }, 0.01);
  f.block(ivory, [w, 0.24, d], { at: [x, top - 0.12, z] }, 0.05);
  for (const sx of [1, -1])
    f.block(ivory, [0.09, 1.0, d], { at: [x + sx * (w / 2 - 0.045), 0.32, z] }, 0.03);
  f.block(0x1b2a31, [w - 0.1, 0.95, 0.03], { at: [x, 0.32, z0 + 0.05] }, 0.006);
  f.block(slate, [w - 0.16, 0.04, d - 0.1], { at: [x, -0.12, z] }, 0.01);
  f.block(GLOW, [w - 0.42, 0.012, d - 0.4], { at: [x, -0.095, z + 0.02] }, 0.003);
  for (let i = 1; i < 6; i++) {
    f.block(
      0x2f6f70,
      [w - 0.42, 0.003, 0.006],
      { at: [x, -0.087, z + 0.02 + (i / 6 - 0.5) * (d - 0.4)] },
      0.001,
    );
    f.block(
      0x2f6f70,
      [0.006, 0.003, d - 0.4],
      { at: [x + (i / 6 - 0.5) * (w - 0.42), -0.087, z + 0.02] },
      0.001,
    );
  }
  f.rod(steel, [x - w / 2 + 0.1, 0.68, z - 0.1], [x + w / 2 - 0.1, 0.68, z - 0.1], 0.02, 8);
  f.rod(steel, [x - w / 2 + 0.1, 0.62, z - 0.1], [x + w / 2 - 0.1, 0.62, z - 0.1], 0.02, 8);
  f.within({ at: [x, 0, z1] }, () => {
    const hatch: Triple = [-makerHatch.aside, FLOOR + makerHatch.up, 0];
    f.block(seal, [0.133, 0.108, 0.004], { at: [hatch[0], hatch[1], 0.001] }, 0.001);
    f.block(ivory, [0.115, 0.09, 0.006], { at: [hatch[0], hatch[1], 0.003] }, 0.001);
    f.block(steel, [0.04, 0.012, 0.003], { at: [hatch[0], hatch[1] - 0.028, 0.0065] }, 0.001);
    f.block(LAMP, [w - 0.4, 0.02, 0.02], { at: [0, top - 0.255, -0.05] }, 0.006);
    f.block(accent, [w - 0.14, 0.035, 0.012], { at: [0, top - 0.06, 0.003] }, 0.004);
    f.block(0x141d21, [0.3, 0.17, 0.014], { at: [-0.22, -0.36, 0.003] }, 0.005);
    for (let i = 0; i < 4; i++)
      f.box(i === 2 ? accent : GLOW, [0.2 - i * 0.03, 0.012, 0.004], {
        at: [-0.24 + i * 0.004, -0.31 - i * 0.03, 0.012],
      });
    for (let i = 0; i < 3; i++)
      f.turned([seal, brass], [0.026, 0, 0.024, 0.016, 0, 0.018], 12, {
        at: [0.08 + i * 0.1, -0.33, 0.004],
        turn: [Math.PI / 2, 0, 0],
      });
    f.block(slate, [w - 0.2, 0.2, 0.02], { at: [0, -0.64, 0.002] }, 0.008);
    f.block(brass, [0.3, 0.016, 0.03], { at: [0, -0.58, 0.022] }, 0.006);
  });
  f.block(slate, [0.5, 0.26, 0.4], { at: [x - 0.12, top + 0.13, z - 0.1] }, 0.04);
  runs(
    f,
    [
      x + 0.25,
      top - 0.02,
      z - 0.2,
      x + 0.25,
      top + 0.3,
      z - 0.2,
      x + 0.25,
      CEILING - 0.1,
      z + 0.4,
      x + 0.25,
      CEILING - 0.1,
      z1 + 0.9,
    ],
    [accent, seal, brass],
    0.05,
    0.018,
    [1, 0, 0],
  );
}

/** Racks to the ceiling, with nets over them. */
function stores(f: Slipway): void {
  const dress = workDress;
  const [aft, fore, , , z0] = rooms.stores;
  lining(f, dress, aft, fore, { sides: [1], to: 0.97 });
  partition(f, dress, z0, 1, aft, fore, [doors.stores], steel);
  bulkhead(f, dress, fore, -1, 0, { from: z0, trim: steel });
  bulkhead(f, dress, aft, 1, 0, { from: z0, trim: steel });
  tread(f, [aft, fore + 0.15], (x) => [z0, inner(x, FLOOR)]);
  const [x0, x1, , top, b0, b1] = built.racks;
  const [x, z] = [(x0 + x1) / 2, (b0 + b1) / 2];
  const [w, d] = [x1 - x0, b1 - b0];
  for (const px of [x0 + 0.03, x, x1 - 0.03])
    for (const pz of [b0 + 0.03, b1 - 0.1])
      f.beam(slate, [px, FLOOR, pz], [px, top, pz], 0.055, 0.045);
  const levels = [FLOOR + 0.1, -0.08, 0.62, top - 0.03];
  for (const y of levels) {
    f.block(steel, [w, 0.03, d - 0.06], { at: [x, y, z - 0.03] }, 0.006);
    f.block(accent, [w, 0.055, 0.02], { at: [x, y, b0 + 0.008] }, 0.006);
  }
  const kinds: readonly (readonly [number, number, number, number, number, number])[] = [
    [0, 0.33, 0.58, 0.52, ivory, 0],
    [0, 0.98, 0.5, 0.42, accent, 0],
    [0, 1.72, 0.62, 0.55, slate, 0],
    [0, 2.36, 0.46, 0.4, ivory, 0.05],
    [1, 0.3, 0.46, 0.4, slate, -0.04],
    [1, 0.84, 0.5, 0.5, ivory, 0],
    [1, 1.72, 0.62, 0.42, 0x4d6b50, 0.03],
    [1, 2.36, 0.44, 0.52, accent, 0],
    [2, 0.36, 0.6, 0.42, ivory, 0],
    [2, 1.04, 0.42, 0.34, slate, 0.06],
    [2, 1.72, 0.5, 0.45, accent, 0],
    [2, 2.32, 0.5, 0.36, 0x4d6b50, 0],
  ];
  for (const [i, along, across, tall, tint, turn] of kinds)
    crate(f, tint, [across, tall, 0.62], {
      at: [x0 + along, (levels[i] ?? 0) + 0.015, z - 0.06],
      turn: [0, turn, 0],
    });
  // Nets over the front, hooked at every corner, so that nothing comes out to meet you.
  net(f, [x0 + 0.05, levels[1] ?? 0, b0 - 0.012], [w / 2 - 0.08, 0.62]);
  net(f, [x + 0.05, levels[2] ?? 0, b0 - 0.012], [w / 2 - 0.08, 0.62]);
  // Drums by the door, lashed to the wall, and a small ladder for the top shelf.
  for (const [px, pz, tint] of [
    [-7.05, 1.32, 0x9e4632],
    [-7.05, 1.78, cloth],
  ] as const) {
    f.turned(
      [tint, tint, tint, tint, tint, tint, tint, shadeOf(tint, 0.8)],
      [
        0.19,
        FLOOR,
        0.2,
        FLOOR + 0.02,
        0.19,
        FLOOR + 0.22,
        0.2,
        FLOOR + 0.24,
        0.19,
        FLOOR + 0.26,
        0.19,
        FLOOR + 0.48,
        0.2,
        FLOOR + 0.56,
        0.18,
        FLOOR + 0.55,
        0,
        FLOOR + 0.55,
      ],
      18,
      { at: [px, 0, pz] },
    );
    f.stud(steel, 0.03, { at: [px + 0.08, FLOOR + 0.55, pz] });
  }
  f.pipe(
    accent,
    [-7.36, -0.55, 1.05, -6.84, -0.55, 1.1, -6.82, -0.55, 2.0, -7.36, -0.55, 2.05],
    0.012,
    5,
    0.18,
  );
  for (const s of [1, -1])
    f.rod(steel, [-4.62, FLOOR, 1.5 + s * 0.18], [-4.55, 0.85, 1.5 + s * 0.15], 0.016, 7);
  for (let i = 0; i < 5; i++)
    f.rod(
      steel,
      [-4.61 + i * 0.012, FLOOR + 0.25 + i * 0.3, 1.33],
      [-4.61 + i * 0.012, FLOOR + 0.25 + i * 0.3, 1.67],
      0.013,
      6,
    );
  strip(f, -5.9, 2.0, 1.6);
  backup(f, { at: [aft + 0.01, 1.36, 2.3], turn: [0, 0, -Math.PI / 2] });
}
/** A box with corners of steel, a lid, two catches and a stencilled mark. Its bottom is its origin. */
function crate(f: Slipway, tint: number, [w, h, d]: Triple, placing: Placing): void {
  f.within(placing, () => {
    f.block(tint, [w - 0.02, h - 0.02, d - 0.02], { at: [0, h / 2, 0] }, 0.025);
    f.block(shadeOf(tint, 0.86), [w, 0.03, d], { at: [0, h * 0.76, 0] }, 0.008);
    for (const s of [1, -1]) {
      f.block(steel, [0.05, 0.07, 0.03], { at: [s * w * 0.26, h * 0.75, -d / 2] }, 0.008);
      f.block(
        shadeOf(tint, 0.8),
        [0.03, h - 0.03, 0.02],
        { at: [s * (w / 2 - 0.03), h / 2, -d / 2 + 0.002] },
        0.006,
      );
    }
    f.block(
      tint === ivory ? slate : pale,
      [w * 0.3, 0.05, 0.004],
      { at: [0, h * 0.42, -d / 2 + 0.008] },
      0.001,
    );
    f.block(
      tint === ivory ? accent : pale,
      [0.05, 0.05, 0.004],
      { at: [w * 0.24, h * 0.42, -d / 2 + 0.008] },
      0.001,
    );
  });
}
/** Cord, knotted every hand's width, hanging a little slack between its hooks. */
export function net(
  f: Slipway,
  [x, y, z]: Triple,
  [w, h]: Pair,
  tint = 0xc9b27c,
  mesh = 0.13,
): void {
  const [n, m] = [Math.round(w / mesh), Math.round(h / mesh)];
  const at = (i: number, j: number): Triple => {
    const [u, v] = [i / n, j / m];
    const slack = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    return [x + u * w, y + v * h - slack * 0.03, z - slack * 0.035];
  };
  const cord = (a: Triple, b: Triple, side: Triple) => {
    const r = 0.0045;
    f.quad(
      [a[0] - side[0] * r, a[1] - side[1] * r, a[2]],
      [b[0] - side[0] * r, b[1] - side[1] * r, b[2]],
      [b[0] + side[0] * r, b[1] + side[1] * r, b[2]],
      [a[0] + side[0] * r, a[1] + side[1] * r, a[2]],
      [tint],
    );
    f.quad(
      [a[0] + side[0] * r, a[1] + side[1] * r, a[2]],
      [b[0] + side[0] * r, b[1] + side[1] * r, b[2]],
      [b[0] - side[0] * r, b[1] - side[1] * r, b[2]],
      [a[0] - side[0] * r, a[1] - side[1] * r, a[2]],
      [tint],
    );
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) cord(at(i, j), at(i, j + 1), [1, 0, 0]);
  for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) cord(at(i, j), at(i + 1, j), [0, 1, 0]);
  for (const [i, j] of [
    [0, 0],
    [n, 0],
    [0, m],
    [n, m],
  ] as const)
    f.stud(brass, 0.014, { at: at(i, j), turn: [-Math.PI / 2, 0, 0] });
}

/** The ladder, and the round hatch that it goes up through. */
function stair(f: Slipway): void {
  const [aft, fore] = rooms.stair;
  const back = 1.75;
  const dress: Dress = { ...workDress, low: 0x46606d };
  partition(f, dress, back, -1, -4.35, fore, [], steel);
  bulkhead(f, dress, SHORT_WALL, -1, 0.85, { from: 0.85, till: back, trim: steel });
  bulkhead(f, dress, -4.35, 1, 0.85, { from: 0.85, till: back, trim: steel });
  tread(f, [-4.35, fore], () => [0.85, back]);
  f.sheet(0xd9d4c2, 6, 3, (u, v) => [mixed(-4.35, fore, u), CEILING, mixed(0.85, back, v)]);
  const x = (aft + fore) / 2 + 0.05;
  for (const s of [1, -1])
    f.rod(
      accent,
      [x + s * 0.21, FLOOR, back - 0.1],
      [x + s * 0.21, CEILING + 0.25, back - 0.1],
      0.021,
      9,
    );
  for (let i = 0; i < 9; i++) {
    f.rod(
      steel,
      [x - 0.21, FLOOR + 0.26 + i * 0.28, back - 0.1],
      [x + 0.21, FLOOR + 0.26 + i * 0.28, back - 0.1],
      0.016,
      8,
    );
    f.box(seal, [0.3, 0.008, 0.026], { at: [x, FLOOR + 0.278 + i * 0.28, back - 0.1] });
  }
  for (const y of [-0.5, 0.5, 1.4])
    for (const s of [1, -1])
      f.rod(steel, [x + s * 0.21, y, back - 0.1], [x + s * 0.21, y, back], 0.012, 6);
  // The hatch: a ring of steel in the ceiling, a lid with a wheel, and the way out painted on it.
  f.within({ at: [x, CEILING, 1.32], scale: [1, -1, 1] }, () => {
    f.turned(
      [steel, steel, seal, ivory, ivory],
      [0.43, 0, 0.42, 0.04, 0.35, 0.05, 0.34, 0.0, 0.3, 0.015, 0, 0.03],
      26,
    );
    for (let i = 0; i < 10; i++)
      f.stud(brass, 0.016, {
        at: [Math.cos(i * 0.628) * 0.385, 0.044, Math.sin(i * 0.628) * 0.385],
      });
    f.hoop(accent, 0.15, 0.014, 20, { at: [0, 0.08, 0], turn: [Math.PI / 2, 0, 0] });
    f.rod(steel, [0, 0, 0], [0, 0.09, 0], 0.02, 8);
    for (const a of [0, 1.05, 2.1])
      f.rod(
        accent,
        [Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15],
        [-Math.cos(a) * 0.15, 0.08, -Math.sin(a) * 0.15],
        0.009,
        5,
      );
  });
  f.within({ at: [fore - 0.012, 0.95, 1.3], turn: [0, -Math.PI / 2, 0] }, () => {
    f.block(0x2f7a5a, [0.44, 0.13, 0.012], {}, 0.004);
    f.letters('DECK', pale, 0.07, { at: [-0.04, 0, 0.008] });
    f.quad(
      [0.13, -0.03, 0.008],
      [0.18, -0.03, 0.008],
      [0.18, 0.02, 0.008],
      [0.13, 0.02, 0.008],
      [pale],
    );
    f.quad(
      [0.105, 0.0, 0.0085],
      [0.205, 0.0, 0.0085],
      [0.155, 0.045, 0.0085],
      [0.155, 0.045, 0.0085],
      [pale],
    );
  });
  strip(f, -2.95, 1.3, 0.4);
  for (const [i, tint] of [0xd9a428, 0xd9a428].entries())
    f.within({ at: [-4.33, 0.55, 1.12 + i * 0.36], turn: [0, Math.PI / 2, 0] }, () => {
      f.pipe(brass, [0, 0, 0.0, 0, 0, 0.06, 0, 0.04, 0.075], 0.009, 6, 0.03);
      coat(f, tint, { at: [0, -0.02, 0.08], scale: 0.82 });
    });
}

/** What moves along the passage. */
function cabinsRig(rig: Rigging): void {
  rig.limb('bay', 2, [-7.55, FLOOR, 0], (f) => {
    tightDoor(f, 0.65, -1);
  });
  for (const [name, side] of [
    ['workshop', -1],
    ['stores', 1],
    ['quarters', -1],
    ['laboratory', 1],
  ] as const) {
    const [open, shut] = doors[name];
    rig.limb(name, 4, [(open + shut) / 2, FLOOR, side * 0.91], (f) => {
      f.within({ turn: [0, Math.PI / 2, 0], scale: [0.8, 1, 1] }, () => {
        slidingDoor(
          f,
          0.605,
          name === 'workshop' || name === 'stores' ? 'left' : 'right',
          name === 'quarters' ? 0xb08a5e : name === 'laboratory' ? 0x9db8ae : 0xb9b7a6,
        );
      });
    });
  }
  // Curtains at the foot of the bunk, on rings.
  const [x0, x1, , , , b1] = built.bunk;
  for (const [i, x] of [x0 + 0.2, x1 - 0.13].entries())
    rig.limb(`curtain-${String(i)}`, 4, [x, 1.12, b1 + 0.02], (f) => {
      const w = 0.36;
      for (const face of [1, -1])
        f.sheet(
          (_u, v) => (v > 0.04 && v < 0.09 ? accent : 0x5d8a86),
          24,
          8,
          (u, v) => {
            const s = face > 0 ? u : 1 - u;
            return [
              mixed(-w / 2, w / 2, s) * (1 + 0.12 * (1 - v)),
              mixed(-1.34, -0.03, v),
              0.034 * Math.sin(s * 30) * (0.6 + 0.4 * (1 - v)) + face * 0.003,
            ];
          },
        );
      for (let k = 0; k < 5; k++)
        f.hoop(brass, 0.017, 0.003, 10, {
          at: [mixed(-w / 2, w / 2, (k + 0.5) / 5), 0, 0],
          turn: [0, Math.PI / 2, 0],
        });
    });
  // The arm of the maker, folded over its bed.
  const [mx, my, mz] = armAt;
  rig.limb('maker-carriage', 4, [mx, 0.62, mz], (f) => {
    f.block(slate, [0.18, 0.15, 0.12], { at: [0, 0.03, -0.02] }, 0.025);
    f.block(accent, [0.1, 0.03, 0.012], { at: [0, 0.05, 0.042] }, 0.004);
    f.turned([steel, steel], [0.05, -0.08, 0.05, -0.04, 0, -0.04], 12);
  });
  rig.limb(
    'maker-arm',
    4,
    [mx, my, mz],
    (f) => {
      f.block(ivory, [0.05, 0.05, 0.28], { at: [0, 0, 0.1] }, 0.015);
      f.turned([slate, slate], [0.04, -0.045, 0.04, 0.045, 0, 0.045], 12, { at: [0, 0, 0] });
    },
    'maker-carriage',
  );
  rig.limb(
    'maker-hand',
    4,
    [mx, my, mz + ARM],
    (f) => {
      f.block(ivory, [0.04, 0.32, 0.04], { at: [0, -0.16, 0] }, 0.012);
      f.turned([slate, slate], [0.034, -0.03, 0.034, 0.03, 0, 0.03], 12);
      f.turned(
        [steel, accent, brass],
        [0, -0.42, 0.006, -0.4, 0.024, -0.35, 0.03, -0.31, 0, -0.31],
        10,
      );
      f.rock(GLOW, 0.009, { at: [0, -0.425, 0] });
    },
    'maker-arm',
  );
}

// ------------------------------------------------------------------------------------- Bay

const bayDress: Dress = { low: 0x2f5563, rail: accent, high: 0xe2dac0, over: 0xd9d4c2 };
/** The well goes down this far, to the inside of her bottom, at this distance from the middle. */
const deepAt = (x: number, z: number) =>
  skin(x, roundTo(x, Math.min(Math.abs(z), pool.half), -1), 0.02)[1];

/** The sides of the well under the floor of the bay. They are there as soon as she has a skin. */
export function well(f: Slipway): void {
  const tone = (y: number) =>
    y > -1.2 ? 0xe2dac0 : y > -1.32 ? accent : y > -2.6 ? 0x3f6a72 : 0x2c4d57;
  const rows = [FLOOR - 0.02, -1.2, -1.32, -1.9, -2.6, -3.2];
  const wall = (from: Triple, to: Triple) => {
    const n = Math.max(6, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.5));
    f.sheet(
      (_u, v) =>
        tone(
          ((rows[Math.floor((1 - v) * rows.length)] ?? -4) +
            (rows[Math.floor((1 - v) * rows.length) + 1] ?? -4)) /
            2,
        ),
      n,
      rows.length,
      (u, v) => {
        const [x, , z] = between(from, to, u);
        const y = rows[Math.round((1 - v) * rows.length)] ?? deepAt(x, z);
        return [x, y, z];
      },
    );
  };
  const { fore, aft, half } = pool;
  // Each looks inwards.
  wall([fore, 0, half], [aft, 0, half]);
  wall([aft, 0, -half], [fore, 0, -half]);
  wall([fore, 0, -half], [fore, 0, half]);
  wall([aft, 0, half], [aft, 0, -half]);
  for (const side of [1, -1]) {
    for (let x = fore - 0.7; x > aft; x -= 1.12)
      f.beam(
        0x2c4d57,
        [x, deepAt(x, half) + 0.02, side * (half - 0.03)],
        [x, -1.4, side * (half - 0.03)],
        0.12,
        0.08,
        [0, 0, -side],
      );
    // How far down it is, in case anybody wonders.
    f.within(
      { at: [fore - 0.35, 0, side * (half - 0.012)], ...(side > 0 && { turn: [0, Math.PI, 0] }) },
      () => {
        for (const [i, y] of [-1.75, -2.45, -3.15].entries())
          f.letters(String(i + 1), pale, 0.22, { at: [0, y, 0] }, 0.17);
      },
    );
  }
  for (const s of [1, -1])
    f.rod(
      accent,
      [fore - 0.1, FLOOR + 0.05, -1.95 + s * 0.23],
      [fore - 0.1, -3.4, -1.95 + s * 0.23],
      0.022,
      8,
    );
  for (let i = 0; i < 9; i++)
    f.rod(
      steel,
      [fore - 0.1, -1.1 - i * 0.28, -2.18],
      [fore - 0.1, -1.1 - i * 0.28, -1.72],
      0.016,
      7,
    );
  // A ledge all round the bottom, for the doors to close up against.
  const ledge = -3.7;
  for (const side of [1, -1])
    f.block(
      seal,
      [fore - aft, 0.06, 0.13],
      { at: [(fore + aft) / 2, ledge, side * (half - 0.06)] },
      0.015,
    );
  for (const x of [fore - 0.05, aft + 0.05])
    f.block(seal, [0.12, 0.06, half * 2], { at: [x, ledge, 0] }, 0.015);
  // Lamps under the water, behind thick glass.
  for (const side of [1, -1])
    for (const x of [-9.6, -13.0]) {
      f.within({ at: [x, -1.95, side * half], turn: [(-side * Math.PI) / 2, 0, 0] }, () => {
        f.turned([slate, slate, GLOW], [0.17, 0, 0.16, 0.05, 0.12, 0.055, 0, 0.05], 16);
      });
    }
}
function bayFloor(f: Slipway): void {
  const { fore, aft, half } = pool;
  const [a, b] = [rooms.bay[0], rooms.bay[1]];
  grating(f, [fore + 0.16, b], [-3.68, 3.68], 0xb9c4c8);
  grating(f, [aft - 0.06, fore + 0.16], [half + 0.16, 3.68], 0xb9c4c8);
  grating(f, [aft - 0.06, fore + 0.16], [-3.68, -half - 0.16], 0xb9c4c8);
  grating(f, [a, aft - 0.14], [-3.68, 3.68], 0xb9c4c8);
  f.sheet(0x1c2a30, 1, 1, (u, v) => [mixed(a, b, v), FLOOR - 0.1, mixed(-3.7, -half - 0.02, u)]);
  f.sheet(0x1c2a30, 1, 1, (u, v) => [mixed(a, b, v), FLOOR - 0.1, mixed(half + 0.02, 3.7, u)]);
  f.sheet(0x1c2a30, 1, 1, (u, v) => [
    mixed(fore + 0.02, b, v),
    FLOOR - 0.1,
    mixed(-half - 0.02, half + 0.02, u),
  ]);
  f.sheet(0x1c2a30, 1, 1, (u, v) => [
    mixed(a, aft - 0.02, v),
    FLOOR - 0.1,
    mixed(-half - 0.02, half + 0.02, u),
  ]);
  // A raised edge round the water, in the stripes that mean look where you are going.
  const kerb = (p: Triple, q: Triple) => {
    const n = Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.24);
    for (let i = 0; i < n; i++) {
      const [c, d] = [between(p, q, i / n), between(p, q, (i + 1) / n)];
      f.beam(
        i % 2 ? 0xe0a42a : seal,
        [c[0], FLOOR + 0.02, c[2]],
        [d[0], FLOOR + 0.02, d[2]],
        0.16,
        0.09,
      );
    }
  };
  const [x0, x1, z] = [aft - 0.06, fore + 0.08, half + 0.08];
  kerb([x0, 0, z], [x1, 0, z]);
  kerb([x0, 0, -z], [x1, 0, -z]);
  kerb([x1, 0, -z], [x1, 0, z]);
  kerb([x0, 0, -z], [x0, 0, z]);
  for (const [px, pz] of [
    [-8.05, 0],
    [-8.05, 3.1],
    [-8.05, -3.1],
    [-11.6, 3.35],
    [-11.6, -3.35],
  ] as const)
    f.turned(
      [steel, seal, steel],
      [0.1, FLOOR - 0.04, 0.1, FLOOR + 0.004, 0.075, FLOOR + 0.006, 0, FLOOR - 0.01],
      14,
      { at: [px, 0, pz] },
    );
}
/** Rails round the water, with a chain across each place where somebody goes in. */
function guard(f: Slipway): void {
  const [x0, x1, z] = [pool.aft - 0.05, pool.fore + 0.05, pool.half + 0.05];
  const [low, high] = [FLOOR + 0.06, FLOOR + 1.08];
  const posts = (p: Triple, q: Triple, gap: number) => {
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / gap));
    for (let i = 0; i <= n; i++) {
      const [x, , pz] = between(p, q, i / n);
      f.rod(slate, [x, low, pz], [x, high, pz], 0.021, 8);
      f.turned([slate, slate], [0.05, low - 0.005, 0.045, low + 0.03, 0.021, low + 0.04], 10, {
        at: [x, 0, pz],
      });
      f.rock(accent, 0.03, { at: [x, high, pz] }, 1);
    }
    for (const [y, r, tint] of [
      [high - 0.01, 0.021, accent],
      [mixed(low, high, 0.66), 0.011, steel],
      [mixed(low, high, 0.33), 0.011, steel],
    ] as const)
      f.rod(tint, [p[0], y, p[2]], [q[0], y, q[2]], r, 8);
  };
  posts([x0, 0, z], [x1, 0, z], 1.1);
  posts([x0, 0, -z], [x1, 0, -z], 1.1);
  posts([x0, 0, -z], [x0, 0, z], 1.1);
  posts([x1, 0, -z], [x1, 0, -2.6], 0.3);
  posts([x1, 0, -1.3], [x1, 0, -0.75], 0.6);
  posts([x1, 0, 0.75], [x1, 0, z], 1);
  for (const [a, b] of [
    [-2.6, -1.3],
    [-0.75, 0.75],
  ] as const)
    for (const y of [high - 0.14, FLOOR + 0.55]) {
      const links = 15;
      for (let i = 0; i < links; i++) {
        const at = (t: number): Triple => [x1, y - 0.12 * (1 - (2 * t - 1) ** 2), mixed(a, b, t)];
        const [p, q] = [at(i / links), at((i + 1) / links)];
        f.beam(i % 2 ? 0xe0a42a : 0xc78a1c, p, q, i % 2 ? 0.012 : 0.03, i % 2 ? 0.03 : 0.012);
      }
    }
  f.within({ at: [x1 + 0.03, FLOOR + 0.62, -1.95], turn: [0, Math.PI / 2, 0] }, () => {
    f.block(0x2f7a5a, [0.4, 0.14, 0.012], {}, 0.004);
    f.letters('DIVE', pale, 0.07, { at: [0, 0, 0.008] });
  });
  f.within({ at: [x1 + 0.03, FLOOR + 0.62, 0], turn: [0, Math.PI / 2, 0] }, () => {
    f.block(slate, [0.46, 0.14, 0.012], {}, 0.004);
    f.letters('MANTA', pale, 0.07, { at: [0, 0, 0.008] });
  });
}
/** What lifts, holds and lowers. */
function bayWorks(f: Slipway): void {
  guard(f);
  // One beam down the middle for the hoist, and one on each side that the arms are hung from.
  const run = (z: number, x0: number, x1: number, tint: number, h: number) => {
    f.block(tint, [x1 - x0, 0.025, 0.17], { at: [(x0 + x1) / 2, CEILING - 0.03, z] }, 0.006);
    f.block(tint, [x1 - x0, h, 0.03], { at: [(x0 + x1) / 2, CEILING - 0.03 - h / 2, z] }, 0.006);
    f.block(tint, [x1 - x0, 0.025, 0.15], { at: [(x0 + x1) / 2, CEILING - 0.03 - h, z] }, 0.006);
  };
  run(0, -14.5, -7.8, accent, 0.15);
  for (const side of [1, -1]) {
    run(side * SHOULDER[0], -12.6, -10.0, slate, 0.1);
    for (const x of [-12.2, -11.3, -10.4])
      f.block(slate, [0.2, 0.2, 0.26], { at: [x, SHOULDER[1] + 0.06, side * SHOULDER[0]] }, 0.04);
    runs(
      f,
      [
        -9.8,
        CEILING - 0.08,
        side * (SHOULDER[0] + 0.02),
        -7.75,
        CEILING - 0.08,
        side * (SHOULDER[0] + 0.02),
      ],
      [seal, accent, seal],
      0.045,
      0.015,
    );
  }
  // Forks on the wall for a skimmer, shaped to its keel and lined with cork.
  for (const x of [-10.15, -9.45])
    f.within({ at: [x, 0.02, 3.72] }, () => {
      f.block(slate, [0.16, 0.7, 0.05], { at: [0, 0, 0] }, 0.015);
      for (const y of [-0.24, 0.3]) {
        f.pipe(accent, [0, y, 0, 0, y - 0.02, -0.26, 0, y + 0.13, -0.32], 0.026, 8, 0.08);
        f.block(0xb98d5c, [0.07, 0.03, 0.2], { at: [0, y + 0.02, -0.14] }, 0.01);
      }
    });
  f.block(ivory, [0.62, 0.12, 0.03], { at: [-9.8, 0.62, 3.67] }, 0.01);
  f.letters('SKIMMER', slate, 0.06, { at: [-9.8, 0.62, 3.652], turn: [0, Math.PI, 0] });
  // The valve wheels that let the sea in and keep it out, on the after wall.
  f.within({ at: [-14.58, 0, 0], turn: [0, Math.PI / 2, 0] }, () => {
    for (const [i, x] of [2.75, 2.25].entries()) {
      f.pipe(
        i ? 0x55808c : 0x9e4632,
        [x, FLOOR, 0.1, x, 1.3, 0.1, x + 0.4, 1.45, 0.1],
        0.06,
        10,
        0.2,
      );
      f.within({ at: [x, 0.1, 0.16], turn: [Math.PI / 2, 0, 0] }, () => {
        f.turned([steel, steel], [0.09, -0.06, 0.08, 0.02, 0.03, 0.04, 0.03, 0.1], 12);
        f.hoop(i ? cloth : accent, 0.13, 0.016, 18, { at: [0, 0.1, 0], turn: [Math.PI / 2, 0, 0] });
        for (const a of [0, 1.05, 2.1])
          f.rod(
            i ? cloth : accent,
            [Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13],
            [-Math.cos(a) * 0.13, 0.1, -Math.sin(a) * 0.13],
            0.009,
            5,
          );
      });
      f.block(pale, [0.2, 0.09, 0.01], { at: [x, 0.42, 0.165] }, 0.003);
    }
  });
}
/** Where an arm is hung: how far from the middle, and how high. Then its two bones. */
export const SHOULDER: Pair = [2.15, 1.36];
export const BONES: Pair = [1.42, 1.62];
function bayHome(f: Slipway): void {
  const dress = bayDress;
  const [aft, fore] = [-14.6, -7.7];
  lining(f, dress, aft, fore);
  bulkhead(f, dress, fore, -1, 0.65, { trim: steel });
  bulkhead(f, dress, aft, 1, 0.55, { trim: steel });
  reveal(f, slate, { at: [-14.75, 0, 0], half: 0.55, thick: 0.3 });
  for (const x of [-8.25, -9.0, -10.75, -12.45, -14.15]) rib(f, x, slate);
  bayFloor(f);
  for (const side of [1, -1]) for (const x of [-8.7, -10.6, -12.5]) strip(f, x, side * 1.05, 1.35);
  for (const side of [1, -1])
    backup(f, {
      at: [side > 0 ? fore - 0.01 : aft + 0.01, 1.32, side * 1.25],
      turn: [0, 0, (side * Math.PI) / 2],
    });
  // Suits on their hooks between the ports, with their helmets over them.
  for (const [i, x] of [-13.0 + 0.3, -12.2].entries())
    suit(f, i ? accent : ivory, { at: [x, 0.62, -inner(x, 0.5) + 0.02] });
  f.block(slate, [1.1, 0.03, 0.26], { at: [-12.45, 0.86, -inner(-12.4, 0.8) + 0.13] }, 0.008);
  f.block(slate, [1.1, 0.05, 0.03], { at: [-12.45, 0.6, -inner(-12.4, 0.6) + 0.03] }, 0.008);
  for (const [i, x] of [-12.7, -12.2].entries())
    helmet(f, i ? accent : ivory, {
      at: [x, 0.98, -inner(x, 0.9) + 0.15],
      turn: [0, i ? 0.3 : -0.25, 0],
    });
  f.block(slate, [1.1, 0.04, 0.24], { at: [-12.45, FLOOR + 0.05, -3.56] }, 0.01);
  for (const x of [-12.8, -12.62, -12.3, -12.12])
    cushion(f, seal, [0.12, 0.1, 0.26], { at: [x, FLOOR + 0.11, -3.52] }, { square: 4, sides: 12 });
  // Lockers and a long low bench on the same side, and bottles in their rack across the way.
  f.within({ at: [-9.7, 0, -3.7] }, () => {
    for (let i = 0; i < 4; i++) {
      const x = -0.72 + i * 0.48;
      f.block(
        [0x55808c, ivory, accent, 0x55808c][i] ?? ivory,
        [0.46, 1.5, 0.2],
        { at: [x, 0.0, 0.1] },
        0.02,
      );
      f.block(seal, [0.03, 0.12, 0.02], { at: [x + 0.16, 0, 0.205] }, 0.005);
      for (let k = 0; k < 3; k++)
        f.box(slate, [0.22, 0.012, 0.006], { at: [x, 0.55 + k * 0.035, 0.201] });
      f.box(pale, [0.12, 0.05, 0.004], { at: [x, 0.42, 0.202] });
    }
  });
  f.within({ at: [-12.45, 0, 3.7], turn: [0, Math.PI, 0] }, () => {
    for (let i = 0; i < 6; i++) {
      const x = -0.5 + i * 0.2;
      const tint = [0xe0a42a, ivory, 0xe0a42a, 0x2f7a5a, ivory, 0xe0a42a][i] ?? ivory;
      f.turned(
        [seal, tint, tint, tint, brass, brass],
        [0.06, 0, 0.082, 0.03, 0.082, 0.52, 0.05, 0.6, 0.022, 0.62, 0.026, 0.68, 0, 0.68],
        12,
        { at: [x, -0.6, 0.12] },
      );
    }
    for (const y of [-0.45, -0.16])
      f.pipe(slate, [-0.64, y, 0, -0.64, y, 0.22, 0.64, y, 0.22, 0.64, y, 0], 0.014, 6, 0.04);
    f.block(slate, [1.3, 0.04, 0.26], { at: [0, -0.62, 0.13] }, 0.01);
    f.block(slate, [1.2, 0.04, 0.12], { at: [0, 0.25, 0.04] }, 0.01);
    // Fins and masks over them.
    for (let i = 0; i < 4; i++) {
      const tint = [accent, 0x55808c, 0xe0a42a, accent][i] ?? accent;
      cutout(
        f,
        tint,
        [
          [-0.085, -0.34],
          [-0.05, -0.38],
          [0.05, -0.38],
          [0.085, -0.34],
          [0.06, 0],
          [-0.06, 0],
        ],
        0.016,
        { at: [-0.46 + i * 0.22, 0.24, 0.12] },
        seal,
      );
      cushion(
        f,
        seal,
        [0.11, 0.1, 0.1],
        { at: [-0.46 + i * 0.22, 0.24, 0.13] },
        { square: 3, sides: 10 },
      );
    }
  });
  // A board for whoever goes out: name, time out, time back.
  f.within({ at: [fore - 0.012, 0, 0], turn: [0, -Math.PI / 2, 0] }, () => {
    f.block(0x24343a, [0.72, 0.6, 0.02], { at: [1.35, 0.7, 0] }, 0.006);
    f.block(oak, [0.78, 0.03, 0.03], { at: [1.35, 1.01, 0.004] }, 0.006);
    f.block(oak, [0.78, 0.03, 0.05], { at: [1.35, 0.39, 0.014] }, 0.006);
    for (let i = 0; i < 5; i++)
      f.box(0x7d9094, [0.6 - 0.11 * ((i * 3) % 4), 0.012, 0.002], {
        at: [1.32 - 0.03 * (i % 2), 0.9 - i * 0.1, 0.012],
      });
    f.letters('OUT', pale, 0.05, { at: [1.15, 0.94, 0.012] });
    extinguisher(f, { at: [-1.0, -0.6, 0] });
    f.within({ at: [-1.45, 0.72, 0] }, () => {
      f.hoop(accent, 0.24, 0.05, 24, { at: [0, 0, 0.05] });
      for (let i = 0; i < 4; i++)
        f.within(
          {
            at: [Math.cos(i * 1.57 + 0.78) * 0.24, Math.sin(i * 1.57 + 0.78) * 0.24, 0.05],
            turn: [0, 0, i * 1.57 + 0.78],
          },
          () => f.block(pale, [0.12, 0.09, 0.112], {}, 0.03),
        );
    });
  });
}
/** A diving suit, hung up by its neck. +Z is out from the wall. */
function suit(f: Slipway, tint: number, placing: Placing): void {
  f.within(placing, () => {
    f.pipe(steel, [0, 0.0, 0, 0, 0.0, 0.1, 0, -0.03, 0.12], 0.01, 6, 0.03);
    f.sheet(
      (_u, v) => (v < 0.08 ? steel : v > 0.52 && v < 0.6 ? seal : tint),
      16,
      12,
      (u, v) => {
        const a = -u * Math.PI * 2;
        const w =
          [0.09, 0.1, 0.2, 0.225, 0.21, 0.19, 0.175, 0.18, 0.19, 0.19, 0.18, 0.14, 0.02][
            Math.round(v * 12)
          ] ?? 0.1;
        return [Math.cos(a) * w, -0.03 - v * 0.74, 0.13 + Math.sin(a) * Math.min(w, 0.1)];
      },
    );
    for (const s of [1, -1]) {
      f.pipe(
        tint,
        [s * 0.16, -0.17, 0.13, s * 0.26, -0.32, 0.13, s * 0.25, -0.72, 0.15],
        0.062,
        10,
        0.12,
      );
      f.turned([seal, seal, seal], [0.03, -0.12, 0.05, -0.08, 0.06, 0, 0.064, 0.02], 10, {
        at: [s * 0.25, -0.73, 0.15],
      });
      f.pipe(
        tint,
        [s * 0.09, -0.66, 0.13, s * 0.11, -1.0, 0.13, s * 0.11, -1.36, 0.14],
        0.085,
        10,
        0.1,
      );
      f.block(seal, [0.12, 0.13, 0.05], { at: [s * 0.11, -1.0, 0.21] }, 0.02);
      f.block(steel, [0.14, 0.035, 0.05], { at: [s * 0.07, -0.18, 0.225] }, 0.012);
    }
    f.block(slate, [0.2, 0.13, 0.06], { at: [0, -0.34, 0.235] }, 0.02);
    f.box(GLOW, [0.03, 0.014, 0.004], { at: [0.05, -0.31, 0.267] });
  });
}
function helmet(f: Slipway, tint: number, placing: Placing): void {
  f.within(placing, () => {
    f.turned(
      [brass, brass, tint, tint, tint, tint, tint],
      [
        0.12, -0.1, 0.13, -0.075, 0.12, -0.06, 0.145, 0, 0.13, 0.07, 0.09, 0.115, 0.04, 0.138, 0,
        0.142,
      ],
      18,
    );
    f.within({ at: [0, 0.01, 0.115], turn: [Math.PI / 2, 0, 0] }, () =>
      f.turned(
        [brass, brass, 0x1d3a42, 0x2f5f6b],
        [0.095, -0.02, 0.095, 0.02, 0.08, 0.028, 0.05, 0.04, 0, 0.045],
        16,
      ),
    );
    for (const s of [1, -1])
      f.turned([brass, 0x1d3a42], [0.045, 0, 0.04, 0.02, 0, 0.016], 12, {
        at: [s * 0.135, 0.01, 0.02],
        turn: [0, 0, (-s * Math.PI) / 2],
      });
  });
}

/** Arms, hoist, valves and lamps that turn. */
function bayRig(rig: Rigging): void {
  rig.limb('engines', 2, [-14.75, FLOOR, 0], (f) => {
    tightDoor(f, 0.55, 1);
  });
  const [L1, L2] = BONES;
  for (const [name, side] of [
    ['port', -1],
    ['starboard', 1],
  ] as const) {
    const at: Triple = [-11.3, SHOULDER[1], side * SHOULDER[0]];
    // Made lying along +Y from each joint, and folded away by whoever moves them.
    rig.limb(`clamp-${name}`, 3, at, (f) => {
      for (const x of [-0.62, 0.62]) {
        f.beam(accent, [x, 0, 0], [x, L1, 0], 0.13, 0.1, [0, 0, 1]);
        f.block(seal, [0.06, L1 * 0.55, 0.112], { at: [x, L1 * 0.5, 0] }, 0.015);
        for (const y of [0, L1])
          f.turned(
            [steel, slate, slate, steel],
            [0, -0.09, 0.085, -0.085, 0.09, 0, 0.085, 0.085, 0, 0.09],
            14,
            { at: [x, y, 0], turn: [0, 0, Math.PI / 2] },
          );
      }
      f.rod(steel, [-0.62, 0, 0], [0.62, 0, 0], 0.045, 10);
      f.rod(steel, [-0.62, L1, 0], [0.62, L1, 0], 0.045, 10);
      f.rod(slate, [-0.3, 0.12, 0.05], [-0.3, L1 * 0.62, 0.05], 0.05, 10);
      f.rod(steel, [-0.3, L1 * 0.6, 0.05], [-0.3, L1 - 0.02, 0], 0.028, 8);
      f.block(accent, [1.1, 0.1, 0.05], { at: [0, L1 * 0.62, 0] }, 0.02);
    });
    rig.limb(
      `grip-${name}`,
      3,
      [at[0], at[1] + L1, at[2]],
      (f) => {
        for (const x of [-0.62, 0.62])
          f.beam(ivory, [x, 0, 0], [x, L2 - 0.12, 0], 0.1, 0.085, [0, 0, 1]);
        f.block(ivory, [1.2, 0.09, 0.05], { at: [0, L2 * 0.45, 0] }, 0.02);
        for (const x of [-0.62, 0.62])
          f.block(seal, [0.112, 0.2, 0.095], { at: [x, L2 * 0.7, 0] }, 0.015);
      },
      `clamp-${name}`,
    );
    rig.limb(
      `pad-${name}`,
      3,
      [at[0], at[1] + L1 + L2 - 0.1, at[2]],
      (f) => {
        f.rod(steel, [-0.66, 0, 0], [0.66, 0, 0], 0.045, 10);
        f.block(slate, [1.56, 0.08, 0.26], { at: [0, 0.09, 0] }, 0.03);
        for (let i = 0; i < 6; i++)
          f.block(seal, [0.22, 0.07, 0.24], { at: [-0.64 + i * 0.256, 0.15, 0] }, 0.03);
        for (const x of [-0.74, 0.74])
          f.block(accent, [0.05, 0.1, 0.27], { at: [x, 0.09, 0] }, 0.015);
      },
      `grip-${name}`,
    );
  }
  rig.limb('hoist', 3, [-9.2, CEILING - 0.2, 0], (f) => {
    f.block(slate, [0.3, 0.2, 0.26], { at: [0, -0.08, 0] }, 0.04);
    f.block(accent, [0.305, 0.05, 0.265], { at: [0, -0.08, 0] }, 0.01);
    for (const x of [-0.09, 0.09])
      for (const z of [-0.06, 0.06])
        f.turned([steel, seal], [0.045, -0.02, 0.045, 0.02, 0, 0.022], 12, {
          at: [x, 0.05, z],
          turn: [Math.PI / 2, 0, 0],
        });
  });
  rig.limb(
    'hook',
    3,
    [-9.2, CEILING - 0.38, 0],
    (f) => {
      for (let i = 0; i < 13; i++)
        f.hoop(steel, 0.017, 0.006, 8, {
          at: [0, -0.02 - i * 0.034, 0],
          turn: [0, (i % 2) * 1.57, 0],
          scale: [0.75, 1.35, 1],
        });
      f.block(accent, [0.09, 0.12, 0.07], { at: [0, -0.5, 0] }, 0.025);
      f.pipe(
        steel,
        [
          0, -0.55, 0, 0, -0.62, 0, 0.055, -0.66, 0, 0.05, -0.74, 0, -0.03, -0.75, 0, -0.055, -0.68,
          0,
        ],
        0.016,
        8,
        0.04,
      );
    },
    'hoist',
  );
  for (const [i, x, z] of [
    [0, -7.85, 1.0],
    [1, -14.45, -1.0],
  ] as const) {
    rig.limb(`beacon-${String(i)}`, 3, [x, CEILING - 0.05, z], (f) => {
      f.turned(
        [0xff8a2a, 0xff8a2a, 0xff8a2a, slate, slate],
        [0, -0.12, 0.055, -0.1, 0.06, -0.01, 0.075, 0, 0.075, 0.045, 0, 0.05],
        14,
      );
      f.block(BACKUP, [0.05, 0.07, 0.012], { at: [0, -0.055, 0.045] }, 0.004);
    });
  }
}

// ----------------------------------------------------------------------------- Engine room

const engineDress: Dress = { low: slate, rail: accent, high: 0xd2ccb6, over: 0xc4beab };
/** Where the four cylinders of an engine stand along her. */
export const CYLINDERS = [-18.42, -17.76, -17.1, -16.44] as const;
/** From the middle of the room out: the push rods, the pin of the rockers and the cylinders. */
const [PUSH, PIN, BORE] = [1.62, 1.94, 2.3];
const PIN_HIGH = 0.52;
const enamel = 0x6a9c8c;

/** One engine, on starboard. The other is its mirror image. */
function engine(f: Slipway): void {
  const [x0, x1, , , z0, z1] = built.starboard_engine;
  const [x, w] = [(x0 + x1) / 2, x1 - x0];
  // Bedded on rubber, so that she is quiet, and bolted down in case she is not upright.
  f.block(seal, [w, 0.08, z1 - z0 - 0.06], { at: [x, FLOOR + 0.04, (z0 + z1) / 2 + 0.02] }, 0.012);
  f.block(
    slate,
    [w - 0.06, 0.12, z1 - z0 - 0.12],
    { at: [x, FLOOR + 0.14, (z0 + z1) / 2 + 0.02] },
    0.03,
  );
  for (let i = 0; i < 6; i++)
    f.stud(steel, 0.03, { at: [x0 + 0.2 + i * 0.5, FLOOR + 0.2, z0 + 0.09] });
  // The crankcase, with a round window over every crank.
  f.sheet(
    (u) => (Math.floor(u * 12) % 3 === 2 ? shadeOf(enamel, 0.85) : enamel),
    12,
    12,
    (u, v) => {
      const a = mixed(-0.35, Math.PI + 0.35, v);
      return [
        mixed(x1 - 0.32, x0 + 0.05, u),
        -0.46 + Math.sin(a) * 0.36,
        2.02 + Math.cos(a) * 0.62,
      ];
    },
  );
  for (const [end, face] of [
    [x1 - 0.32, 1],
    [x0 + 0.05, -1],
  ] as const)
    f.within({ at: [end, -0.46, 2.02], scale: [face, 1, 1] }, () => {
      cutout(
        f,
        enamel,
        evenly(-0.35, Math.PI + 0.35, 14).map((a): Pair => [
          Math.cos(a) * 0.62,
          Math.sin(a) * 0.36,
        ]),
        0.05,
        { turn: [0, Math.PI / 2, 0], scale: [-1, 1, 1] },
        shadeOf(enamel, 0.8),
      );
    });
  for (const cx of CYLINDERS) {
    f.within({ at: [cx, -0.5, 1.375], turn: [-Math.PI / 2 + 0.05, 0, 0] }, () => {
      f.turned(
        [brass, brass, brass, 0x1b2426],
        [0.19, -0.03, 0.18, 0.04, 0.13, 0.05, 0.12, 0.03, 0, 0.02],
        18,
      );
      for (let i = 0; i < 6; i++)
        f.stud(steel, 0.013, {
          at: [Math.cos(i * 1.047) * 0.155, 0.044, Math.sin(i * 1.047) * 0.155],
        });
      f.within({ at: [0, 0.028, 0] }, () => f.block(0xff9a4a, [0.15, 0.004, 0.04], {}, 0.001));
    });
    // A cylinder with fins, a head and a cup of oil.
    const fins: number[] = [0.23, -0.14];
    for (let i = 0; i < 5; i++)
      fins.push(
        0.19,
        -0.13 + i * 0.068,
        0.245,
        -0.118 + i * 0.068,
        0.245,
        -0.092 + i * 0.068,
        0.19,
        -0.08 + i * 0.068,
      );
    fins.push(0.25, 0.22, 0.25, 0.27, 0.2, 0.3, 0.07, 0.31, 0.06, 0.35, 0, 0.35);
    f.turned(
      fins
        .slice(2)
        .map((_v, i) => (i > 20 ? brass : i > 18 ? ivory : i % 4 === 1 ? 0xc9c2ad : 0x9aa39f)),
      fins,
      15,
      { at: [cx, 0, BORE] },
    );
    for (let i = 0; i < 6; i++)
      f.stud(brass, 0.018, {
        at: [cx + Math.cos(i * 1.047) * 0.2, 0.285, BORE + Math.sin(i * 1.047) * 0.2],
      });
    // The stand that carries its rocker, and the guide for its push rod.
    f.beam(slate, [cx, -0.13, PIN], [cx, PIN_HIGH - 0.03, PIN], 0.17, 0.05, [0, 0, 1]);
    for (const s of [1, -1])
      f.block(slate, [0.03, 0.14, 0.09], { at: [cx + s * 0.062, PIN_HIGH, PIN] }, 0.01);
    f.rod(brass, [cx - 0.095, PIN_HIGH, PIN], [cx + 0.095, PIN_HIGH, PIN], 0.026, 9);
    f.turned([brass, brass], [0.05, -0.2, 0.045, -0.08, 0.028, -0.06, 0.028, -0.02], 10, {
      at: [cx, 0, PUSH],
    });
    // Out through copper, into one pipe along the back.
    f.pipe(
      0xb0704a,
      [cx + 0.02, 0.2, BORE + 0.2, cx + 0.02, 0.2, BORE + 0.38, cx + 0.12, 0.42, BORE + 0.38],
      0.05,
      9,
      0.12,
    );
  }
  f.pipe(
    0xb0704a,
    [
      x0 + 0.3,
      0.42,
      BORE + 0.38,
      x1 - 0.4,
      0.42,
      BORE + 0.38,
      x1 - 0.15,
      0.9,
      BORE + 0.32,
      x1 - 0.15,
      CEILING,
      BORE + 0.05,
    ],
    0.085,
    12,
    0.3,
  );
  for (const t of [0.2, 0.5, 0.8])
    f.turned([steel, steel], [0.1, -0.03, 0.105, 0, 0.1, 0.03], 12, {
      at: [mixed(x0 + 0.3, x1 - 0.4, t), 0.42, BORE + 0.38],
      turn: [0, 0, Math.PI / 2],
    });
  // A rail to hold, bolted down to her bed at both ends.
  f.pipe(
    brass,
    [
      x0 + 0.1,
      FLOOR + 0.19,
      z0 + 0.12,
      x0 + 0.1,
      0.12,
      z0 + 0.03,
      x1 - 0.42,
      0.12,
      z0 + 0.03,
      x1 - 0.42,
      FLOOR + 0.19,
      z0 + 0.12,
    ],
    0.016,
    8,
    0.12,
  );
  for (const x of [x0 + 0.1, x1 - 0.42])
    f.turned([brass, brass], [0.045, 0, 0.04, 0.02, 0.02, 0.05], 10, {
      at: [x, FLOOR + 0.195, z0 + 0.12],
    });
  // Half a guard over the flywheel.
  const arch = evenly(-0.5, Math.PI + 0.5, 20).map((a): Knot => ({
    at: [x1 - 0.12, -0.3 + Math.sin(a) * 0.56, 2.02 + Math.cos(a) * 0.56],
    up: [0, Math.sin(a), Math.cos(a)],
  }));
  f.sweep(accent, arch, box(0.2, 0.018, 0.006));
  f.block(slate, [0.16, 0.3, 0.12], { at: [x1 - 0.12, -0.72, 2.02] }, 0.02);
}
/** The column in the middle: what all of her power comes out of. */
function heart(f: Slipway): void {
  f.within({ at: [CORE[0], 0, 0] }, () => {
    f.turned(
      [seal, slate, slate, steel, brass, brass, slate],
      [
        0.62,
        FLOOR,
        0.61,
        FLOOR + 0.06,
        0.55,
        FLOOR + 0.1,
        0.52,
        FLOOR + 0.24,
        0.45,
        FLOOR + 0.28,
        0.45,
        FLOOR + 0.34,
        0.36,
        FLOOR + 0.37,
        0.27,
        FLOOR + 0.37,
      ],
      28,
    );
    f.turned(
      [slate, brass, brass, steel, slate],
      [0.27, 1.12, 0.36, 1.12, 0.45, 1.15, 0.45, 1.22, 0.4, 1.3, 0.55, CEILING],
      28,
    );
    f.turned([brass, brass, brass], [0.31, 0.24, 0.345, 0.25, 0.345, 0.31, 0.31, 0.32], 28);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.26;
      f.rod(
        steel,
        [Math.cos(a) * 0.39, FLOOR + 0.3, Math.sin(a) * 0.39],
        [Math.cos(a) * 0.39, 1.18, Math.sin(a) * 0.39],
        0.02,
        8,
      );
      f.stud(brass, 0.035, { at: [Math.cos(a) * 0.39, FLOOR + 0.33, Math.sin(a) * 0.39] });
    }
    for (let i = 0; i < 12; i++)
      f.stud(steel, 0.024, {
        at: [Math.cos(i * 0.5236) * 0.57, FLOOR + 0.08, Math.sin(i * 0.5236) * 0.57],
      });
    for (const s of [1, -1]) {
      f.pipe(
        0xb0704a,
        [0.1, FLOOR + 0.16, s * 0.5, 0.35, FLOOR + 0.16, s * 0.72, 0.5, FLOOR + 0.16, s * 1.2],
        0.055,
        10,
        0.2,
      );
      f.pipe(accent, [0, 1.38, s * 0.42, 0.1, 1.38, s * 0.9, 0.2, 1.46, s * 1.6], 0.04, 9, 0.2);
    }
  });
}
export const CORE: readonly [x: number, radius: number, low: number, high: number] = [
  -18.95,
  0.262,
  FLOOR + 0.36,
  1.13,
];
/** The switches: where each stands across her on the forward wall, and what is written over it. */
export const BREAKERS = [
  ['drive', -0.87],
  ['pumps', -1.27],
  ['house', -1.67],
  ['bay', -2.07],
] as const;
/** The forward wall of the engine room, which is where its face is. */
const FRONT = -14.905;
/** The needles there: across her and up. */
export const NEEDLES: readonly Pair[] = [
  [1.75, 1.02],
  [2.05, 1.02],
  [2.35, 1.02],
  [1.75, 0.72],
  [2.05, 0.72],
  [2.35, 0.72],
];

function enginesWorks(f: Slipway): void {
  f.sides(() => {
    engine(f);
    pump(f);
  });
  heart(f);
  // Facing aft: X runs to port here, and +Z is out into the room.
  f.within({ at: [FRONT, 0, 0], turn: [0, -Math.PI / 2, 0] }, () => {
    f.within({ at: [-1.47, 0.36, 0] }, () => {
      f.block(ivory, [1.72, 1.2, 0.09], { at: [0, 0.03, 0.04] }, 0.03);
      f.block(slate, [1.66, 0.74, 0.02], { at: [0, 0.0, 0.085] }, 0.008);
      f.box(accent, [1.66, 0.02, 0.006], { at: [0, 0.4, 0.086] });
      f.letters('POWER', slate, 0.1, { at: [-0.52, 0.52, 0.087] }, 0.18);
      for (let i = 0; i < 9; i++)
        f.box(slate, [0.5, 0.01, 0.006], { at: [0.5, 0.46 + i * 0.016, 0.086] });
    });
    for (const [name, z] of BREAKERS)
      f.within({ at: [z, 0.36, 0.095] }, () => {
        f.block(0x2a3a42, [0.3, 0.56, 0.02], { at: [0, 0.02, 0] }, 0.01);
        f.block(0x0a1418, [0.05, 0.42, 0.012], { at: [0, -0.02, 0.008] }, 0.004);
        for (const side of [1, -1])
          f.block(steel, [0.03, 0.12, 0.05], { at: [side * 0.045, -0.02, 0.02] }, 0.008);
        for (const [y, tint] of [
          [0.17, 0x67c08a],
          [-0.21, 0xc23a22],
        ] as const)
          f.box(tint, [0.05, 0.02, 0.004], { at: [0.075, y, 0.012] });
        f.turned([seal, brass, 0x1c3a30], [0.036, 0, 0.034, 0.014, 0.024, 0.016, 0, 0.01], 12, {
          at: [0, 0.255, 0.008],
          turn: [Math.PI / 2, 0, 0],
        });
        f.letters(name.toUpperCase(), pale, 0.046, { at: [0, 0.345, 0.004] }, 0.2);
      });
    // The one that drops them all, in a frame nobody can mistake.
    f.within({ at: [1.05, 0.35, 0] }, () => {
      f.block(0xe0a42a, [0.6, 0.86, 0.07], { at: [0, 0, 0.03] }, 0.025);
      for (let i = 0; i < 9; i++) {
        const y = -0.37 + i * 0.093;
        for (const s of [1, -1])
          f.quad(
            [s * 0.262 - 0.033, y - 0.02, 0.0665],
            [s * 0.262 + 0.033, y + 0.012, 0.0665],
            [s * 0.262 + 0.033, y + 0.052, 0.0665],
            [s * 0.262 - 0.033, y + 0.02, 0.0665],
            [seal],
          );
      }
      f.block(slate, [0.44, 0.7, 0.02], { at: [0, 0, 0.064] }, 0.01);
      f.letters('STOP', 0xffffff, 0.09, { at: [0, 0.26, 0.076] }, 0.2);
      f.turned([seal, steel, seal], [0.1, 0, 0.09, 0.025, 0.05, 0.028, 0.04, 0.0], 16, {
        at: [0, 0.02, 0.07],
        turn: [Math.PI / 2, 0, 0],
      });
      f.quad(
        [-0.05, -0.27, 0.0755],
        [0.05, -0.27, 0.0755],
        [0, -0.33, 0.0755],
        [0, -0.33, 0.0755],
        [accent],
      );
    });
    f.block(walnut, [1.06, 0.72, 0.04], { at: [2.05, 0.87, 0.015] }, 0.02);
    for (const [across, y] of NEEDLES) dial(f, 0.115, { at: [across, y, 0.036] });
    for (const s of [-1, 1])
      f.stud(brass, 0.02, { at: [2.05 + s * 0.48, 0.56, 0.036], turn: [Math.PI / 2, 0, 0] });
  });
  // Cables out of the board, over the ceiling to everything that wants them.
  runs(
    f,
    [
      -14.98,
      0.95,
      -1.2,
      -14.98,
      CEILING - 0.12,
      -1.2,
      -15.4,
      CEILING - 0.07,
      -1.0,
      -18.4,
      CEILING - 0.07,
      -1.0,
    ],
    [seal, accent, seal, 0xd6c27a, seal],
    0.05,
    0.018,
  );
  runs(
    f,
    [-14.95, CEILING - 0.09, 0.9, -18.5, CEILING - 0.09, 0.9],
    [0x55808c, 0x9e4632, brass],
    0.13,
    0.045,
  );
  for (const x of [-15.6, -16.9, -18.1]) {
    f.block(steel, [0.06, 0.03, 0.42], { at: [x, CEILING - 0.03, 0.9] }, 0.008);
    f.block(steel, [0.06, 0.025, 0.34], { at: [x, CEILING - 0.03, -1.0] }, 0.008);
  }
  for (const [z, tint] of [
    [0.77, cloth],
    [1.03, accent],
  ] as const)
    f.within({ at: [-15.9, CEILING - 0.09, z] }, () => {
      f.hoop(tint, 0.08, 0.012, 14, { at: [0, -0.14, 0], turn: [Math.PI / 2, 0, 0] });
      f.rod(steel, [0, -0.15, 0], [0, 0, 0], 0.012, 6);
      f.rod(tint, [-0.08, -0.14, 0], [0.08, -0.14, 0], 0.007, 5);
    });
}
/** A pump in the corner, with its pipes down through the floor. */
function pump(f: Slipway): void {
  f.within({ at: [-15.42, 0, 2.42] }, () => {
    f.block(slate, [0.6, 0.1, 0.5], { at: [0, FLOOR + 0.05, 0] }, 0.03);
    f.within({ at: [0, FLOOR + 0.34, 0], turn: [0, 0, -Math.PI / 2] }, () => {
      f.turned(
        [0x9e4632, 0x9e4632, 0x9e4632, 0x9e4632, steel],
        [0, -0.28, 0.14, -0.27, 0.2, -0.2, 0.2, 0.04, 0.12, 0.1, 0.12, 0.14],
        18,
      );
      for (let i = 0; i < 8; i++)
        f.box(0x7a3327, [0.02, 0.2, 0.03], {
          at: [Math.cos(i * 0.785) * 0.205, -0.08, Math.sin(i * 0.785) * 0.205],
          turn: [0, -i * 0.785, 0],
        });
    });
    f.pipe(
      0x55808c,
      [-0.1, FLOOR + 0.5, 0, -0.1, 0.1, 0, -0.1, 0.1, 0.26, -0.1, CEILING, 0.2],
      0.055,
      10,
      0.12,
    );
    f.pipe(
      0x55808c,
      [0.16, FLOOR + 0.34, 0, 0.32, FLOOR + 0.34, 0, 0.32, FLOOR, 0],
      0.055,
      10,
      0.1,
    );
    for (const y of [-0.2, 0.6])
      f.turned([steel, steel], [0.085, -0.025, 0.09, 0, 0.085, 0.025], 12, {
        at: [-0.1, y, y > 0 ? 0.24 : 0],
      });
    dial(f, 0.06, { at: [-0.1, -0.02, -0.075], turn: [0, Math.PI, 0] });
  });
}
function enginesHome(f: Slipway): void {
  const dress = engineDress;
  const [aft, fore] = [-19.35, -14.9];
  lining(f, dress, aft, fore);
  bulkhead(f, dress, fore, -1, 0.55, { trim: steel });
  bulkhead(f, dress, aft, 1, 0, { trim: steel });
  for (const x of [-15.75, -16.95, -18.2])
    rib(f, x, slate, { from: x > -18.5 && x < -15.6 ? WALL : FLOOR });
  grating(f, [aft, fore], [-1.2, 1.2], 0xb9c4c8);
  for (const s of [1, -1]) tread(f, [-16.02, fore], () => (s > 0 ? [1.2, 2.9] : [-2.9, -1.2]));
  for (const s of [1, -1])
    f.sheet(0x3a4a52, 1, 2, (u, v) => [
      mixed(aft, -16.0, v),
      FLOOR,
      s > 0 ? mixed(1.2, 2.9, u) : mixed(-2.9, -1.2, u),
    ]);
  // Below the bars: more pipes, and a little oily water.
  f.sheet(0x141d21, 2, 6, (u, v) => [mixed(aft, fore, v), FLOOR - 0.34, mixed(-2.6, 2.6, u)]);
  for (const [z, tint, r] of [
    [-0.8, 0x9e4632, 0.06],
    [-0.45, 0x55808c, 0.05],
    [0.4, brass, 0.035],
    [0.7, 0xb0704a, 0.07],
  ] as const)
    f.rod(tint, [aft, FLOOR - 0.2, z], [fore, FLOOR - 0.2, z], r, 8);
  for (const x of [-16.0, -17.6]) strip(f, x, 0, 1.2);
  for (const s of [1, -1]) strip(f, -17.4, s * 1.95, 1.5, CEILING - 0.01);
  backup(f, { at: [fore - 0.01, 1.36, 0.95], turn: [0, 0, Math.PI / 2] });
  backup(f, { at: [aft + 0.01, 1.3, 1.1], turn: [0, 0, -Math.PI / 2] });
  extinguisher(f, { at: [fore - 0.01, -0.66, 0.7], turn: [0, -Math.PI / 2, 0] });
  // Ear defenders, rags and the long can with a thin spout.
  f.within({ at: [fore - 0.012, -0.38, 1.6], turn: [0, -Math.PI / 2, 0] }, () => {
    f.block(oak, [0.7, 0.03, 0.16], { at: [0, -0.02, 0.08] }, 0.008);
    f.turned(
      [accent, accent, accent],
      [0.05, 0, 0.055, 0.02, 0.045, 0.1, 0.012, 0.13, 0.01, 0.15, 0, 0.15],
      12,
      { at: [-0.2, 0, 0.09] },
    );
    f.pipe(brass, [-0.2, 0.14, 0.09, -0.13, 0.22, 0.09, 0.0, 0.26, 0.1], 0.005, 5, 0.03);
    cushion(f, 0x9e4632, [0.16, 0.06, 0.12], { at: [0.05, 0.02, 0.08] }, { square: 3, sides: 10 });
    f.pipe(
      seal,
      [0.18, 0.05, 0.08, 0.2, 0.16, 0.08, 0.28, 0.16, 0.08, 0.3, 0.05, 0.08],
      0.01,
      6,
      0.05,
    );
    for (const x of [0.18, 0.3])
      cushion(f, accent, [0.05, 0.09, 0.08], { at: [x, 0.04, 0.08] }, { square: 3, sides: 10 });
  });
}
/** Everything in here that never stands still. */
function enginesRig(rig: Rigging): void {
  for (const [name, side] of [
    ['port', -1],
    ['starboard', 1],
  ] as const) {
    for (const [i, x] of CYLINDERS.entries()) {
      rig.limb(`${name}-rocker-${String(i)}`, 3, [x, PIN_HIGH, PIN * side], (f) => {
        f.within({ scale: [1, 1, side] }, () => {
          f.sheet(ivory, 12, 8, (u, v) => {
            const a = u * Math.PI * 2;
            const t = mixed(-1, 1, v);
            const [w, h] = [0.028 + 0.012 * (1 - t * t), 0.02 + 0.045 * (1 - t * t)];
            return [Math.cos(a) * w, Math.sin(a) * h + 0.015 * t * t, t * 0.36];
          });
          for (const z of [-0.34, 0.36])
            f.turned([brass, brass], [0, -0.04, 0.034, -0.035, 0.034, 0.035, 0, 0.04], 10, {
              at: [0, 0.012, z],
              turn: [0, 0, Math.PI / 2],
            });
          f.turned([accent, accent], [0, -0.05, 0.058, -0.045, 0.058, 0.045, 0, 0.05], 14, {
            turn: [0, 0, Math.PI / 2],
          });
        });
      });
      rig.limb(`${name}-piston-${String(i)}`, 3, [x, 0.35, BORE * side], (f) => {
        f.rod(steel, [0, -0.2, 0], [0, 0.17, 0], 0.03, 10);
        f.turned([brass, brass], [0.05, 0.12, 0.05, 0.16, 0, 0.18], 12);
      });
      rig.limb(`${name}-push-${String(i)}`, 3, [x, -0.05, PUSH * side], (f) => {
        f.rod(steel, [0, -0.2, 0], [0, 0.56, 0], 0.017, 8);
        f.turned([brass, brass], [0.03, 0.5, 0.03, 0.56, 0, 0.58], 10);
      });
    }
    rig.limb(`${name}-flywheel`, 3, [built.port_engine[1] - 0.12, -0.3, 2.02 * side], (f) => {
      f.within({ turn: [0, 0, Math.PI / 2] }, () => {
        f.turned(
          [steel, slate, steel, steel, slate, steel],
          [0.4, -0.06, 0.5, -0.06, 0.5, -0.02, 0.485, 0, 0.5, 0.02, 0.5, 0.06, 0.4, 0.06],
          32,
        );
        f.turned([steel], [0.4, 0.06, 0.4, -0.06], 32);
        f.turned([brass, brass, accent], [0, -0.09, 0.1, -0.085, 0.1, 0.085, 0, 0.09], 16);
      });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        f.beam(
          i ? slate : accent,
          [0, Math.cos(a) * 0.08, Math.sin(a) * 0.08],
          [0, Math.cos(a) * 0.42, Math.sin(a) * 0.42],
          0.075,
          0.04,
          [1, 0, 0],
        );
      }
      f.block(accent, [0.125, 0.012, 0.16], { at: [0, 0.497, 0] }, 0.004);
    });
    rig.limb(`${name}-pump`, 3, [-15.24, FLOOR + 0.34, 2.42 * side], (f) => {
      f.within({ turn: [0, 0, -Math.PI / 2] }, () => {
        f.turned([slate, slate, brass], [0, 0.0, 0.17, 0, 0.17, 0.045, 0.06, 0.06, 0, 0.08], 20);
        for (let i = 0; i < 5; i++)
          f.box(i ? steel : accent, [0.1, 0.012, 0.03], {
            at: [Math.cos(i * 1.2566) * 0.11, 0.05, Math.sin(i * 1.2566) * 0.11],
            turn: [0, -i * 1.2566, 0],
          });
      });
    });
  }
  for (const [i, [across, y]] of NEEDLES.entries())
    rig.limb(`needle-${String(i)}`, 3, [FRONT - 0.047, y, across], (f) => {
      f.within({ turn: [0, -Math.PI / 2, 0] }, () => {
        needle(f, 0.115);
      });
    });
  for (const [name, z] of BREAKERS) {
    rig.limb(`breaker-${name}`, 3, [FRONT - 0.115, 0.34, z], (f) => {
      f.beam(steel, [0, 0, 0], [-0.03, 0.17, 0], 0.03, 0.024, [1, 0, 0]);
      f.rod(accent, [-0.035, 0.19, -0.085], [-0.035, 0.19, 0.085], 0.024, 10);
      for (const s of [1, -1]) f.rock(seal, 0.026, { at: [-0.035, 0.19, s * 0.085] }, 1);
      f.rod(steel, [0, 0, -0.05], [0, 0, 0.05], 0.02, 9);
    });
    rig.limb(`lit-${name}`, 3, [FRONT - 0.118, 0.615, z], (f) => {
      f.turned([GLOW, GLOW], [0.024, 0, 0.018, 0.012, 0, 0.016], 12, { turn: [0, 0, Math.PI / 2] });
    });
  }
  rig.limb('stop', 3, [FRONT - 0.09, 0.37, 1.05], (f) => {
    f.rod(steel, [0.12, 0, 0], [-0.1, 0, 0], 0.03, 10);
    f.rod(0xd8301c, [-0.11, 0, -0.16], [-0.11, 0, 0.16], 0.033, 12);
    for (const s of [1, -1]) f.rock(0xd8301c, 0.036, { at: [-0.11, 0, s * 0.16] }, 1);
    f.turned([0xd8301c, 0xd8301c], [0, -0.03, 0.055, -0.025, 0.055, 0.025, 0, 0.03], 14, {
      at: [-0.11, 0, 0],
      turn: [0, 0, Math.PI / 2],
    });
  });
}

// ---------------------------------------------------------------------- Before it is a home

/** Raw pine, red lead and sheets of metal that nobody has painted yet. */
const pine = 0xc7a46d;
const primer = 0xa5533a;
const bare = 0x93a0a5;
const canvas = 0xcbb78c;

type Block = readonly [number, number, number, number, number, number];
/** Something big under a sheet, tied round with rope: it stands wherever it is going to stay. */
export function wrapped(f: Slipway, [x0, x1, y0, y1, z0, z1]: Block, tint: number): void {
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const [w, d] = [x1 - x0, z1 - z0];
  const sides = 26;
  const p = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** power;
  const ring = (u: number, grow: number): Pair => {
    const a = -Math.round(u * sides) * ((Math.PI * 2) / sides);
    return [(p(Math.cos(a), 0.36) * w * grow) / 2, (p(Math.sin(a), 0.36) * d * grow) / 2];
  };
  const rows: readonly Pair[] = [
    [y0 + 0.02, 1.0],
    [mixed(y0, y1, 0.3), 0.965],
    [mixed(y0, y1, 0.62), 0.955],
    [y1 - 0.06, 0.96],
    [y1 - 0.01, 0.9],
    [y1, 0.62],
    [y1 - 0.015, 0],
  ];
  f.sheet(
    (u, v) => shadeOf(tint, 0.93 + 0.08 * Math.sin(u * 40 + v * 7)),
    sides,
    rows.length - 1,
    (u, v) => {
      const i = Math.round(v * (rows.length - 1));
      const [y, grow] = rows[i] ?? [0, 0];
      const [px, pz] = ring(
        u,
        grow + (i < 3 ? 0.018 * Math.sin(Math.round(u * sides) * 2.7) * (3 - i) * 0.6 : 0),
      );
      return [x + px, y, z + pz];
    },
  );
  for (const at of y1 - y0 > 1.2 ? [0.3, 0.68] : [0.5]) {
    const loop = evenly(0, 1, sides)
      .slice(0, -1)
      .map((u): Knot => {
        const [px, pz] = ring(u, 0.975);
        return { at: [x + px, mixed(y0, y1, at), z + pz], up: [0, 1, 0] };
      });
    f.sweep(0x8a6f42, loop, round(0.011, 5), true);
  }
}
/** A packing case with battens round it and an arrow that says which way up. */
export function packed(f: Slipway, [x0, x1, y0, y1, z0, z1]: Block): void {
  const [x, y, z] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const [w, h, d] = [x1 - x0 - 0.04, y1 - y0 - 0.02, z1 - z0 - 0.04];
  f.block(pine, [w - 0.03, h - 0.03, d - 0.03], { at: [x, y, z] }, 0.01);
  for (const sy of [1, -1])
    for (const [size, at] of [
      [
        [w, 0.07, 0.03],
        [0, sy * (h / 2 - 0.035), d / 2 - 0.01],
      ],
      [
        [w, 0.07, 0.03],
        [0, sy * (h / 2 - 0.035), 0.01 - d / 2],
      ],
      [
        [0.03, 0.07, d],
        [w / 2 - 0.01, sy * (h / 2 - 0.035), 0],
      ],
      [
        [0.03, 0.07, d],
        [0.01 - w / 2, sy * (h / 2 - 0.035), 0],
      ],
    ] as const)
      f.block(0xa9854f, size, { at: [x + at[0], y + at[1], z + at[2]] }, 0.008);
  for (const sx of [1, -1])
    for (const sz of [1, -1])
      f.block(
        0xa9854f,
        [0.07, h, 0.03],
        { at: [x + sx * (w / 2 - 0.035), y, z + sz * (d / 2 - 0.006)] },
        0.008,
      );
  for (const sz of [1, -1]) {
    const face = z + sz * (d / 2 - 0.012);
    f.beam(
      0xa9854f,
      [x - w / 2 + 0.08, y - h / 2 + 0.08, face],
      [x + w / 2 - 0.08, y + h / 2 - 0.08, face],
      0.02,
      0.06,
      [0, 1, 0],
    );
  }
}
/** Canvas between two poles, laced to a rope at its top. It bellies a little one way. */
export function hung(
  f: Slipway,
  a: Triple,
  b: Triple,
  tall: number,
  tint: number,
  belly = 0.06,
): void {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const long = Math.hypot(dx, dz) || 1;
  const [nx, nz] = [-dz / long, dx / long];
  const n = Math.max(4, Math.round(long / 0.3));
  for (const face of [1, -1])
    f.sheet(
      (_u, v) => (v < 0.05 || v > 0.95 ? shadeOf(tint, 0.8) : tint),
      n,
      5,
      (u, v) => {
        const s = face > 0 ? u : 1 - u;
        const out =
          belly * Math.sin(s * Math.PI) * Math.sin(v * Math.PI) +
          0.018 * Math.sin(s * long * 6 + v * 2) +
          face * 0.004;
        const low = a[1] + v * tall - 0.05 * Math.sin(s * Math.PI) * v;
        return [mixed(a[0], b[0], s) + nx * out, low, mixed(a[2], b[2], s) + nz * out];
      },
    );
  f.rod(0x8a6f42, [a[0], a[1] + tall + 0.05, a[2]], [b[0], b[1] + tall + 0.05, b[2]], 0.009, 5);
}
/** Scaffold poles: posts along a line with rails between them and a clamp at every crossing. */
export function poles(
  f: Slipway,
  a: Triple,
  b: Triple,
  tall: number,
  rails: readonly number[],
  gap = 1.7,
): void {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / gap));
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = between(a, b, i / n);
    f.rod(bare, [x, y, z], [x, y + tall, z], 0.024, 7);
    f.block(slate, [0.12, 0.014, 0.12], { at: [x, y + 0.007, z] }, 0.003);
    for (const up of rails) f.block(accent, [0.065, 0.055, 0.065], { at: [x, y + up, z] }, 0.012);
  }
  for (const up of rails) f.rod(bare, [a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]], 0.022, 7);
}
/** A lamp in a cage at the end of a cable. */
export function working(f: Slipway, [x, y, z]: Triple, drop: number): void {
  f.rod(seal, [x, y, z], [x, y - drop, z], 0.007, 5);
  f.turned(
    [seal, LAMP, LAMP, accent, accent],
    [0, -0.14, 0.035, -0.12, 0.045, -0.06, 0.034, -0.02, 0.03, 0.05, 0, 0.06],
    10,
    { at: [x, y - drop, z] },
  );
  for (let i = 0; i < 4; i++) {
    const [c, a] = [Math.cos(i * 1.57), Math.sin(i * 1.57)];
    const cage = (
      [
        [0.04, 0],
        [0.066, -0.06],
        [0.055, -0.13],
        [0, -0.17],
      ] as const
    ).map(([r, up]): Knot => ({ at: [x + c * r, y - drop + up, z + a * r], up: [c, 0, a] }));
    f.sweep(steel, cage, round(0.005, 4));
  }
}
/** A tractor's seat on a box, and in front of it a wheel out of somebody's yard. */
export function makeshift(f: Slipway, steered: boolean): void {
  const [x0, x1, y0, , z0, z1] = built.seat;
  packed(f, [x0 + 0.02, x1 + 0.04, y0, -0.3, z0 - 0.02, z1 + 0.02]);
  const x = (x0 + x1) / 2 + 0.02;
  f.sheet(slate, 12, 5, (u, v) => {
    const a = -u * Math.PI * 2;
    return [
      x + Math.cos(a) * 0.22 * v,
      -0.24 + 0.05 * v * v + (Math.cos(a) < 0 ? 0.16 * v ** 3 : 0),
      Math.sin(a) * 0.24 * v,
    ];
  });
  f.sheet(slate, 12, 5, (u, v) => {
    const a = u * Math.PI * 2;
    return [
      x + Math.cos(a) * 0.22 * v,
      -0.25 + 0.05 * v * v + (Math.cos(a) < 0 ? 0.16 * v ** 3 : 0),
      Math.sin(a) * 0.24 * v,
    ];
  });
  f.beam(slate, [x - 0.2, -0.16, 0], [x - 0.3, 0.42, 0], 0.16, 0.02, [1, 0, 0]);
  if (!steered) return;
  f.within({ at: [13.12, -0.02, 0], turn: [0, 0, -0.3] }, () => {
    wheel(f, 0.24, 5);
    f.rod(steel, [0, 0, 0], [0.5, 0, 0], 0.024, 8);
  });
  f.beam(pine, [13.62, FLOOR, 0], [13.62, 0.0, 0], 0.09, 0.09, [1, 0, 0]);
  f.beam(pine, [14.05, FLOOR, 0], [13.62, -0.3, 0], 0.07, 0.07, [0, 1, 0]);
}

/** Where furniture and machines are going to stand: what is under a sheet, and what is in a case. */
const furniture = [
  'chart',
  'sofa',
  'table',
  'galley',
  'window_bench',
  'bunk',
  'desk',
  'wardrobe',
  'lab_bench',
  'tool_bench',
  'maker',
  'racks',
] as const;
const machines = ['dash', 'board', 'port_engine', 'starboard_engine', 'core'] as const;
export function awaiting(f: Slipway, which: 'furniture' | 'machines'): void {
  for (const [i, name] of (which === 'furniture' ? furniture : machines).entries()) {
    const [x0, x1, y0, y1, z0, z1] = built[name];
    const block: Block = [x0, x1, y0, Math.min(y1, 1.3), z0, z1];
    if (i % 3 === 1 && x1 - x0 < 3) packed(f, block);
    else wrapped(f, block, [canvas, 0x5d7f8c, 0x8a9a7a, accent][(i * 3) % 4] ?? canvas);
  }
}

const sheeting: Dress = { low: 0xb3996b, rail: bare, high: 0xa4aeb0, over: 0x7c888d };
/** Bare walls, from when she has a skin until somebody lines the rooms. */
function bareRooms(): BufferGeometry {
  const f = new Slipway();
  const wood: Dress = { low: pine, rail: 0xa9854f, high: pine, over: pine };
  lining(f, sheeting, -19.35, -14.9);
  lining(f, sheeting, -14.6, -7.7);
  lining(f, sheeting, -7.4, 3.1);
  lining(f, sheeting, 3.4, 9.2);
  lining(f, sheeting, 9.5, 12.25);
  prow(f, sheeting);
  for (const [x, door, aft, fore] of [
    [9.35, 1.5, 9.2, 9.5],
    [3.25, 0.65, 3.1, 3.4],
    [-7.55, 0.65, -7.7, -7.4],
    [-14.75, 0.55, -14.9, -14.6],
  ] as const) {
    const plain: Dress = { low: bare, rail: bare, high: bare, over: bare };
    bulkhead(f, plain, aft, -1, door, { trim: primer });
    bulkhead(f, plain, fore, 1, door, { trim: primer });
    reveal(f, primer, { at: [x, 0, 0], half: door, thick: 0.3 });
    // Stiffeners up both faces, as thick as a hand.
    for (const [face, out] of [
      [aft, -1],
      [fore, 1],
    ] as const)
      for (const side of [1, -1])
        for (let z = door + 0.42; z < 3.6; z += 0.55)
          f.block(
            primer,
            [0.07, CEILING - FLOOR - 0.3, 0.05],
            {
              at: [
                face + out * 0.03,
                (CEILING + FLOOR) / 2 - 0.05,
                side * Math.min(z, inner(face, 1) - 0.1),
              ],
            },
            0.01,
          );
  }
  bulkhead(f, sheeting, -19.35, 1, 0, { trim: primer });
  // Sheets of plywood along the passage, on studs, with the doors cut but not hung.
  partition(f, wood, -0.85, 1, -7.4, 3.1, [doors.workshop, doors.quarters], pine);
  partition(f, wood, -0.97, -1, -7.4, 3.1, [doors.workshop, doors.quarters], pine);
  partition(f, wood, 0.85, -1, -7.4, -4.35, [doors.stores], pine);
  partition(f, wood, 0.97, 1, -7.4, -4.35, [doors.stores], pine);
  partition(f, wood, 0.85, -1, -2.6, 3.1, [doors.laboratory], pine);
  partition(f, wood, 0.97, 1, -2.3, 3.1, [doors.laboratory], pine);
  partition(f, wood, 1.75, -1, -4.35, -2.6, [], pine);
  for (const [x, facing, from, till] of [
    [-2.3, 1, -99, -0.97],
    [-2.3, 1, 0.97, 99],
    [-2.6, -1, -99, -0.97],
    [-2.6, -1, 0.85, 1.75],
    [-4.35, 1, 0.85, 1.75],
    [-4.5, -1, 0.97, 99],
  ] as const)
    bulkhead(f, wood, x, facing, 0, { from, till, trim: pine });
  for (const [name, side] of [
    ['workshop', -1],
    ['stores', 1],
    ['quarters', -1],
    ['laboratory', 1],
  ] as const) {
    const [open, shut] = doors[name];
    reveal(f, pine, {
      at: [(open + shut) / 2, 0, side * 0.91],
      half: (shut - open) / 2,
      thick: 0.12,
      turn: Math.PI / 2,
    });
  }
  for (const z of [-0.83, 0.83])
    for (let x = -7.1; x < 3; x += 0.6) {
      const way =
        z < 0
          ? [doors.workshop, doors.quarters]
          : [doors.stores, doors.laboratory, [-4.4, -2.5] as const];
      if (way.some(([a, b]) => x > a - 0.12 && x < b + 0.12)) continue;
      f.block(
        0xa9854f,
        [0.06, CEILING - FLOOR - 0.05, 0.045],
        { at: [x, (CEILING + FLOOR) / 2, z] },
        0.008,
      );
    }
  // Ribs in red lead, wherever no window is in the way.
  for (const x of [
    -18.9, -15.3, -14.35, -12.45, -10.4, -9.2, -8.1, -6.6, -5.4, -4.0, -2.9, -0.6, 1.0, 2.75, 3.65,
    9.02, 9.8, 11.0, 12.2,
  ])
    rib(f, x, primer, { size: [0.07, 0.11] });
  for (const x of [4.9, 6.35, 7.8, -16.2, -17.2, -18.2])
    rib(f, x, primer, { size: [0.07, 0.11], from: WALL });
  // Plates to walk on, and planks over the parts where they are still missing.
  for (const [x0, x1] of [
    [-19.35, -14.9],
    [-14.6, pool.aft - 0.1],
    [pool.fore + 0.1, -7.7],
    [-7.4, 3.1],
    [3.4, 9.2],
    [9.5, 14.7],
  ] as const)
    tread(f, [x0, x1], width, 0x77858b, 0.32);
  for (const [a, b] of [
    [-3.7, -pool.half - 0.05],
    [pool.half + 0.05, 3.7],
  ] as const)
    tread(f, [pool.aft - 0.1, pool.fore + 0.1], () => [a, b], 0x77858b, 0.32);
  for (const x of [9.35, 3.25, -7.55, -14.75])
    f.sheet(0x77858b, 2, 1, (u, v) => [mixed(x - 0.16, x + 0.16, v), FLOOR, mixed(-1.5, 1.5, u)]);
  for (const [x0, x1, z] of [
    [4.2, 8.6, 0.4],
    [9.8, 12.0, -0.8],
    [-6.9, -1.2, 0],
    [-13.8, -9, 3.25],
  ] as const)
    for (const k of [-0.13, 0.13])
      f.block(
        shadeOf(pine, 0.94 + k * 0.4),
        [x1 - x0, 0.035, 0.235],
        { at: [(x0 + x1) / 2 + k, FLOOR + 0.02, z + k] },
        0.006,
      );
  well(f);
  awaiting(f, 'furniture');
  makeshift(f, false);
  // Cable that is waiting for somebody, in loops from rib to rib, and lamps on hooks.
  for (const [z, tint, sag] of [
    [-0.45, accent, 0.16],
    [-0.3, seal, 0.1],
    [0.42, 0x55808c, 0.13],
  ] as const) {
    const path = evenly(-18.6, 11.4, 100).map((x): Knot => ({
      at: [x, CEILING - 0.14 - sag * Math.sin(((x + 18.6) / 1.2) * Math.PI) ** 2, z],
      up: [0, 0, 1],
    }));
    f.sweep(tint, path, round(0.014, 5));
  }
  for (const [x, z] of workLamps) working(f, [x, CEILING, z], 0.3);
  net(f, [3.7, -0.6, 3.55], [2.2, 1.2]);
  const geometry = f.finish();
  return geometry;
}
const workLamps: readonly Pair[] = [
  [11, 0],
  [8, 0.9],
  [4.6, -0.9],
  [1.5, 0],
  [-1.6, 0],
  [-5, 0],
  [0.9, -2.3],
  [0.9, 2.3],
  [-5, -2.2],
  [-6, 2.2],
  [-3.4, 1.25],
  [-9, 1.6],
  [-11.6, -2.2],
  [-13.6, 1.6],
  [-16, 0],
  [-18, 0],
];
/** What stands in for the machines until those come aboard. */
function early(): BufferGeometry {
  const f = new Slipway();
  awaiting(f, 'machines');
  makeshift(f, true);
  const [x0, x1, z] = [pool.aft - 0.05, pool.fore + 0.05, pool.half + 0.05];
  for (const [a, b] of [
    [
      [x0, FLOOR, z],
      [x1, FLOOR, z],
    ],
    [
      [x0, FLOOR, -z],
      [x1, FLOOR, -z],
    ],
    [
      [x0, FLOOR, -z],
      [x0, FLOOR, z],
    ],
    [
      [x1, FLOOR, -z],
      [x1, FLOOR, z],
    ],
  ] as const)
    poles(f, a, b, 1.15, [0.55, 1.08]);
  return f.finish();
}

// ------------------------------------------------------------------------------------ Zones

/** The rooms are made and drawn in five pieces, from the bow back. */
export const ZONES = ['bridge', 'saloon', 'cabins', 'bay', 'engines'] as const;
export type Zone = (typeof ZONES)[number];
/** Where each begins and ends along her. */
export const reaches: Readonly<Record<Zone, Pair>> = {
  bridge: [9.35, 17.2],
  saloon: [3.25, 9.35],
  cabins: [-7.55, 3.25],
  bay: [-14.75, -7.55],
  engines: [-19.8, -14.75],
};

const lamp = (x: number, y: number, z: number, power = 1): Lamp => ({ at: [x, y, z], power });
/** Pieces of a window in her side. */
const sidePanes = (zone: Zone): Pane[] =>
  ports
    .filter(({ x }) => x > reaches[zone][0] && x < reaches[zone][1])
    .flatMap(({ side, x, y, wide: w, tall }) => {
      const n = Math.max(1, Math.round(w / 0.4));
      const size = ((w * tall * 4) / n) * 0.9;
      return evenly(-1, 1, n * 2)
        .filter((_t, i) => i % 2 === 1)
        .map((t): Pane => ({
          at: [x + t * w, y, side * (halfAt(x + t * w, y) - 0.25)],
          into: [0, -0.35, -side * 0.94],
          size,
        }));
    });
const lights: Readonly<Record<Zone, Lighting>> = {
  bridge: {
    lamps: [
      lamp(10.05, 1.42, 0, 1.25),
      lamp(11.25, 1.42, 0, 1.25),
      lamp(11, 1.42, 1.95, 0.8),
      lamp(11, 1.42, -1.95, 0.8),
      lamp(10.75, 0.42, -2.55, 0.35),
      lamp(14.95, FLOOR - 0.2, 1.7, 0.35),
      lamp(14.95, FLOOR - 0.2, -1.7, 0.35),
    ],
    backups: [lamp(9.75, 1.2, 1.75, 1.2), lamp(9.75, 1.2, -1.75, 1.2), lamp(12.5, 1.4, 0, 0.9)],
    panes: [
      ...evenly(-0.2, Math.PI + 0.2, 7).map((turn): Pane => {
        const x = eyeAt(turn) + (NOSE - eyeAt(turn)) * 0.45;
        const [a, b, c] = outward(x, turn);
        return { at: skin(x, turn, -0.25), into: [-a, -b, -c], size: 1.9 };
      }),
    ],
  },
  saloon: {
    lamps: [
      ...[4.72, 5.77, 6.82, 7.87].map((x) => lamp(x, 1.42, 0, 0.75)),
      ...[4.25, 8.4].flatMap((x) => [lamp(x, 1.42, 2.3, 0.6), lamp(x, 1.42, -2.3, 0.6)]),
      lamp(6.2, 0.72, -1.7, 0.7),
    ],
    backups: [lamp(8.95, 1.38, -1.85, 1.3), lamp(3.65, 1.38, 0.95, 1.3)],
    panes: sidePanes('saloon'),
  },
  cabins: {
    lamps: [
      ...[2.3, 0.2, -1.9, -4, -6.1].map((x) => lamp(x, 1.4, 0, 0.75)),
      ...[0.6, 2.2].map((x) => lamp(x, 1.42, -2, 0.75)),
      lamp(-1.95, 0.4, -3.2, 0.35),
      lamp(1.28, 0.12, -3.3, 0.3),
      ...[-1.2, 0.4, 2].map((x) => lamp(x, 1.42, 2.35, 0.85)),
      ...[-6.6, -5.4, -4.2].map((x) => lamp(x, 1.42, -2.2, 0.85)),
      ...[-6.4, -5.3].map((x) => lamp(x, 1.42, 2, 0.8)),
      lamp(-3.2, 1.4, 1.25, 0.6),
    ],
    backups: [
      lamp(2.75, 1.36, 0.7, 1),
      lamp(-2, 1.36, -0.7, 1),
      lamp(-6.95, 1.36, 0.7, 1),
      lamp(-2.1, 1.36, -1.35, 1.1),
      lamp(-2.1, 1.36, 1.4, 1.1),
      lamp(-7.2, 1.36, -1.6, 1.1),
      lamp(-7.2, 1.36, 2.3, 1.1),
    ],
    panes: sidePanes('cabins'),
  },
  bay: {
    lamps: [
      ...[1.05, -1.05].flatMap((z) => [-8.7, -10.6, -12.5].map((x) => lamp(x, 1.42, z, 0.9))),
      ...[1, -1].flatMap((side) => [-9.6, -13].map((x) => lamp(x, -1.95, side * 2.4, 0.5))),
    ],
    backups: [lamp(-8, 1.32, 1.25, 1.4), lamp(-14.3, 1.32, -1.25, 1.4), lamp(-11.3, 1.4, 0, 0.7)],
    panes: [
      ...sidePanes('bay'),
      // What comes up through the water.
      ...[-9.4, -11.3, -13.2].flatMap((x) =>
        [-1.4, 1.4].map((z): Pane => ({ at: [x, -1.5, z], into: [0, 1, 0], size: 1.5 })),
      ),
    ],
  },
  engines: {
    lamps: [
      ...[-16, -17.6].map((x) => lamp(x, 1.42, 0, 0.95)),
      ...[1, -1].flatMap((side) => [-16.9, -17.9].map((x) => lamp(x, 1.4, side * 1.95, 0.5))),
      lamp(-18.6, 0.3, 0, 0.45),
    ],
    backups: [lamp(-15.2, 1.36, 0.95, 1.3), lamp(-19, 1.3, 1.1, 1), lamp(-18.6, 0.3, 0, 0.35)],
    panes: sidePanes('engines'),
  },
};
const made: Readonly<
  Record<
    Zone,
    { works: (f: Slipway) => void; home: (f: Slipway) => void; rig: (rig: Rigging) => void }
  >
> = {
  bridge: { works: bridgeWorks, home: bridgeHome, rig: bridgeRig },
  saloon: { works: () => {}, home: saloonHome, rig: saloonRig },
  cabins: { works: () => {}, home: cabinsHome, rig: cabinsRig },
  bay: {
    works: bayWorks,
    home: (f) => {
      bayHome(f);
      well(f);
    },
    rig: bayRig,
  },
  engines: { works: enginesWorks, home: enginesHome, rig: enginesRig },
};
/** One piece of her inside, still on the plan: what works, what makes it a home, and what moves. */
export interface RoomPiece {
  readonly works: BufferGeometry;
  readonly home: BufferGeometry;
  readonly rig: Rigging;
  readonly moving: BufferGeometry;
}
export function furnish(zone: Zone): RoomPiece {
  const [works, home, rig] = [new Slipway(), new Slipway(), new Rigging()];
  made[zone].works(works);
  made[zone].home(home);
  made[zone].rig(rig);
  const [a, b] = [works.finish(), home.finish()];
  const [aft, fore] = reaches[zone];
  const shade = new Shade([aft - 0.6, FLOOR - 3.2, -4.6], [fore + 0.6, CEILING + 0.6, 4.6], 0.115)
    .fill(a)
    .fill(b);
  const light = (geometry: BufferGeometry) => lightRoom(geometry, shade, lights[zone]);
  return { works: light(a), home: light(b), rig, moving: rig.finish(light) };
}
/** Her inside before the rooms are lined: the walls, and what stands in for machines until they come. */
export function unfurnished(): { readonly walls: BufferGeometry; readonly early: BufferGeometry } {
  const [walls, first] = [bareRooms(), early()];
  const shade = new Shade([-19.9, -4.2, -4.6], [17.2, CEILING + 0.6, 4.6], 0.16)
    .fill(walls)
    .fill(first);
  const lighting: Lighting = {
    lamps: workLamps.map(([x, z]) => lamp(x, 1.2, z, 1)),
    backups: workLamps.filter((_l, i) => i % 3 === 0).map(([x, z]) => lamp(x, 1.2, z, 0.9)),
    panes: ZONES.flatMap((zone) => lights[zone].panes),
  };
  return { walls: lightRoom(walls, shade, lighting), early: lightRoom(first, shade, lighting) };
}
