import type { Vec3 } from '../../contracts';
import { along, Mason, type CityServices } from '../city/mason';
import { buildFooting } from './footing';
import {
  basin,
  conduit,
  controls,
  court,
  dock,
  dryChannel,
  gateway,
  hall,
  lip,
  loggia,
  plinth,
  slab,
  stairEast,
  stairNorth,
  stepsEast,
  stepsNorth,
  vault,
} from './plan';
import { ceiling, channel, marks, old, pick, pier, steps, wall, type Door } from './stone';

/** Where the eight piers of the court stand, with the angle that each of them faces in at. */
export const piers = Array.from({ length: 8 }, (_, i) => {
  // The way down is on the north side, so there is a gap there.
  const a = ((i + 0.5) / 8) * Math.PI * 2 - Math.PI / 2;
  return { a, high: [15.5, 13.2, 16.4, 12.4, 14.6, 16.8, 13.6, 15][i] ?? 14 };
});

/** The bottom of the shaft: paving, a ring of piers that lean in, and a round grating over a well. */
function buildCourt(m: Mason) {
  const [x, y, z] = court.at;
  // Wedges of paving in three rings.
  for (const [r0, r1, n] of [
    [2.75, 4.7, 9],
    [4.72, 6.8, 14],
    [6.82, 9.2, 20],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + 0.006;
      const a1 = ((i + 1) / n) * Math.PI * 2 - 0.006;
      const chance = pick(i, r0, 5);
      const lift = 0.05 * (chance - 0.5);
      const ring = (level: number, grow: number): Vec3[] =>
        [
          [r0 + grow, a0],
          [r1 - grow, a0],
          [r1 - grow, (a0 + a1) / 2],
          [r1 - grow, a1],
          [r0 + grow, a1],
          [r0 + grow, (a0 + a1) / 2],
        ].map(([r = 0, a = 0]) => [x + r * Math.cos(a), y + level, z + r * Math.sin(a)]);
      m.loft(
        [ring(-0.6, 0), ring(lift - 0.03, 0), ring(lift, 0.03)],
        [chance > 0.7 ? old.mid : old.floor],
      );
    }
  // Mortar under it, out to the rock, so that nothing grows up between the stones.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / 24) * Math.PI * 2) as [number, number];
    const p = (r: number, turn: number): Vec3 => [
      x + r * Math.cos(turn),
      y - 0.07,
      z + r * Math.sin(turn),
    ];
    m.face([p(2.6, a), p(2.6, b), p(9.5, b), p(9.5, a)], old.deep, [0.8], true);
  }
  m.mark('basin_subterranean_hum');
  // The kerb of the well.
  const kerb = 18;
  for (let i = 0; i < kerb; i++) {
    const a = ((i + 0.5) / kerb) * Math.PI * 2;
    m.block(
      [x + 2.52 * Math.cos(a), y + 0.02, z + 2.52 * Math.sin(a)],
      [0.24, 0.24, 0.42],
      i % 3 ? old.pale : old.alloy,
      { turn: -a, bevel: 0.05 },
    );
  }
  // Slats across it, close enough to walk on, with the dark showing between them.
  for (let i = -7; i <= 7; i++) {
    const v = i * 0.31;
    const half = Math.sqrt(Math.max(0, 2.32 ** 2 - v * v));
    if (half > 0.3)
      m.block([x, y + 0.05, z + v], [half, 0.07, 0.075], i % 2 ? old.alloy : 0x8c6a4c, {
        bevel: 0.02,
      });
  }
  for (const v of [-1.2, 1.2]) m.block([x + v, y - 0.09, z], [0.09, 0.08, 1.95], old.deep);
  m.mark('basin_split_blade_arches');
  for (const { a, high } of piers)
    pier(m, [x + 7.5 * Math.cos(a), y - 0.1, z + 7.5 * Math.sin(a)], {
      high,
      half: 0.95,
      deep: 0.5,
      turn: a + Math.PI,
      lean: high / 6,
    });
  m.mark(null);
}

/** The big square room. Living rock comes up through the middle of its floor. */
function buildHall(m: Mason) {
  const [x, y, z] = slab.at;
  const { min, max } = hall;
  const doors: Door[] = [
    {
      in: 'south',
      from: -160 - stairNorth.half,
      to: -160 + stairNorth.half,
      low: y,
      high: y + 3.5,
    },
    { in: 'east', from: -71.2, to: -67.6, low: y, high: y + 3.3 },
    { in: 'north', from: loggia.min[0] + 1, to: loggia.max[0] - 1, low: y, high: y + 4.4 },
  ];
  for (const side of ['north', 'south', 'east', 'west'] as const) wall(m, hall, side, doors);
  ceiling(m, hall);
  const paving = { size: 1, colours: [old.floor, 0x566164, 0x6a7575] };
  // The floor of the room without a wall comes in as far as this.
  const from = loggia.max[2] + 1;
  m.floor(
    [min[0], from],
    [max[0], max[2]],
    y,
    (u, v) =>
      Math.min(
        // As far as the middle of the kerb.
        Math.hypot(u - x, v - z) - slab.r - 0.12,
        along(dryChannel, u, v)[0] - 0.56,
        Math.max(Math.abs(u - x) - 0.56, v - z),
      ),
    paving,
  );
  for (const [u0, u1] of [
    [min[0], loggia.min[0]],
    [loggia.max[0], max[0]],
  ] as const)
    m.floor([u0, min[2]], [u1, from], y, () => true, paving);
  m.mark('basin_hollow_sounding');
  // A kerb round the bare rock, cut into twelve.
  for (let i = 0; i < 12; i++) {
    const [a, b] = [i + 0.004, i + 0.996].map((k) => (k / 12) * Math.PI * 2) as [number, number];
    const ring = (h: number, by: number) =>
      (
        [
          [-0.24 + by, a],
          [0.24 - by, a],
          [0.24 - by, b],
          [-0.24 + by, b],
        ] as const
      ).map(([out, turn]): Vec3 => {
        const r = slab.r + 0.24 + out;
        return [x + r * Math.cos(turn), y + h, z + r * Math.sin(turn)];
      });
    m.loft([ring(-0.18, 0), ring(0.18, 0), ring(0.22, 0.04)], [i % 4 === 1 ? old.alloy : old.pale]);
  }
  // The rock itself, polished by something heavy that was set down on it over and over.
  m.post([x, y - 0.7, z], slab.r + 0.12, slab.r + 0.02, 0.72, 0x3f474d, 24);
  for (const [r, w] of [
    [2.6, 0.03],
    [1.75, 0.03],
    [0.88, 0.05],
  ] as const)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const b = ((i + 1) / 24) * Math.PI * 2;
      m.beam(
        [x + r * Math.cos(a), y + 0.03, z + r * Math.sin(a)],
        [x + r * Math.cos(b), y + 0.03, z + r * Math.sin(b)],
        w,
        0.03,
        old.bright,
        { loose: true },
      );
    }
  m.mark(null);
  // Four piers carry the roof.
  for (const [u, v] of [
    [-7.4, -6.8],
    [7.4, -6.8],
    [-7.4, 6.4],
    [7.4, 6.4],
  ] as const) {
    m.block([x + u, y + 0.5, z + v], [0.95, 0.55, 0.95], old.deep, { bevel: 0.08 });
    m.block(
      [x + u, (y + max[1]) / 2 + 0.4, z + v],
      [0.66, (max[1] - y) / 2 - 0.6, 0.66],
      old.slate,
      {
        taper: 0.08,
        bevel: 0.02,
      },
    );
    m.block([x + u, y + 1.24, z + v], [0.74, 0.05, 0.74], old.alloy, { bevel: 0.01 });
    m.block([x + u, max[1] - 0.52, z + v], [1, 0.22, 1], old.pale, { bevel: 0.06 });
  }
  // Racks along the west wall. Nothing on them any more but dust and a few lengths of bar.
  for (const v of [-9, -5.2, -1.4, 2.4, 6.2]) {
    m.block([min[0] + 0.75, y + 0.55, z + v], [0.55, 0.06, 1.5], old.mid);
    m.block([min[0] + 0.75, y + 1.35, z + v], [0.55, 0.06, 1.5], old.mid);
    for (const w of [-1.4, 1.4])
      m.block([min[0] + 0.75, y + 0.85, z + v + w], [0.5, 0.85, 0.08], old.deep);
    if (pick(v, 1, 2) > 0.35)
      m.rod(
        [min[0] + 0.7, y + 0.66, z + v - 1],
        [min[0] + 0.85, y + 0.66, z + v + 0.6],
        0.05,
        old.alloy,
      );
  }
}

function buildChannels(m: Mason) {
  const [x, y, z] = slab.at;
  m.mark('basin_dry_channels');
  // North to the edge over the sea, and round to the stair and down beside it to the dock.
  channel(m, [
    [x, y - 0.08, z - slab.r - 0.2],
    [x, y - 0.12, loggia.min[2] + 0.2],
  ]);
  channel(m, dryChannel);
  m.mark(null);
}

/** The steps to the dock, and the floors at their head and at their foot. */
function buildStairEast(m: Mason) {
  steps(m, stepsEast.at, stepsEast.half);
  const beside = (u: number, v: number) => along(dryChannel, u, v)[0] - 0.56;
  const look = { size: 1, colours: [old.floor, 0x566164, 0x6a7575] };
  m.floor([-148, -72.4], [-142, -67.4], 5, beside, look);
  m.floor([-147, -59.4], [-142, -53.4], dock.min[1] + 0.12, beside, look);
}

/** The room with no fourth wall. A marker near the edge has a sight cut through it. */
function buildLoggia(m: Mason) {
  const { min, max } = loggia;
  const y = min[1];
  buildFooting(m);
  wall(m, loggia, 'east');
  wall(m, loggia, 'west');
  ceiling(m, loggia);
  m.floor(
    [min[0], min[2] - 1],
    [max[0], max[2] + 1],
    y,
    (u, v) => Math.max(Math.abs(u + 160) - 0.56, min[2] + 0.4 - v),
    { size: 1, deep: 0.5, colours: [old.floor, 0x566164, 0x6a7575] },
  );
  // A parapet, broken in the middle where the water used to leave.
  for (const [a, b] of [
    [min[0], -161],
    [-159, max[0]],
  ] as const)
    m.block([(a + b) / 2, y + 0.42, min[2] - 0.7], [(b - a) / 2, 0.42, 0.24], old.pale, {
      bevel: 0.07,
    });
  for (const u of [min[0] + 0.9, max[0] - 0.9])
    pier(m, [u, y, min[2] + 0.4], { high: 4.6, half: 0.6, deep: 0.4, turn: Math.PI / 2, lean: 0 });
  const [px, pz] = [-156.6, min[2] + 2.2];
  m.mark('basin_northern_rim_datum');
  m.block([px, y + 0.5, pz], [0.62, 0.55, 0.5], old.deep, { taper: 0.1 });
  for (const s of [-1, 1])
    m.block([px + s * 0.34, y + 1.36, pz], [0.24, 0.36, 0.42], old.mid, { bevel: 0.04 });
  marks(m, [px, y + 0.56, pz + 0.49], 0, 0.8);
  m.mark(null);
}

/** Water inside the rock, with a quay round three sides of it. */
function buildDock(m: Mason) {
  const { min, max } = dock;
  const y = min[1];
  const doors: Door[] = [
    // The foot of the stair, and the low way to the well.
    { in: 'west', from: stairEast.to[2] + 1.4, to: stairEast.to[2] + 4.6, low: y, high: y + 3 },
    { in: 'west', from: -50.6, to: -48.2, low: y, high: y + 2.4 },
    { in: 'north', from: gateway.from, to: gateway.to, low: y - 9, high: gateway.top },
  ];
  for (const side of ['north', 'south', 'east', 'west'] as const) wall(m, dock, side, doors);
  ceiling(m, dock);
  m.floor(
    [min[0], min[2]],
    [max[0], max[2]],
    y + 0.12,
    (u, v) =>
      Math.min(
        Math.max(basin.min[0] - u, u - basin.max[0], v - basin.min[1]),
        along(dryChannel, u, v)[0] - 0.56,
      ),
    { size: 1, deep: 0.7, colours: [old.floor, 0x515c60, 0x667171] },
  );
  // The faces of the quay go straight down to the bed, course under course.
  const water = {
    min: [basin.min[0], basin.bed, basin.max[1]] as Vec3,
    max: [basin.max[0], y - 0.42, basin.min[1]] as Vec3,
  };
  const { gate, half } = conduit;
  const under: Door[] = [
    {
      in: 'east',
      from: gate[2] - half,
      to: gate[2] + half,
      low: gate[1] - half,
      high: gate[1] + half,
    },
    { in: 'west', from: -59, to: -55, low: -7, high: -3 },
    // Its frame is that of the wall over it.
    { in: 'north', from: gateway.from, to: gateway.to, low: -9, high: 3, plain: true },
  ];
  for (const side of ['south', 'east', 'west', 'north'] as const)
    wall(m, water, side, under, { thick: 0.3 });
  // Steps down into the water at the south-west corner, on a pier of their own.
  steps(
    m,
    [
      [basin.min[0], y + 0.12, -53.92],
      [basin.min[0] + 6.8, -2.6, -53.92],
    ],
    0.92,
    { foot: 4.4 },
  );
  // Bollards, and a line of metal along the lip that has not aged a day.
  for (const u of [-133, -124.6, -120])
    m.post([u, y + 0.1, basin.min[1] + 0.7], 0.2, 0.28, 0.6, old.deep, 8);
  m.mark('basin_uncorroded_alloy');
  m.beam(
    [basin.min[0], y + 0.13, basin.min[1] + 0.06],
    [basin.max[0], y + 0.13, basin.min[1] + 0.06],
    0.16,
    0.07,
    0xd9a878,
    { loose: true },
  );
  m.block([lip[0], y + 0.14, lip[2] + 0.1], [0.5, 0.05, 0.2], old.bright, { loose: true });
  m.mark(null);
  // The way out, framed twice.
  for (const v of [gateway.z[0], gateway.z[0] + 5]) {
    for (const u of [gateway.from, gateway.to])
      m.block([u, -1, v], [0.6, 7.4, 0.8], old.slate, { bevel: 0.08 });
    m.block([(gateway.from + gateway.to) / 2, gateway.top + 0.3, v], [7.2, 0.6, 0.9], old.pale, {
      bevel: 0.1,
    });
  }
  // A plinth with bars and points cut into it, in the corner by the low way.
  const [px, , pz] = plinth;
  m.mark('basin_coastal_glyphs');
  m.block([px, y + 0.6, pz], [0.72, 0.55, 0.42], old.deep, { bevel: 0.05 });
  m.block([px, y + 1.2, pz], [0.8, 0.07, 0.5], old.pale, { bevel: 0.03 });
  marks(m, [px, y + 0.72, pz + 0.43], 0, 0.95);
  m.mark(null);
  // The plate that the three pillars stand on.
  m.block([controls[0], y + 0.08, controls[2] + 0.4], [2.6, 0.1, 1.3], old.deep, { bevel: 0.04 });
  // Empty cradles along the south wall, for something long and narrow.
  for (const u of [-137, -121.5])
    for (const w of [-1.3, 1.3]) {
      m.block([u + w, y + 0.5, max[2] - 1.5], [0.18, 0.5, 0.9], old.mid);
      m.block([u + w, y + 1.02, max[2] - 1.5], [0.24, 0.05, 0.95], old.alloy, { bevel: 0.01 });
    }
}

/** The lining of the well, in rings from the bottom up: from and to, over the floor of the vault. */
const wellRings = [
  [-9.6, -5.5],
  [-5.5, -1.2],
  [5.6, 7.4],
  [7.4, 9.2],
  [9.2, court.at[1] - vault.at[1] - 0.2],
] as const;

/** The low room at the foot of the well. */
function buildVault(m: Mason) {
  const [x, y, z] = vault.at;
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.5) / 22) * Math.PI * 2;
    const chance = pick(i, 7, 7);
    m.block(
      [x + 3.5 * Math.cos(a), y - 0.05, z + 3.5 * Math.sin(a)],
      [0.95, 0.2 + 0.04 * chance, 0.52],
      chance > 0.7 ? old.pale : old.floor,
      { turn: -a, bevel: 0.04 },
    );
  }
  // Ribs come up the walls and meet round the mouth above.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const p = (r: number, h: number): Vec3 => [x + r * Math.cos(a), y + h, z + r * Math.sin(a)];
    m.beam(p(5.7, -0.2), p(5.5, 3), 0.44, 0.5, old.slate);
    m.beam(p(5.5, 2.9), p(4.3, 5), 0.42, 0.46, old.slate);
    m.beam(p(4.4, 4.9), p(2.7, 6.1), 0.4, 0.42, old.mid);
  }
  // The well goes on up to the court as a smooth tube, and down to the water under the dock.
  const n = 16;
  for (const [low, high] of wellRings)
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      // The way through to the dock leaves at the bottom.
      if (low === wellRings[0][0] && Math.cos((a0 + a1) / 2 + 0.6) > 0.62) continue;
      // Under the floor the rock comes closer.
      const r = court.well + (low < 0 ? -0.04 : 0.12);
      const p = (a: number, h: number): Vec3 => [x + r * Math.cos(a), y + h, z + r * Math.sin(a)];
      m.within([x, z], () => {
        // It is seen from inside.
        m.face(
          [p(a0, low), p(a1, low), p(a1, high), p(a0, high)],
          pick(i, low, 3) > 0.5 ? old.slate : old.mid,
          [0.75, 0.75, 0.95, 0.95],
        );
      });
    }
}

/** Everything that stands or lies still in the headland. */
export function buildCollar(services: CityServices): () => void {
  const m = new Mason();
  buildCourt(m);
  // Down from the paving of the court.
  steps(m, stepsNorth.at, stepsNorth.half);
  buildHall(m);
  buildChannels(m);
  buildLoggia(m);
  buildStairEast(m);
  buildDock(m);
  buildVault(m);
  return m.build('collar', services);
}
