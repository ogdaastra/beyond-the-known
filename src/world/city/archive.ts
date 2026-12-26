import type { Vec3 } from '../../contracts';
import { skylights } from './courts';
import { Mason, stone, tone, type CityServices } from './mason';
import { archive, ROOF } from './plan';

const { floor, ceiling, min, max, vault } = archive;
const [x0, z0] = min;
const [x1, z1] = max;

/** Where each thing in the archive stands, for the records and for whoever reads them. */
export const archiveSites = {
  racks: [255.6, floor, 173] as Vec3,
  strata: [278, floor, 193.6] as Vec3,
  sounding: [296, floor, 184] as Vec3,
  deepest: [286, floor, 214] as Vec3,
  seal: [265.9, floor, vault.door] as Vec3,
  ledger: [258, floor, 214.5] as Vec3,
} as const;

/** Stone cylinders lying in a frame. Each one is dark for a hand's length, and pale at the end. */
function rack(m: Mason, [x, y, z]: Vec3, turn: number, seed: number) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (u: number, h: number, v: number): Vec3 => [
    x + u * cos + v * sin,
    y + h,
    z - u * sin + v * cos,
  ];
  for (const s of [-1, 1]) m.block(at(0, 1.75, s * 1.95), [0.55, 1.75, 0.14], tone.slate, { turn });
  for (let shelf = 0; shelf < 5; shelf++) {
    const h = 0.28 + shelf * 0.68;
    m.block(at(0, h, 0), [0.52, 0.06, 1.85], tone.pale, { turn });
    for (let i = 0; i < 9; i++) {
      const n = Math.sin(seed * 31 + shelf * 7.3 + i * 13.7) * 43758.5;
      const pick = n - Math.floor(n);
      if (pick < 0.12) continue;
      const v = -1.6 + i * 0.4;
      const split = 0.02 + pick * 0.3;
      const lift = h + 0.2;
      m.rod(at(-0.62, lift, v), at(split, lift, v), 0.135, pick > 0.5 ? tone.basalt : 0x474257);
      m.rod(at(split, lift, v), at(split + 0.12, lift, v), 0.137, 0x8d6a5c);
      m.rod(at(split + 0.12, lift, v), at(0.62, lift, v), 0.132, tone.bone);
      m.block(at(0.56, h + 0.02, v), [0.02, 0.05, 0.12], tone.alloy, {
        turn,
        loose: true,
        bevel: 0,
      });
    }
  }
  m.block(at(0, 3.62, 0), [0.7, 0.14, 2.2], tone.slate, { turn });
}

export function buildArchive(services: CityServices): () => void {
  const m = new Mason();
  const glow = new Mason();
  const tall = (ceiling - floor) / 2;
  const mid = (ceiling + floor) / 2;
  const plain = [tone.slate, 0x524d66, 0x5f5975] as const;

  m.floor([x0, z0], [x1, z1], floor + 0.1, () => true, { colours: [0x5d5870, 0x676179, 0x544f66] });

  // The lining: tall stones on all four sides, with two doors.
  const lining = (
    from: number,
    to: number,
    side: 'n' | 's' | 'w' | 'e',
    gap?: readonly [number, number, number],
  ) => {
    const count = Math.round((to - from) / 3.6);
    for (let i = 0; i < count; i++) {
      const c = from + ((i + 0.5) * (to - from)) / count;
      const half = (to - from) / count / 2 - 0.025;
      const over = gap && c + half > gap[0] && c - half < gap[1] ? gap[2] : 0;
      const h = tall - over / 2;
      const y = mid + over / 2;
      const [x, z, a, b] =
        side === 'n'
          ? [c, z0 - 0.25, half, 0.55]
          : side === 's'
            ? [c, z1 + 0.25, half, 0.55]
            : side === 'w'
              ? [x0 - 0.25, c, 0.55, half]
              : [x1 + 0.25, c, 0.55, half];
      m.block([x, y, z], [a, h, b], plain[i % 3] ?? tone.slate, { bevel: 0 });
      const inward =
        side === 'n'
          ? [0, 0.62]
          : side === 's'
            ? [0, -0.62]
            : side === 'w'
              ? [0.62, 0]
              : [-0.62, 0];
      for (const level of [6.2, 11.4])
        m.block(
          [x + (inward[0] ?? 0), floor + level + (inward[0] ? 0.012 : 0), z + (inward[1] ?? 0)],
          [
            side === 'n' || side === 's' ? half + 0.02 : 0.1,
            0.1,
            side === 'n' || side === 's' ? 0.1 : half + 0.02,
          ],
          tone.alloy,
          { bevel: 0.02, loose: true },
        );
    }
  };
  lining(x0, x1, 'n', [269.4, 276.6, 5.8]);
  lining(x0, x1, 's');
  lining(z0, z1, 'w', [183.6, 188.4, 4.2]);
  lining(z0, z1, 'e');
  // Door frames.
  for (const s of [-1, 1]) {
    m.block([273 + s * 3.9, floor + 3, 165.2], [0.55, 3, 1.3], tone.pale);
    m.block([251.4, floor + 2.1, 186 + s * 2.7], [1.2, 2.1, 0.45], tone.pale);
  }
  m.block([273, floor + 6.3, 165.2], [4.45, 0.55, 1.3], tone.pale);
  m.block([251.4, floor + 4.5, 186], [1.2, 0.4, 3.15], tone.pale);
  m.block([273, 27.5, 164], [5.2, 7.2, 0.6], tone.slate);

  // Square piers carry the roof and keep clear of the slots of daylight.
  for (const x of [257, 271, 289, 304])
    for (const z of [178, 192, 206, 218]) {
      if (x === 257 && z > 200) continue;
      if (x === 271 && z === 192) continue;
      const ring = (y: number, w: number): Vec3[] => [
        [x - w, y, z - w],
        [x - w, y, z + w],
        [x + w, y, z + w],
        [x + w, y, z - w],
      ];
      m.loft(
        [
          ring(floor, 1.15),
          ring(floor + 1.1, 1.15),
          ring(floor + 1.3, 0.85),
          ring(floor + 8.6, 0.72),
          ring(floor + 8.9, 0.82),
          ring(floor + 9.2, 0.82),
          ring(ceiling - 1.8, 0.75),
          ring(ceiling, 1.9),
        ],
        [tone.deep, tone.pale, tone.slate, tone.alloy, tone.alloy, tone.slate, tone.pale],
      );
    }

  // Bars across the slots: daylight comes down, and nobody else does.
  for (const { min: a, max: b } of skylights) {
    const wide = (b[0] - a[0]) / 2;
    const long = (b[1] - a[1]) / 2;
    const x = a[0] + wide;
    const z = a[1] + long;
    for (const s of [-1, 1]) {
      m.block([x + s * (wide + 0.25), ROOF + 0.35, z], [0.4, 0.5, long + 0.6], tone.pale);
      m.block([x, ROOF + 0.35, z + s * (long + 0.25)], [wide, 0.5, 0.4], tone.pale);
    }
    for (let k = -long + 0.45; k < long; k += 0.86)
      m.block([x, ROOF + 0.1, z + k], [wide + 0.1, 0.16, 0.17], tone.alloy);
  }

  m.mark('city_shallow_basalt_cores');
  for (const [i, z] of [170.4, 174.8, 179.2].entries()) rack(m, [253.4, floor + 0.1, z], 0, i + 1);
  for (const [i, x] of [293, 297.4, 301.8].entries())
    rack(m, [x, floor + 0.1, 220.3], Math.PI / 2, i + 11);
  for (const [i, z] of [170.4, 174.8, 197.4, 201.8].entries())
    rack(m, [306.5, floor + 0.1, z], Math.PI, i + 21);
  for (const [i, x] of [261, 265.4, 284.6].entries())
    rack(m, [x, floor + 0.1, 168], -Math.PI / 2, i + 31);

  m.mark('city_layered_masonry_blanket');
  // The cutaway: rough rock at the foot, and five courses on it, each dressed by other hands.
  const [sx, , sz] = archiveSites.strata;
  const z = sz + 2.6;
  for (let i = 0; i < 9; i++) {
    const h = 1.5 + 0.5 * Math.sin(i * 2.3);
    m.block(
      [sx - 6.6 + i * 1.65, floor + h / 2, z + 0.12 * Math.sin(i * 5)],
      [0.9, h / 2 + 0.1, 1.5 + 0.12 * Math.cos(i * 3)],
      i % 2 ? tone.basalt : 0x393548,
      { turn: 0.06 * Math.sin(i * 7), bevel: 0.18 },
    );
  }
  const eras = [
    { rise: 2.1, length: 2.9, colour: 0x4a4459 },
    { rise: 1.6, length: 1.7, colour: 0x6b5a63 },
    { rise: 1.9, length: 2.3, colour: 0x736d86 },
    { rise: 1.3, length: 1.2, colour: 0x8b7f79 },
    { rise: 1.8, length: 3.6, colour: 0x9a93a5 },
  ] as const;
  let level = floor + 1.7;
  eras.forEach(({ rise, length, colour }, era) => {
    const count = Math.round(14.6 / length);
    for (let i = 0; i < count; i++)
      m.block(
        [sx - 7.3 + ((i + 0.5) * 14.6) / count, level + rise / 2, z],
        [14.6 / count / 2 - 0.02, rise / 2, 1.45 - era * 0.05],
        colour,
        { bevel: 0.05 },
      );
    level += rise;
    m.block([sx, level + 0.03, z], [7.35, 0.05, 1.52 - era * 0.05], tone.alloy, {
      bevel: 0,
      loose: true,
    });
    level += 0.06;
  });

  m.mark('city_deep_void_sounding');
  // The sounding spire stands in its own ring, under the longest slot.
  const [px, , pz] = archiveSites.sounding;
  m.post([px, floor + 0.05, pz], 2.1, 1.9, 0.35, tone.pale, 12);
  m.post([px, floor + 0.4, pz], 0.62, 0.42, 1.1, tone.slate, 6);
  m.post([px, floor + 1.5, pz], 0.4, 0.07, 9.4, tone.alloy, 6);
  for (const [h, r] of [
    [3.1, 1.25],
    [4.6, 1],
    [6.1, 0.76],
    [7.6, 0.54],
  ] as const)
    for (let i = 0; i < 16; i++) {
      const p = (k: number): Vec3 => [
        px + r * Math.cos((k * Math.PI) / 8),
        floor + h,
        pz + r * Math.sin((k * Math.PI) / 8),
      ];
      m.rod(p(i), p(i + 1), 0.05, tone.bright, { sides: 5 });
    }

  m.mark('city_pre_basalt_crystal_core');
  glow.mark('city_pre_basalt_crystal_core');
  // The longest core hangs upright in a cradle. Its lower end lets the light through.
  const [cx, , cz] = archiveSites.deepest;
  m.block([cx, floor + 0.3, cz], [1.5, 0.3, 1.5], tone.slate);
  for (const s of [-1, 1])
    m.block([cx + s * 1.1, floor + 5.2, cz + 0.5], [0.16, 4.8, 0.2], tone.alloy);
  m.block([cx, floor + 10, cz + 0.4], [1.4, 0.2, 0.34], tone.alloy);
  const bands = [
    [9.8, 7.9, tone.basalt],
    [7.9, 5.2, 0x3d394c],
    [5.2, 3.1, tone.basalt],
    [3.1, 2.9, 0x8d6a5c],
  ] as const;
  for (const [a, b, colour] of bands)
    m.rod([cx, floor + b, cz], [cx, floor + a, cz], 0.36, colour, { sides: 12, loose: false });
  for (const h of [4, 6.6, 8.8]) m.block([cx, floor + h, cz + 0.2], [1.1, 0.1, 0.3], tone.bright);
  glow.rod([cx, floor + 0.85, cz], [cx, floor + 2.9, cz], 0.35, 0xffdcc0, { sides: 12 });
  glow.rod([cx, floor + 0.6, cz], [cx, floor + 0.85, cz], 0.2, 0xffc9a0, { sides: 12 });

  m.mark(null);
  // The inner room, and nothing in the walls of it but the door.
  const [vx0, vz0] = vault.min;
  const [vx1, vz1] = vault.max;
  const high = 6.4;
  const vx = (vx0 + vx1) / 2;
  const vz = (vz0 + vz1) / 2;
  m.block([vx, floor + high / 2, vz0], [(vx1 - vx0) / 2 + 0.5, high / 2, 0.5], 0x6b6480);
  for (const [a, b] of [
    [vz0 + 0.5, vault.door - 1.75],
    [vault.door + 1.75, vz1],
  ] as const)
    m.block([vx1, floor + high / 2, (a + b) / 2], [0.5, high / 2, (b - a) / 2], 0x6b6480);
  m.block([vx1, floor + 5.2, vault.door], [0.5, 1.2, 1.75], 0x6b6480);
  m.block(
    [vx, floor + high + 0.3, vz],
    [(vx1 - vx0) / 2 + 0.9, 0.32, (vz1 - vz0) / 2 + 0.7],
    tone.pale,
  );
  m.mark('city_archive_closure_seal');
  for (const s of [-1, 1])
    m.block([vx1 + 0.55, floor + 2.1, vault.door + s * 1.95], [0.16, 2.1, 0.2], tone.alloy);
  m.block([vx1 + 0.55, floor + 4.3, vault.door], [0.16, 0.14, 2.15], tone.alloy);

  m.mark('city_vault_ledger');
  // Plates in a row, each lower than the one before, and the last one resting on a disc.
  const [lx, , lz] = archiveSites.ledger;
  m.post([lx - 4, floor + 0.1, lz], 1.5, 1.4, 0.3, tone.pale, 24);
  for (let i = 0; i < 9; i++) {
    const y = floor + 5.2 - i * 0.58;
    const x = lx + 3.2 - i * 0.86;
    m.block([x, y, lz], [0.36, 0.05, 0.95], i % 2 ? tone.bright : tone.alloy, { bevel: 0.015 });
    for (const s of [-1, 1])
      m.rod([x, y, lz + s * 0.8], [x, floor + high, lz + s * 0.8], 0.018, tone.alloy, { sides: 4 });
  }
  for (const s of [-1, 1]) {
    m.block([lx, floor + 0.55, lz + s * 4.6], [3.4, 0.55, 0.7], tone.slate);
    for (let i = 0; i < 6; i++)
      m.block([lx - 2.7 + i * 1.08, floor + 1.16, lz + s * 4.6], [0.34, 0.08, 0.42], tone.alloy);
  }

  const lit = stone(0xc98f63);
  const done = m.build('city-archive', services);
  const dim = glow.build('city-archive-core', services, lit);
  return () => {
    dim();
    done();
  };
}
