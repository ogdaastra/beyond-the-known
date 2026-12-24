import type { BufferGeometry } from 'three';
import type { Vec3 } from '../../contracts';
import { Form, roll, type World } from './works-forms';

/**
 * One of the great ones, as it lies: jaws towards +Z, belly on the ground at 0, its left on +X.
 * From the tip of the jaws to the tail it is `LONG` metres.
 */
export const LONG = 36;
const { abs, cos, hypot, max, min, PI, sin } = Math;

/** Straight between the numbers that are known, and rounded where two of them meet. */
function curve(points: readonly (readonly [at: number, value: number])[]) {
  return (z: number) => {
    const i = max(
      1,
      points.findIndex(([at]) => at >= z),
    );
    const [[a, from], [b, to]] = [points[i - 1] ?? [0, 0], points[i] ?? points.at(-1) ?? [0, 0]];
    if (z >= b && i === points.length - 1) return to;
    const t = min(1, max(0, (z - a) / (b - a)));
    return from + (to - from) * t * t * (3 - 2 * t);
  };
}
/** How high its back is over the ground, and half of how wide it is, from the tail to the neck. */
const back = curve([
  [-18, 0.3],
  [-12, 0.75],
  [-6, 2.2],
  [0, 4.2],
  [5, 5.1],
  [9, 4.1],
  [12.6, 1.7],
]);
const side = curve([
  [-7, 0.9],
  [-3, 2.1],
  [3, 3.3],
  [7, 3.1],
  [10, 1.9],
]);
/** Where its ribs are. */
const RIBS = Array.from({ length: 14 }, (_, i) => 9.6 - i * 1.18);
const old = 0xcfc6ae;

function rib(z: number, which: number): Vec3[] {
  const [high, wide] = [back(z) - 0.2, side(z)];
  return Array.from({ length: 8 }, (_, i): Vec3 => {
    const turn = (i / 7) * 0.8 * PI;
    return [
      which * wide * sin(turn) ** 0.86,
      high * (0.5 + 0.5 * cos(turn)) - 0.28 * (i / 7),
      z - 1.9 * (i / 7) ** 1.4,
    ];
  });
}
/** The long bones of one fore fin: where each begins and where it ends. */
const fingers = (which: number): [Vec3, Vec3][] =>
  [0.98, 1.13, 1.27, 1.4, 1.54].map((turn, i) => {
    const long = [3.6, 4.6, 5, 4.4, 3.4][i] ?? 4;
    const from: Vec3 = [which * (3.55 - i * 0.24), 0.34, 5 - i * 0.18];
    return [from, [from[0] + which * long * cos(turn), 0.02, from[2] - long * sin(turn)]];
  });

/** How long each of the four pipes in its throat is: one, a half, a third and a quarter. */
export const PIPE = 2.7;
/** Where they lie, behind the jaws. */
export const THROAT = 10.1;

export function bones(): BufferGeometry {
  const form = new Form();
  // Darker near the ooze, where it has stained them.
  const stained = (low: number, high: number) => (t: number) => high + (low - high) * t;
  for (const z of RIBS)
    for (const which of [-1, 1]) {
      const thick = 0.27 * (0.5 + side(z) / 5);
      form.limb(rib(z, which), (t) => thick * (1.05 - 0.62 * t), old, {
        light: stained(0.55, 1),
      });
    }
  for (let z = 12.2; z > -17.6; z -= 1.02) {
    const [y, next] = [back(z), back(z - 0.8)];
    const size = 0.16 + 0.085 * min(4.4, y);
    form.limb(
      [
        [0, y, z],
        [0, next, z - 0.8],
      ],
      () => size,
      old,
      { sides: 6, light: () => 0.92 + 0.12 * roll(z) },
    );
    // A blade upwards from each, longest over the shoulders.
    const tall = 0.12 + 0.24 * min(4.4, y);
    form.limb(
      [
        [0, y + size * 0.6, z - 0.3],
        [0, y + size + tall, z - 0.85],
      ],
      (t) => size * (0.62 - 0.4 * t),
      old,
      { sides: 4, flat: 1.5 },
    );
  }
  for (const which of [-1, 1]) {
    form.limb(
      [
        [which * 2.6, 1.7, 7],
        [which * 3.1, 0.9, 5.9],
        [which * 3.45, 0.4, 5],
      ],
      (t) => 0.42 - 0.12 * sin(t * PI),
      old,
      { sides: 6 },
    );
    for (const [from, to] of fingers(which)) {
      const middle: Vec3 = [(from[0] + to[0]) / 2, 0.36, (from[2] + to[2]) / 2];
      form.limb([from, middle, to], (t) => 0.19 - 0.12 * t, old, { light: stained(0.7, 1) });
    }
    // The two halves of the tail.
    for (const [turn, long] of [
      [0.5, 2.4],
      [0.85, 2.9],
      [1.2, 2.3],
    ] as const)
      form.limb(
        [
          [which * 0.2, 0.3, -17.2],
          [which * long * sin(turn), 0.05, -17.2 - long * cos(turn) * 0.7],
        ],
        (t) => 0.17 - 0.11 * t,
        old,
      );
    // The lower jaw.
    form.limb(
      [
        [which * 1.42, 0.62, 12.4],
        [which * 1.5, 0.3, 14],
        [which * 0.95, 0.22, 16.4],
        [which * 0.12, 0.26, 18],
      ],
      (t) => 0.34 - 0.18 * t,
      old,
      { sides: 6, light: () => 0.86 },
    );
    // A ridge over each eye.
    form.limb(
      [
        [which * 1.2, 1.35, 12.9],
        [which * 1.12, 1.68, 13.9],
        [which * 0.62, 1.32, 15.4],
      ],
      (t) => 0.2 * (0.5 + sin(t * PI)),
      old,
    );
  }
  // The rest of the skull, low and drawn out.
  const cuts: readonly (readonly [z: number, wide: number, low: number, high: number])[] = [
    [12, 0.75, 0.9, 1.75],
    [12.8, 1.18, 0.66, 2],
    [14, 1.02, 0.6, 1.62],
    [15.6, 0.62, 0.52, 1.12],
    [17.1, 0.3, 0.44, 0.8],
    [18, 0.12, 0.4, 0.6],
  ];
  const rings = cuts.map(([z, wide, low, high]) =>
    Array.from({ length: 10 }, (_, k) => {
      const a = (k * 2 * PI) / 10;
      const [c, s] = [cos(a), sin(a)];
      // Dark where the eyes were.
      const eye = z > 13 && z < 15 && abs(c) > 0.55 && s > -0.1 && s < 0.8;
      return form.corner(
        [wide * c, (low + high) / 2 + ((high - low) / 2) * s, z],
        old,
        eye ? 0.12 : 0.88 + 0.14 * s,
      );
    }),
  );
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < 10; k++) {
      const [a = [], b = []] = [rings[i - 1], rings[i]];
      const n = (k + 1) % 10;
      form.quad(a[k] ?? 0, a[n] ?? 0, b[n] ?? 0, b[k] ?? 0);
    }
  // Four pipes side by side in the throat, open at the front.
  for (let i = 0; i < 4; i++) {
    const [x, long] = [(i - 1.5) * 0.52, PIPE / (i + 1)];
    const front = THROAT + PIPE / 2;
    form.limb(
      [
        [x, 0.42, front - long],
        [x, 0.42, front - 0.04],
        [x, 0.42, front],
      ],
      () => 0.2,
      0xeae2c8,
      { sides: 8 },
    );
    form.limb(
      [
        [x, 0.42, front - 0.02],
        [x, 0.42, front + 0.012],
      ],
      () => 0.135,
      0x1a1813,
      { sides: 8 },
    );
  }
  return form.geometry();
}

/** What of it somebody can swim into, with far fewer corners. Points and the thickness there. */
export function solidBones(): { readonly at: readonly Vec3[]; readonly r: number }[] {
  const spine = Array.from({ length: 11 }, (_, i): Vec3 => {
    const z = 12.4 - i * 2.9;
    return [0, back(z), z];
  });
  return [
    { at: spine, r: 0.45 },
    ...RIBS.flatMap((z) =>
      [-1, 1].map((which) => {
        const all = rib(z, which);
        return { at: [0, 2, 4, 7].flatMap((i) => [all[i] ?? [0, 0, 0]]) as Vec3[], r: 0.2 };
      }),
    ),
    {
      at: [
        [0, 0.9, 12],
        [0, 0.8, 14],
        [0, 0.5, 17.6],
      ],
      r: 0.85,
    },
  ];
}

/** Seen from above: half of its outline, from the tip of the jaws round to the tail. */
const HALF: readonly (readonly [x: number, z: number])[] = [
  [0.5, 17.9],
  [1.35, 16.4],
  [1.75, 13.4],
  [2.3, 11],
  [3.1, 8.2],
  [4.3, 6.4],
  [5.7, 3.4],
  [6.1, 0.2],
  [5, 1.2],
  [3.9, 2.9],
  [3.35, 3],
  [3.3, 0.4],
  [2.6, -4],
  [1.5, -10],
  [0.8, -15],
  [2.4, -18.2],
  [1.1, -18],
];
/** The same half, with a piece out of the back edge of the fin, a third of the way from its tip. */
const NOTCHED: typeof HALF = [
  ...HALF.slice(0, 8),
  [5.62, 0.66],
  [5.72, 1.75],
  [4.85, 1.5],
  ...HALF.slice(9),
];

/** The whole outline, anticlockwise from the jaws, and rounded. */
export function outline(notched: boolean): (readonly [x: number, z: number])[] {
  const left = notched ? NOTCHED : HALF;
  const rough = [...left, ...[...HALF].reverse().map(([x, z]) => [-x, z] as const)];
  const n = rough.length;
  const p = (i: number) => rough[(i + n) % n] ?? [0, 0];
  return rough.flatMap((_, i) => {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const part = (t: number, k: 0 | 1) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [0, 1 / 3, 2 / 3].map((t) => [part(t, 0), part(t, 1)] as const);
  });
}

/** What a body leaves in soft ground: a bank all the way round where it lay. */
export function print(
  form: Form,
  world: Pick<World, 'heightAt'>,
  {
    at,
    turn,
    size,
    notched = false,
    tall = 0.4,
    wide = 0.7,
    colour,
  }: {
    readonly at: Vec3;
    /** The way that it faced. */
    readonly turn: number;
    readonly size: number;
    readonly notched?: boolean;
    readonly tall?: number;
    readonly wide?: number;
    readonly colour: number;
  },
) {
  const [s, c] = [sin(turn), cos(turn)];
  const line = outline(notched);
  const put = ([x, z]: readonly [number, number]) =>
    [at[0] + size * (x * c + z * s), at[2] + size * (-x * s + z * c)] as const;
  const spots = line.map(put);
  const rows = spots.map(([x, z], i) => {
    const [px, pz] = spots[(i + spots.length - 1) % spots.length] ?? [x, z];
    const [nx, nz] = spots[(i + 1) % spots.length] ?? [x, z];
    const long = hypot(nx - px, nz - pz) || 1;
    // Outwards from the outline, which goes round anticlockwise.
    const [ox, oz] = [(pz - nz) / long, (nx - px) / long];
    const lift = tall * (0.72 + 0.5 * roll(i, size));
    const section: readonly (readonly [out: number, up: number, light: number])[] = [
      [wide * 1.25, -0.22, 0.8],
      [wide * 0.4, lift * 0.72, 0.98],
      [0, lift, 1.12],
      [-wide * 0.32, lift * 0.3, 0.72],
      [-wide * 0.62, -0.24, 0.6],
    ];
    return section.map(([out, up, light]) => {
      const [wx, wz] = [x + ox * out, z + oz * out];
      const ground = world.heightAt(wx, wz, at[1] + 3) ?? at[1];
      return form.corner([wx, ground + up, wz], colour, light);
    });
  });
  rows.forEach((row, i) => {
    const next = rows[(i + 1) % rows.length] ?? row;
    for (let k = 1; k < row.length; k++)
      form.quad(row[k - 1] ?? 0, row[k] ?? 0, next[k] ?? 0, next[k - 1] ?? 0);
  });
}

export interface Lain {
  readonly at: Vec3;
  readonly turn: number;
  readonly size: number;
}
/** Metres from the outline of something that lay so, below zero inside it. */
function away({ at, turn, size }: Lain, line: readonly (readonly [number, number])[]) {
  const [s, c] = [sin(turn), cos(turn)];
  return (px: number, pz: number) => {
    const [dx, dz] = [(px - at[0]) / size, (pz - at[2]) / size];
    const [x, z] = [dx * c - dz * s, dx * s + dz * c];
    // Nobody asks how far it is exactly from over there.
    if (hypot(x, z) > LONG / 2 + 4) return (hypot(x, z) - LONG / 2) * size;
    let [least, inside] = [Infinity, false];
    for (let i = 0, k = line.length - 1; i < line.length; k = i++) {
      const [ax, az] = line[k] ?? [0, 0];
      const [bx, bz] = line[i] ?? [0, 0];
      const [ex, ez] = [bx - ax, bz - az];
      const t = min(1, max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      least = min(least, hypot(x - ax - t * ex, z - az - t * ez));
      if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * ex) inside = !inside;
    }
    return (inside ? -least : least) * size;
  };
}

/** A skin of salt over the ground, that has set hard round whatever lay there. */
export function crust(
  form: Form,
  world: Pick<World, 'heightAt'>,
  {
    middle,
    half,
    step,
    bodies,
    colour,
    over,
  }: {
    readonly middle: Vec3;
    readonly half: readonly [x: number, z: number];
    readonly step: number;
    /** Those that did not keep still are given more than once. */
    readonly bodies: readonly { readonly notched: boolean; readonly lay: readonly Lain[] }[];
    readonly colour: number;
    /** There is none lower than this. */
    readonly over: number;
  },
) {
  const all = bodies.map(({ notched, lay }) => {
    const line = outline(notched).filter((_, i) => i % 3 !== 2);
    return lay.map((each) => away(each, line));
  });
  const [nx, nz] = [Math.ceil((2 * half[0]) / step), Math.ceil((2 * half[1]) / step)];
  const corners = Array.from({ length: nz + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => {
      const [x, z] = [middle[0] - half[0] + i * step, middle[2] - half[1] + j * step];
      const ground = world.heightAt(x, z, middle[1] + 4);
      if (ground === null) return null;
      let high = 0.07 + 0.05 * roll(i, j);
      let out = Infinity;
      for (const body of all) {
        const far = body.map((from) => from(x, z));
        const [near, deep] = [min(...far), max(...far)];
        out = min(out, near);
        // Hard ridges where it met the skin, a step where it was pushed aside, and bare inside.
        if (near > 0) high += 0.42 * Math.exp(-near / 0.5);
        else high = deep > 0 ? 0.1 + 0.16 * Math.exp(near / 0.14) : 0.49 + 2.2 * near;
      }
      // It thins out in patches away from them, and at the edges. Slowly, or its rim would be jagged.
      const edge = hypot((x - middle[0]) / half[0], (z - middle[2]) / half[1]);
      const worn =
        sin(x * 0.7 + 2 * sin(z * 0.31)) * sin(z * 0.83 + x * 0.21) + 0.3 * sin(x * 2.3 + z);
      if (out > 1) high = min(high, 0.5 * (1.7 - out * 0.22 - worn));
      high = min(high, 5 * (0.96 - edge), 1.5 * (ground - over), 1.5 * (middle[1] + 2.6 - ground));
      high = max(-0.6, high);
      const light = 0.74 + 0.2 * roll(i, j, 3) + 0.3 * min(1, max(0, high) / 0.45);
      return form.corner([x, ground + high, z], colour, light);
    }),
  );
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const [a, b] = [corners[j]?.[i] ?? null, corners[j]?.[i + 1] ?? null];
      const [c, d] = [corners[j + 1]?.[i + 1] ?? null, corners[j + 1]?.[i] ?? null];
      if (a !== null && b !== null && c !== null && d !== null) form.quad(a, d, c, b);
    }
}
