import { BufferGeometry, Euler, Float32BufferAttribute, Quaternion } from 'three';
import type { Vec3 } from '../contracts';
import { between, block, bolt, fixed, hose, loop, sides, strap, turned } from './fittings';
import { Forge, type Station } from './forge';
import { mount } from './manta-mounts';
import { AXLES, RADIUS } from './strider';
import {
  accent,
  amber,
  ARM,
  deep,
  FLOOR,
  ivory,
  mint,
  pale,
  pivots,
  seal,
  slate,
  steel,
  type Triple,
} from './strider-plan';
import {
  acrossTo,
  BOW,
  gaskets,
  glazing,
  KEEL,
  onSkin,
  outOf,
  reveals,
  roundTo,
  skin,
  STERN,
  WALL,
  zipper,
  type Spot,
} from './strider-skin';

/** Everything on the outside of the Strider. */

const rubber = 0x1f272c;
const guard = 0x32424c;
const bright = 0xa9b5ba;
const HALF = Math.PI / 2;

/** A rounded oblong on the rear wall or a door, as places across it and up it. */
export function plaque(
  [z, y]: Spot,
  [wide, tall]: readonly [number, number],
  corner: number,
  bend = 5,
): Spot[] {
  const points: Spot[] = [];
  for (const [i, [u, v]] of (
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const
  ).entries())
    for (let k = 0; k <= bend; k++) {
      const a = (i + k / bend) * HALF;
      points.push([
        z + u * (wide - corner) + corner * Math.cos(a),
        y + v * (tall - corner) + corner * Math.sin(a),
      ]);
    }
  return points;
}
export const circle = ([z, y]: Spot, radius: number, steps: number): Spot[] =>
  between(0, 1, steps + 1)
    .slice(1)
    .map((t) => [z + radius * Math.cos(t * HALF * 4), y + radius * Math.sin(t * HALF * 4)]);

/** The way in, and the glass in its door. */
export const WAY: { readonly at: Spot; readonly half: readonly [number, number] } = {
  at: [0, (FLOOR + 2.34) / 2],
  half: [0.46, (2.34 - FLOOR) / 2],
};
export const LIGHT: Spot = [0, 1.84];
export const LIGHT_WIDE = 0.185;
/** The hatch over the cradle. */
export const PORT: Spot = [-0.86, 1.42];
/** Where the rear wall stands, outside and in. */
export const [REAR, BACK] = [STERN, -2.4];

/** Lines along the hull that every part of its skin needs: close where it bends, and none between. */
const nose = [BOW, 2.632, 2.612, 2.58, 2.53, 2.46, 2.38, 2.29, 2.19, 2.08, 1.96, 1.84, 1.72, 1.6];
const stern = [-1.4, -1.7, -1.95, -2.12, -2.25, -2.34, -2.41, -2.455, -2.48, STERN];
const waist = [1.48, 1.34, 1.2, 1.05, 0.85, 0.62, 0.36, 0.1, -0.15];
const [SEAM, GROOVE] = [[1.31, -0.13, -1.5], 0.011] as const;
/** Heights on the side at which the paint changes. */
const SILL = [1.0, 1.045, 1.07, 1.21] as const;
const upper = [0, 0.3, 0.72, 0.95, 1.1, 1.2, 1.28, 1.335, 1.37].map((z) => acrossTo(z));
const lower = [0, 0.7, 1.08, 1.22, 1.31, 1.365].map((z) => acrossTo(z, true));

/** Stripes follow the lines of the hull down onto its nose, so they go by the middle section. */
function paint(x: number, round: number): number | null {
  const w = Math.abs(round);
  // What lies on the frame is never seen.
  if (x < 2.1 && w > acrossTo(0.7, true)) return null;
  if (x > 2.6) return seal;
  if (w > roundTo(SILL[0])) return slate;
  if (w > roundTo(SILL[1])) return seal;
  if (SEAM.some((at) => Math.abs(x - at) < GROOVE)) return seal;
  if (w > roundTo(SILL[2])) return ivory;
  if (w < roundTo(SILL[2]) && w > roundTo(SILL[3])) return accent;
  return w < acrossTo(1.28) ? pale : ivory;
}

/** All of it. What somebody in it can see through its windows are the first `within` corners. */
export function hull(): { readonly f: Forge; readonly within: number } {
  const f = new Forge(0);
  skin(f, {
    along: [...nose, ...waist, ...stern, ...SEAM.flatMap((x) => [x - GROOVE, x + GROOVE])],
    round: [...upper, ...lower, ...SILL.map(roundTo), KEEL],
    deep: 0,
    inward: false,
    paint,
  });
  reveals(f, seal, -0.014, WALL * 0.55);
  gaskets(f, seal, -0.002, { grow: 0.031, across: 0.031, along: 0.016 });
  front(f);
  for (const side of sides) mudguard(f, side);
  const within = f.corners;
  rear(f);
  chassis(f);
  for (const side of sides) flank(f, side);
  roof(f);
  return { f, within };
}

/** The head lamps sit in the corners of the nose and look a little to the side. */
const lampAt = (side: -1 | 1) => mount([2.585, 0.925, side * 0.93], [1, 0.03, side * 0.16]);

/** Something let into the skin or fixed to it: +X to the right of whoever looks at it, +Z out of it. */
const upon = (spot: Spot, up: Vec3 = [0, 1, 0], off = 0) => {
  const out = outOf(spot);
  return mount(onSkin(spot, -off), out, up);
};

// ------------------------------------------------------------------------------------ Front

function front(f: Forge): void {
  // A grille lies in the blunt end of the nose, behind five slats.
  const mouth = plaque([0, 0.91], [0.68, 0.1], 0.09, 6);
  const tip = Array.from({ length: 64 }, (_, i): Spot => {
    const [, y, z] = onSkin([BOW, (i / 32 - 1) * KEEL]);
    return [z, y];
  });
  const at = (x: number, [z, y]: Spot): Triple => [x, y, z];
  zipper(tip, mouth, (a, b, c) => f.face(at(BOW, a), at(BOW, c), at(BOW, b), seal));
  for (const [i, a] of mouth.entries()) {
    const b = mouth[(i + 1) % mouth.length] ?? a;
    f.quad(at(BOW, a), at(BOW - 0.1, a), at(BOW - 0.1, b), at(BOW, b), [deep]);
  }
  f.box(0x10181d, [0.01, 0.22, 1.4], { at: [BOW - 0.095, 0.91, 0], grain: 0 });
  for (const y of between(0.845, 0.975, 4))
    block(f, bright, [0.05, 0.012, 1.3], [BOW - 0.03, y, 0], 0.004, [0, 0, 0.5]);
  for (const z of [-0.33, 0, 0.33])
    f.box(slate, [0.03, 0.19, 0.012], { at: [BOW - 0.055, 0.91, z], grain: 0 });
  loop(
    f,
    steel,
    mouth.map((spot) => at(BOW + 0.002, spot)),
    mouth.map(() => [1, 0, 0]),
    { across: 0.014, along: 0.014 },
  );

  for (const side of sides) {
    // Round lamps in deep bezels, which the skin of the nose runs into.
    fixed(f, lampAt(side), (g) => {
      turned(
        g,
        [
          [0.19, -0.18, seal],
          [0.19, 0.035, seal],
          [0.18, 0.058, steel],
          [0.156, 0.064, steel],
          [0.146, 0.05, steel],
          [0.13, 0.012, bright],
          [0.05, -0.012, bright],
          [0, -0.014, bright],
        ],
        32,
      );
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * Math.PI * 2;
        bolt(g, 0.168 * Math.cos(a), 0.168 * Math.sin(a), 0.063, 0.007);
      }
      // Two bars keep the stones off them.
      for (const y of [-0.052, 0.052])
        g.tube(seal, 0.006, 0.006, 0.31, 6, { at: [0, y, 0.066], turn: [0, 0, HALF], grain: 0 });
    });
    // The small amber lamp round the corner from it.
    fixed(f, upon([2.24, side * roundTo(1.31)]), (g) => {
      block(g, seal, [0.16, 0.07, 0.03], [0, 0, 0.004], 0.01);
    });
    // One wiper to each side, parked along the foot of the glass.
    const foot: Spot = [2.455, side * 0.18];
    const [a, b] = [onSkin(foot, -0.02), onSkin([2.36, side * 0.62], -0.045)];
    fixed(f, upon(foot, [1, 0, 0]), (g) => {
      g.tube(seal, 0.022, 0.028, 0.03, 12, { at: [0, 0, 0.012], turn: [HALF, 0, 0], grain: 0 });
    });
    rod(f, seal, a, b, 0.008);
    hose(
      f,
      0x10181d,
      between(0.25, 0.92, 6).map((w) => onSkin([2.362, side * w], -0.014)),
      0.009,
      10,
      5,
    );
  }

  // The bumper: a bent bar in two brackets, with a plate behind it that takes the winch.
  hose(
    f,
    steel,
    [
      [2.42, 0.56, -1.02],
      [2.62, 0.56, -0.93],
      [2.72, 0.56, -0.7],
      [2.74, 0.56, 0],
      [2.72, 0.56, 0.7],
      [2.62, 0.56, 0.93],
      [2.42, 0.56, 1.02],
    ],
    0.045,
    24,
    10,
  );
  block(f, slate, [0.1, 0.24, 1.36], [2.56, 0.56, 0], 0.03);
  for (const side of sides) {
    block(f, seal, [0.24, 0.12, 0.07], [2.62, 0.56, side * 0.56], 0.014);
    for (const y of [0.52, 0.6])
      fixed(f, mount([2.615, y, side * 0.64], [1, 0, 0]), (g) => bolt(g, 0, 0, 0, 0.012));
    // A ring to tow it by.
    f.hoop(accent, 0.05, 0.014, 18, {
      at: [2.66, 0.42, side * 0.56],
      turn: [0, side * 0.3, 0],
      grain: 0,
    });
    block(f, seal, [0.12, 0.05, 0.05], [2.6, 0.46, side * 0.56], 0.01);
    // Cheeks of the winch.
    block(f, seal, [0.17, 0.17, 0.045], [2.655, 0.72, side * 0.2], 0.02);
    f.tube(accent, 0.05, 0.05, 0.02, 16, {
      at: [2.655, 0.72, side * 0.232],
      turn: [HALF, 0, 0],
      grain: 0,
    });
  }
  // Its drum, with the line wound on in turns that do not quite lie side by side.
  f.tube(steel, 0.045, 0.045, 0.36, 16, { at: [2.655, 0.72, 0], turn: [HALF, 0, 0], grain: 0 });
  for (const [i, z] of between(-0.14, 0.14, 9).entries())
    f.hoop(i % 3 === 1 ? 0xc9853a : 0xdb974a, 0.055 + (i % 2) * 0.003, 0.0185, 12, {
      at: [2.655, 0.72, z],
      turn: [0, (i % 2) * 0.05, 0],
      grain: 0,
    });
  block(f, bright, [0.03, 0.09, 0.2], [2.755, 0.64, 0.02], 0.01);
  f.box(seal, [0.034, 0.034, 0.13], { at: [2.757, 0.645, 0.02], grain: 0 });
  f.hoop(steel, 0.03, 0.009, 14, { at: [2.79, 0.6, 0.02], turn: [0, 0.2, 0], grain: 0 });
}

/** Where the foot of each spring is on its arm, and its head on the frame, on the right side. */
/** How high the springs reach, and how far they stand to the side: just clear of the cabin. */
export const TOP = 0.74;
export const SPRUNG = 1.04;
const springs = pivots
  .filter(([x]) => x > 0)
  .map(([, y, z], i): Triple => [SPRUNG, y, z + (i ? 1 : -1) * 0.16]);

/** A round rod from one point to another. */
export function rod(f: Forge, tint: number, a: Vec3, b: Vec3, radius: number, sides_ = 7): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const flat = Math.hypot(dx, dz);
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromEuler(
      new Euler(0, -Math.atan2(dz, dx), Math.atan2(dy, flat) - HALF, 'YZX'),
    ),
  );
  f.tube(tint, radius, radius, Math.hypot(flat, dy), sides_, {
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    turn: [turn.x, turn.y, turn.z],
    grain: 0,
  });
}

// ------------------------------------------------------------------------------------- Rear

function rear(f: Forge): void {
  const at = (x: number, [z, y]: Spot): Triple => [x, y, z];
  // Down to the belt it is the end of the hull, and below that a flat apron as wide as the frame.
  const edge: Spot[] = [];
  for (const i of between(-1, 1, 65)) {
    const [, y, z] = onSkin([STERN, i * roundTo(1.06)]);
    edge.push([z, y]);
  }
  edge.reverse();
  const apron: Spot[] = [
    [-1.08, 1.12],
    [-1.06, 0.5],
    [-1.0, 0.4],
    [-0.8, 0.37],
    [0, 0.37],
    [0.8, 0.37],
    [1.0, 0.4],
    [1.06, 0.5],
    [1.08, 1.12],
  ];
  const way = plaque(WAY.at, [WAY.half[0], WAY.half[1]], 0.15, 6);
  zipper([...edge, ...apron], way, (a, b, c) =>
    f.face(at(REAR, a), at(REAR, b), at(REAR, c), slate),
  );
  loop(
    f,
    seal,
    way.map((spot) => at(REAR - 0.004, spot)),
    way.map(() => [-1, 0, 0]),
    { across: 0.036, along: 0.024 },
  );
  // Its corners are closed round to the sill.
  for (const side of sides)
    f.panel(slate, [0.16, 0.56, 0.1], { at: [-2.42, 0.69, side * 1.0], grain: 0 }, 0.045);

  for (const side of sides) {
    // Three lamps in one housing.
    fixed(f, mount([REAR, 1.32, side * 1.04], [-1, 0, 0]), (g) => {
      g.panel(seal, [0.17, 0.42, 0.07], { at: [0, 0, 0.02], grain: 0 }, 0.03);
      for (const y of [0.11, -0.02, -0.12]) {
        turned(
          g,
          [
            [0.062, 0.05, seal],
            [0.062, 0.07, steel],
            [0.05, 0.072, steel],
            [0.045, 0.054, seal],
          ],
          18,
          [0, y, 0],
        );
      }
    });
    // A bar to pull oneself up by.
    hose(
      f,
      steel,
      [
        [REAR, 0.86, side * 0.6],
        [REAR - 0.07, 0.88, side * 0.6],
        [REAR - 0.085, 0.98, side * 0.6],
        [REAR - 0.085, 1.72, side * 0.6],
        [REAR - 0.07, 1.82, side * 0.6],
        [REAR, 1.84, side * 0.6],
      ],
      0.017,
      14,
      7,
    );
    for (const y of [0.86, 1.84])
      f.tube(seal, 0.036, 0.04, 0.014, 12, {
        at: [REAR - 0.006, y, side * 0.6],
        turn: [0, 0, HALF],
        grain: 0,
      });
  }

  // Two steps hang below the door. Their grating lets the mud through.
  for (const [y, x] of [
    [0.12, -2.64],
    [-0.2, -2.74],
  ] as const) {
    for (const side of sides) {
      block(f, steel, [0.26, 0.05, 0.02], [x, y, side * 0.36], 0.006);
      rod(f, seal, [-2.44, y + 0.28, side * 0.33], [x - 0.02, y, side * 0.345], 0.016);
    }
    for (const u of between(-0.1, 0.1, 6))
      f.box(steel, [0.014, 0.03, 0.7], { at: [x + u, y, 0], grain: 0 });
    for (const z of [-0.18, 0, 0.18])
      f.box(slate, [0.22, 0.02, 0.012], { at: [x, y - 0.004, z], grain: 0 });
    block(f, accent, [0.022, 0.056, 0.74], [x - 0.128, y, 0], 0.006);
  }

  // The hatch over the cradle, with its hinge and the lever that lets it go.
  fixed(f, mount([REAR, PORT[1], PORT[0]], [-1, 0, 0]), (g) => {
    turned(
      g,
      [
        [0.225, 0, seal],
        [0.225, 0.02, accent],
        [0.205, 0.034, accent],
        [0.188, 0.03, accent],
        [0.184, 0.016, seal],
        [0.172, 0.016, seal],
        [0.168, 0.03, ivory],
        [0.12, 0.052, ivory],
        [0, 0.058, ivory],
      ],
      34,
    );
    for (const y of sides)
      g.tube(steel, 0.013, 0.013, 0.07, 10, { at: [0.215, y * 0.07, 0.034], grain: 0 });
    block(g, steel, [0.06, 0.2, 0.012], [0.19, 0, 0.032], 0.004);
    g.tube(seal, 0.026, 0.03, 0.02, 14, { at: [-0.06, 0, 0.062], turn: [HALF, 0, 0], grain: 0 });
    block(g, accent, [0.036, 0.13, 0.02], [-0.06, -0.035, 0.078], 0.007);
  });

  // A ladder up to the rack on the other side.
  const [near, far] = [0.76, 0.99];
  for (const z of [near, far])
    hose(
      f,
      steel,
      [
        [REAR, 1.62, z],
        [REAR - 0.07, 1.64, z],
        [REAR - 0.085, 1.74, z],
        [REAR - 0.07, 2.42, z],
        [REAR + 0.02, 2.7, z],
        [REAR + 0.17, 2.86, z],
        [REAR + 0.34, 2.875, z],
        [REAR + 0.42, 2.8, z],
      ],
      0.013,
      18,
      6,
    );
  for (const [x, y] of [
    [-0.084, 1.78],
    [-0.081, 2.04],
    [-0.076, 2.3],
    [-0.025, 2.56],
  ] as const)
    f.tube(steel, 0.011, 0.011, far - near, 8, {
      at: [REAR + x, y, (near + far) / 2],
      turn: [HALF, 0, 0],
      grain: 0,
    });
}

// ---------------------------------------------------------------------------------- Chassis

/** Top of the frame under the cabin. */
const UNDER = 0.385;
const oblong = (x: number, half: number, low: number, high: number, square = 6): Station => ({
  ...{ x, half, low, high, square },
});
const all = Array.from({ length: 33 }, (_, i) => -HALF + (i / 32) * Math.PI * 2);

function chassis(f: Forge): void {
  // A flat tub hangs between the wheels, turned up at both ends.
  const tub = [
    oblong(2.5, 0.62, 0.38, 0.7, 5),
    oblong(2.36, 0.74, 0.14, 0.74, 5),
    oblong(1.84, 0.8, -0.09, 0.74),
    // Under the cabin it stays below the floor.
    oblong(1.79, 0.8, -0.1, UNDER),
    oblong(1.5, 0.8, -0.14, UNDER),
    oblong(-1.7, 0.8, -0.14, UNDER),
    oblong(-2.18, 0.8, -0.02, UNDER),
    oblong(-2.36, 0.76, 0.16, UNDER, 5),
  ];
  const smooth: Station[] = [];
  for (const [i, a] of tub.entries()) {
    smooth.push(a);
    const b = tub[i + 1];
    if (b && Math.abs(a.x - b.x) < 0.6)
      smooth.push(
        oblong(
          (a.x + b.x) / 2,
          (a.half + b.half) / 2 + 0.01,
          (a.low + b.low) / 2 - 0.015,
          (a.high + b.high) / 2,
        ),
      );
  }
  f.loft(
    [...smooth].reverse().map((station) => station),
    all,
    (_x, y) => (y < 0.0 ? 0x36434b : deep),
    true,
  );
  for (const [station, facing] of [
    [tub[0], -1],
    [tub.at(-1), 1],
  ] as const)
    if (station)
      f.collar(station, { ...station, half: 0.01, low: 0.33, high: 0.34 }, all, () => deep, facing);
  // Bolts along the plate under it, where it is seen when it stands on a rise.
  for (const side of sides)
    for (const x of between(-1.6, 1.6, 9))
      f.tube(steel, 0.013, 0.016, 0.01, 6, { at: [x, -0.143, side * 0.6], grain: 0 });

  // The springs stand under brackets on it.
  for (const [x, , z] of springs)
    for (const side of sides) block(f, slate, [0.15, 0.1, 0.13], [-z, TOP + 0.03, side * x], 0.02);

  // Above the wheels the floor is wider. Its sides are ribbed.
  const [fore, aft] = [2.3, -2.46];
  for (const side of sides) {
    const z = side * 1.0;
    const wall = (tint: number, y0: number, y1: number, out: number, y2 = y1, out2 = out) => {
      const [a, b, c, d]: [Triple, Triple, Triple, Triple] = [
        [fore, y0, z + side * out],
        [aft, y0, z + side * out],
        [aft, y2, z + side * out2],
        [fore, y1, z + side * out2],
      ];
      if (side > 0) f.quad(a, d, c, b, [tint]);
      else f.quad(a, b, c, d, [tint]);
    };
    wall(slate, 0.4, 0.96, 0);
    // At the back the hull comes up from it, and that is closed too.
    const [from, to]: [Triple, Triple] = [
      [-2.0, 0.95, z],
      [aft, 0.95, z],
    ];
    const [up, end]: [Triple, Triple] = [
      [aft, 1.1, z],
      [-2.0, 0.97, z],
    ];
    if (side > 0) f.quad(from, end, up, to, [slate]);
    else f.quad(from, to, up, end, [slate]);
    const [low, wide]: [Triple, Triple] = [
      [fore, 0.38, side * 0.74],
      [fore, 0.4, z],
    ];
    const [low2, wide2]: [Triple, Triple] = [
      [aft, 0.38, side * 0.74],
      [aft, 0.4, z],
    ];
    if (side > 0) f.quad(low, wide, wide2, low2, [deep]);
    else f.quad(low, low2, wide2, wide, [deep]);
    for (const y of [0.62, 0.68, 0.74, 0.8])
      block(f, 0x46606d, [fore - aft - 0.1, 0.022, 0.02], [(fore + aft) / 2, y, z], 0.007);
  }
}

/** Height of the top of the mudguards along one side: an arch over each wheel, and a step between. */
const STEP = 0.455;
function arch(x: number): number {
  let y = STEP;
  for (const axle of AXLES) {
    const off = Math.abs(x + axle) / 0.83;
    if (off < 1) y = Math.max(y, 0.905 * (1 - off ** 2.7) ** (1 / 2.7));
  }
  return y;
}
function mudguard(f: Forge, side: -1 | 1): void {
  // Close together where it bends hard, as the arch comes down to the step.
  const near = [0, 0.16, 0.32, 0.45, 0.55, 0.63, 0.69, 0.735, 0.765, 0.79, 0.86, 0.925];
  const stops: number[] = [];
  for (const axle of AXLES)
    for (const off of [
      ...near
        .slice(1)
        .reverse()
        .map((v) => -v),
      ...near,
    ])
      stops.push(-axle + off);
  const ends = [2.655, -2.655] as const;
  const xs = [...new Set(stops.map((x) => +x.toFixed(4)))]
    .filter((x) => x < ends[0] && x > ends[1])
    .concat(ends)
    .sort((a, b) => b - a);
  const line = xs.map((x) => {
    // At either end it runs straight on down instead of levelling out.
    const over = Math.max(0, Math.abs(x) - 2.58);
    return [x, arch(x) - over * 2.6] as const;
  });
  /** Across it: in from the hull, out to a rolled lip and back underneath. */
  const across = [
    [0.995, 0],
    [1.4, 0.006],
    [1.5, -0.002],
    [1.548, -0.02],
    [1.566, -0.052],
    [1.558, -0.078],
    [1.54, -0.078],
    [1.53, -0.046],
    [1.49, -0.028],
    [0.995, -0.026],
  ] as const;
  const rows = line.map(([x, y], i) => {
    const [before, after] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const [dx, dy] = [
      (before?.[0] ?? x) - (after?.[0] ?? x),
      (before?.[1] ?? y) - (after?.[1] ?? y),
    ];
    const long = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [-dy / long, dx / long];
    return across.map(([z, n]): Triple => [x + nx * n, y + ny * n, side * z]);
  });
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k + 1 < across.length; k++) {
      const [a, b, c, d] = [rows[i]?.[k], rows[i]?.[k + 1], rows[i + 1]?.[k + 1], rows[i + 1]?.[k]];
      if (!a || !b || !c || !d) continue;
      const tint = k > 5 ? seal : k > 2 ? seal : guard;
      if (side > 0) f.quad(a, d, c, b, [tint]);
      else f.quad(a, b, c, d, [tint]);
    }
  for (const [row, forward] of [
    [rows[0], true],
    [rows.at(-1), false],
  ] as const) {
    if (!row) continue;
    for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [row[k], row[k + 1], row[8 - k], row[9 - k]];
      if (!a || !b || !c || !d) continue;
      if (forward === side > 0) f.quad(a, b, c, d, [seal]);
      else f.quad(d, c, b, a, [seal]);
    }
  }
  // Bolts along the lip, and a flap of rubber behind the last wheel.
  for (const axle of AXLES)
    for (const off of [-0.57, -0.2, 0.2, 0.57]) {
      const x = -axle + off;
      const slope = (arch(x + 0.01) - arch(x - 0.01)) / 0.02;
      fixed(f, mount([x, arch(x), side * 1.46], [-slope, 1, 0], [0, 0, 1]), (g) =>
        bolt(g, 0, 0, 0.007, 0.011, 0x55646c),
      );
    }
  block(f, rubber, [0.022, 0.34, 0.5], [-2.685, 0.2, side * 1.28], 0.008, [0, 0, 0.1]);
  block(f, steel, [0.03, 0.03, 0.46], [-2.672, 0.33, side * 1.28], 0.008, [0, 0, 0.1]);

  // Strips to step on between the arches, and what hangs below them.
  for (const x of [0.925, -0.925]) {
    for (const z of [1.12, 1.2, 1.28, 1.36, 1.44])
      block(f, 0x46555e, [0.24, 0.012, 0.026], [x, STEP + 0.004, side * z], 0.004);
    fixed(f, mount([x, 0.27, side * 1.2], [0, 0, side]), (g) => {
      // It ends at the side of the cabin.
      g.panel(slate, [0.5, 0.33, 0.2], { at: [0, 0, -0.08], grain: 0 }, 0.04);
      g.panel(ivory, [0.45, 0.28, 0.03], { at: [0, 0, 0.018], grain: 0 }, 0.02);
      block(g, seal, [0.16, 0.052, 0.012], [0, 0.056, 0.032], 0.005);
      block(g, x * side > 0 ? accent : steel, [0.13, 0.018, 0.018], [0, 0.064, 0.04], 0.006);
      for (const u of sides) for (const v of sides) bolt(g, u * 0.195, v * 0.112, 0.034, 0.008);
    });
  }
}

/** On the side of the hull: rails, a cap over the charging point, and marks for the water. */
function flank(f: Forge, side: -1 | 1): void {
  // A rail under the windows, to tie things to.
  const [fore, aft] = [1.24, -2.0];
  const at = (x: number, off: number) => onSkin([x, side * roundTo(1.29)], -off);
  hose(
    f,
    steel,
    [
      at(fore + 0.05, 0),
      at(fore, 0.035),
      at(fore - 0.2, 0.045),
      at(-0.5, 0.045),
      at(aft + 0.2, 0.045),
      at(aft, 0.035),
      at(aft - 0.05, 0),
    ],
    0.0105,
    26,
    7,
  );
  for (const x of [0.72, 0.06, -0.62, -1.3])
    fixed(f, upon([x, side * roundTo(1.29)]), (g) => {
      g.tube(seal, 0.017, 0.022, 0.05, 8, { at: [0, 0, 0.022], turn: [HALF, 0, 0], grain: 0 });
    });
  if (side > 0) {
    fixed(f, upon([-1.86, side * roundTo(1.62)]), (g) => {
      turned(
        g,
        [
          [0.115, 0, seal],
          [0.115, 0.012, steel],
          [0.1, 0.018, steel],
          [0.094, 0.01, seal],
          [0.088, 0.01, seal],
          [0.084, 0.02, accent],
          [0, 0.026, accent],
        ],
        28,
      );
      block(g, seal, [0.1, 0.022, 0.018], [0, 0, 0.032], 0.006);
    });
  }
  // Slots that let the heat of the cells out.
  fixed(f, upon([-1.86, side * roundTo(side > 0 ? 2.02 : 1.9)]), (g) => {
    g.panel(seal, [0.42, 0.2, 0.016], { grain: 0 }, 0.007);
    for (const y of between(-0.066, 0.066, 5))
      block(g, slate, [0.36, 0.024, 0.016], [0, y, 0.012], 0.005, [0.5, 0, 0]);
  });
}

function roof(f: Forge): void {
  const top = (x: number, z: number, off = 0) =>
    onSkin([x, Math.sign(z) * acrossTo(Math.abs(z))], -off);
  // Pressed ribs run along it, and the first layer of solar film lies between them.
  for (const z of [-0.88, -0.1, 0.1, 0.88])
    hose(
      f,
      pale,
      [1.12, 1.06, 0.8, 0.2, -0.6, -1.4, -2.0, -2.08].map((x, i, { length }) =>
        top(x, z, i % (length - 1) ? 0.002 : -0.014),
      ),
      0.02,
      9,
      6,
    );
  for (const side of sides)
    for (let i = 0; i < 9; i++) {
      const [from, to] = [0.92 - i * 0.31, 0.92 - i * 0.31 - 0.295];
      const [near, far] = [side * 0.19, side * 0.79];
      const patch = (x0: number, x1: number, z0: number, z1: number, off: number, tint: number) => {
        const [a, b, c, d] = [
          top(x0, z0, off),
          top(x1, z0, off),
          top(x1, z1, off),
          top(x0, z1, off),
        ];
        if (side > 0) f.quad(a, b, c, d, [tint]);
        else f.quad(d, c, b, a, [tint]);
      };
      patch(from, to, near, far, 0.004, 0x8fa0a8);
      for (const [z0, z1] of [
        [0.2, 0.392],
        [0.397, 0.585],
        [0.59, 0.78],
      ] as const)
        patch(from - 0.006, to + 0.006, side * z0, side * z1, 0.008, i % 2 ? 0x2b4a63 : 0x31526b);
    }
  // Rails for the rack, on feet with a bolt in each.
  for (const side of sides) {
    const z = side * 0.99;
    hose(
      f,
      steel,
      [
        [1.0, 2.74, z],
        [0.95, 2.83, z],
        [0.84, 2.862, z],
        [0.4, 2.866, z],
        [-1.4, 2.866, z],
        [-1.94, 2.862, z],
        [-2.05, 2.83, z],
        [-2.1, 2.72, z],
      ],
      0.02,
      20,
      7,
    );
    for (const x of [0.4, -0.32, -1.04, -1.6]) {
      f.tube(seal, 0.02, 0.038, 0.13, 10, { at: [x, 2.8, z], grain: 0 });
      f.tube(seal, 0.05, 0.056, 0.014, 14, { at: [x, 2.742, z], grain: 0 });
    }
  }
  // A vent with a lid, and the brow over the windscreen.
  const [vx, vy] = [-2.13, top(-2.13, 0.0)[1]];
  f.tube(seal, 0.12, 0.13, 0.05, 20, { at: [vx, vy + 0.015, 0], grain: 0 });
  f.tube(ivory, 0.09, 0.155, 0.04, 20, { at: [vx, vy + 0.07, 0], grain: 0 });
  // Radio mast, with a small pennant so that it can be found again over a rise.
  f.tube(seal, 0.034, 0.062, 0.12, 14, { at: [-2.05, 2.79, 0.8], grain: 0 });
  f.tube(steel, 0.02, 0.024, 0.05, 10, { at: [-2.05, 2.87, 0.8], grain: 0 });
  for (let i = 0; i < 5; i++) {
    const [low, high] = [2.88 + i * 0.284, 2.88 + (i + 1) * 0.284];
    const wide = (y: number) => 0.0125 - (0.0075 * (y - 2.88)) / 1.42;
    f.tube(steel, wide(high), wide(low), high - low, 7, {
      at: [-2.05, (low + high) / 2, 0.8],
      grain: 0,
    });
  }
  const flag = between(0, 1, 5).map((t): readonly [Triple, Triple] => [
    [-2.05 - 0.37 * t, 4.27 - 0.1 * t, 0.8 + 0.03 * t],
    [-2.05 - 0.37 * t, 4.03 + 0.1 * t, 0.8 + 0.03 * t],
  ]);
  for (let i = 0; i + 1 < flag.length; i++) {
    const [[a, b], [d, c]] = [flag[i] ?? [], flag[i + 1] ?? []] as [Triple[], Triple[]];
    if (!a || !b || !c || !d) continue;
    f.quad(a, b, c, d, [accent]).quad(d, c, b, a, [accent]);
  }
}

export function glass(): BufferGeometry {
  const { at, out } = glazing(WALL * 0.35);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(out, 3));
  return geometry;
}

// ------------------------------------------------------------------------------------ Lamps

export function lamps(): Forge {
  const f = new Forge(0);
  for (const side of sides) {
    fixed(f, lampAt(side), (g) => {
      turned(
        g,
        [
          [0.14, 0.046, 0xffe9c2],
          [0.1, 0.054, 0xfff4dc],
          [0, 0.058, 0xffffff],
        ],
        24,
      );
    });
    fixed(f, upon([2.24, side * roundTo(1.31)]), (g) => {
      block(g, amber, [0.13, 0.042, 0.02], [0, 0, 0.018], 0.007);
    });
    fixed(f, mount([REAR, 1.32, side * 1.04], [-1, 0, 0]), (g) => {
      for (const [y, tint] of [
        [0.11, 0xff5a3c],
        [-0.02, 0xffb060],
        [-0.12, 0xe9e4d4],
      ] as const)
        turned(
          g,
          [
            [0.046, 0.054, tint],
            [0.03, 0.066, tint],
            [0, 0.07, tint],
          ],
          14,
          [0, y, 0],
        );
    });
  }
  return f;
}
export function brakes(): Forge {
  const f = new Forge(0);
  for (const side of sides)
    fixed(f, mount([REAR, 1.43, side * 1.04], [-1, 0, 0]), (g) => {
      turned(
        g,
        [
          [0.047, 0.056, 0xffffff],
          [0.03, 0.069, 0xffffff],
          [0, 0.073, 0xffffff],
        ],
        14,
      );
    });
  f.panel(0xffffff, [0.02, 0.03, 0.62], { at: [REAR - 0.012, 2.44, 0], grain: 0 }, 0.008);
  return f;
}

// ------------------------------------------------------------------------------------- Door

/** The leaf of the door, `z` across it from its hinge. Outside -X, inside +X. */
export function leaf(f: Forge, inside: boolean, tint: number, thick = 0.034): void {
  const across = 0.46;
  const place = (x: number, [z, y]: Spot): Triple => [x, y, z + across];
  const edge = plaque(WAY.at, [WAY.half[0] - 0.005, WAY.half[1] - 0.005], 0.145, 6);
  const face = plaque(WAY.at, [WAY.half[0] - 0.024, WAY.half[1] - 0.024], 0.13, 6);
  const ring = circle(LIGHT, LIGHT_WIDE, 32);
  const out = inside ? 1 : -1;
  zipper(face, ring, (a, b, c) => {
    const [i, j, k] = [a, b, c].map((spot) => place(out * thick, spot)) as [Triple, Triple, Triple];
    if (inside) f.face(i, k, j, tint);
    else f.face(i, j, k, tint);
  });
  const band = (a: readonly Spot[], x: number, b: readonly Spot[], w: number, paint_: number) => {
    for (const [i, p] of a.entries()) {
      const k = (i + 1) % a.length;
      const [q, r, s] = [a[k], b[k], b[i]];
      if (!q || !r || !s) continue;
      const corners = [place(x, p), place(x, q), place(w, r), place(w, s)] as const;
      if (inside) f.quad(corners[3], corners[2], corners[1], corners[0], [paint_]);
      else f.quad(corners[0], corners[1], corners[2], corners[3], [paint_]);
    }
  };
  band(edge, out * (thick - 0.016), face, out * thick, tint);
  band(edge, 0, edge, out * (thick - 0.016), tint);
  // Through it, to where the other half of the leaf begins.
  for (const [i, p] of ring.entries()) {
    const q = ring[(i + 1) % ring.length] ?? p;
    const corners = [
      place(out * thick, p),
      place(out * thick, q),
      place(0, q),
      place(0, p),
    ] as const;
    if (inside) f.quad(corners[0], corners[1], corners[2], corners[3], [seal]);
    else f.quad(corners[3], corners[2], corners[1], corners[0], [seal]);
  }
}
export function door(): Forge {
  const f = new Forge(0);
  leaf(f, false, ivory);
  const [z, y] = [0.46 + LIGHT[0], LIGHT[1]];
  const on = (at: Triple) => mount(at, [-1, 0, 0]);
  fixed(f, on([-0.034, y, z]), (g) => {
    turned(
      g,
      [
        [LIGHT_WIDE + 0.042, 0, seal],
        [LIGHT_WIDE + 0.036, 0.018, seal],
        [LIGHT_WIDE + 0.012, 0.024, seal],
        [LIGHT_WIDE - 0.004, 0.012, seal],
        [LIGHT_WIDE - 0.004, -0.02, seal],
      ],
      32,
    );
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      bolt(g, (LIGHT_WIDE + 0.026) * Math.cos(a), (LIGHT_WIDE + 0.026) * Math.sin(a), 0.022, 0.008);
    }
  });
  fixed(f, on([-0.034, 0, 0.46]), (g) => {
    // The stripe goes on across it, over a panel pressed into its lower half.
    g.panel(accent, [0.85, 0.15, 0.008], { at: [0, 1.14, 0.002], grain: 0 }, 0.003);
    for (const [low, high] of [[0.6, 1.0]] as const) {
      const [tall, mid] = [high - low, (high + low) / 2];
      g.panel(0xd9d0b6, [0.62, tall, 0.012], { at: [0, mid, 0.002], grain: 0 }, 0.005);
      for (const v of between(-0.13, 0.13, 4))
        block(g, ivory, [0.52, 0.03, 0.016], [0, mid + v, 0.008], 0.006);
    }
    // Its handle turns in a dish.
    g.tube(seal, 0.075, 0.082, 0.014, 22, { at: [0.29, 1.4, 0.006], turn: [HALF, 0, 0], grain: 0 });
    g.tube(steel, 0.022, 0.026, 0.04, 14, { at: [0.29, 1.4, 0.026], turn: [HALF, 0, 0], grain: 0 });
    block(g, accent, [0.2, 0.034, 0.024], [0.225, 1.4, 0.05], 0.009);
  });
  // Three hinges as long as a hand.
  for (const h of [0.72, 1.38, 2.08]) {
    f.tube(steel, 0.018, 0.018, 0.16, 10, { at: [-0.038, h, -0.012], grain: 0 });
    block(f, steel, [0.012, 0.12, 0.11], [-0.038, h, 0.055], 0.004);
  }
  return f;
}

// ----------------------------------------------------------------------------------- Wheels

/** One wheel, turning about its own Z axis on the plan. `tall` is how far its lugs stand out. */
export function wheel(tall: number, tough = false): Forge {
  const f = new Forge(0);
  const crown = RADIUS - tall;
  const [tread, side_] = [rubber, 0x252e33];
  // Tyre: a flat tread, round shoulders, and walls that bulge a little over the rim.
  const half: readonly (readonly [number, number, number])[] = [
    [0.345, 0.15, side_],
    [0.355, 0.185, side_],
    [0.4, 0.208, side_],
    [0.45, 0.208, side_],
    [crown - 0.034, 0.192, side_],
    [crown - 0.01, 0.166, tread],
    [crown, 0.12, tread],
  ];
  turned(f, [...half.map(([r, z, t]) => [r, -z, t] as const), ...[...half].reverse()], 36);
  // Lugs reach from the middle over the shoulder, those of one side between those of the other.
  const many = tough ? 14 : 17;
  for (let i = 0; i < many; i++)
    for (const side of sides) {
      const a = ((i + (side > 0 ? 0.5 : 0)) / many) * Math.PI * 2;
      lug(f, a, side, crown, tall, tough);
    }

  for (const side of sides) {
    const out = side > 0 ? 1 : 0.8;
    const line = (points: readonly (readonly [number, number, number])[]) => {
      // Turned over for the side that looks at the frame.
      const rows = points.map(([r, z, t]) => [r, z * side * out, t] as const);
      turned(f, side > 0 ? rows : [...rows].reverse(), 30);
    };
    line([
      [0.352, 0.14, steel],
      [0.352, 0.19, steel],
      [0.338, 0.198, steel],
      [0.315, 0.194, steel],
      [0.308, 0.17, 0x5a676e],
      [0.29, 0.14, 0x5a676e],
      [0.262, 0.132, ivory],
      [0.2, 0.15, ivory],
      [0.13, 0.176, ivory],
      [0.105, 0.182, steel],
      [0.1, 0.182, steel],
      [0.098, 0.2, accent],
      [0.078, 0.216, accent],
      [0, 0.22, accent],
    ]);
    const steps = side > 0 ? 8 : 0;
    for (let i = 0; i < steps; i++) {
      // Holes in the dish let the brakes breathe, and a bolt stands between each two.
      const a = (i / steps) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const on = mount([0.212 * cos, 0.212 * sin, 0.147], [cos * 0.3, sin * 0.3, 1], [cos, sin, 0]);
      fixed(f, on, (g) => {
        const hole = plaque([0, 0], [0.036, 0.046], 0.034, 3);
        zipper(hole, [[0, 0]], (p, q, r) => {
          if (p !== q)
            g.face([p[0], p[1], 0.006], [q[0], q[1], 0.006], [r[0], r[1], 0.006], 0x0e1418);
        });
      });
    }
    if (side > 0)
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * Math.PI * 2;
        bolt(f, 0.327 * Math.cos(a), 0.327 * Math.sin(a), 0.2, 0.011, 0xb4c0c5);
      }
  }
  return f;
}

/** One lug: a bar on the tread that bends down over the shoulder, narrower at its top. */
function lug(f: Forge, a: number, side: number, crown: number, tall: number, tough: boolean): void {
  const tint = tough ? 0x747b85 : 0x2c373d;
  const lean = 0.17;
  // Along it: how far from the middle of the tread, how far out, and how far round it has come.
  const path = [
    [0.012, crown - 0.012, tall + 0.012, 0],
    [0.128, crown - 0.012, tall + 0.012, 0.8],
    [0.186, crown - 0.034, tall + 0.01, 1.05],
    [0.215, crown - 0.075, Math.min(0.02, tall * 0.5), 1.12],
  ] as const;
  const wide = tough ? 0.054 : 0.05;
  const rings = path.map(([z, foot, high, along]) => {
    const turn = a + lean * along * 0.55;
    const corner = (w: number, r: number): Triple => {
      const at = turn + w / crown;
      return [r * Math.cos(at), r * Math.sin(at), side * z];
    };
    const top = foot + high;
    return [
      corner(-wide, foot),
      corner(-wide * 0.74, top),
      corner(wide * 0.74, top),
      corner(wide, foot),
    ];
  });
  const put = (p?: Triple, q?: Triple, r?: Triple, s?: Triple) => {
    if (!p || !q || !r || !s) return;
    if (side > 0) f.quad(p, q, r, s, [tint]);
    else f.quad(s, r, q, p, [tint]);
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < 3; k++)
      put(rings[i]?.[k], rings[i]?.[k + 1], rings[i + 1]?.[k + 1], rings[i + 1]?.[k]);
  const [first] = rings;
  if (first) put(first[3], first[2], first[1], first[0]);
}

/** Seen from the side: a forged arm from its pivot on the frame, at the origin, back to the hub. */
export function arm(): Forge {
  const f = new Forge(0);
  const across = { turn: [HALF, 0, 0] as const, grain: 0 };
  f.tube(slate, 0.092, 0.092, 0.15, 20, across);
  for (const side of sides) {
    f.tube(steel, 0.062, 0.07, 0.03, 16, { ...across, at: [0, 0, side * 0.085] });
    f.tube(seal, 0.028, 0.028, 0.02, 6, { ...across, at: [0, 0, side * 0.105] });
  }
  // It is thickest by the pivot and has a web let into both of its sides.
  const at = (x: number) => ({ y: 0.072 - 0.022 * (x / ARM), z: 0.05 - 0.008 * (x / ARM) });
  const [from, to] = [at(0.05), at(ARM)];
  const beam = (
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    tint: number,
    x0: number,
    x1: number,
  ) => {
    const p = (x: number, y: number, z: number): Triple => [-x, y, z];
    f.quad(p(x0, y0, -z0), p(x0, y0, z0), p(x1, y1, z1), p(x1, y1, -z1), [tint]);
    f.quad(p(x0, -y0, z0), p(x0, -y0, -z0), p(x1, -y1, -z1), p(x1, -y1, z1), [tint]);
    f.quad(p(x0, y0, z0), p(x0, -y0, z0), p(x1, -y1, z1), p(x1, y1, z1), [tint]);
    f.quad(p(x0, -y0, -z0), p(x0, y0, -z0), p(x1, y1, -z1), p(x1, -y1, -z1), [tint]);
  };
  beam(from.y, to.y, from.z * 0.6, to.z * 0.6, deep, 0.05, ARM);
  for (const y of sides) {
    const g = new Forge(0);
    g.panel(slate, [ARM - 0.05, 0.03, 0.105], { at: [-(ARM + 0.05) / 2, 0, 0], grain: 0 }, 0.012);
    f.graft(g, ([x, h, z]) => [x, h + y * at(-x).y, z]);
  }
  // The motor in the hub, with its cable along the arm.
  f.tube(slate, 0.105, 0.105, 0.14, 20, { ...across, at: [-ARM, 0, 0] });
  f.tube(steel, 0.075, 0.075, 0.5, 16, { ...across, at: [-ARM, 0, 0] });
  hose(
    f,
    accent,
    [
      [0.02, 0.09, 0.03],
      [-0.12, 0.105, 0.03],
      [-0.4, 0.095, 0.03],
      [-0.54, 0.11, 0.02],
    ],
    0.011,
    12,
    6,
  );
  // The eye that the spring stands on.
  block(f, slate, [0.1, 0.08, 0.08], [-ARM * 0.6, 0.075, 0], 0.014);
  return f;
}

/** A spring on its damper, 1 metre long from the arm at the origin up, to be drawn shorter. */
export function strut(tough = false): Forge {
  const f = new Forge(0);
  const [turns, wide, wire] = tough ? [7, 0.06, 0.0145] : [6, 0.056, 0.0125];
  const coil = Array.from({ length: turns * 9 + 1 }, (_, i): Vec3 => {
    const t = i / (turns * 9);
    const a = t * turns * Math.PI * 2;
    return [wide * Math.cos(a), 0.2 + 0.68 * t, wide * Math.sin(a)];
  });
  hose(f, tough ? 0xe8a13c : accent, coil, wire, turns * 9, 5);
  if (tough) {
    const inner = coil.map(([x, y, z]): Vec3 => [-x * 0.62, y, z * 0.62]);
    hose(f, steel, inner, 0.009, turns * 9, 4);
  }
  f.tube(steel, 0.02, 0.02, 1, 10, { at: [0, 0.5, 0], grain: 0 });
  f.tube(seal, 0.036, 0.036, 0.42, 12, { at: [0, 0.24, 0], grain: 0 });
  f.tube(slate, 0.073, 0.073, 0.03, 18, { at: [0, 0.19, 0], grain: 0 });
  f.tube(slate, 0.073, 0.073, 0.03, 18, { at: [0, 0.89, 0], grain: 0 });
  return f;
}

// ---------------------------------------------------------------------------------- Modules

/** Load on the roof, tied down on cross bars. */
export function rack(): Forge {
  const f = new Forge(0);
  const brass = 0xb28e52;
  for (const x of [-1.85, -1.3, -0.75, -0.2, 0.35])
    f.tube(brass, 0.017, 0.017, 1.98, 8, { at: [x, 2.888, 0], turn: [HALF, 0, 0], grain: 0 });
  for (const side of sides)
    hose(
      f,
      brass,
      [
        [0.62, 2.87, side * 0.97],
        [0.6, 3.02, side * 0.97],
        [0.45, 3.05, side * 0.97],
        [-1.85, 3.05, side * 0.97],
        [-2.0, 3.02, side * 0.97],
        [-2.02, 2.87, side * 0.97],
      ],
      0.016,
      20,
      7,
    );
  // A hard case with ribs and catches, a crate, two cans and a rolled tent.
  const base = 2.905;
  const case_ = (tint: number, [x, z]: Spot, [long, tall, wide]: Triple, turn: number) => {
    const g = new Forge(0);
    g.panel(tint, [long, tall, wide], { at: [0, tall / 2, 0], grain: 0 }, 0.045);
    g.box(seal, [long + 0.012, 0.014, wide + 0.012], { at: [0, tall * 0.66, 0], grain: 0 });
    for (const u of [-0.3, 0.3]) {
      for (const v of sides) {
        block(
          g,
          steel,
          [0.05, 0.075, 0.016],
          [u * long, tall * 0.64, (v * wide) / 2 + v * 0.008],
          0.005,
        );
        block(
          g,
          tint,
          [0.05, tall * 0.5, 0.02],
          [u * long * 1.35, tall * 0.3, (v * wide) / 2],
          0.006,
        );
      }
    }
    f.graft(g, ([a, b, c]) => [
      x + a * Math.cos(turn) + c * Math.sin(turn),
      base + b,
      z - a * Math.sin(turn) + c * Math.cos(turn),
    ]);
  };
  case_(0x3f6076, [-1.48, -0.4], [0.72, 0.3, 0.74], 0.04);
  case_(0xc9bf9f, [-1.5, 0.46], [0.56, 0.24, 0.6], -0.06);
  case_(0x5b6b4a, [-0.62, -0.42], [0.66, 0.2, 0.66], -0.03);
  for (const [i, z] of [0.32, 0.6].entries()) {
    f.panel(
      accent,
      [0.4, 0.3, 0.17],
      { at: [-0.72, base + 0.15, z], turn: [0, 0.03 * i, 0], grain: 0 },
      0.035,
    );
    f.tube(seal, 0.032, 0.036, 0.05, 12, { at: [-0.58, base + 0.32, z], grain: 0 });
    block(f, accent, [0.16, 0.03, 0.03], [-0.76, base + 0.325, z], 0.01);
  }
  f.tube(0x8a7450, 0.105, 0.105, 1.5, 18, {
    at: [0.05, base + 0.1, 0],
    turn: [HALF, 0, 0],
    grain: 0,
  });
  for (const z of [-0.5, 0.5])
    f.tube(seal, 0.109, 0.109, 0.04, 18, {
      at: [0.05, base + 0.1, z],
      turn: [HALF, 0, 0],
      grain: 0,
    });
  // Webbing over all of it, down to the rails on both sides.
  const over = (x: number, heights: readonly Spot[]) => {
    strap(
      f,
      0xc9853a,
      [[-0.97, 3.05] as Spot, ...heights, [0.97, 3.05] as Spot].map(([z, y]): Triple => [x, y, z]),
      0.045,
      [0, 1, 0.001],
      0.006,
    );
  };
  over(-1.62, [
    [-0.79, 3.2],
    [-0.4, 3.215],
    [-0.02, 3.2],
    [0.16, 3.15],
    [0.46, 3.155],
    [0.77, 3.15],
  ]);
  over(-1.3, [
    [-0.79, 3.2],
    [-0.4, 3.215],
    [-0.02, 3.2],
    [0.16, 3.15],
    [0.46, 3.155],
    [0.77, 3.15],
  ]);
  over(-0.56, [
    [-0.76, 3.1],
    [-0.42, 3.115],
    [-0.08, 3.11],
    [0.24, 3.2],
    [0.46, 3.215],
    [0.7, 3.2],
  ]);
  return f;
}

/** The pipe that its motors breathe through when they are under water. */
export function snorkel(): Forge {
  const f = new Forge(0);
  const z = 1.475;
  hose(
    f,
    seal,
    [
      [1.36, 1.1, 1.3],
      [1.36, 1.16, 1.42],
      [1.35, 1.3, z],
      [1.34, 1.7, z],
      [1.34, 2.5, z],
      [1.34, 3.02, z],
    ],
    0.062,
    26,
    14,
  );
  block(f, seal, [0.22, 0.2, 0.1], [1.36, 1.14, 1.34], 0.03);
  for (const y of [1.55, 2.35]) {
    f.hoop(steel, 0.066, 0.01, 18, { at: [1.34, y, z], turn: [HALF, 0, 0], grain: 0 });
    block(f, steel, [0.06, 0.04, 0.1], [1.34, y, z - 0.07], 0.008);
  }
  f.tube(accent, 0.07, 0.07, 0.05, 18, { at: [1.34, 2.94, z], grain: 0 });
  // Its head looks ahead, behind a grille.
  f.panel(seal, [0.25, 0.19, 0.17], { at: [1.38, 3.13, z], grain: 0 }, 0.055);
  for (const y of between(-0.055, 0.055, 4))
    block(f, steel, [0.016, 0.014, 0.12], [1.508, 3.13 + y, z], 0.004);
  return f;
}

/** Four lamps on the edge of the roof. */
const bulbs = [-0.66, -0.22, 0.22, 0.66] as const;
const bulb = (z: number) => mount([1.27, 2.83, z], [1, -0.06, z * 0.12]);
export function lightBar(): Forge {
  const f = new Forge(0);
  hose(
    f,
    seal,
    [
      [1.0, 2.71, -0.98],
      [1.1, 2.79, -0.96],
      [1.17, 2.8, -0.86],
      [1.17, 2.8, 0],
      [1.17, 2.8, 0.86],
      [1.1, 2.79, 0.96],
      [1.0, 2.71, 0.98],
    ],
    0.028,
    26,
    8,
  );
  for (const [i, z] of bulbs.entries())
    fixed(f, bulb(z), (g) => {
      turned(
        g,
        [
          [0, -0.09, seal],
          [0.06, -0.085, seal],
          [0.108, -0.01, seal],
          [0.122, 0.04, i % 3 ? accent : ivory],
          [0.122, 0.062, i % 3 ? accent : ivory],
          [0.108, 0.064, seal],
          [0.1, 0.03, seal],
        ],
        24,
      );
      block(g, steel, [0.03, 0.07, 0.03], [0, -0.13, -0.05], 0.007);
    });
  return f;
}
export function barGlow(): Forge {
  const f = new Forge(0);
  for (const z of bulbs)
    fixed(f, bulb(z), (g) => {
      turned(
        g,
        [
          [0.102, 0.04, 0xffe9c2],
          [0.07, 0.05, 0xfff4dc],
          [0, 0.053, 0xffffff],
        ],
        20,
      );
    });
  return f;
}

/** A second layer of film that stands clear of the roof on thin frames. */
export function film(): Forge {
  const f = new Forge(0);
  for (const x of [-1.62, -0.72, 0.18])
    for (const side of sides)
      fixed(f, mount([x, 2.83, side * 0.46], [0, 1, side * 0.06], [side, 0, 0]), (g) => {
        g.panel(steel, [0.86, 0.86, 0.022], { grain: 0 }, 0.01);
        for (const [i, u] of between(-0.306, 0.306, 4).entries())
          for (const [j, v] of between(-0.306, 0.306, 4).entries())
            g.box((i + j) % 2 ? 0x1d3a66 : 0x244a7c, [0.194, 0.194, 0.01], {
              at: [u, v, 0.012],
              grain: 0,
            });
        for (const u of sides)
          for (const v of sides)
            g.tube(seal, 0.014, 0.02, 0.05, 8, {
              at: [u * 0.38, v * 0.38, -0.03],
              turn: [HALF, 0, 0],
              grain: 0,
            });
      });
  // The small battery under it, and its lead.
  block(f, slate, [0.3, 0.07, 0.2], [0.82, 2.79, 0], 0.016);
  block(f, mint, [0.1, 0.012, 0.03], [0.82, 2.827, 0], 0.004);
  return f;
}

/** Three more cells, slung between the axles on either side. */
export function cells(): Forge {
  const f = new Forge(0);
  for (const side of sides) {
    const z = side * 0.86;
    for (const x of [0.925, -0.925]) {
      block(f, slate, [0.6, 0.05, 0.24], [x, -0.19, z], 0.012);
      for (const u of [-0.19, 0, 0.19]) {
        f.tube(0x7fe0d2, 0.078, 0.078, 0.2, 18, { at: [x + u, -0.06, z + side * 0.03], grain: 0 });
        f.tube(seal, 0.082, 0.082, 0.03, 18, { at: [x + u, -0.15, z + side * 0.03], grain: 0 });
        f.tube(steel, 0.05, 0.082, 0.03, 18, { at: [x + u, 0.05, z + side * 0.03], grain: 0 });
      }
      block(f, ivory, [0.6, 0.05, 0.02], [x, -0.07, z + side * 0.115], 0.006);
      for (const u of sides)
        block(f, slate, [0.03, 0.3, 0.05], [x + u * 0.29, -0.04, z + side * 0.09], 0.008);
    }
  }
  return f;
}
