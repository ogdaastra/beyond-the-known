import type { Vec2, Vec3 } from '../../contracts';
import { alcove } from '../city/courts';
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { relief } from '../city/relief';
import { put } from '../city/stands';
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
const rust = { mass: 0x6b4540, dark: 0x432f37, face: 0x95594c, dust: 0xb98a6c } as const;

/** They came to rest at the level of the nearest water. */
export const motesAt: Vec3 = [-108.6, 6, 467.6];

/** A point on something bent round: the way round, metres out of the middle of it, and metres up. */
type Bent = (a: number, out: number, up: number) => Vec3;
/** Metal bent round from one angle to another, square with its edges taken off, and closed at the ends. */
function bent(
  m: Mason,
  at: Bent,
  [from, to]: Vec2,
  [wide, high]: Vec2,
  colour: number,
  { step, loose = false, face = colour }: { step: number; loose?: boolean; face?: number },
) {
  const n = Math.max(1, Math.round((to - from) / step));
  const [u, v] = [wide / 2, high / 2];
  const b = Math.min(u, v) * 0.3;
  const edge: readonly Vec2[] = [
    [-u, b - v],
    [-u, v - b],
    [b - u, v],
    [u - b, v],
    [u, v - b],
    [u, b - v],
    [u - b, -v],
    [b - u, -v],
  ];
  const light = [0.92, 1, 1.1, 1, 0.92, 0.78, 0.68, 0.78];
  const ring = (a: number) => edge.map(([out, up]) => at(a, out, up));
  for (let i = 0; i < n; i++) {
    const [a, c] = [i, i + 1].map((k) => from + ((to - from) * k) / n);
    if (a === undefined || c === undefined) continue;
    const [near, far, middle] = [ring(a), ring(c), at((a + c) / 2, 0, 0)];
    m.within([middle[0], middle[2]], () => {
      edge.forEach((_, k) => {
        const next = (k + 1) % edge.length;
        const quad = [near[k], near[next], far[next], far[k]].filter((p) => p !== undefined);
        m.outward(quad, middle, colour, light[k], loose);
      });
      if (i === 0) m.outward(near, middle, face, 1.08, loose);
      if (i === n - 1) m.outward(far, middle, face, 1.08, loose);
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
    const [wide, high] = [1.3 * thick, 1.15 * thick];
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
      bent(m, at, [from, from + PI], [wide, high], tone.alloy, { step, face: tone.bright });
      // A bright band let into the top, and collars where one length of it was joined to the next.
      const top: Bent = (a, out, up) => at(a, out, up + high / 2);
      bent(m, top, [from, from + PI], [0.34 * wide, 0.07], tone.bright, { step, loose: true });
      const joints = Math.round(r * 0.62);
      for (let i = 0; i < joints; i++) {
        const a = from + ((i + 0.5) * PI) / joints;
        const half = 0.24 / r;
        bent(m, at, [a - half, a + half], [wide + 0.2, high + 0.2], 0xa57b57, { step });
        // Light runs along the inner side, from collar to collar.
        const inner: Bent = (b, out, up) => at(b, out - wide / 2, up);
        const reach = PI / joints / 2 - 2.6 * half;
        bent(
          lights,
          inner,
          [a + PI / joints / 2 - reach, a + PI / joints / 2 + reach].map((b) =>
            Math.min(b, from + PI - 0.02),
          ) as [number, number],
          [0.05, 0.13],
          0xffc890,
          { step, loose: true },
        );
      }
      // What the lower half stands on. The other has nothing under it.
      if (side > 0) continue;
      for (let i = 0; i < 4; i++) {
        const a = from + 0.35 + i * 0.81;
        const [x, y, z] = at(a, 0, -high / 2);
        const tall = y - cy;
        if (tall < 0.4) continue;
        m.block([x, cy - 0.1, z], [0.95 * thick, 0.28, 0.8 * thick], rust.dark, { turn: -a });
        m.block([x, cy + tall / 2, z], [0.62 * thick, tall / 2, 0.5 * thick], rust.mass, {
          turn: -a,
          taper: 0.16,
        });
        m.block([x, y - 0.04, z], [0.78 * thick, 0.12, 0.6 * thick], rust.dark, { turn: -a });
      }
    }
  }
  // A drum in the middle that went the same way.
  const sides = 14;
  for (const s of [-1, 1]) {
    const up = s > 0 ? lift * 1.3 : 0;
    for (let j = 0; j < 4; j++)
      m.loft(
        [
          [0, 0.06],
          [0.06, 0],
          [0.56, 0],
          [0.62, 0.06],
        ].map(([h = 0, drawn = 0]) =>
          Array.from({ length: sides + 1 }, (_, i): Vec3 => {
            const a = cut + (s > 0 ? 0 : PI) + (i * PI) / sides;
            const r = 2.1 - 0.12 * j - drawn;
            return [
              cx + r * cos(a) - uz * s * gap * 0.4 + (s > 0 ? ux * gap : 0),
              cy + 0.1 + j * 0.7 + h + up,
              cz + r * sin(a) + ux * s * gap * 0.4 + (s > 0 ? uz * gap : 0),
            ];
          }),
        ),
        [j % 2 ? tone.alloy : rust.dark],
      );
  }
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
  m.block(put(at, turn, 0, 0.14, 0), [1.75, 0.16, 0.34], rust.dark, { turn });
  m.block(put(at, turn, 0, 2.05, -0.2), [1.75, 0.07, 0.1], tone.alloy, { turn });
  for (let i = 0; i < 15; i++) {
    const u = -1.54 + i * 0.22;
    const high = 2.95 - 0.055 * i;
    m.rod(put(at, turn, u, 0.28, 0.02), put(at, turn, u, high, -0.13), 0.035, tone.alloy);
    m.block(put(at, turn, u, high, -0.13), [0.06, 0.12, 0.05], tone.bright, {
      turn,
      loose: true,
      bevel: 0.02,
    });
  }
}

/** A niche to keep watch from, with its shutters closed and a bar laid across them from outside. */
function shuttered(m: Mason) {
  const { at, turn } = niche;
  alcove(m, at, turn);
  const side = turn + PI / 2;
  for (const s of [-1, 1])
    m.block(put(at, side, s * 0.52, 1.72, 0.3), [0.5, 1.62, 0.07], rust.mass, { turn: side });
  m.block(put(at, side, 0, 1.55, 0.46), [1.3, 0.12, 0.08], tone.alloy, { turn: side });
  for (const s of [-1, 1])
    m.block(put(at, side, s * 1.05, 1.55, 0.42), [0.1, 0.24, 0.14], tone.bright, { turn: side });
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
  for (const s of [-1, 1]) {
    m.block([x + s * (door.half + 0.9), y + 2.4, z], [0.75, 3, 1], rust.dark, { bevel: 0.12 });
    m.block([x + s * (door.half + 0.32), y + 2.2, z + 0.7], [0.16, 2.6, 0.2], tone.alloy);
  }
  m.block([x, y + door.high + 0.75, z], [door.half + 1.6, 0.6, 1.05], rust.dark, { bevel: 0.14 });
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
    m.build('fracture-works', services, stone(0x1c1413)),
    lights.build('fracture-lights', services, glowing({ base: 0.3, swing: 1.4 })),
  ];
}
