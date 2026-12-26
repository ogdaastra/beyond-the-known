import type { Vec2, Vec3 } from '../../../src/contracts';
import {
  archive,
  archiveStair,
  backWay,
  cistern,
  cisternWay,
  COURT,
  courtEdge,
  crest,
  incline,
  leeFields,
  poolCourt,
  quay,
  quayStair,
  ROOF,
  roofEdge,
  undercroft,
  ways,
  type Way,
} from '../../../src/world/city/plan';
import { traced } from '../../../src/world/city/stair';
import { clamp, noise, rough, smooth } from '../noise';
import {
  blob,
  bore,
  causeway,
  chamber,
  cutting,
  mesa,
  outline,
  passage,
  shaft,
  type P2,
  type Piece,
  type Step,
} from '../shapes';
import { climber } from './climbs';
import { fallen, stack } from './parts';

/**
 * The high ground in the east. The survey of the city says where every level place has to be, so
 * those are kept to the centimetre and all the rock between and below them is free.
 *
 * Reasons to go under it and round it: a sea cave that runs below the courts, a cove on the north
 * side that cannot be seen from above, a ledge round the crest, and fields out of the wind.
 */

const { min, max, abs, hypot } = Math;

/** The nearest point of a way: how far off it is, and its level there. */
function along({ at }: Pick<Way, 'at'>, x: number, z: number): [away: number, y: number] {
  let away = Infinity;
  let level = 0;
  for (let i = 1; i < at.length; i++) {
    const [ax, ay, az] = at[i - 1] ?? [0, 0, 0];
    const [bx, by, bz] = at[i] ?? [0, 0, 0];
    const dx = bx - ax,
      dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz);
    if (off < away) {
      away = off;
      level = ay + (by - ay) * t;
    }
  }
  return [away, level];
}
const box = ([x0, z0]: Vec2, [x1, z1]: Vec2, x: number, z: number) =>
  max(x0 - x, x - x1, z0 - z, z - z1);
/** Smooth noise from -1 to 1, one bump for every `size` metres. */
const bumps = (x: number, z: number, size: number) => 1.5 * noise(x / size, size, z / size);

/** The rock of the crest, before any path is cut in it. */
function massif(x: number, z: number): number {
  const spine: readonly (readonly [Vec3, number])[] = [
    [crest.gallery.at, crest.gallery.r],
    [crest.dome.at, crest.dome.r],
    [crest.prism.at, crest.prism.r],
    [crest.array.at, crest.array.r],
  ];
  const lump = 3.4 * bumps(x, z, 17) + 1.2 * bumps(x + 40, z, 6);
  let top = -Infinity;
  for (let i = 1; i < spine.length; i++) {
    const [[ax, ay, az], ar] = spine[i - 1] ?? [[0, 0, 0], 0];
    const [[bx, by, bz], br] = spine[i] ?? [[0, 0, 0], 0];
    const dx = bx - ax,
      dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz) - (ar + (br - ar) * t);
    const out = max(0, off + lump * smooth(off, 0, 6));
    // Broken shelves in the rock, and sheer faces to the sea.
    const steep = 2.3 + 1.3 * smooth(x, 340, 366);
    const drop = out * steep;
    const step = 13 + 3 * noise(x / 40, 2, z / 40);
    const part = drop / step - Math.floor(drop / step);
    const shelved = (Math.floor(drop / step) + smooth(part, 0.16, 0.84)) * step;
    top = max(top, ay + (by - ay) * t - (drop + (shelved - drop) * smooth(drop, 2, 10) * 0.8));
  }
  return top;
}

/** Open ground at the foot of the crest. Without it there is a gully here with no way out. */
const apron: readonly Vec2[] = [
  [256, 14],
  [274, 14],
  [284, 38],
  [286, 72],
  [278, 106],
  [252, 106],
];

/** Metres above the sea at any point of the city. */
export function height(x: number, z: number): number {
  const crag = 1.5 * bumps(x, z, 8) + 0.8 * bumps(x, z + 90, 3.6);
  // The sea bed, deeper towards the open side.
  let y = -11.5 + 1.8 * rough(x / 27, 31, z / 27) + 0.5 * bumps(x, z, 6);
  y -= 5 * smooth(max(x - 366, z - 244, -z - 14), 0, 60);
  /** A tableland with broken sides that go down at `steep`. */
  const mesaAt = (level: number, off: number, steep: number, wild = 1) => {
    if (off <= 0) y = max(y, level);
    else y = max(y, level - max(0, off + crag * wild * smooth(off, 0, 4)) * steep);
  };
  mesaAt(COURT, outline(courtEdge, x, z), 9);
  mesaAt(COURT - 0.6, outline(apron, x, z), 4.6);
  mesaAt(ROOF, outline(roofEdge, x, z), 8);
  for (const { level, edge } of leeFields) mesaAt(level, outline(edge, x, z), 2.4, 0.6);
  y = max(y, massif(x, z));
  // The rock already climbs towards the prism here, and the dome stands on a level floor.
  const { at: floorAt, r } = crest.dome;
  const rim = hypot(x - floorAt[0], z - floorAt[2]) - r + 1;
  y = floorAt[1] + (y - floorAt[1]) * smooth(rim, 0, 4);
  // The fields are not paved. They roll a little.
  if (x > 316 && z > 140) y += 0.5 * bumps(x, z, 13) * smooth(y, 1, 4);

  for (const way of ways) {
    // Under a stair it lies a hand lower, so that no rock comes through the steps.
    if (way.stepped && box(...traced(way).box, x, z) > way.half + 5) continue;
    const [away, on] = way.stepped ? traced(way).near(x, z) : along(way, x, z);
    const level = way.stepped ? on - 0.2 : on;
    const off = away - way.half;
    if (off < 5) y = level + (y - level) * smooth(off, 0, 5) ** 1.5;
  }

  // The rail to the crest runs in a slot of its own.
  const slot = abs(z - incline.foot[2]) - incline.half - 0.6;
  if (x > 250 && x < incline.head[0] + incline.half - 0.3)
    y = min(y, max(COURT, COURT + 2.26 * (x - 259.6)) + max(0, slot) * 9);

  // Everything below here is cut out of the finished ground, and most of it is roofed with stone.
  const cut = (level: number, off: number, steep = 14) => {
    y = min(y, level + max(0, off) * steep);
  };
  // Its paving is laid on this.
  cut(poolCourt.floor - 0.6, box(poolCourt.min, poolCourt.max, x, z), 0.6);
  for (const way of [undercroft, cisternWay]) {
    const [away, level] = along(way, x, z);
    cut(level, away - way.half);
  }
  for (const stair of [backWay, quayStair, archiveStair]) {
    const [away, level] = traced(stair).near(x, z);
    cut(level - 0.3, away - stair.half);
  }
  cut(cistern.at[1], hypot(x - cistern.at[0], z - cistern.at[2]) - cistern.half);
  cut(quay.at[1], max(abs(x - quay.at[0]), abs(z - quay.at[2])) - quay.half);
  cut(archive.floor, box(archive.min, archive.max, x, z));
  return y;
}

/** Dressed stone lines these places, so the rock behind it stays where the survey put it. */
export function bare(x: number, z: number): number {
  let off = box(archive.min, archive.max, x, z);
  off = min(off, box(poolCourt.min, poolCourt.max, x, z));
  off = min(off, max(abs(x - quay.at[0]), abs(z - quay.at[2])) - quay.half);
  off = min(off, hypot(x - cistern.at[0], z - cistern.at[2]) - cistern.half);
  for (const way of [undercroft, backWay, archive.way, cisternWay, ...ways])
    off = min(off, along(way, x, z)[0] - way.half);
  if (x > 250 && x < incline.head[0] + 4)
    off = min(off, abs(z - incline.foot[2]) - incline.half - 0.6);
  for (const { at, r } of Object.values(crest)) off = min(off, hypot(x - at[0], z - at[2]) - r);
  return -(1 - smooth(off, 1.5, 6));
}

/** The same outline, moved outwards. */
function wider(edge: readonly Vec2[], by: number): P2[] {
  const cx = edge.reduce((sum, [x]) => sum + x, 0) / edge.length,
    cz = edge.reduce((sum, [, z]) => sum + z, 0) / edge.length;
  return edge.map(([x, z]) => {
    const d = hypot(x - cx, z - cz) || 1;
    return [x + ((x - cx) / d) * by, z + ((z - cz) / d) * by];
  });
}
/** The corners of a stair, with a few more where it turns. */
const turning = (way: Way): Way => {
  const { spots } = traced(way);
  return {
    ...way,
    at: spots
      .filter(({ way: [x, z], s }, i) => {
        const [last, next] = [spots[i - 1], spots[i + 1]];
        if (!last || !next) return true;
        const bends = hypot(next.way[0] - x, next.way[1] - z) > 0.01;
        return s - last.s > 0.01 && (i % 4 === 0 || !bends);
      })
      // As deep as the ground has been cut under it.
      .map(({ at: [x, y, z] }) => [x, y - 0.28, z]),
  };
};
/** Clears the air over a way that is already level, and leaves the way itself alone. */
const clear = ({ at, half }: Way, lean = 0.25): Piece =>
  cutting(
    at.map(([x, y, z]): Step => [x, y - 0.02, z, half + 0.3]),
    { lean, wild: 0, top: 70 },
  );

/** A square hole from its floor to the open air. */
const pit = ([x, z]: Vec2, wide: number, deep: number, floor: number): Piece =>
  chamber([x, floor, z], [x + wide, 60, z + deep], { spare: 0, k: 0.2 });

export function pieces(): Piece[] {
  const list: Piece[] = [];
  const climb = climber(height, list);
  // Buttresses against the cut sides of the courts, with softer beds between them.
  list.push(
    mesa(wider(courtEdge, 4), {
      top: COURT - 1.5,
      foot: -16,
      root: -34,
      soft: [
        [1.4, 2.4, 3.4],
        [13, 2.4, 2.6],
      ],
      wander: 0.45,
      steep: 0.1,
      paint: 'rock',
    }),
    // A step in the crest under the gallery.
    mesa(
      [
        [285, 106],
        [306, 108],
        [312, 121],
        [296, 128],
        [283, 123],
      ],
      { top: (x, z) => 43 + noise(x / 7, 3, z / 7), foot: 10, wander: 0.2, paint: 'rock' },
    ),
    mesa(wider(roofEdge, 4), {
      top: ROOF - 1.6,
      foot: -16,
      root: -34,
      soft: [
        [1.2, 2.4, 3.2],
        [11, 2.4, 2.4],
        [24, 2, 2],
      ],
      wander: 0.5,
      steep: 0.1,
      paint: 'rock',
    }),
    ...ways.filter(({ stepped }) => stepped).map((way) => clear(turning(way))),
    clear(turning(archiveStair)),
    // What is under the courts and the great roof is open to the sky as far as the rock goes. The
    // old stone lines it and roofs it over.
    ...[undercroft, turning(backWay), turning(quayStair), cisternWay].map((way) =>
      clear(way, 0.05),
    ),
    shaft([cistern.at[0], cistern.at[2]], {
      floor: cistern.at[1],
      top: 40,
      low: cistern.half,
      high: cistern.half + 1.6,
      wild: 0,
      k: 0.2,
    }),
    pit([quay.at[0] - quay.half, quay.at[2] - quay.half], quay.half * 2, quay.half * 2, quay.at[1]),
    pit(
      archive.min,
      archive.max[0] - archive.min[0],
      archive.max[1] - archive.min[1],
      archive.floor,
    ),
    // The mouth of the channel, where it comes out of the cliff.
    passage(
      [
        [150, -8.2, 98, 6, 10],
        [166, -8.1, 104.4, 5.6, 9.4],
        [177, -8, 108.6, 5.4, 9.2],
      ],
      { wild: 0.6 },
    ),
  );

  // ---- A sea cave under the courts, open at both ends, with a beach in the middle. ----
  list.push(
    passage(
      [
        [160, -5, 16, 5, 8],
        [180, -2.4, 24, 4.4, 7],
        [194, 0.4, 31, 4, 6],
      ],
      { wild: 1 },
    ),
    blob([203, 3, 32], [13, 7, 9], { floor: 0.9, wild: 1.1, paint: 'sand' }),
    passage(
      [
        [210, 0.6, 26, 3.2, 5],
        [218, -1.6, 14, 3.6, 6],
        [222, -5, -2, 5, 8],
      ],
      { wild: 0.9 },
    ),
    // A dry shelf at the back of it, out of reach of any sea.
    passage(
      [
        [208, 1.2, 38, 1.5, 2.7],
        [218, 4.4, 42, 1.4, 2.6],
        [228, 6.4, 37, 3.4, 4],
      ],
      { wild: 0.5 },
    ),
  );

  // ---- The hidden cove north of the crest. ----
  // What came off the crest has filled the cleft behind the way down.
  list.push(
    causeway(
      [
        [286, 6.8, 29, 6],
        [289, 8.4, 19, 6],
        [295, 9.7, 12, 6],
        [298.5, 12, 7, 4.5],
        [300.5, 13.6, 3, 3.5],
      ],
      { lean: 0.6, wild: 0.8, k: 2, foot: -14, paint: 'gravel' },
    ),
  );
  list.push(
    ...climb(
      [
        [268, 23.2, 17, 2.4],
        [282, 18.4, 5, 1.9],
        [296, 12.6, -4, 1.8],
        [312, 6.6, -9, 1.8],
        [326, 1.8, -10, 2.6],
      ],
      { lean: 0.3, loose: 0.4, run: 0.5, heaped: -1 },
    ),
    blob([334, 0.4, -12], [15, 1.8, 8], { add: true, wild: 0.3, k: 3, paint: 'sand' }),
    blob([338, 3.4, 0], [11, 5, 9], { floor: 1.4, wild: 0.9 }),
    passage(
      [
        [342, 1.6, 6, 1.6, 2.8],
        [350, 5, 14, 1.4, 2.6],
        [360, 9, 18, 1.8, 3],
        [374, 11, 20, 2.6, 3.6],
      ],
      { wild: 0.5 },
    ),
    bore(
      [
        [334, 6, 4, 1.5],
        [332, 16, 8, 1.1],
        [330, 40, 10, 1.6],
      ],
      { wild: 0.4 },
    ),
  );

  // ---- A ledge round the crest, from the fields to a hollow that looks out to sea. ----
  list.push(
    ...climb(
      [
        [356, 30.4, 150, 2.2],
        [360, 33, 132, 1.8],
        [359, 37, 114, 1.7],
        [361, 41, 98, 1.8],
        [364, 43, 86, 2.4],
      ],
      { lean: 0.08, run: 0.25 },
    ),
    blob([357, 44.4, 84], [8, 3.4, 6], { floor: 43, wild: 0.6, paint: 'soil' }),
  );

  // ---- South: a drowned arch and a row of stacks, and a cave in the foot of the cliff. ----
  for (const [x, z, r, top] of [
    [214, 262, 7, 12],
    [238, 276, 6, 7],
    [276, 264, 8, 15],
    [330, 268, 7, 9],
    [176, 282, 8, 11],
    [300, -34, 7, 10],
    [226, -40, 8, 13],
    [176, -58, 6, 6],
    [262, -78, 8, 9],
    [152, 318, 8, 10],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -22, root: -40 }));
  list.push(
    passage(
      [
        [252, -4, 254, 5, 8],
        [250, -1.4, 238, 4, 6.4],
        [246, 0.7, 226, 5, 5.4],
      ],
      { wild: 1, paint: 'sand' },
    ),
    ...fallen(
      height,
      [
        [190, 246],
        [230, 250],
        [280, 246],
        [312, 240],
      ],
      16,
      [1, 3.8],
      61,
      5,
    ),
    ...fallen(
      height,
      [
        [180, 2],
        [214, 0],
        [250, 2],
        [284, -10],
      ],
      14,
      [1, 3.6],
      62,
      5,
    ),
  );
  return list;
}
