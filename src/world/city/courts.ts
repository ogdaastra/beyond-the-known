import type { Vec2, Vec3 } from '../../contracts';
import { along, Mason, tone, within, type CityServices } from './mason';
import {
  archive,
  backWay,
  cistern,
  cisternWay,
  COURT,
  courtEdge,
  drownedFins,
  fins,
  incline,
  poolCourt,
  pools,
  quay,
  ROOF,
  roofEdge,
  roofFins,
  undercroft,
  VAULT,
  ways,
  well,
  type Fin,
} from './plan';

export const PAVED = COURT + 0.12;
export const ROOFED = ROOF + 0.12;

const box = (x: number, z: number, [x0, z0]: Vec2, [x1, z1]: Vec2, grow = 0) =>
  x > x0 - grow && x < x1 + grow && z > z0 - grow && z < z1 + grow;

/** Openings in the roof court that let the day into the archive. */
export const skylights: readonly { readonly min: Vec2; readonly max: Vec2 }[] = [
  { min: [260, 178], max: [264, 200] },
  { min: [278, 174], max: [282, 188] },
  { min: [296, 178], max: [300, 206] },
];

/** Rock that has been dug away under a floor: how high the hollow is there, or null. */
function hollow(x: number, z: number): number | null {
  const [channel] = along(undercroft.at, x, z);
  if (channel < undercroft.half + 3.6) return VAULT;
  if (Math.max(Math.abs(x - quay.at[0]), Math.abs(z - quay.at[2])) < quay.half + 3.4) return VAULT;
  if (Math.hypot(x - cistern.at[0], z - cistern.at[2]) < cistern.half + 5.6) return 4.6;
  if (along(cisternWay.at, x, z)[0] < cisternWay.half + 3) return 4.6;
  const [back, level] = along(backWay.at, x, z);
  if (back < backWay.half + 3.4 && !box(x, z, archive.min, archive.max)) return level + 3.9;
  return null;
}

/** A solid blade of stone, chamfered on every edge, with ribs up both broad sides. */
export function raiseFin(m: Mason, [x, z, long, deep, high, yaw, lean]: Fin, base: number) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const chamfer = Math.min(0.9, deep * 0.36);
  const at = (u: number, y: number, v: number): Vec3 => [
    x + u * cos + v * sin,
    y,
    z - u * sin + v * cos,
  ];
  /** Size and shift of the blade at a fraction of its height. */
  const shape = (t: number) => ({ k: 1 - 0.3 * t ** 1.5, shift: lean * 2.2 * t * t });
  const ring = (y: number, grow: number, t: number, slant = 0): Vec3[] => {
    const { k, shift } = shape(t);
    const l = long * k + grow;
    const d = deep * k + grow;
    const c = chamfer * k;
    return (
      [
        [-l, -d + c],
        [-l, d - c],
        [-l + c, d],
        [l - c, d],
        [l, d - c],
        [l, -d + c],
        [l - c, -d],
        [-l + c, -d],
      ] as const
    ).map(([u, v]) => at(u + shift, y + (slant * u) / long, v));
  };
  const slant = Math.sign(lean || 1) * (1.6 + long * 0.75);
  const rings = [
    ring(base - 1.5, 0.85, 0),
    ring(base + 0.9, 0.85, 0),
    ring(base + 1.25, 0.5, 0),
    ring(base + 2.9, 0.42, 0),
    ring(base + 3.3, 0, 0),
  ];
  const colours: number[] = [tone.deep, tone.pale, tone.slate, tone.pale];
  // Each stage is a little lighter than the one under it, and ends in a band of metal.
  const stages = Math.max(3, Math.round(high / 19));
  for (let i = 1; i <= stages; i++) {
    const t = i / stages;
    const y = base + 3.3 + (high - 3.3) * t;
    const last = i === stages;
    if (last) {
      rings.push(ring(y, 0, 1, slant));
      colours.push(tone.slate);
    } else {
      rings.push(
        ring(y - 0.5, 0, t),
        ring(y - 0.42, 0.13, t),
        ring(y - 0.05, 0.13, t),
        ring(y, 0, t),
      );
      colours.push(i % 2 ? tone.deep : tone.slate, tone.alloy, tone.alloy, tone.alloy);
    }
  }
  m.loft(rings, colours, { foot: 0.62 });
  // Ribs catch the light from the side and break up the flat of the blade.
  for (const side of [-1, 1])
    for (const place of [-0.56, 0, 0.56]) {
      const tall = 0.93 - 0.1 * Math.abs(place);
      const line = (t: number, out: number, wide: number): Vec3[] => {
        const { k, shift } = shape(t);
        const u = place * long * k + shift;
        const v = side * deep * k;
        const y = base + 3.3 + (high - 3.3) * t;
        const w = 0.28 * wide;
        return [
          at(u - w, y, v - side * 0.1),
          at(u - w, y, v + side * out),
          at(u + w, y, v + side * out),
          at(u + w, y, v - side * 0.1),
        ];
      };
      m.loft(
        [line(0, 0.34, 1), line(0.35, 0.3, 1), line(0.7, 0.24, 0.9), line(tall, 0.05, 0.4)],
        [0x676079, 0x5d5770, 0x6a637d, tone.pale],
        { open: true, foot: 0.8, loose: true },
      );
    }
}

/** Marks cut in the foot of a fin: bars in three lengths, chevrons under them, a thin arc below. */
export const plinthMarks = { at: [222, COURT, 105.4] as Vec3 } as const;
function carve(m: Mason) {
  const [x, y, z] = plinthMarks.at;
  m.block([x, y + 1.6, z - 0.1], [3.1, 1.75, 0.16], tone.deep, { bevel: 0.05 });
  const front = z - 0.3;
  const mark = (a: number, b: number, w: number, h: number) => {
    m.block([x + a, y + b, front], [w, h, 0.05], tone.bright, { bevel: 0.01, loose: true });
  };
  [2, 3, 4].forEach((n, row) => {
    for (let i = 0; i < n; i++) mark(-1.9 + i * 0.52, 3 - row * 0.3, 0.2, 0.07);
    mark(0.35 + n * 0.16, 3 - row * 0.3, n * 0.22, 0.07);
  });
  for (const u of [-1.6, 0, 1.6])
    for (const k of [0, 1])
      for (const s of [-1, 1])
        m.beam(
          [x + u, y + 1.15 - k * 0.32, front],
          [x + u + s * 0.5, y + 1.55 - k * 0.32, front],
          0.08,
          0.11,
          tone.bright,
          {
            loose: true,
          },
        );
  for (let i = -8; i < 8; i++) {
    const p = (k: number): Vec3 => [x + k * 0.32, y + 0.58 - 0.012 * k * k, front];
    m.beam(p(i), p(i + 1), 0.08, 0.07, tone.alloy, { loose: true });
  }
}

export const alcoves: readonly { readonly at: Vec3; readonly turn: number }[] = [
  // The west wall looks east.
  ...[121, 126, 131].map((z) => ({ at: [178.4, COURT, z] as Vec3, turn: 0 })),
  // The wall under the roof court looks north.
  ...[239, 244, 249, 254, 259].map((x) => ({ at: [x, COURT, 157.6] as Vec3, turn: Math.PI / 2 })),
];
/** One bench, one cradle, and nothing else. `turn` 0 faces +X. */
export function alcove(m: Mason, [x, y, z]: Vec3, turn: number) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const put = (u: number, h: number, v: number): Vec3 => [
    x + u * cos + v * sin,
    y + h,
    z - u * sin + v * cos,
  ];
  const part = (u: number, h: number, v: number, half: Vec3, colour: number, loose = false) => {
    m.block(put(u, h, v), half, colour, { turn, loose });
  };
  part(-1.35, 2, 0, [0.3, 2, 2.5], tone.slate);
  for (const s of [-1, 1]) {
    part(-0.5, 2, s * 1.75, [0.85, 2, 0.75], tone.slate);
    part(0.37, 1.7, s * 1.12, [0.06, 1.6, 0.08], tone.alloy, true);
  }
  part(-0.5, 4.35, 0, [1.05, 0.42, 2.5], tone.pale);
  part(-0.72, 0.42, 0, [0.42, 0.1, 0.78], tone.pale);
  part(-0.8, 0.18, 0, [0.28, 0.2, 0.6], tone.deep);
  // The cradle: a forked arm, empty.
  part(-1.02, 1.75, 0.55, [0.1, 0.05, 0.1], tone.alloy, true);
  for (const s of [-1, 1])
    part(-0.92, 1.95, 0.55 + s * 0.13, [0.035, 0.2, 0.025], tone.bright, true);
}

/** One small block on the bare rock, under everything else, with marks cut by an unsteady hand. */
function firstStone(m: Mason) {
  const [x, y, z] = [cistern.at[0], cistern.at[1], cistern.at[2] + 1.2];
  const turn = 0.34;
  m.block([x, y + 0.3, z], [0.86, 0.42, 0.56], tone.pale, { turn, bevel: 0.07 });
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const cut = (u: number, h: number): Vec3 => [
    x + u * cos - 0.565 * sin,
    y + h,
    z - u * sin - 0.565 * cos,
  ];
  for (const [u, high] of [
    [-0.6, 0.3],
    [-0.44, 0.24],
    [-0.31, 0.33],
  ] as const)
    m.beam(cut(u, 0.18), cut(u + 0.02, 0.18 + high), 0.035, 0.035, tone.bright, { loose: true });
  for (const [u, h] of [
    [0.12, 0.5],
    [0.17, 0.34],
    [0.1, 0.2],
  ] as const)
    for (const s of [-1, 1])
      m.beam(cut(u, h - 0.09), cut(u + s * 0.17, h + 0.04 * s * u), 0.035, 0.035, tone.bright, {
        loose: true,
      });
}

function steps(m: Mason) {
  for (const { at, half, stepped } of ways) {
    if (!stepped) continue;
    let post = 0;
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1];
      const b = at[i];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const run = Math.hypot(dx, dz);
      const rise = b[1] - a[1];
      const turn = Math.atan2(-dz, dx);
      const count = Math.max(1, Math.round(Math.max(Math.abs(rise) / 0.21, run / 1.6)));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const centre: Vec3 = [a[0] + dx * t, a[1] + rise * t - 0.12, a[2] + dz * t];
        m.block(
          centre,
          [run / count / 2 + 0.02, 0.21, half - 0.35],
          k % 5 === 0 ? tone.pale : k % 2 ? tone.paving : 0x736b80,
          {
            turn,
            bevel: 0.025,
            loose: true,
            open: true,
          },
        );
      }
      // Markers on both sides, one for every few steps.
      for (let d = post; d < run; d += 4.2) {
        const t = d / run;
        for (const s of [-1, 1]) {
          const x = a[0] + dx * t + (s * half * -dz) / run;
          const z = a[2] + dz * t + (s * half * dx) / run;
          const y = a[1] + rise * t;
          m.block([x, y + 0.24, z], [0.2, 0.62, 0.2], tone.slate, { turn, taper: 0.25 });
          m.block([x, y + 0.92, z], [0.16, 0.05, 0.16], tone.alloy, { turn, loose: true });
        }
        post = d + 4.2 - run;
      }
      post = Math.max(0, post);
    }
  }
}

/** Courts, stairs, fins, niches, and the stone that carries the floor over everything dug under it. */
export function buildCourts(services: CityServices): () => void {
  const m = new Mason();
  const [wx, wz] = well.at;
  const inWell = (x: number, z: number) => Math.max(Math.abs(x - wx), Math.abs(z - wz)) < 4;
  const onWay = (x: number, z: number) =>
    ways.some(
      ({ at, half }) =>
        along(at, x, z)[0] < half + 0.6 && Math.abs(along(at, x, z)[1] - COURT) > 0.6,
    );
  const cutting = (x: number, z: number) => along(archive.way.at, x, z)[0] < archive.way.half + 1;
  const railed = (x: number, z: number) =>
    x > incline.foot[0] + 1 && Math.abs(z - incline.foot[2]) < incline.half + 1;

  const court = (x: number, z: number) =>
    within(courtEdge, x, z, 0.9) &&
    z < 158 &&
    !box(x, z, poolCourt.min, poolCourt.max) &&
    !inWell(x, z) &&
    !onWay(x, z) &&
    !cutting(x, z) &&
    !railed(x, z);
  m.floor([176, 12], [300, 160], PAVED, court);
  // The pool court is a step down.
  m.floor(
    poolCourt.min,
    poolCourt.max,
    poolCourt.floor + 0.1,
    (x, z) =>
      !pools.some(({ at: [px, pz], half: [a, b] }) => Math.abs(x - px) < a && Math.abs(z - pz) < b),
    { size: 1.3, colours: [0x6c6580, 0x776f88, 0x625b76] },
  );
  const [px0, pz0] = poolCourt.min;
  const [px1, pz1] = poolCourt.max;
  for (const [x, z, a, b] of [
    [(px0 + px1) / 2, pz0, (px1 - px0) / 2 + 0.5, 0.5],
    [(px0 + px1) / 2, pz1, (px1 - px0) / 2 + 0.5, 0.5],
    [px0, (pz0 + pz1) / 2, 0.5, (pz1 - pz0) / 2 - 0.5],
    [px1, (pz0 + pz1) / 2, 0.5, (pz1 - pz0) / 2 - 0.5],
  ] as const) {
    m.block([x, PAVED - 0.62, z], [a, 0.65, b], tone.pale);
    // A half step makes the edge easy to climb.
    const inward = [Math.sign(197 - x) * Number(b > 1), Math.sign(81 - z) * Number(a > 1)] as const;
    m.block(
      [x + inward[0] * 0.75, PAVED - 0.92, z + inward[1] * 0.75],
      [b > 1 ? 0.45 : a - 1, 0.32, a > 1 ? 0.45 : b],
      tone.slate,
    );
  }
  for (const {
    at: [x, z],
    half: [a, b],
  } of pools) {
    const y = poolCourt.floor;
    m.mark('city_reflecting_pool_nodes');
    for (const s of [-1, 1]) {
      m.block([x, y + 0.2, z + s * b], [a + 0.3, 0.3, 0.3], tone.pale);
      m.block([x + s * a, y + 0.2, z], [0.3, 0.3, b - 0.3], tone.pale);
    }
    m.block([x, y - 0.1, z], [a, 0.12, b], tone.basalt, { bevel: 0 });
    m.mark(null);
  }

  const roof = (x: number, z: number) =>
    within(roofEdge, x, z, 0.9) &&
    z > 162 &&
    !cutting(x, z) &&
    !skylights.some(({ min, max }) => box(x, z, min, max)) &&
    !onWayRoof(x, z);
  m.floor([212, 162], [320, 236], ROOFED, roof, { colours: [0x6f687c, tone.paving, 0x665f75] });

  // Carry both floors over the hollows, in blocks two metres square.
  for (const [min, max, level] of [
    [[160, 96], [252, 162], COURT],
    [[212, 158], [312, 226], ROOF],
  ] as const) {
    const ceiling = (x: number, z: number): number | null => {
      if (level === ROOF && box(x, z, archive.min, archive.max, 2)) return archive.ceiling;
      return hollow(x, z);
    };
    for (let x = min[0]; x < max[0]; x += 2)
      for (let z = min[1]; z < max[1]; z += 2) {
        const c = ceiling(x + 1, z + 1);
        if (c === null) continue;
        const over = level === COURT ? z < 160 && !inWell(x + 1, z + 1) : z >= 160;
        if (!over || (level === ROOF && cutting(x + 1, z + 1) && z < 164)) continue;
        if (level === ROOF && skylights.some(({ min: a, max: b }) => box(x + 1, z + 1, a, b)))
          continue;
        // Past the edge of the court the hollow is open to the sky.
        if (level === COURT && !within(courtEdge, x + 1, z + 1)) continue;
        const y = (u: number, v: number) => Math.min(level - 0.6, ceiling(u, v) ?? c);
        const p = (u: number, v: number): Vec3 => [u, y(u, v), v];
        m.within([x, z], () => {
          m.face(
            [p(x, z), p(x + 2, z), p(x + 2, z + 2), p(x, z + 2)],
            (x + z) % 4 ? tone.slate : tone.deep,
            [0.72],
          );
          const edge = (a: Vec2, b: Vec2, nx: number, nz: number) => {
            const next = ceiling(x + 1 + nx * 2, z + 1 + nz * 2);
            const gone =
              (level === COURT &&
                (inWell(x + 1 + nx * 2, z + 1 + nz * 2) ||
                  !within(courtEdge, x + 1 + nx * 2, z + 1 + nz * 2))) ||
              (level === ROOF &&
                skylights.some(({ min: s, max: t }) => box(x + 1 + nx * 2, z + 1 + nz * 2, s, t)));
            if (next !== null && !gone && Math.abs(next - c) < 2.2) return;
            m.face(
              [p(...a), [a[0], level + 0.02, a[1]], [b[0], level + 0.02, b[1]], p(...b)],
              tone.slate,
              [0.7, 0.95, 0.95, 0.7],
            );
          };
          edge([x, z], [x + 2, z], 0, -1);
          edge([x + 2, z + 2], [x, z + 2], 0, 1);
          edge([x, z + 2], [x, z], -1, 0);
          edge([x + 2, z], [x + 2, z + 2], 1, 0);
        });
      }
  }

  // The mouth of the channel, where it leaves the rock.
  for (const z of [96.4, 110.6]) m.block([174.6, 9, z], [2.2, 15, 1.4], tone.slate, { bevel: 0.2 });
  m.block([174.6, 11.8, 103.5], [2.2, 2.4, 6.2], tone.pale, { bevel: 0.2 });
  m.block([174.6, 19.1, 103.5], [1.7, 5, 6.2], tone.slate, { bevel: 0.1 });

  // A wall holds up the roof court, and is broken where the ways go through.
  for (const [from, to] of [
    [222, 265.6],
    [280.4, 300],
  ] as const) {
    const count = Math.round((to - from) / 4);
    for (let i = 0; i < count; i++) {
      const x = from + ((i + 0.5) * (to - from)) / count;
      m.block(
        [x, 28.6, 160.7],
        [(to - from) / count / 2 - 0.03, 5.6, 1.6],
        i % 2 ? tone.slate : 0x524d66,
      );
      m.block([x, 34.7, 160.3], [(to - from) / count / 2 - 0.02, 0.6, 0.5], tone.pale);
    }
  }
  // Walls of the open cutting down to the archive.
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const z = 146 + i * 3.4;
      const top = z > 158 ? 34.6 : 25;
      m.block(
        [273 + s * 6.4, (top + 11) / 2, z + 1.7],
        [1.5, (top - 11) / 2, 1.66],
        i % 2 ? tone.slate : 0x524d66,
      );
    }

  m.mark('city_ballast_spires');
  for (const fin of fins) raiseFin(m, fin, PAVED);
  for (const fin of roofFins) raiseFin(m, fin, ROOFED);
  m.mark(null);
  for (const fin of drownedFins) {
    raiseFin(m, fin, 0.6);
    const [x, z, long, deep, , yaw] = fin;
    // A terrace that has sunk, broken round the foot of the blade.
    m.block([x, -7, z], [long + 3.4, 6.7, deep + 3.2], tone.deep, { turn: yaw, bevel: 0.4 });
    m.block([x + 0.6, 0, z - 0.4], [long + 1.5, 0.75, deep + 1.4], tone.slate, {
      turn: yaw + 0.05,
      bevel: 0.12,
    });
  }
  m.mark('city_load_vector_glyphs');
  carve(m);
  m.mark('city_transit_alcoves');
  for (const { at, turn } of alcoves) alcove(m, at, turn);
  m.mark('city_first_stone');
  firstStone(m);
  m.mark(null);
  steps(m);
  return m.build('city-courts', services);
}

const roofStair = ways.find(({ id }) => id === 'roof_stair');
function onWayRoof(x: number, z: number): boolean {
  if (!roofStair) return false;
  const [away, level] = along(roofStair.at, x, z);
  return away < roofStair.half + 0.6 && level < ROOF - 0.6;
}
