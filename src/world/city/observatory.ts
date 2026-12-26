import type { Vec2, Vec3 } from '../../contracts';
import { Mason, roll, tone, type CityServices } from './mason';
import { crest, incline, ways } from './plan';
import { traced } from './stair';

const [ox, oy, oz] = crest.dome.at;
/** The dome springs from the top of a round wall. */
export const dome = { at: [ox, oy + 3.5, oz] as Vec3, radius: 10.6, slit: 1.25 } as const;

/** Where each thing on the crest stands. */
export const crestSites = {
  shutters: [
    [ox - 3.1, oy, oz + 3.4],
    [ox + 3.1, oy, oz + 3.4],
  ] as const satisfies readonly Vec3[],
  tube: [ox, oy, oz] as Vec3,
  tables: [ox - 8.1, oy, oz - 1] as Vec3,
  bar: [ox + 0.4, oy, oz - 6.8] as Vec3,
  prism: crest.prism.at,
  dish: crest.array.at,
  needle: [crest.array.at[0] - 4.4, crest.array.at[1], crest.array.at[2] + 5.4] as Vec3,
  racks: [crest.gallery.at[0] + 1, crest.gallery.at[1], crest.gallery.at[2] + 5.2] as Vec3,
} as const;

/** Doors of the dome: the stair from the gallery, and the way on to the prism. */
const doors = [Math.atan2(13, 8), Math.atan2(-8, 10)] as const;
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function buildDome(m: Mason) {
  const [x, y, z] = dome.at;
  const { radius, slit } = dome;
  m.floor(
    [ox - 14, oz - 14],
    [ox + 14, oz + 14],
    oy + 0.1,
    (u, v) => Math.min(13.9 - Math.hypot(u - ox, v - oz), Math.hypot(u - ox, v - oz) - 1.5),
    {
      size: 1,
      colours: [0x6f687c, 0x7b7488, 0x655e74],
    },
  );
  // The round wall.
  const count = 44;
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    const free = doors.some((door) => apart(a, door) < 0.2);
    const wide = (Math.PI * radius) / count + 0.03;
    const px = ox + Math.cos(a) * (radius - 0.25);
    const pz = oz + Math.sin(a) * (radius - 0.25);
    if (!free) {
      m.block([px, oy + 1.6, pz], [0.5, 1.75, wide], i % 2 ? tone.slate : 0x5f5975, {
        turn: -a,
        bevel: 0,
      });
      if (i % 4 === 0)
        m.block(
          [ox + Math.cos(a) * (radius + 0.4), oy + 1.7, oz + Math.sin(a) * (radius + 0.4)],
          [0.35, 1.9, 0.3],
          tone.pale,
          { turn: -a, taper: 0.2 },
        );
    }
    m.block([px, oy + 3.42, pz], [0.72, 0.14, wide], tone.alloy, { turn: -a, bevel: 0.03 });
  }
  for (const door of doors)
    for (const s of [-1, 1]) {
      const a = door + s * 0.245;
      m.block(
        [ox + Math.cos(a) * radius, oy + 1.8, oz + Math.sin(a) * radius],
        [0.9, 1.9, 0.24],
        tone.pale,
        { turn: -a },
      );
    }
  // The shell, cut in slices across the slit so that both edges of it are straight.
  const cuts = [slit, 2.4, 3.8, 5.2, 6.6, 7.9, 9, 9.9, 10.4, radius - 0.02];
  const turns = 22;
  const thick = 0.42;
  const arc = (u: number, k: number, inner: boolean): Vec3 => {
    const r =
      Math.sqrt(Math.max(0, radius * radius - u * u)) * (inner ? (radius - thick) / radius : 1);
    const t = (k / turns) * Math.PI;
    return [
      x + u * (inner ? (radius - thick) / radius : 1),
      y + r * Math.sin(t),
      z + r * Math.cos(t),
    ];
  };
  const middle: Vec3 = [x, y, z];
  m.within([x, z], () => {
    for (const s of [-1, 1])
      for (let i = 1; i < cuts.length; i++) {
        const u = s * (cuts[i - 1] ?? 0);
        const v = s * (cuts[i] ?? 0);
        for (let k = 0; k < turns; k++) {
          const colour = (i + k) % 3 ? tone.slate : 0x625c78;
          m.outward(
            [arc(u, k, false), arc(v, k, false), arc(v, k + 1, false), arc(u, k + 1, false)],
            middle,
            colour,
            0.86 + 0.2 * Math.sin(((k + 0.5) / turns) * Math.PI),
          );
          const inside = [
            arc(u, k, true),
            arc(v, k, true),
            arc(v, k + 1, true),
            arc(u, k + 1, true),
          ];
          // Seen from below, so it looks the other way.
          const [a, b, c, d] = inside;
          if (a && b && c && d) {
            const far: Vec3 = [2 * a[0] - x, 2 * a[1] - y + 2, 2 * a[2] - z];
            m.outward(inside, far, (i + k) % 2 ? 0x6b6480 : 0x736c88, 0.8);
          }
        }
      }
  });
  // Metal along both edges of the slit, and hoops over the shell.
  for (const [u, wide, out] of [
    [slit, 0.24, 0.1],
    [5.2, 0.16, 0.06],
    [8.4, 0.16, 0.06],
  ] as const)
    for (const s of [-1, 1])
      for (let k = 0; k < turns; k++) {
        const p = arc(s * u, k, false);
        const q = arc(s * u, k + 1, false);
        const lift = (c: Vec3): Vec3 => [
          c[0],
          c[1] + ((c[1] - y) / radius) * out,
          c[2] + ((c[2] - z) / radius) * out,
        ];
        m.beam(lift(p), lift(q), wide, wide, tone.alloy, { loose: true });
      }
  // The tube in the floor.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    m.block(
      [ox + 1.32 * Math.cos(a), oy + 0.28, oz + 1.32 * Math.sin(a)],
      [0.18, 0.32, 0.23],
      i % 5 ? tone.alloy : tone.bright,
      { turn: -a },
    );
  }
  m.post([ox, oy - 0.02, oz], 1.2, 1.2, 0.05, 0x100e18, 20);
}

/** Lines of marks that curve away from the straight ones between them. One stays where it is. */
function tables(m: Mason) {
  const r = dome.radius - 0.95;
  const place = (a: number, h: number): Vec3 => [
    ox + r * Math.cos(a),
    oy + h,
    oz + r * Math.sin(a),
  ];
  const from = 2.62;
  const to = 4.18;
  const count = 14;
  for (let i = 0; i < count; i++) {
    const a = from + ((i + 0.5) / count) * (to - from);
    m.block(
      place(a, 1.72),
      [0.1, 1.42, ((to - from) * r) / count / 2 + 0.02],
      i % 2 ? 0x4c475f : 0x534e67,
      { turn: -a, bevel: 0.02 },
    );
  }
  const near = (a: number, h: number): Vec3 => {
    const [x, y, z] = place(a, h);
    return [x - 0.13 * Math.cos(a), y, z - 0.13 * Math.sin(a)];
  };
  for (let line = -5; line <= 5; line++) {
    const start = 1.72 + line * 0.13;
    let last: Vec3 | null = null;
    for (let k = 0; k <= 22; k++) {
      const t = k / 22;
      const a = from + 0.05 + t * (to - from - 0.1);
      const drift = line === 0 ? 0 : line * 0.13 * t * t * (1 + 0.5 * Math.sin(line * 2.1));
      const h = start + drift;
      if (h > 3.05 || h < 0.42) break;
      const p = near(a, h);
      if (last)
        m.beam(last, p, 0.03, line === 0 ? 0.05 : 0.022, line === 0 ? tone.bright : tone.alloy, {
          loose: true,
        });
      if (line !== 0 && (k * 7 + line * 3) % 5 === 0)
        m.block(p, [0.045, 0.045, 0.045], tone.bone, { turn: -a, bevel: 0, loose: true });
      last = p;
    }
  }
}

/** How many metres a point lies outside of every stair. */
const offStairs = (x: number, z: number) =>
  Math.min(...ways.filter(({ stepped }) => stepped).map((way) => traced(way).beyond(x, z)));

/** Low stones round the edge of a terrace, left out where a way comes in. */
function rim(
  m: Mason,
  [x, y, z]: Vec3,
  radius: number,
  gaps: readonly (readonly [toward: Vec2, half: number])[],
) {
  const opened = (a: number) =>
    offStairs(x + radius * Math.cos(a), z + radius * Math.sin(a)) < 0.8 ||
    gaps.some(([[u, v], half]) => apart(a, Math.atan2(v - z, u - x)) < half);
  const count = Math.round((radius * Math.PI * 2) / 1.7);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (opened(a)) continue;
    const at: Vec3 = [x + radius * Math.cos(a), y + 0.3, z + radius * Math.sin(a)];
    m.block(at, [0.3, i % 3 ? 0.62 : 0.86, 0.72], i % 3 ? tone.slate : tone.pale, { turn: -a });
  }
  // A drum of great stones holds the terrace up where the rock falls away under its edge.
  const stones = Math.round((radius * Math.PI * 2) / Math.min(3.1, radius / 2.2));
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < stones; i++) {
      const [a, b] = [i, i + 1].map((k) => ((k + (row % 2) / 2) / stones) * Math.PI * 2);
      if (a === undefined || b === undefined || opened((a + b) / 2)) continue;
      const own = roll(i, row, x);
      const [top, foot] = [y + 0.05 - row * 1.9, y + 0.05 - (row + 1) * 1.9];
      const out = (level: number) => radius + 0.34 + 0.05 * own + (y - level) * 0.16;
      const put = (turn: number, r: number, level: number): Vec3 => [
        x + r * Math.cos(turn),
        level,
        z + r * Math.sin(turn),
      ];
      const ring = (level: number, by: number) => [
        put(a, radius - 1.4, level),
        put(a, out(level) - by, level),
        put(b, out(level) - by, level),
        put(b, radius - 1.4, level),
      ];
      m.loft(
        [ring(foot, 0), ring(top - 0.05, 0), ring(top, 0.06)],
        [own > 0.75 ? 0x625c78 : own < 0.2 ? tone.deep : tone.slate],
      );
    }
}

export function buildObservatory(services: CityServices): () => void {
  const m = new Mason();
  buildDome(m);
  m.mark('city_star_drift_tables');
  tables(m);
  m.mark('city_steady_fundamental_bar');

  // A bar hung from two forks. Nothing touches it but the cords.
  const [bx, by, bz] = crestSites.bar;
  for (const s of [-1, 1]) {
    m.block([bx + s * 2.1, by + 0.25, bz], [0.4, 0.25, 0.5], tone.pale);
    m.block([bx + s * 2.1, by + 1.5, bz], [0.12, 1.2, 0.14], tone.alloy);
    m.rod([bx + s * 1.3, by + 1.32, bz], [bx + s * 1.3, by + 2.66, bz], 0.012, tone.bone, {
      sides: 4,
    });
  }
  m.block([bx, by + 2.7, bz], [2.3, 0.08, 0.12], tone.alloy);
  m.rod([bx - 1.7, by + 1.3, bz], [bx + 1.7, by + 1.3, bz], 0.075, 0xf3cf9c, { sides: 12 });

  m.mark('city_veiled_sky_prism');
  // The prism stands in a fork of metal, on the narrowest ledge of the crest.
  const [px, py, pz] = crestSites.prism;
  m.post([px, py + 0.05, pz], 1.7, 1.5, 0.4, tone.pale, 12);
  m.post([px, py + 0.45, pz], 0.5, 0.34, 0.75, tone.slate, 6);
  for (const s of [-1, 1])
    m.beam([px, py + 1.15, pz + s * 0.2], [px, py + 2.5, pz + s * 0.86], 0.1, 0.14, tone.alloy);
  m.mark(null);
  m.floor(
    [px - 5, pz - 5],
    [px + 5, pz + 5],
    py + 0.12,
    (u, v) => Math.min(crest.prism.r - 0.4 - Math.hypot(u - px, v - pz), offStairs(u, v)),
    { size: 1.1, colours: [0x6f687c, 0x7b7488, 0x655e74] },
  );
  rim(m, crest.prism.at, crest.prism.r - 0.2, []);

  m.mark('city_contingency_transmitter');
  // The dish. It has never been turned away from straight up.
  const [dx, dy, dz] = crestSites.dish;
  m.post([dx, dy, dz], 3, 2.6, 0.55, tone.pale, 16);
  m.post([dx, dy + 0.55, dz], 1.3, 0.8, 3.1, tone.slate, 8);
  m.post([dx, dy + 3.65, dz], 0.95, 0.95, 0.3, tone.alloy, 12);
  const bowl = (r: number, a: number): Vec3 => [
    dx + r * Math.cos(a),
    dy + 3.9 + 0.085 * r * r,
    dz + r * Math.sin(a),
  ];
  const spokes = 28;
  const radii = [0.4, 1.4, 2.6, 3.8, 4.9, 5.7];
  m.within([dx, dz], () => {
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const b = ((i + 1) / spokes) * Math.PI * 2;
      for (let k = 1; k < radii.length; k++) {
        const u = radii[k - 1] ?? 0;
        const v = radii[k] ?? 0;
        const quad = [bowl(u, a), bowl(v, a), bowl(v, b), bowl(u, b)];
        m.outward(quad, [dx, dy + 30, dz], (i + k) % 2 ? 0x8a6b52 : 0x7c6050, 0.75);
        m.outward(quad, [dx, dy - 30, dz], (i + k) % 2 ? tone.alloy : 0xc79a70, 1);
      }
      m.beam(bowl(5.7, a), bowl(5.7, b), 0.16, 0.18, tone.bright, { loose: true });
    }
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    m.rod(bowl(5, a), [dx, dy + 9.6, dz], 0.06, tone.alloy);
  }
  m.post([dx, dy + 9.3, dz], 0.22, 0.34, 0.7, tone.bright, 8);
  const [nx, ny, nz] = crestSites.needle;
  m.block([nx, ny + 0.5, nz], [0.5, 0.5, 0.36], tone.slate, { turn: 0.6 });
  m.block([nx, ny + 1.04, nz], [0.6, 0.06, 0.44], tone.pale, { turn: 0.6 });
  m.mark(null);
  const [ax, ay, az] = crest.array.at;
  const up = ways.find(({ id }) => id === 'array');
  m.floor(
    [ax - 9, az - 9],
    [ax + 9, az + 9],
    ay + 0.12,
    (u, v) =>
      Math.min(
        crest.array.r - 0.4 - Math.hypot(u - ax, v - az),
        up ? traced(up).beyond(u, v) : Infinity,
      ),
    { size: 1.5, colours: [0x6f687c, 0x7b7488, 0x655e74] },
  );
  rim(m, crest.array.at, crest.array.r - 0.3, [
    [[350, 42], 0.55],
    [[355, 54], 0.4],
  ]);

  // The gallery: a roof on blades, open on every side, with the tools laid away under it.
  const [gx, gy, gz] = crest.gallery.at;
  const [rx, ry, rz] = crestSites.racks;
  m.floor(
    [gx - 10, gz - 10],
    [gx + 10, gz + 10],
    gy + 0.1,
    (u, v) =>
      Math.min(
        8.9 - Math.hypot(u - gx, v - gz),
        Math.max(
          u - incline.head[0] - incline.half - 0.2,
          Math.abs(v - incline.head[2]) - incline.half - 0.2,
        ),
      ),
    {
      size: 1.25,
    },
  );
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      m.block([rx + s * 4.6, ry + 1.9, rz + t * 1.7], [0.26, 1.9, 0.5], tone.slate, { taper: 0.2 });
  m.block([rx, ry + 4, rz], [5.8, 0.24, 2.9], tone.pale, { bevel: 0.12 });
  m.block([rx, ry + 4.36, rz], [4.6, 0.16, 2], tone.slate, { bevel: 0.1 });
  m.mark('city_unhurried_tool_racks');
  for (let i = -1; i <= 1; i++) {
    const x = rx + i * 2.8;
    m.block([x, ry + 0.45, rz + 0.5], [1.2, 0.45, 0.55], tone.slate);
    m.block([x, ry + 0.94, rz + 0.5], [1.25, 0.05, 0.6], tone.alloy);
    if (i === 0) {
      // Calipers, closed, and a fan of rods in order of length.
      for (const s of [-1, 1])
        m.beam(
          [x - 0.8, ry + 1.05, rz + 0.5 + s * 0.12],
          [x + 0.2, ry + 1.05, rz + 0.5 + s * 0.05],
          0.05,
          0.05,
          tone.bright,
          { loose: true },
        );
      for (let k = 0; k < 6; k++)
        m.rod(
          [x + 0.4 + k * 0.12, ry + 1.03, rz + 0.1],
          [x + 0.4 + k * 0.12, ry + 1.03, rz + 0.45 + k * 0.08],
          0.026,
          tone.bright,
        );
    } else {
      // A pale cover, drawn straight over whatever is under it.
      m.block([x, ry + 1.16, rz + 0.5], [1.12, 0.18, 0.5], 0xc3b7c2, { bevel: 0.14, taper: 0.08 });
      for (let k = 0; k < 4; k++)
        m.block([x - 0.84 + k * 0.56, ry + 1.05, rz - 0.02], [0.03, 0.09, 0.02], 0xa89cab, {
          loose: true,
        });
    }
    for (let k = 0; k < 7; k++)
      m.rod(
        [x - 0.9 + k * 0.3, ry + 1.6, rz + 1.5],
        [x - 0.9 + k * 0.3, ry + 2.25 + k * 0.12, rz + 1.5],
        0.04,
        tone.alloy,
      );
    m.block([x, ry + 1.52, rz + 1.5], [1.2, 0.06, 0.12], tone.pale);
    for (const s of [-1, 1])
      m.block([x + s * 1.06, ry + 0.76, rz + 1.5], [0.07, 0.74, 0.1], tone.slate, { taper: 0.2 });
  }
  m.mark(null);
  rim(m, crest.gallery.at, crest.gallery.r - 0.5, [
    [[300, 100], 0.42],
    [[276, 95], 0.42],
  ]);
  rim(m, crest.dome.at, crest.dome.r - 0.4, [
    [[326, 79], 0.32],
    [[328, 58], 0.34],
  ]);

  // The rail to the gallery: two beams, a rack between them, and sleepers.
  const { foot, head, half } = incline;
  for (const s of [-1, 1]) {
    const z = foot[2] + s * (half - 0.5);
    m.beam(
      [foot[0] + 1.9, foot[1] - 0.9, z],
      [head[0] + 1.9, head[1] - 0.9, z],
      0.34,
      0.5,
      tone.alloy,
    );
    m.block(
      [foot[0] - 2.6, foot[1] + 0.9, foot[2] + s * (half + 0.9)],
      [0.4, 0.95, 0.4],
      tone.slate,
      { taper: 0.2 },
    );
    m.block(
      [foot[0] - 2.6, foot[1] + 1.92, foot[2] + s * (half + 0.9)],
      [0.3, 0.07, 0.3],
      tone.bright,
    );
  }
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    m.block(
      [foot[0] + 2.2 + (head[0] - foot[0]) * t, foot[1] - 1.2 + (head[1] - foot[1]) * t, foot[2]],
      [0.3, 0.2, half - 0.2],
      tone.slate,
    );
  }
  return m.build('city-observatory', services);
}
