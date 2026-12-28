import type { Vec3 } from '../contracts';
import {
  between,
  block,
  bolt,
  corners,
  fixed,
  hose,
  inset,
  loop,
  sides,
  strap,
  turned,
} from './fittings';
import { Forge } from './forge';
import { mount } from './manta-mounts';
import { dash } from './strider-dash';
import {
  BACK,
  circle,
  leaf,
  LIGHT,
  LIGHT_WIDE,
  PORT,
  REAR,
  rod,
  WAY,
  plaque,
} from './strider-hull';
import {
  accent,
  AISLE,
  CEILING,
  cloth,
  cream,
  deep,
  DRAWER,
  FLOOR,
  LANTERN,
  LEVER,
  mint,
  pale,
  quilt,
  ROCKER,
  seal,
  slate,
  steel,
  type Triple,
} from './strider-plan';
import {
  acrossTo,
  onSkin,
  outline,
  outOf,
  panes,
  reveals,
  roundTo,
  skin,
  WALL,
  zipper,
  type Spot,
} from './strider-skin';

/** The cabin of the Strider: its lining, and everything that somebody lives with in there. */

const HALF = Math.PI / 2;
const ply = 0xa39272;
const plyEdge = 0x7b6c50;
const front = 0xb9b39c;
const frame = 0x46565e;
const headliner = 0xd2cab4;
/** The top of what stands along both sides. */
export const TOP = 1.0;
/** Where the lining of the walls stops, and boards go on down to the worktop. */
const SKIRT = 1.24;

/** On the lining of a side wall, looking into the room. */
const wallAt = (x: number, y: number, side: -1 | 1, off = 0) => {
  const spot: Spot = [x, side * roundTo(y)];
  const out = outOf(spot);
  return mount(onSkin(spot, WALL + off), [-out[0], -out[1], -out[2]]);
};
/** A place on a worktop, looking down on it with its top away from whoever stands in the aisle. */
const upon = (x: number, z: number, y = TOP) => mount([x, y, z], [0, 1, 0], [0, 0, Math.sign(z)]);

export function cabin(): { readonly room: Forge; readonly lights: Forge } {
  const [f, g] = [new Forge(), new Forge(0)];
  walls(f);
  floor(f);
  for (const side of sides) {
    counter(f, side);
    windows(f, side);
  }
  bunk(f, g);
  helm(f);
  lockers(f);
  galley(f);
  cradle(f);
  rear(f, g);
  overhead(f, g);
  dash(f, g);
  return { room: f, lights: g };
}

// ----------------------------------------------------------------------------------- Lining

/** Padding on the lining, sewn down into squares. */
function padded(
  f: Forge,
  tint: number,
  [x0, x1]: readonly [number, number],
  [w0, w1]: readonly [number, number],
  [many, high]: readonly [number, number],
  rise = 0.02,
): void {
  const shares = [0, 0.2, 0.8, 1];
  for (let i = 0; i < many; i++)
    for (let j = 0; j < high; j++) {
      const at = (u: number, v: number): Vec3 => {
        const rim =
          (i === 0 && u === 0) ||
          (i === many - 1 && u === 3) ||
          (j === 0 && v === 0) ||
          (j === high - 1 && v === 3);
        const seam = u === 0 || u === 3 || v === 0 || v === 3;
        const spot: Spot = [
          x0 + ((x1 - x0) * (i + (shares[u] ?? 0))) / many,
          w0 + ((w1 - w0) * (j + (shares[v] ?? 0))) / high,
        ];
        return onSkin(spot, WALL + (rim ? 0 : seam ? rise * 0.3 : rise));
      };
      for (let u = 0; u < 3; u++)
        for (let v = 0; v < 3; v++)
          f.quad(at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1), [tint]);
    }
}

/** A frame of the hull that shows inside, over from one worktop to the other. */
function rib(f: Forge, x: number, down = SKIRT): void {
  const steps = 24;
  const far = roundTo(down);
  const [wide, high] = [0.032, 0.026];
  const line = [
    [-wide, 0],
    [-wide + 0.008, high],
    [wide - 0.008, high],
    [wide, 0],
  ] as const;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i, i + 1].map((k) => -far + (2 * far * k) / steps) as [number, number];
    for (let k = 0; k < 3; k++) {
      const [p, q] = [line[k], line[k + 1]];
      if (!p || !q) continue;
      const at = ([along, up]: readonly [number, number], w: number) =>
        onSkin([x + along, w], WALL + up);
      f.quad(at(p, a), at(q, a), at(q, b), at(p, b), [frame]);
    }
  }
  for (const w of between(-far + 0.12, far - 0.12, 9)) {
    const out = outOf([x, w]);
    fixed(f, mount(onSkin([x, w], WALL + high), [-out[0], -out[1], -out[2]], [1, 0, 0]), (p) => {
      bolt(p, 0, 0, 0.002, 0.008);
    });
  }
}

function walls(f: Forge): void {
  const skirt = roundTo(SKIRT);
  skin(f, {
    along: [
      ...[2.47, 2.36, 2.24, 2.1, 1.95, 1.8, 1.64, 1.5, 1.31, 1.2, 1.0, 0.6, 0.2],
      ...[-0.4, -1.4, -1.7, -1.95, -2.12, -2.25, -2.34, BACK],
    ],
    round: [
      ...[0, 0.36, 0.72, 0.95, 1.1, 1.2, 1.28, 1.335].map((z) => acrossTo(z)),
      roundTo(1.3),
      skirt,
    ],
    deep: WALL,
    inward: true,
    paint: (x, round) => {
      const w = Math.abs(round);
      if (w > skirt) return null;
      if (x > 1.31) return frame;
      if (w > roundTo(1.3)) return cloth;
      return w < acrossTo(0.36) ? cream : headliner;
    },
  });
  // Boards from there down to the worktops.
  const rows = [
    [SKIRT + 0.03, WALL - 0.012],
    [1.16, 0.062],
    [1.08, 0.045],
    [TOP - 0.01, 0.036],
  ] as const;
  const along = [BACK, -2.3, -2.15, -1.9, -1.4, 0.2, 1.0, 1.4, 1.66, 1.85, 2.05];
  for (const side of sides)
    for (const [i, [y, off]] of rows.entries()) {
      const under = rows[i + 1];
      if (!under) break;
      for (const [k, x] of along.entries()) {
        const next = along[k + 1];
        if (next === undefined) break;
        const at = (u: number, [v, inset]: readonly [number, number]) =>
          onSkin([u, side * roundTo(v)], inset);
        const corners_ = [
          at(x, [y, off]),
          at(next, [y, off]),
          at(next, under),
          at(x, under),
        ] as const;
        if (side > 0) f.quad(...corners_, [cloth]);
        else f.quad(corners_[3], corners_[2], corners_[1], corners_[0], [cloth]);
      }
    }
  for (const x of [1.31, -0.13, -1.48, -2.34]) rib(f, x);

  // Padding wherever a head or a shoulder meets the wall.
  for (const side of sides) {
    const band = (a: number, b: number): readonly [number, number] =>
      side > 0 ? [a, b] : [-b, -a];
    for (const [from, to, many] of [
      [-0.05, 1.23, 4],
      [-1.4, -0.21, 4],
      [-2.26, -1.56, 2],
    ] as const)
      padded(f, headliner, [from, to], band(acrossTo(0.42), acrossTo(1.16)), [many, 2], 0.024);
    padded(f, cream, [-2.26, -1.56], band(roundTo(2.24), roundTo(1.33)), [2, 3], 0.022);
    padded(f, quilt, [-2.26, -1.56], band(roundTo(1.295), roundTo(SKIRT + 0.005)), [2, 1], 0.014);
    padded(f, quilt, [-1.4, -0.21], band(roundTo(1.295), roundTo(SKIRT + 0.005)), [4, 1], 0.014);
  }
}

/** The frames of the windows, and a blind rolled up over each of those in the sides. */
function windows(f: Forge, side: -1 | 1): void {
  if (side > 0) {
    reveals(f, 0x2b3840, WALL * 0.55, WALL);
    const line = [
      [0, 0],
      [0.006, 0.016],
      [0.04, 0.016],
      [0.048, 0],
    ] as const;
    for (const pane of panes) {
      const rings = line.map(([grow, up]) =>
        outline(pane, grow).map((spot) => onSkin(spot, WALL + up)),
      );
      for (let row = 0; row < 3; row++) {
        const [a, b] = [rings[row], rings[row + 1]];
        if (!a || !b) continue;
        for (const [i, p] of a.entries()) {
          const k = (i + 1) % a.length;
          const [q, r, s] = [a[k], b[k], b[i]];
          if (q && r && s) f.quad(s, r, q, p, [seal]);
        }
      }
    }
  }
  for (const { fore, aft } of [panes[3], panes[5]].filter((pane) => !!pane)) {
    const [from, to] = [aft - 0.02, fore + 0.02];
    const at = (x: number, y: number, off: number) => onSkin([x, side * roundTo(y)], WALL + off);
    const [a, b] = [at(from, 2.335, 0.045), at(to, 2.335, 0.045)];
    rod(f, 0x9db0a8, a, b, 0.03, 14);
    for (const [end, x] of [
      [a, -0.008],
      [b, 0.008],
    ] as const)
      f.tube(seal, 0.036, 0.036, 0.018, 14, {
        at: [end[0] + x, end[1], end[2]],
        turn: [0, 0, HALF],
        grain: 0,
      });
    // What hangs out of the roll, with a slat along its hem and a ring to pull.
    const hem = [at(from + 0.03, 2.25, 0.05), at(to - 0.03, 2.25, 0.05)] as const;
    const roll = [at(from + 0.03, 2.33, 0.072), at(to - 0.03, 2.33, 0.072)] as const;
    if (side > 0) f.quad(hem[0], roll[0], roll[1], hem[1], [0x9db0a8]);
    else f.quad(hem[1], roll[1], roll[0], hem[0], [0x9db0a8]);
    rod(f, ply, hem[0], hem[1], 0.009, 6);
    const middle: Vec3 = [(from + to) / 2, hem[0][1] - 0.03, hem[0][2]];
    f.hoop(steel, 0.017, 0.003, 14, { at: middle, grain: 0 });
  }
}

// ------------------------------------------------------------------------------------ Floor

function floor(f: Forge): void {
  f.box(0x35424a, [4.12, 0.024, 2 * AISLE + 0.03], { at: [-0.34, FLOOR - 0.022, 0], grain: 0 });
  // Plates of tread, each held by a screw in every corner.
  const first = -2.36;
  const long = 0.722;
  for (let i = 0; i < 5; i++) {
    const x = first + long * (i + 0.5);
    f.panel(
      i % 2 ? 0x7f8c8e : 0x87949a,
      [long - 0.012, 0.022, 1.34],
      { at: [x, FLOOR - 0.009, 0], grain: 0 },
      0.007,
    );
    for (const u of sides)
      for (const v of sides)
        f.tube(0x4d5b62, 0.012, 0.012, 0.004, 8, {
          at: [x + u * 0.32, FLOOR + 0.003, v * 0.62],
          grain: 0,
        });
    // Bars that a boot grips, in a pattern of pairs.
    for (let u = 0; u < 5; u++)
      for (let v = 0; v < 8; v++) {
        const turn = (u + v) % 2 ? 0.785 : -0.785;
        const at: Vec3 = [x - 0.28 + u * 0.14, FLOOR + 0.0035, -0.525 + v * 0.15];
        f.quad(...dash_(at, turn, 0.034, 0.0075), [0xa7b3b5]);
      }
  }
  // Gutters along both sides, under a grating.
  for (const side of sides) {
    f.box(deep, [3.62, 0.012, 0.2], { at: [-0.55, FLOOR - 0.012, side * 0.78], grain: 0 });
    for (const x of between(-2.3, 1.2, 28))
      f.box(0x6d7a7e, [0.03, 0.016, 0.19], { at: [x, FLOOR - 0.007, side * 0.775], grain: 0 });
    f.box(0x6d7a7e, [3.62, 0.018, 0.016], { at: [-0.55, FLOOR - 0.006, side * 0.878], grain: 0 });
  }
  // A mat inside the door, that has seen a lot of boots.
  block(f, 0x3c4b45, [0.56, 0.018, 0.82], [-2.05, FLOOR + 0.008, 0], 0.005);
  for (const x of between(-2.27, -1.83, 9))
    inset(f, 0x52645b, [0.02, 0.008, 0.74], [x, FLOOR + 0.018, 0]);
}
/** A flat bar on the floor. */
function dash_(
  [x, y, z]: Vec3,
  turn: number,
  long: number,
  wide: number,
): [Vec3, Vec3, Vec3, Vec3] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, v: number): Vec3 => [x + u * c - v * s, y, z + u * s + v * c];
  return [at(-long, -wide), at(-long, wide), at(long, wide), at(long, -wide)];
}

// ------------------------------------------------------------------------------------ Sides

/** Doors below the worktops, by where the middle of each is and how it is drawn. */
export const DOORS: readonly { readonly x: number; readonly kind: 'door' | 'pull' | 'vent' }[] = [
  { x: -1.93, kind: 'door' },
  { x: -1.05, kind: 'pull' },
  { x: -0.17, kind: 'door' },
  { x: 0.71, kind: 'vent' },
];
/** On the front of the lower lockers. */
export const kick = (side: -1 | 1, x: number, y: number) =>
  mount([x, y, side * (AISLE - 0.02)], [0, 0, -side]);

function counter(f: Forge, side: -1 | 1): void {
  // The worktop goes back to the hull, and has a rounded edge with a strip under it.
  const ends = [-2.39, -2.3, -2.2, -2.05, -1.8, 1.2, 1.57];
  const shelf = (x: number): [Vec3, Vec3, Vec3] => {
    // Along the hull it is hollowed up a little, as the hull rises towards the back.
    const wall = onSkin([x, side * roundTo(TOP)], 0.03);
    return [
      [x, TOP, side * (AISLE - 0.03)],
      [x, TOP, wall[2] - side * 0.07],
      [x, Math.max(TOP, wall[1]), wall[2]],
    ];
  };
  for (const [i, x] of ends.entries()) {
    const next = ends[i + 1];
    if (next === undefined) break;
    const [a, b, c] = shelf(x);
    const [d, e, g] = shelf(next);
    if (side > 0) {
      f.quad(a, b, e, d, [ply]);
      f.quad(b, c, g, e, [ply]);
    } else {
      f.quad(a, d, e, b, [ply]);
      f.quad(b, e, g, c, [ply]);
    }
  }
  block(f, plyEdge, [3.92, 0.036, 0.03], [-0.43, TOP - 0.013, side * (AISLE - 0.03)], 0.0087);
  f.box(accent, [3.92, 0.016, 0.006], {
    at: [-0.43, TOP - 0.046, side * (AISLE - 0.021)],
    grain: 0,
  });
  // Below it the frame with its doors, over a step for the toes.
  f.box(frame, [3.99, TOP - FLOOR - 0.12, 0.02], {
    at: [-0.415, (TOP + FLOOR + 0.07) / 2, side * (AISLE - 0.008)],
    grain: 0,
  });
  f.box(deep, [3.97, 0.12, 0.01], { at: [-0.405, FLOOR + 0.05, side * (AISLE + 0.012)], grain: 0 });
  for (const [i, { x, kind }] of DOORS.entries())
    fixed(f, kick(side, x, 0.725), (p) => {
      // Two on either side are not alike.
      if (kind === 'vent') {
        block(p, front, [0.8, 0.4, 0.018], [0, 0, 0.004], 0.005);
        inset(p, seal, [0.62, 0.24, 0.008], [0, -0.03, 0.01]);
        for (const y of between(-0.13, 0.07, 8))
          block(p, slate, [0.6, 0.014, 0.012], [0, y, 0.014], 0.004, [0.6, 0, 0]);
        corners(p, 0.375, 0.175, 0.014, 0.008);
        return;
      }
      const two = kind === 'pull';
      for (const u of two ? [0] : sides) {
        const wide = two ? 0.82 : 0.4;
        block(p, front, [wide, 0.4, 0.022], [u * 0.207, 0, 0.006], 0.0062);
        // A finger goes in behind the edge of its dish.
        const x_ = two ? 0 : u * 0.06;
        inset(p, seal, [two ? 0.24 : 0.06, two ? 0.05 : 0.11, 0.008], [x_, 0.09, 0.016]);
        block(
          p,
          steel,
          [two ? 0.2 : 0.014, two ? 0.014 : 0.09, 0.012],
          [x_, two ? 0.1 : 0.09, 0.022],
          0.004,
        );
        if (!two)
          for (const v of [-0.12, 0.12])
            block(p, steel, [0.014, 0.05, 0.012], [u * 0.402, v, 0.014], 0.004);
      }
      if (two)
        // Straps keep it shut on a slope.
        for (const u of sides) {
          block(p, i % 2 ? cloth : accent, [0.034, 0.4, 0.005], [u * 0.3, 0.0, 0.019], 0.002);
          block(p, steel, [0.05, 0.034, 0.01], [u * 0.3, 0.02, 0.022], 0.003);
        }
    });
}

/** What lies on something soft: how high it is at shares of its length and of its width. */
function soft(
  f: Forge,
  tint: (u: number, v: number) => number,
  [x0, x1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
  [long, wide]: readonly [readonly number[], readonly number[]],
  height: (u: number, v: number) => number,
): void {
  const at = (u: number, v: number): Vec3 => [x0 + (x1 - x0) * u, height(u, v), z0 + (z1 - z0) * v];
  for (const [i, u] of long.entries())
    for (const [j, v] of wide.entries()) {
      const [p, q] = [long[i + 1], wide[j + 1]];
      if (p === undefined || q === undefined) continue;
      f.quad(at(u, v), at(u, q), at(p, q), at(p, v), [tint((u + p) / 2, (v + q) / 2)]);
    }
}

/** On the right a bunk, wide enough to sleep in, with a lamp and a shelf of books. */
function bunk(f: Forge, g: Forge): void {
  const [near, wall] = [0.79, 1.165];
  const [head, foot] = [-1.95, 0.0];
  const middle = (head + foot) / 2;
  // It stands out over the aisle, on brackets between the doors.
  block(
    f,
    ply,
    [foot - head + 0.04, 0.034, wall - near + 0.02],
    [middle, TOP + 0.017, (near + wall) / 2],
    0.0074,
  );
  for (const x of [-1.49, -0.61]) {
    const [y0, y1, z0, z1] = [TOP - 0.17, TOP, AISLE - 0.03, near + 0.04];
    for (const s of sides) {
      const at = x + s * 0.012;
      const [a, b, c]: [Vec3, Vec3, Vec3] = [
        [at, y1, z0],
        [at, y1, z1],
        [at, y0, z0],
      ];
      if (s > 0) f.face(a, b, c, frame);
      else f.face(a, c, b, frame);
    }
    f.quad(
      [x - 0.012, y0, z0],
      [x + 0.012, y0, z0],
      [x + 0.012, y1, z1],
      [x - 0.012, y1, z1],
      [frame],
    );
  }
  block(
    f,
    0xd9d2bd,
    [foot - head - 0.02, 0.1, wall - near - 0.02],
    [middle, TOP + 0.082, (near + wall) / 2],
    0.026,
  );
  for (const y of [TOP + 0.05, TOP + 0.113])
    rod(f, 0x8fa39c, [head + 0.05, y, near + 0.008], [foot - 0.05, y, near + 0.008], 0.005, 5);
  // A board keeps a sleeper in, with a slot to lift it out by.
  block(f, ply, [0.92, 0.17, 0.024], [-0.98, TOP + 0.1, near - 0.012], 0.0068);
  block(f, plyEdge, [0.2, 0.034, 0.026], [-0.98, TOP + 0.14, near - 0.012], 0.01);

  const bump = (u: number, v: number) =>
    0.009 * Math.sin(u * 19 + v * 3) * Math.sin(v * 5 + 1) + 0.006 * Math.sin(u * 7.3 - v * 9);
  const cover = TOP + 0.158;
  /** How far a cover hangs down where it goes over the edge. */
  const hangs = (from: number) => {
    const t = Math.max(0, 1 - from);
    return 0.135 * t ** 5 + 0.012 * t;
  };
  const over = [0, 0.012, 0.035, 0.08];
  soft(
    f,
    (u, v) => {
      const patch = (Math.floor(u * 9) + Math.floor(v * 3)) % 3;
      return patch === 0 ? 0x3c5f75 : patch === 1 ? quilt : 0x4d7288;
    },
    [-1.34, foot + 0.012],
    [near - 0.014, wall + 0.01],
    [
      [...between(0, 0.963, 27), 0.985, 0.995, 1],
      [...over, ...between(1 / 6, 1, 7)],
    ],
    (u, v) => {
      const seam = Math.min(Math.abs(((u * 9) % 1) - 0.5), Math.abs(((v * 3) % 1) - 0.5));
      return (
        cover +
        bump(u, v) +
        0.012 * Math.min(1, (0.5 - seam) * 3) -
        hangs(Math.min(1, v / 0.1, (1 - u) / 0.04))
      );
    },
  );
  // Its end is turned back, with the lining out.
  soft(
    f,
    (u) => (u > 0.62 && u < 0.84 ? 0xd98a5a : 0xe2d9c2),
    [-1.47, -1.26],
    [near - 0.018, wall + 0.008],
    [
      [0, 0.06, 0.25, 0.45, 0.62, 0.84, 0.95, 1],
      [...over, ...between(1 / 6, 1, 7)],
    ],
    (u, v) =>
      cover +
      0.022 +
      bump(0.02 + u * 0.05, v) * 0.7 -
      0.034 * (2 * Math.abs(u - 0.5)) ** 6 -
      hangs(Math.min(1, v / 0.1)),
  );
  const tenths = between(0, 1, 11);
  soft(
    f,
    () => 0xece5d2,
    [-1.93, -1.53],
    [near + 0.035, wall - 0.005],
    [tenths, tenths],
    (u, v) => {
      const swell = Math.max(0, Math.sin(Math.PI * u) * Math.sin(Math.PI * v)) ** 0.42;
      // Somebody's head has been in it.
      const dent = Math.exp(-(((u - 0.55) / 0.22) ** 2 + ((v - 0.5) / 0.26) ** 2));
      return TOP + 0.128 + 0.088 * swell - 0.03 * dent;
    },
  );

  // A lamp to read by, on an arm that folds.
  const foot_ = wallAt(-1.98, 1.66, 1);
  fixed(f, foot_, (p) => {
    turned(
      p,
      [
        [0.036, 0, seal],
        [0.036, 0.024, seal],
        [0.03, 0.03, steel],
        [0, 0.03, steel],
      ],
      18,
    );
  });
  const root = onSkin([-1.98, roundTo(1.66)], WALL + 0.03);
  const [elbow, neck]: [Vec3, Vec3] = [
    [-1.86, 1.8, 1.17],
    [-1.72, 1.74, 1.1],
  ];
  rod(f, steel, root, elbow, 0.007, 7);
  rod(f, steel, elbow, neck, 0.007, 7);
  f.rock(accent, 0.015, { at: elbow, grain: 0 }, 1);
  const shade = mount(neck, [0.25, -0.94, -0.12], [1, 0, 0]);
  fixed(f, shade, (p) => {
    turned(
      p,
      [
        [0, -0.05, accent],
        [0.022, -0.048, accent],
        [0.03, -0.034, accent],
        [0.055, 0.03, accent],
        [0.058, 0.038, seal],
        [0.052, 0.036, cream],
        [0.03, -0.01, cream],
        [0, -0.012, cream],
      ],
      20,
    );
  });
  fixed(g, shade, (p) => {
    p.tube(0xffdba0, 0.034, 0.034, 0.004, 14, { at: [0, 0, 0.012], turn: [HALF, 0, 0], grain: 0 });
  });

  // Books behind a rail, over the pillow.
  const [y, z] = [1.98, 1.215];
  block(f, ply, [0.66, 0.022, 0.17], [-1.91, y, z], 0.0056);
  for (const x of [-2.2, -1.62])
    block(f, plyEdge, [0.022, 0.15, 0.15], [x, y + 0.06, z + 0.01], 0.007);
  rod(f, steel, [-2.2, y + 0.08, z - 0.072], [-1.62, y + 0.08, z - 0.072], 0.006, 7);
  const books = [
    [0x7d4634, 0.036, 0.19],
    [0x34566b, 0.028, 0.215],
    [0xb98a3e, 0.044, 0.175],
    [0x4e6a4a, 0.03, 0.2],
    [0xd9cfb4, 0.022, 0.185],
    [0x8a5a4e, 0.04, 0.205],
    [0x2f3e47, 0.03, 0.17],
  ] as const;
  let at = -2.17;
  for (const [i, [tint, thick, tall]] of books.entries()) {
    const last = i === books.length - 1;
    const x = at + thick / 2 + (last ? 0.02 : 0);
    const turn: Vec3 = [0, 0, last ? 0.2 : 0];
    block(
      f,
      tint,
      [thick, tall, 0.12],
      [x, y + 0.011 + tall / 2, z + 0.006 * (i % 3)],
      0.004,
      turn,
    );
    if (i % 2 === 0)
      f.box(cream, [thick + 0.001, 0.014, 0.121], {
        at: [x, y + tall * 0.75, z + 0.006 * (i % 3)],
        turn,
        grain: 0,
      });
    at += thick + 0.003;
  }
  // The tin beside them holds pencils.
  fixed(f, mount([-1.71, y + 0.011, z], [0, 1, 0], [1, 0, 0]), (p) => {
    turned(
      p,
      [
        [0.034, 0, 0x3f7f8a],
        [0.034, 0.09, 0x3f7f8a],
        [0.03, 0.09, steel],
        [0.03, 0.02, deep],
        [0, 0.02, deep],
      ],
      16,
    );
    for (const [i, tint] of [accent, 0xc9a24a, 0x4e6a4a].entries())
      p.tube(tint, 0.0035, 0.0035, 0.14, 6, {
        at: [-0.012 + i * 0.012, 0.004 * i, 0.09],
        turn: [HALF + 0.14 - i * 0.12, 0, 0.1],
        grain: 0,
      });
  });
}

/** The gate of the lever that holds a course, and what stands on the worktop in front of it. */
function helm(f: Forge): void {
  const [lx, ly, lz] = [-LEVER[2], LEVER[1], LEVER[0]];
  block(f, slate, [0.32, 0.055, 0.19], [lx, TOP + 0.022, lz + 0.07], 0.0112);
  fixed(f, mount([lx, ly - 0.01, lz + 0.03], [0, 1, 0], [1, 0, 0]), (p) => {
    // Its top is along the hull: a slot between two curved cheeks.
    for (const x of sides) inset(p, seal, [0.022, 0.24, 0.034], [x * 0.03, 0, -0.002]);
    block(p, deep, [0.04, 0.22, 0.01], [0, 0, -0.006], 0.003);
    for (const y of sides) {
      block(p, steel, [0.07, 0.016, 0.02], [0, y * 0.115, 0.002], 0.005);
      for (const x of sides) bolt(p, x * 0.03, y * 0.09, 0.017, 0.006);
    }
  });
  // A mug in a ring, and there is still something in it.
  fixed(f, upon(0.72, 1.06), (p) => {
    turned(
      p,
      [
        [0.052, 0, seal],
        [0.052, 0.008, seal],
        [0.046, 0.01, seal],
        [0, 0.01, seal],
      ],
      20,
    );
    turned(
      p,
      [
        [0.036, 0.01, pale],
        [0.04, 0.016, pale],
        [0.041, 0.07, accent],
        [0.041, 0.084, pale],
        [0.041, 0.106, pale],
        [0.0375, 0.106, pale],
        [0.036, 0.082, 0x3a2617],
        [0, 0.082, 0x3a2617],
      ],
      22,
    );
    p.hoop(steel, 0.0465, 0.004, 20, { at: [0, 0, 0.05], grain: 0 });
    for (const x of sides)
      p.box(steel, [0.006, 0.006, 0.05], { at: [x * 0.0465, 0, 0.026], grain: 0 });
  });
  hose(
    f,
    pale,
    [
      [0.76, TOP + 0.09, 1.04],
      [0.782, TOP + 0.085, 1.03],
      [0.784, TOP + 0.045, 1.029],
      [0.76, TOP + 0.034, 1.041],
    ],
    0.006,
    10,
    6,
  );
  // The log, open, with a pencil in its fold.
  fixed(f, mount([1.12, TOP + 0.012, 1.05], [0, 1, 0], [0.96, 0, 0.28]), (p) => {
    block(p, 0x2f4a58, [0.3, 0.2, 0.012], [0, 0, -0.004], 0.004);
    for (const x of sides) block(p, 0xeee6d0, [0.138, 0.186, 0.014], [x * 0.071, 0, 0.006], 0.0037);
    for (const x of sides)
      for (const y of between(-0.055, 0.06, 6))
        if (x < 0 || y > -0.01)
          p.box(0x8d8f88, [0.1 - (y > 0.05 ? 0.03 : 0), 0.0022, 0.0008], {
            at: [x * 0.071, y, 0.0134],
            grain: 0,
          });
    p.tube(accent, 0.0038, 0.0038, 0.15, 6, {
      at: [0.02, -0.01, 0.018],
      turn: [0, 0, 0.32],
      grain: 0,
    });
  });
}

/** Drawers on the left, by the middle of each front. The one that opens is drawn by itself. */
const COLUMNS = [-1.16, -0.7] as const;
const HEIGHTS = [1.105, 1.32] as const;
const tabs = [0xd98a5a, 0x5f8596, 0x8fa66f, 0xc9a24a];
export const drawers = COLUMNS.flatMap((x, i) =>
  HEIGHTS.map((y, j) => ({ x, y, tint: tabs[i * 2 + j] ?? accent, moves: i === 1 && j === 1 })),
);
export const DRAWER_TALL = 0.19;

/** The front of a drawer, looking at the aisle from the origin. */
function drawerFront(f: Forge, tint: number): void {
  block(f, front, [0.425, DRAWER_TALL, 0.024], [0, 0, -0.004], 0.0068);
  // A bar stands out on two feet, 5 cm over its middle.
  for (const x of sides) block(f, steel, [0.016, 0.02, 0.024], [x * 0.07, 0.05, 0.012], 0.005);
  f.tube(seal, 0.0085, 0.0085, 0.17, 10, { at: [0, 0.05, 0.026], turn: [0, 0, HALF], grain: 0 });
  // A frame with a card in it.
  block(f, steel, [0.13, 0.044, 0.008], [0, -0.03, 0.008], 0.003);
  f.box(tint, [0.118, 0.032, 0.002], { at: [0, -0.03, 0.0125], grain: 0 });
}
export function drawer(): Forge {
  const f = new Forge();
  drawerFront(f, drawers.find(({ moves }) => moves)?.tint ?? accent);
  // Open at the top, with a coil of line and a tin in it.
  for (const x of sides)
    f.box(ply, [0.012, 0.13, 0.17], { at: [x * 0.19, -0.015, -0.1], grain: 0 });
  f.box(ply, [0.38, 0.012, 0.17], { at: [0, -0.075, -0.1], grain: 0 });
  f.box(ply, [0.38, 0.13, 0.012], { at: [0, -0.015, -0.18], grain: 0 });
  f.hoop(accent, 0.05, 0.012, 16, { at: [-0.09, -0.05, -0.1], turn: [HALF, 0, 0], grain: 0 });
  f.hoop(accent, 0.044, 0.012, 16, { at: [-0.088, -0.03, -0.1], turn: [HALF, 0, 0], grain: 0 });
  block(f, 0x3f7f8a, [0.12, 0.06, 0.09], [0.08, -0.035, -0.1], 0.012);
  return f;
}

function lockers(f: Forge): void {
  const z = DRAWER[2];
  const [x0, x1] = [-1.4, 0.02];
  const [low, high] = [TOP, 1.44];
  const shell = 0x9d9782;
  // Round the drawers a carcass with a lid that keeps things from sliding off it.
  f.box(shell, [x1 - x0, high - low, 0.02], {
    at: [(x0 + x1) / 2, (low + high) / 2, z - 0.03],
    grain: 0,
  });
  for (const x of [x0, x1])
    block(f, shell, [0.024, high - low, 0.24], [x, (low + high) / 2, z - 0.11], 0.0062);
  f.box(shell, [0.024, high - low, 0.03], { at: [-0.455, (low + high) / 2, z - 0.012], grain: 0 });
  block(f, ply, [x1 - x0 + 0.03, 0.026, 0.28], [(x0 + x1) / 2, high + 0.004, z - 0.125], 0.0068);
  block(
    f,
    plyEdge,
    [x1 - x0 + 0.03, 0.03, 0.016],
    [(x0 + x1) / 2, high + 0.026, z + 0.008],
    0.0043,
  );
  for (const { x, y, tint, moves } of drawers)
    if (moves) f.box(deep, [0.4, 0.17, 0.004], { at: [x, y, z - 0.018], grain: 0 });
    else
      fixed(f, mount([x, y, z], [0, 0, 1]), (p) => {
        drawerFront(p, tint);
      });

  // Beside them a cubby behind a net, with whatever would not fit anywhere else.
  const [n0, n1] = [-0.44, 0.0];
  f.box(deep, [n1 - n0, high - low - 0.04, 0.004], {
    at: [(n0 + n1) / 2, (low + high) / 2, z - 0.018],
    grain: 0,
  });
  f.box(ply, [n1 - n0, 0.014, 0.03], { at: [(n0 + n1) / 2, 1.22, z - 0.006], grain: 0 });
  f.panel(
    0x6f8a5e,
    [0.17, 0.13, 0.05],
    { at: [n0 + 0.12, 1.075, z + 0.004], turn: [0, 0, 0.05], grain: 0 },
    0.022,
  );
  f.tube(accent, 0.036, 0.036, 0.16, 14, { at: [n0 + 0.29, 1.085, z - 0.004], grain: 0 });
  f.tube(seal, 0.02, 0.03, 0.03, 12, { at: [n0 + 0.29, 1.18, z - 0.004], grain: 0 });
  block(f, 0xb98a3e, [0.24, 0.07, 0.05], [n0 + 0.15, 1.265, z + 0.004], 0.0149);
  f.panel(
    cloth,
    [0.23, 0.06, 0.05],
    { at: [n0 + 0.155, 1.33, z + 0.002], turn: [0, 0, 0.03], grain: 0 },
    0.024,
  );
  f.tube(cream, 0.034, 0.034, 0.13, 14, { at: [n0 + 0.36, 1.295, z], grain: 0 });
  const net = z + 0.036;
  for (const i of between(0, 1, 7)) {
    const [a, b] = [n0 + 0.01 + i * 0.42, n0 + 0.01 + i * 0.42];
    rod(f, seal, [a, low + 0.02, net], [b, high - 0.02, net], 0.0026, 3);
  }
  for (const y of between(low + 0.02, high - 0.02, 7))
    rod(f, seal, [n0 + 0.01, y, net], [n1 - 0.01, y, net], 0.0026, 3);
  for (const x of [n0 + 0.01, n1 - 0.01])
    for (const y of [low + 0.03, high - 0.03])
      block(f, steel, [0.02, 0.02, 0.03], [x, y, z + 0.02], 0.005);

  // On the lid a blanket, rolled and tied, and a box of finds.
  const lid = high + 0.017;
  f.tube(0x7e9a90, 0.062, 0.062, 0.44, 18, {
    at: [-1.1, lid + 0.06, z - 0.13],
    turn: [0, 0, HALF],
    grain: 0,
  });
  for (const x of sides) {
    f.tube(0x5f7a72, 0.03, 0.03, 0.445, 12, {
      at: [-1.1, lid + 0.06, z - 0.13],
      turn: [0, 0, HALF],
      grain: 0,
    });
    f.hoop(0x7d4634, 0.064, 0.007, 18, {
      at: [-1.1 + x * 0.13, lid + 0.06, z - 0.13],
      turn: [0, HALF, 0],
      grain: 0,
    });
    block(f, steel, [0.026, 0.02, 0.01], [-1.1 + x * 0.13, lid + 0.075, z - 0.065], 0.003);
  }
  block(f, ply, [0.3, 0.09, 0.17], [-0.55, lid + 0.045, z - 0.13], 0.0074);
  block(f, plyEdge, [0.26, 0.01, 0.13], [-0.55, lid + 0.088, z - 0.13], 0.003);
  for (const [i, tint] of [0xb8c8bd, 0xc98f6b, 0x7f9b94].entries())
    f.rock(
      tint,
      0.034,
      {
        at: [-0.63 + i * 0.08, lid + 0.1, z - 0.13 + (i % 2) * 0.02],
        scale: [1, 0.7, 1.1],
        turn: [0, i * 1.3, 0],
        grain: 0.05,
      },
      1,
    );
}

/** On the left in front, where somebody makes tea: a kettle on its plate, a case and a plant. */
function galley(f: Forge): void {
  // The case is strapped down.
  block(f, 0x4d7288, [0.34, 0.17, 0.17], [0.24, TOP + 0.087, -1.075], 0.0186);
  block(f, 0x35505f, [0.345, 0.012, 0.176], [0.24, TOP + 0.115, -1.075], 0.004);
  for (const x of [0.15, 0.33]) {
    strap(
      f,
      seal,
      [
        [x, TOP + 0.004, -0.975],
        [x, TOP + 0.09, -0.984],
        [x, TOP + 0.17, -0.998],
        [x, TOP + 0.177, -1.07],
        [x, TOP + 0.17, -1.15],
      ],
      0.026,
      [0, 0.7, 0.7],
    );
    block(f, steel, [0.036, 0.03, 0.012], [x, TOP + 0.1, -0.98], 0.003);
  }
  // A plant in a tin, wedged where it cannot fall.
  fixed(f, upon(0.53, -1.08), (p) => {
    turned(
      p,
      [
        [0.058, 0.002, 0xb0482e],
        [0.07, 0.11, 0xc95a36],
        [0.074, 0.112, 0xc95a36],
        [0.074, 0.12, 0xc95a36],
        [0.066, 0.12, 0xc95a36],
        [0.064, 0.105, 0x4a3524],
        [0, 0.11, 0x4a3524],
      ],
      20,
    );
  });
  for (let i = 0; i < 11; i++)
    f.leaf(
      0x2f6a34,
      i % 4 === 3 ? 0xc87a9a : 0x9fdc6a,
      0.16 + (i % 4) * 0.035,
      0.052,
      0.1 + (i % 3) * 0.04,
      { at: [0.53, TOP + 0.1, -1.08], turn: [0.05 * (i % 3), i * 2.4, 0] },
      4,
    );
  // One hot plate with a rail round it.
  const [kx, kz] = [0.96, -1.06];
  block(f, steel, [0.32, 0.034, 0.2], [kx, TOP + 0.018, kz], 0.0074);
  fixed(f, upon(kx, kz, TOP + 0.035), (p) => {
    turned(
      p,
      [
        [0.075, 0, seal],
        [0.073, 0.007, seal],
        [0.05, 0.007, 0x4a3a36],
        [0, 0.007, 0x4a3a36],
      ],
      18,
    );
    // A kettle that has been round the block.
    turned(
      p,
      [
        [0.062, 0.008, 0x3f7f8a],
        [0.07, 0.016, 0x3f7f8a],
        [0.071, 0.05, 0x3f7f8a],
        [0.062, 0.082, 0x3f7f8a],
        [0.042, 0.104, 0x4a8f9a],
        [0.036, 0.108, steel],
        [0.03, 0.118, 0x4a8f9a],
        [0.009, 0.124, 0x4a8f9a],
        [0.008, 0.132, seal],
        [0.012, 0.142, seal],
        [0, 0.146, seal],
      ],
      18,
    );
  });
  const k = TOP + 0.035;
  hose(
    f,
    0x3f7f8a,
    [
      [kx + 0.055, k + 0.045, kz],
      [kx + 0.095, k + 0.062, kz],
      [kx + 0.115, k + 0.1, kz],
    ],
    0.0105,
    8,
    8,
  );
  hose(
    f,
    seal,
    [
      [kx - 0.055, k + 0.092, kz],
      [kx - 0.05, k + 0.155, kz],
      [kx, k + 0.18, kz],
      [kx + 0.05, k + 0.155, kz],
      [kx + 0.052, k + 0.095, kz],
    ],
    0.006,
    14,
    6,
  );
  for (const x of sides)
    for (const z of sides)
      f.tube(steel, 0.004, 0.004, 0.05, 6, {
        at: [kx + x * 0.14, k + 0.022, kz + z * 0.085],
        grain: 0,
      });
  for (const z of sides)
    rod(
      f,
      steel,
      [kx - 0.14, k + 0.046, kz + z * 0.085],
      [kx + 0.14, k + 0.046, kz + z * 0.085],
      0.0045,
      6,
    );
  for (const x of sides)
    rod(
      f,
      steel,
      [kx + x * 0.14, k + 0.046, kz - 0.085],
      [kx + x * 0.14, k + 0.046, kz + 0.085],
      0.0045,
      6,
    );
  fixed(f, mount([kx - 0.12, TOP + 0.018, kz + 0.1], [0, 0, 1]), (p) => {
    p.tube(accent, 0.012, 0.013, 0.014, 14, { at: [0, 0, 0.007], turn: [HALF, 0, 0], grain: 0 });
  });
  // A coil of rope on a hook, between the windows.
  fixed(f, wallAt(0.03, 1.86, -1), (p) => {
    block(p, steel, [0.03, 0.05, 0.05], [0, 0.11, 0.02], 0.008);
    for (const [i, r] of [0.098, 0.086, 0.104, 0.092].entries())
      p.hoop(i % 2 ? 0xc7b07a : 0xbca26a, r, 0.0095, 18, {
        at: [0.003 * i, -0.004 * i, 0.014 + i * 0.012],
        turn: [0.04 * i, 0, i],
        scale: [0.86, 1.06, 1],
        grain: 0,
      });
    block(p, accent, [0.03, 0.05, 0.062], [0, -0.09, 0.032], 0.006);
  });
  // And a torch in its clip on the other side.
  fixed(f, wallAt(0.03, 1.82, 1), (p) => {
    p.tube(0xe0a83a, 0.021, 0.021, 0.16, 14, { at: [0, -0.02, 0.036], grain: 0 });
    p.tube(seal, 0.036, 0.024, 0.05, 16, { at: [0, 0.085, 0.036], grain: 0 });
    p.tube(cream, 0.031, 0.031, 0.004, 16, { at: [0, 0.111, 0.036], grain: 0 });
    for (const y of [-0.06, 0.02]) {
      p.hoop(steel, 0.023, 0.004, 14, { at: [0, y, 0.036], turn: [HALF, 0, 0], grain: 0 });
      block(p, seal, [0.04, 0.026, 0.02], [0, y, 0.006], 0.005);
    }
  });
}

/** Two forks that hold a drive, in front of the hatch that it leaves by. */
function cradle(f: Forge): void {
  const [x, z] = [-1.86, -1.06];
  inset(f, slate, [0.62, 0.05, 0.2], [x, TOP + 0.024, z]);
  for (const side of sides) {
    const u = x + side * 0.17;
    block(f, steel, [0.045, 0.2, 0.04], [u, TOP + 0.14, z - 0.05], 0.01);
    block(f, accent, [0.055, 0.028, 0.15], [u, TOP + 0.25, z], 0.0074);
    f.panel(
      accent,
      [0.055, 0.07, 0.028],
      { at: [u, TOP + 0.27, z + 0.08], turn: [-0.25, 0, 0], grain: 0 },
      0.012,
    );
    for (const v of sides) bolt3(f, [x + side * 0.27, TOP + 0.052, z + v * 0.06]);
  }
  // Two rails lead out, and a lead charges what lies there.
  for (const v of sides)
    rod(f, steel, [-2.38, TOP + 0.075, z + 0.05 * v], [-1.56, TOP + 0.075, z + 0.05 * v], 0.008, 8);
  hose(
    f,
    seal,
    [
      [-1.6, TOP + 0.05, -1.1],
      [-1.54, TOP + 0.12, -1.1],
      [-1.5, TOP + 0.06, -1.03],
      [-1.47, TOP + 0.02, -0.99],
    ],
    0.009,
    12,
    6,
  );
}
const bolt3 = (f: Forge, at: Vec3) => f.tube(0x74848c, 0.007, 0.009, 0.008, 6, { at, grain: 0 });

// ------------------------------------------------------------------------------------- Rear

function rear(f: Forge, g: Forge): void {
  const at = (x: number, [z, y]: Spot): Triple => [x, y, z];
  const rim = between(-1, 1, 49).map((i) => onSkin([BACK, i * roundTo(SKIRT)], WALL));
  const edge = rim.map(([, y, z]): Spot => [z, y]);
  // Below the lining it is as wide as the lockers, down to the floor.
  const low: Spot[] = [
    ...[1.12, TOP].map((y): Spot => {
      const [, up, out] = onSkin([BACK, roundTo(y)], 0.03);
      return [out, up];
    }),
    [AISLE, TOP],
    [AISLE, 0.7],
    [AISLE, FLOOR],
    [0.7, FLOOR - 0.01],
  ];
  const all = [...edge, ...low, ...low.map(([z, y]): Spot => [-z, y])];
  const way = plaque(WAY.at, WAY.half, 0.15, 6);
  zipper(all, way, (a, b, c) => {
    const [p, q, r] = [a, b, c].map((spot) => at(BACK, spot)) as [Triple, Triple, Triple];
    f.face(p, r, q, cream);
  });
  // The lining leans in a little at its end, so a strip joins it to the wall.
  for (const [i, a] of rim.entries()) {
    const b = rim[i + 1];
    if (b) f.quad(a, b, [BACK - 0.002, b[1], b[2]], [BACK - 0.002, a[1], a[2]], [cream]);
  }
  // The thickness of the wall, and rubber round the way through it.
  for (const [i, a] of way.entries()) {
    const b = way[(i + 1) % way.length];
    if (b) f.quad(at(REAR, a), at(BACK, a), at(BACK, b), at(REAR, b), [seal]);
  }
  loop(
    f,
    seal,
    way.map((spot) => at(BACK + 0.002, spot)),
    way.map(() => [1, 0, 0]),
    { across: 0.034, along: 0.022, half: true },
  );
  // Boards that take the knocks, on both sides of the door.
  for (const side of sides)
    fixed(f, mount([BACK, 0.83, side * 0.735], [1, 0, 0]), (p) => {
      block(p, cloth, [0.4, 0.7, 0.024], [0, 0, 0.006], 0.0068);
      corners(p, 0.175, 0.32, 0.02, 0.008);
      // Something to hold on to while climbing in.
      hose(
        p,
        steel,
        [
          [0.155 * side, 0.37, 0],
          [0.155 * side, 0.38, 0.05],
          [0.155 * side, 0.5, 0.055],
          [0.155 * side, 0.62, 0.05],
          [0.155 * side, 0.63, 0],
        ],
        0.0115,
        14,
        8,
      );
    });

  // The hatch that a drive leaves by, screwed shut.
  fixed(f, mount([BACK, PORT[1], PORT[0]], [1, 0, 0]), (p) => {
    turned(
      p,
      [
        [0.222, 0, seal],
        [0.218, 0.02, seal],
        [0.196, 0.026, steel],
        [0.19, 0.016, steel],
        [0.186, 0.016, seal],
        [0.182, 0.034, 0x5d6d74],
        [0.15, 0.042, 0x5d6d74],
        [0.06, 0.046, 0x5d6d74],
        [0.056, 0.058, slate],
        [0, 0.06, slate],
      ],
      32,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4 + 0.125) * Math.PI * 2;
      block(
        p,
        accent,
        [0.05, 0.026, 0.026],
        [0.19 * Math.cos(a), 0.19 * Math.sin(a), 0.034],
        0.007,
        [0, 0, a],
      );
    }
    p.hoop(steel, 0.075, 0.008, 22, { at: [0, 0, 0.082], grain: 0 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      rod(p, steel, [0, 0, 0.066], [0.075 * Math.cos(a), 0.075 * Math.sin(a), 0.082], 0.006, 6);
    }
  });

  // The switch of the lamps, with two more that nobody remembers the use of.
  const [rx, ry, rz] = ROCKER;
  fixed(f, mount([BACK, ry, rz], [1, 0, 0]), (p) => {
    inset(p, slate, [0.1, 0.25, 0.024], [0, 0, 0.01]);
    corners(p, 0.036, 0.11, 0.022, 0.005);
    inset(p, seal, [0.066, 0.136, 0.008], [0, 0, 0.022]);
  });
  g.box(mint, [0.004, 0.006, 0.02], { at: [rx - 0.015, ry + 0.09, rz], grain: 0 });

  // On the right a board for notices, and hooks with a towel.
  fixed(f, NOTICE, (p) => {
    block(p, 0xb08d62, [0.3, 0.33, 0.014], [0, 0, 0], 0.0031);
    for (const y of sides) block(p, plyEdge, [0.32, 0.016, 0.022], [0, y * 0.165, 0.003], 0.005);
    for (const x of sides) block(p, plyEdge, [0.016, 0.33, 0.022], [x * 0.155, 0, 0.003], 0.005);
    for (const [x, y, tint] of [
      [-0.055, 0.128, accent],
      [0.1, 0.06, 0x3f7f8a],
    ] as const)
      p.tube(tint, 0.007, 0.008, 0.01, 10, { at: [x, y, 0.014], turn: [HALF, 0, 0], grain: 0 });
  });
  fixed(f, mount([BACK, 1.6, 0.76], [1, 0, 0]), (p) => {
    block(p, ply, [0.3, 0.05, 0.02], [0, 0, 0.008], 0.005);
    for (const x of [-0.1, 0, 0.1]) {
      hose(
        p,
        steel,
        [
          [x, 0, 0.016],
          [x, -0.008, 0.05],
          [x, 0.012, 0.066],
          [x, 0.032, 0.07],
        ],
        0.0055,
        8,
        6,
      );
    }
    // It hangs by its middle, so that both of its ends come down in folds.
    const drop = (u: number, v: number): Vec3 => {
      const spread = 0.022 + 0.075 * Math.min(1, v * 1.6);
      return [
        0.1 + (u - 0.5) * 2 * spread,
        0.004 - v * 0.42 - 0.03 * Math.sin(u * 3.1),
        0.05 + 0.016 * Math.sin(u * 15) * Math.min(1, v * 2) - 0.02 * v,
      ];
    };
    for (let i = 0; i < 14; i++)
      for (let j = 0; j < 7; j++) {
        const [a, b, c, d] = [
          drop(i / 14, j / 7),
          drop(i / 14, (j + 1) / 7),
          drop((i + 1) / 14, (j + 1) / 7),
          drop((i + 1) / 14, j / 7),
        ];
        p.quad(a, b, c, d, [j === 5 ? 0xd98a5a : 0xa9c0b8]);
        p.quad(d, c, b, a, [j === 5 ? 0xd98a5a : 0xa9c0b8]);
      }
  });
  // Something against fire, in reach from inside and from the step.
  const [ex, ez] = [-2.3, 0.86];
  f.tube(accent, 0.052, 0.052, 0.3, 20, { at: [ex, 0.66, ez], grain: 0 });
  f.rock(accent, 0.0515, { at: [ex, 0.81, ez], scale: [1, 0.6, 1], grain: 0 }, 2);
  f.tube(cream, 0.0525, 0.0525, 0.09, 20, { at: [ex, 0.68, ez], grain: 0 });
  f.tube(steel, 0.013, 0.016, 0.05, 10, { at: [ex, 0.855, ez], grain: 0 });
  block(f, seal, [0.1, 0.014, 0.024], [ex + 0.03, 0.885, ez], 0.005, [0, 0, 0.2]);
  hose(
    f,
    seal,
    [
      [ex, 0.86, ez - 0.01],
      [ex + 0.05, 0.84, ez - 0.05],
      [ex + 0.056, 0.7, ez - 0.045],
      [ex + 0.05, 0.6, ez - 0.035],
    ],
    0.009,
    10,
    6,
  );
  f.hoop(steel, 0.054, 0.006, 20, { at: [ex, 0.76, ez], turn: [HALF, 0, 0], grain: 0 });
  inset(f, slate, [0.14, 0.03, 0.14], [ex, FLOOR + 0.075, ez]);
}
/** The board beside the door that notices are pinned to. */
export const NOTICE = mount([BACK + 0.008, 1.9, 0.75], [1, 0, 0]);

/** The door from inside, `z` across it from its hinge at the origin. */
export function doorInside(): Forge {
  const f = new Forge();
  leaf(f, true, cream);
  const [z, y] = [0.46 + LIGHT[0], LIGHT[1]];
  const on = (at: Triple) => mount(at, [1, 0, 0]);
  fixed(f, on([0.034, y, z]), (p) => {
    const r = LIGHT_WIDE;
    turned(
      p,
      [
        [r + 0.04, 0, seal],
        [r + 0.034, 0.016, seal],
        [r + 0.01, 0.022, seal],
        [r - 0.004, 0.01, seal],
        [r - 0.004, -0.02, seal],
      ],
      32,
    );
    for (const [u, v] of circle([0, 0], r + 0.024, 8)) bolt(p, u, v, 0.02, 0.008);
  });
  fixed(f, on([0.034, 0, 0.46]), (p) => {
    p.panel(cloth, [0.7, 0.62, 0.022], { at: [0, 0.83, 0.004], grain: 0 }, 0.01);
    for (const u of [-0.17, 0.17])
      for (const v of [0.68, 0.98])
        p.panel(quilt, [0.31, 0.27, 0.03], { at: [u, v, 0.012], grain: 0 }, 0.013);
  });
  // A bar as wide as a hand, that lifts the bolts at both ends of the door.
  fixed(f, on([0.034, 1.36, 0.74]), (p) => {
    p.tube(seal, 0.052, 0.058, 0.014, 22, { at: [0.07, 0, 0.006], turn: [HALF, 0, 0], grain: 0 });
    p.tube(steel, 0.018, 0.02, 0.04, 14, { at: [0.07, 0, 0.026], turn: [HALF, 0, 0], grain: 0 });
    block(p, accent, [0.2, 0.026, 0.022], [0, 0, 0.046], 0.0085);
    for (const y_ of sides) {
      rod(p, steel, [0.07, y_ * 0.05, 0.008], [0.07, y_ * 0.34, 0.008], 0.008, 8);
      block(p, seal, [0.04, 0.03, 0.022], [0.07, y_ * 0.24, 0.006], 0.006);
    }
  });
  for (const h of [0.72, 1.38, 2.08]) block(f, steel, [0.012, 0.11, 0.09], [0.036, h, 0.06], 0.004);
  return f;
}
/** The glass in the door, seen from both sides. */
export function doorGlass(): Forge {
  const f = new Forge(0);
  f.tube(0x6f9ea4, LIGHT_WIDE, LIGHT_WIDE, 0.012, 32, {
    at: [0, LIGHT[1], 0.46 + LIGHT[0]],
    turn: [0, 0, HALF],
    grain: 0,
  });
  return f;
}
export function rocker(): Forge {
  const f = new Forge(0);
  block(f, cream, [0.02, 0.12, 0.05], [0, 0, 0], 0.006);
  block(f, 0x9d9782, [0.004, 0.014, 0.03], [0.0095, 0.036, 0], 0.001);
  return f;
}

// --------------------------------------------------------------------------------- Overhead

/** The two lamps in the ceiling, by how far along they are. */
export const CEILED = [0.1, -1.5] as const;

function overhead(f: Forge, g: Forge): void {
  for (const x of CEILED) {
    fixed(f, mount([x, CEILING, 0], [0, -1, 0], [1, 0, 0]), (p) => {
      // Its long side goes along the hull.
      block(p, frame, [0.3, 0.76, 0.05], [0, 0, -0.004], 0.0124);
      for (const u of sides) block(p, front, [0.036, 0.7, 0.03], [u * 0.112, 0, 0.024], 0.0074);
      for (const v of sides) block(p, front, [0.26, 0.036, 0.03], [0, v * 0.332, 0.024], 0.0074);
      for (const v of [-0.11, 0.11]) block(p, front, [0.2, 0.01, 0.018], [0, v, 0.03], 0.004);
      for (const u of sides) for (const v of sides) bolt(p, u * 0.112, v * 0.332, 0.042, 0.007);
    });
    g.box(0xffe2b4, [0.63, 0.012, 0.19], { at: [x, CEILING - 0.026, 0], grain: 0 });
  }
  for (const side of sides) {
    // A rail to hold on to, with loops of webbing on it.
    const [y, z] = [2.44, side * 0.8];
    f.tube(steel, 0.0155, 0.0155, 2.72, 10, { at: [-0.72, y, z], turn: [0, 0, HALF], grain: 0 });
    for (const x of [-2.02, -1.16, -0.3, 0.56]) {
      hose(
        f,
        frame,
        [
          [x, y, z],
          [x, y + 0.06, z + side * 0.01],
          [x, 2.62, z + side * 0.03],
        ],
        0.012,
        4,
        7,
      );
      f.tube(frame, 0.024, 0.024, 0.02, 10, { at: [x, y, z], turn: [0, 0, HALF], grain: 0 });
    }
    for (const x of side > 0 ? [-0.02] : [-0.75, 0.2]) {
      strap(
        f,
        accent,
        [
          [x, y + 0.016, z - 0.006],
          [x, y - 0.06, z - 0.018],
          [x, y - 0.15, z - 0.02],
        ],
        0.03,
        [0, 0, 1],
        0.004,
      );
      strap(
        f,
        accent,
        [
          [x, y + 0.016, z + 0.006],
          [x, y - 0.06, z + 0.018],
          [x, y - 0.15, z + 0.02],
        ],
        0.03,
        [0, 0, -1],
        0.004,
      );
      inset(f, seal, [0.1, 0.028, 0.06], [x, y - 0.165, z]);
    }
  }
  // Cables in a bundle from the front to the back, tied every so often.
  for (const [i, tint] of [seal, accent, 0x3f7f8a].entries())
    hose(
      f,
      tint,
      between(1.25, -2.3, 8).map((x): Vec3 => [x, CEILING + 0.012, 0.25 + i * 0.022]),
      0.009,
      16,
      5,
    );
  for (const x of [0.95, 0.6, -0.4, -0.95, -1.98])
    block(f, steel, [0.03, 0.02, 0.09], [x, CEILING + 0.004, 0.272], 0.006);
  // Over the driver a board of breakers.
  fixed(f, mount([1.0, 2.555, 0], [-0.3, -0.95, 0], [1, 0, 0]), (p) => {
    block(p, slate, [0.46, 0.26, 0.07], [0, 0, -0.034], 0.0161);
    block(p, 0x33454f, [0.42, 0.22, 0.012], [0, 0, 0.002], 0.0031);
    corners(p, 0.195, 0.095, 0.008, 0.0055);
    for (let i = 0; i < 10; i++) {
      const [x, y] = [-0.14 + (i % 5) * 0.07, i < 5 ? 0.045 : -0.045];
      inset(p, seal, [0.036, 0.05, 0.008], [x, y, 0.008]);
      block(
        p,
        i === 8 ? accent : cream,
        [0.016, 0.026, 0.02],
        [x, y + (i === 8 ? -0.008 : 0.008), 0.014],
        0.004,
      );
    }
  });
  // The hook of the lantern.
  const [lz, ly, x] = LANTERN;
  hose(
    f,
    steel,
    [
      [-x, ly + 0.02, lz],
      [-x, ly - 0.012, lz],
      [-x + 0.014, ly - 0.022, lz],
      [-x + 0.02, ly - 0.006, lz],
    ],
    0.005,
    8,
    6,
  );
}

/** Hangs from its own origin. */
export function lantern(): Forge {
  const f = new Forge();
  const upright = mount([0, 0, 0], [0, 1, 0], [1, 0, 0]);
  hose(
    f,
    steel,
    [
      [0.055, -0.21, 0],
      [0.058, -0.14, 0],
      [0, -0.06, 0],
      [-0.058, -0.14, 0],
      [-0.055, -0.21, 0],
    ],
    0.0035,
    14,
    5,
  );
  f.hoop(steel, 0.02, 0.0035, 14, { at: [0, -0.035, 0], grain: 0 });
  fixed(f, upright, (p) => {
    turned(
      p,
      [
        [0.03, -0.4, seal],
        [0.058, -0.396, accent],
        [0.062, -0.38, accent],
        [0.06, -0.362, accent],
        [0.046, -0.356, seal],
        [0.04, -0.352, seal],
      ],
      20,
    );
    turned(
      p,
      [
        [0.04, -0.242, seal],
        [0.062, -0.24, accent],
        [0.066, -0.228, accent],
        [0.05, -0.2, accent],
        [0.024, -0.185, accent],
        [0.02, -0.172, seal],
        [0, -0.17, seal],
      ],
      20,
    );
  });
  // A cage round the glass.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    hose(
      f,
      seal,
      [
        [0.054 * c, -0.236, 0.054 * s],
        [0.062 * c, -0.3, 0.062 * s],
        [0.054 * c, -0.366, 0.054 * s],
      ],
      0.0028,
      6,
      4,
    );
  }
  f.hoop(seal, 0.062, 0.0028, 20, { at: [0, -0.3, 0], turn: [HALF, 0, 0], grain: 0 });
  return f;
}
export function lanternGlow(): Forge {
  const f = new Forge(0);
  fixed(f, mount([0, 0, 0], [0, 1, 0], [1, 0, 0]), (p) => {
    turned(
      p,
      [
        [0.036, -0.355, 0xffc879],
        [0.046, -0.32, 0xffd694],
        [0.046, -0.28, 0xffdca0],
        [0.038, -0.24, 0xffc879],
      ],
      18,
    );
  });
  return f;
}

/** The lever that holds a course. A hand closes round its bar, 25 cm up. */
export function lever(): Forge {
  const f = new Forge();
  f.tube(steel, 0.011, 0.015, 0.235, 12, { at: [0, 0.117, 0], grain: 0 });
  fixed(f, mount([0, 0.25, 0], [0, 0, 1]), (p) => {
    turned(
      p,
      [
        [0, -0.068, seal],
        [0.019, -0.066, seal],
        [0.022, -0.06, seal],
        [0.022, -0.052, accent],
        [0.0205, -0.02, accent],
        [0.0222, 0, accent],
        [0.0205, 0.02, accent],
        [0.022, 0.052, seal],
        [0.022, 0.06, seal],
        [0.019, 0.066, seal],
        [0, 0.068, seal],
      ],
      16,
    );
  });
  f.panel(seal, [0.03, 0.036, 0.034], { at: [0, 0.225, 0], grain: 0 }, 0.012);
  f.rock(steel, 0.024, { grain: 0 }, 2);
  // What releases it is a small trigger below the bar.
  block(f, steel, [0.012, 0.05, 0.014], [0.02, 0.185, 0], 0.004, [0, 0, -0.2]);
  return f;
}
