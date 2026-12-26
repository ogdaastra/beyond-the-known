import type { Vec2, Vec3 } from '../../contracts';
import { alcove } from '../city/courts';
import { carved, Mason, tone, type CityServices } from '../city/mason';
import { pierced, swept } from '../city/pierced';
import { relief } from '../city/relief';
import { put } from '../city/stands';
import { limb, turned } from '../city/turned';
import { glowing } from '../glow';
import {
  along,
  antechamber,
  beside,
  block,
  door,
  lip,
  niche,
  rings,
  staves,
  tablets,
} from './plan';

const { abs, cos, PI, sin } = Math;
/** The stone of this country, and metal that has stood in it. */
export const rust = { mass: 0x6b4540, dark: 0x432f37, face: 0x95594c, dust: 0xb98a6c } as const;

/** They came to rest at the level of the nearest water. */
export const motesAt: Vec3 = [-108.6, 6, 467.6];

/** A point on something bent round: the way round, metres out of the middle of it, and metres up. */
type Bent = (a: number, out: number, up: number) => Vec3;
/** Half of the section of a hoop, from the outside in: a broad back that runs out into a thin edge. */
const section: readonly Vec2[] = [
  [0.5, 0.3],
  [0.45, 0.44],
  [0.36, 0.5],
  [0.27, 0.46],
  [0.08, 0.27],
  [-0.14, 0.16],
  [-0.34, 0.11],
  [-0.46, 0.1],
  [-0.5, 0.05],
];
/**
 * Metal bent round from one angle to another, and closed at the ends. `size` is its width and height
 * at each place.
 */
function bent(
  m: Mason,
  at: Bent,
  [from, to]: Vec2,
  size: (a: number) => Vec2,
  colour: number,
  { step, loose = false, face = colour }: { step: number; loose?: boolean; face?: number },
) {
  const n = Math.max(1, Math.round((to - from) / step));
  const half = section.length;
  const ring = (a: number) => {
    const [wide, high] = size(a);
    const under = [...section].reverse().map(([u, v]) => [u, -v] as const);
    return [...section, ...under].map(([u, v]) => at(a, wide * u, high * v));
  };
  for (let i = 0; i < n; i++) {
    const [a, c] = [i, i + 1].map((k) => from + ((to - from) * k) / n);
    if (a === undefined || c === undefined) continue;
    const [near, far, middle] = [ring(a), ring(c), at((a + c) / 2, 0, 0)];
    m.within([middle[0], middle[2]], () => {
      near.forEach((p, k) => {
        const next = (k + 1) % near.length;
        const quad = [p, near[next], far[next], far[k]].filter((p) => p !== undefined);
        const light = k < half - 1 ? 1.08 : k > half && k < 2 * half - 1 ? 0.76 : 0.96;
        m.face(quad, colour, [light], loose);
      });
      // Its ends are closed in strips, from the upper side to the lower one.
      const close = (points: readonly Vec3[], back: boolean) => {
        for (let k = 1; k < half; k++) {
          const strip = [k - 1, k, 2 * half - 1 - k, 2 * half - k]
            .map((j) => points[j])
            .filter((p) => p !== undefined);
          m.face(back ? strip.reverse() : strip, face, [1.08], loose);
        }
      };
      if (i === 0) close(near, true);
      if (i === n - 1) close(far, false);
    });
  }
}

/** Great hoops of metal that used to be whole. One plane goes through all of them. */
function hoops(m: Mason, lights: Mason) {
  const [cx, cy, cz] = lip.at;
  const { cut, lean, gap, lift } = rings;
  const [ux, uz] = along;
  for (const [k, r] of rings.radii.entries()) {
    const thick = 1 - 0.14 * k;
    /** Each of them is heavier on one side, and never on the same one. */
    const heavy = (a: number) => thick * (1 + 0.24 * cos(a - cut - 0.9 - 2.2 * k));
    const size = (a: number): Vec2 => [1.75 * heavy(a), 1.35 * heavy(a)];
    for (const side of [1, -1]) {
      const slip = side > 0 ? gap * (1.1 + 0.35 * k) : 0;
      /** One half of the hoop is slid along the cut and up. */
      const at: Bent = (a, out, up) => {
        const [x, z] = [(r + out) * cos(a), (r + out) * sin(a)];
        return [
          cx + x + ux * slip - uz * side * gap * 0.55,
          cy + 1.5 + k * 1.15 + lean * x + (side > 0 ? lift * (1 + 0.45 * k) : 0) + up,
          cz + z + uz * slip + ux * side * gap * 0.55,
        ];
      };
      // Cut exactly along the plane, so that the faces of the two halves would still meet.
      const from = cut + (side > 0 ? 0 : PI);
      const step = 0.62 / r;
      bent(m, at, [from, from + PI], size, tone.alloy, { step, face: tone.bright });
      // Two thin straps where one length of it was joined to the next.
      const joints = Math.round(r * 0.4);
      const half = 0.3 / r;
      for (let i = 0; i < joints; i++) {
        const a = from + ((i + 0.5) * PI) / joints;
        const strap = (b: number): Vec2 => {
          const [wide, high] = size(b);
          return [wide + 0.12, high + 0.12];
        };
        for (const [on, wide] of [
          [-0.16, 0.07],
          [0.12, 0.11],
        ] as const)
          bent(m, at, [a + (on - wide) / r, a + (on + wide) / r], strap, 0xa57b57, { step });
        // Light runs along the thin side, from collar to collar.
        const inner: Bent = (b, out, up) => at(b, out - size(b)[0] / 2 - 0.01, up);
        const reach = PI / joints / 2 - 1.5 * half;
        bent(
          lights,
          inner,
          [a + PI / joints / 2 - reach, a + PI / joints / 2 + reach].map((b) =>
            Math.min(b, from + PI - 0.02),
          ) as [number, number],
          () => [0.06, 0.1],
          0xffc890,
          { step, loose: true },
        );
      }
      // What the lower half stands on. The other has nothing under it.
      if (side > 0) continue;
      for (let i = 0; i < 4; i++) {
        const a = from + 0.35 + i * 0.81;
        const [x, y, z] = at(a, 0.26 * size(a)[0], -0.42 * size(a)[1]);
        const tall = y - cy;
        if (tall < 0.4) continue;
        const wide = heavy(a);
        // A stone with a waist, that spreads again to take the hoop in a hollow.
        turned(
          m,
          (u, h, v) => put([x, cy, z], -a, u, h, v),
          [
            { wide: 1.05 * wide, deep: 1.15 * wide, up: -0.4 },
            { wide: 1.02 * wide, deep: 1.1 * wide, up: 0.1 },
            { wide: 0.62 * wide, deep: 0.62 * wide, up: 0.1 + 0.28 * tall },
            { wide: 0.5 * wide, deep: 0.5 * wide, up: 0.1 + 0.5 * tall },
            { wide: 0.6 * wide, deep: 0.72 * wide, up: 0.84 * tall },
            { wide: 0.8 * wide, deep: 0.9 * wide, up: tall + 0.03 },
          ],
          [rust.dark, rust.mass],
          { square: 3.4, sides: 20 },
        );
      }
    }
  }
  // A drum in the middle that went the same way. It is drawn in like a spool.
  const sides = 16;
  const line = [
    [2.12, 0],
    [2.1, 0.3],
    [1.7, 0.72],
    [1.42, 1.2],
    [1.36, 1.55],
    [1.5, 1.95],
    [1.86, 2.35],
    [2, 2.55],
    [1.98, 2.78],
    [1.86, 2.88],
  ] as const;
  for (const s of [-1, 1])
    m.loft(
      line.map(([r, h]) =>
        Array.from({ length: sides + 1 }, (_, i): Vec3 => {
          const a = cut + (s > 0 ? 0 : PI) + (i * PI) / sides;
          return [
            cx + r * cos(a) - uz * s * gap * 0.4 + (s > 0 ? ux * gap : 0),
            cy + 0.1 + h + (s > 0 ? lift * 1.3 : 0),
            cz + r * sin(a) + ux * s * gap * 0.4 + (s > 0 ? uz * gap : 0),
          ];
        }),
      ),
      [rust.dark, ...Array.from({ length: 6 }, () => rust.mass), tone.alloy],
    );
}

/** Three strips of metal that ran through the block in the cleft, and are cut with it. */
function strips(m: Mason) {
  const { s: middle, gap, cuts, slip, lift } = block;
  const [xm] = beside(middle, 0);
  slip.forEach((far, k) => {
    const level = ((cuts[k] ?? 0) + (cuts[k + 1] ?? 0)) / 2 - 0.3;
    const at = (s: number, west: boolean): Vec3 => {
      const [x, z] = beside(middle + s + (west ? far : 0), west ? gap : -gap);
      const [x0] = beside(middle + s, 0);
      return [x, level + rings.lean * (x0 - xm) + (west ? (lift[k] ?? 0) : 0), z];
    };
    for (const west of [true, false])
      m.beam(at(-9.5, west), at(10, west), 0.36, 0.3, k === 1 ? tone.bright : tone.alloy);
  });
}

function pictures(m: Mason) {
  const { runaway, waves, limit, circle, closing } = tablets;
  const slab = { wide: 3, high: 2.9, stone: rust.mass };
  // Two waves that grow until they cross, and a flat line after that.
  m.mark('fracture_runaway_phase_glyphs');
  relief(m, runaway.at, runaway.turn, slab, ({ wave, line }) => {
    for (const s of [1, -1])
      wave(-1.25, 0.35, (u) => s * (0.16 + 0.42 * (u + 1.25)) * sin(u * 9 + s * 0.5));
    line([
      [0.42, 0],
      [1.25, 0],
    ]);
    line(
      [
        [0.38, 1],
        [0.38, -0.95],
      ],
      tone.pale,
    );
  });
  // How hard things are pulled down, along a wave: arrows under the crests, and none where it is flat.
  m.mark('fracture_standing_wave_diagram');
  relief(m, waves.at, waves.turn, { ...slab, wide: 3.8 }, ({ wave, line }) => {
    const height = (u: number) => 0.55 * sin(u * 3.6);
    wave(-1.65, 1.65, height);
    wave(-1.65, 1.65, (u) => -height(u), tone.pale);
    for (let i = -6; i <= 6; i++) {
      const u = i * 0.25;
      const long = 0.75 * abs(height(u));
      if (long < 0.08) {
        line([
          [u - 0.1, -0.95],
          [u + 0.1, -0.95],
        ]);
        continue;
      }
      line([
        [u, -0.95 + long],
        [u, -0.95],
        [u - 0.06, -0.86],
      ]);
      line([
        [u, -0.95],
        [u + 0.06, -0.86],
      ]);
    }
  });
  // A weight on a line that wanders off, and an eye that does not.
  m.mark('fracture_mechanical_limit_tablet');
  relief(m, limit.at, limit.turn, { ...slab, wide: 2.8 }, ({ line, ring }) => {
    for (let i = 0; i < 5; i++) {
      const a = -0.16 - i * i * 0.07;
      const [u, v] = [-0.72 + 0.95 * sin(a), 0.8 - 0.95 * cos(a)];
      line(
        [
          [-0.72, 0.8],
          [u, v],
        ],
        i ? tone.pale : tone.bright,
        0.035,
      );
      ring(0.09, i ? tone.pale : tone.bright, [u, v], 8);
    }
    ring(0.16, tone.bright, [0.62, 0.1], 12);
    for (const s of [1, -1])
      line(
        Array.from({ length: 11 }, (_, i) => {
          const u = -0.46 + i * 0.092;
          return [0.62 + u, 0.1 + s * 0.3 * (1 - (u / 0.46) ** 2)] as const;
        }),
      );
    for (const r of [0.62, 0.74]) ring(r, tone.pale, [0.62, 0.1]);
  });
  // People hand in hand round something with many sides, and the ring that they make is closed.
  m.mark('fracture_observer_circuit_glyphs');
  relief(m, circle.at, circle.turn, { ...slab, wide: 3.2, high: 3.2 }, ({ line, ring }) => {
    ring(0.36, tone.bright, [0, 0], 6);
    ring(0.2, tone.pale, [0, 0], 3);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const at = (r: number, turn: number) => {
        const a = ((i + turn) * 2 * PI) / n;
        return [r * cos(a), r * sin(a)] as const;
      };
      line([at(0.78, 0), at(1.08, 0)]);
      ring(0.05, tone.bright, at(1.17, 0), 6);
      line([at(0.98, 0), at(0.93, 0.5), at(0.98, 1)], tone.pale, 0.04);
    }
    ring(0.62, tone.pale);
  });
  // Over the door: a star, and under it two rings of the same size, one shut and one open.
  m.mark('fracture_threshold_closure_glyph');
  relief(m, closing.at, closing.turn, { wide: 3.4, high: 1.5, stone: rust.dark }, (pen) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 4;
      pen.line(
        [
          [0.24 * cos(a), 0.34 + 0.24 * sin(a)],
          [-0.24 * cos(a), 0.34 - 0.24 * sin(a)],
        ],
        tone.bright,
        0.035,
      );
    }
    pen.ring(0.34, tone.bright, [-0.86, -0.12]);
    pen.ring(0.1, tone.bright, [-0.86, -0.12], 6);
    pen.line(
      Array.from({ length: 17 }, (_, i) => {
        const a = 0.5 + (i * (2 * PI - 1)) / 16;
        return [0.86 + 0.34 * cos(a), -0.12 + 0.34 * sin(a)] as const;
      }),
    );
    pen.ring(0.1, tone.bright, [0.86, 0.14], 6);
  });
  m.mark(null);
}

/** Long tuning rods, put away one beside the other. */
function rack(m: Mason) {
  const { at, turn } = staves;
  const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
  const top = (u: number) => 2.95 - 0.25 * (u + 1.54);
  // A trough of stone for their feet, and a bent bar that they lean on.
  turned(
    m,
    place,
    [
      { wide: 1.86, deep: 0.46, up: -0.1 },
      { wide: 1.84, deep: 0.44, up: 0.14 },
      { wide: 1.72, deep: 0.27, up: 0.26 },
      { wide: 1.7, deep: 0.25, up: 0.32 },
    ],
    [rust.dark, rust.mass],
    { square: 5, sides: 28 },
  );
  for (const s of [-1, 1])
    limb(
      m,
      [
        [s * 1.6, 0.1, -0.2],
        [s * 1.76, 0.8, -0.28],
        [s * 1.77, 1.5, -0.27],
        [s * 1.66, top(s * 1.66) - 0.62, -0.18],
      ].map(([u = 0, h = 0, v = 0]) => place(u, h, v)),
      (t) => [0.09 - 0.03 * t, 0.07 - 0.02 * t],
      [cos(turn), 0, -sin(turn)],
      () => tone.alloy,
    );
  limb(
    m,
    Array.from({ length: 9 }, (_, i) => {
      const u = -1.72 + (3.44 * i) / 8;
      return place(u, top(u) - 0.62, -0.19);
    }),
    () => [0.05, 0.07],
    [0, 1, 0],
    () => tone.alloy,
  );
  for (let i = 0; i < 15; i++) {
    const u = -1.54 + i * 0.22;
    const high = top(u);
    m.rod(place(u, 0.28, 0.02), place(u, high, -0.13), 0.035, tone.alloy, { loose: false });
    turned(
      m,
      (a, h, v) => place(u + a, high + h, -0.13 + v),
      [
        { wide: 0.036, deep: 0.036, up: -0.2 },
        { wide: 0.066, deep: 0.066, up: -0.08 },
        { wide: 0.07, deep: 0.07, up: 0.06 },
        { wide: 0.04, deep: 0.04, up: 0.14 },
      ],
      [tone.bright],
      { sides: 10, square: 2, loose: true },
    );
  }
}

/** A niche to keep watch from, with its shutters closed and a bar laid across them from outside. */
function shuttered(m: Mason) {
  const { at, turn } = niche;
  alcove(m, at, turn, {
    paints: [rust.mass, 0x7d5148, 0x744a44, 0x5d3f3f],
    seats: [rust.dark, rust.mass, rust.face],
  });
  const side = turn + PI / 2;
  const opening = swept(1, 2.3, 3.95);
  // Two leaves of stone that fill the opening, and part on a slow curve.
  for (const s of [-1, 1])
    m.chain(
      Array.from({ length: 15 }, (_, i) => {
        const h = 0.03 + (3.8 * i) / 14;
        const middle = 0.34 * Math.max(0, (h - 2.3) / 1.65) ** 2;
        const part = middle + 0.12 * sin(h * 1.7) * (1 - h / 4);
        const far = middle + s * (opening(h) - 0.02);
        return (
          [
            [part + s * 0.012, 0.2],
            [part + s * 0.05, 0.27],
            [far, 0.24],
            [far, 0.1],
            [part + s * 0.012, 0.1],
          ] as const
        ).map(([v, u]) => put(at, turn, u, h, v));
      }),
      (i) => (i % 5 < 3 ? 0x855449 : 0x7a4d45),
    );
  limb(
    m,
    Array.from({ length: 7 }, (_, i) => {
      const u = -1.36 + (2.72 * i) / 6;
      return put(at, side, u, 1.55 + 0.05 * (u / 1.36) ** 2, 0.48);
    }),
    (t) => [0.13 - 0.05 * abs(2 * t - 1), 0.07],
    [0, 1, 0],
    () => tone.alloy,
  );
  for (const s of [-1, 1])
    turned(
      m,
      (u, h, v) => put(at, side, s * 1.12 + u, 1.55 + h, 0.44 + v),
      [
        { wide: 0.08, deep: 0.13, up: -0.26 },
        { wide: 0.13, deep: 0.17, up: -0.12 },
        { wide: 0.13, deep: 0.17, up: 0.12 },
        { wide: 0.08, deep: 0.13, up: 0.26 },
      ],
      [tone.bright],
      { square: 4 },
    );
}

/** Grains with six thin arms, that lie in the air as if on water. */
function motes(lights: Mason) {
  const [x, y, z] = motesAt;
  lights.within([x, z], () => {
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996;
      const far = 1.75 * Math.sqrt((i + 0.5) / 90);
      const long = 0.03 + 0.03 * abs(sin(i * 7.7));
      const at: Vec3 = [x + far * cos(a), y + 0.012 * sin(i * 3.3), z + far * sin(a)];
      for (let k = 0; k < 3; k++) {
        const [c, s] = [long * cos(a + (k * PI) / 3), long * sin(a + (k * PI) / 3)];
        const w = 0.16;
        lights.face(
          [
            [at[0] - c, at[1], at[2] - s],
            [at[0] - s * w, at[1] + 0.008, at[2] + c * w],
            [at[0] + c, at[1], at[2] + s],
            [at[0] + s * w, at[1] + 0.008, at[2] - c * w],
          ],
          0xf6e6c4,
          [],
          true,
        );
      }
    }
  });
}

/** The frame of the door, and paving in front of it. */
function threshold(m: Mason) {
  const [x, y, z] = door.at;
  m.mark('fracture_procession_phase_echo');
  // One wall of cut stone, with a way through whose shoulders are round. One is higher.
  pierced(m, (u, h, v) => [x + u, y + h, z + v], {
    ...{ half: 3.72, deep: 0.94, foot: -0.5, skirt: 0.1, seed: 12 },
    top: (u) => 5.72 + 0.05 * u - 0.012 * u * u,
    levels: [-0.5, 0.5, 1.35, 2.3, 3.1, 3.8, 4.36, 4.85, 5.7],
    ...{ wide: [1, 1.9], head: rust.mass },
    paints: [rust.dark, 0x4c353a, 0x553a3b, 0x5f403e],
    hole: {
      ...{ low: 0, high: 4.7, rim: true },
      wide: (h) => 2.12 * Math.max(0.001, 1 - Math.max(0, (h - 1.9) / 2.8) ** 3.4) ** 0.5,
      aside: (h) => 0.22 * Math.max(0, (h - 2.4) / 2.3) ** 2,
    },
  });
  m.mark(null);
  const [ax, ay, az] = antechamber.at;
  // It lies a little over the ground, and its edge goes well into that.
  m.floor(
    [ax - 6.25, az - 6.25],
    [ax + 6.25, az + 6.25],
    ay + 0.12,
    (u, v) => 5.7 - Math.hypot(u - ax, v - az),
    {
      size: 1.25,
      deep: 0.6,
      colours: [rust.mass, 0x7d5148, 0x744a44],
      bed: rust.dark,
    },
  );
}

export function buildRidge(services: CityServices): (() => void)[] {
  const [m, lights] = [new Mason(), new Mason()];
  m.mark('fracture_split_booster_coils');
  lights.mark('fracture_split_booster_coils');
  hoops(m, lights);
  lights.mark(null);
  m.mark('fracture_unburnt_shear_planes');
  strips(m);
  m.mark(null);
  pictures(m);
  m.mark('fracture_stowed_tuning_staves');
  rack(m);
  m.mark('fracture_ridge_steward_alcove');
  shuttered(m);
  motes(lights);
  m.mark(null);
  threshold(m);
  return [
    m.build('fracture-works', services, carved(0x1c1413)),
    lights.build('fracture-lights', services, glowing({ base: 0.3, swing: 1.4 })),
  ];
}
