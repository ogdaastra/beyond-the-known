import {
  balcony,
  causeways,
  crack,
  descent,
  halls,
  lakes,
  northGate,
  ring,
  SEA,
  seam,
  walls,
  westGate,
} from '../../../src/world/hollow/plan';
import { clamp, mix, noise, rough, smooth } from '../noise';
import {
  blob,
  boulder,
  causeway,
  laterFace,
  mesa,
  passage,
  smax,
  type P2,
  type P3,
  type Piece,
  type Step,
} from '../shapes';
import { climber } from './climbs';
import { fallen } from './parts';

/**
 * The hollow under the first region: one great hall with smaller ones round it, all of a piece. A
 * sea with no sun on it lies in the middle, with an arm to each of the drowned ways in. Terraces go
 * up from its shores to the walls, and pillars as thick as houses hold up the lower ends.
 */

const { abs, cos, hypot, max, min, PI, sin } = Math;

/** Metres to the wall, broken up. Below zero is inside. */
const wall = (x: number, z: number) =>
  walls(x, z) + 9 * noise(x / 43, 111, z / 43) + 5 * noise(x / 19, 112, z / 19);
const lake = (x: number, z: number) => {
  let least = Infinity;
  for (const [lx, lz, r] of lakes) {
    const d = hypot(x - lx, z - lz) - r;
    const h = max(26 - abs(least - d), 0) / 26;
    least = min(least, d) - (least === Infinity ? 0 : h * h * 6.5);
  }
  return least + 8 * noise(x / 31, 113, z / 31) + 3 * noise(x / 12, 114, z / 12);
};

export function floor(x: number, z: number): number {
  const inside = -wall(x, z);
  const wet = -lake(x, z);
  // Terraces, one behind the other, up to the foot of the walls.
  const rise = clamp(1 - inside / 46) * 22 + 5 * noise(x / 37, 115, z / 37);
  const step = 6.4;
  const part = rise / step - Math.floor(rise / step);
  let y = SEA + 2.6 + mix(rise, (Math.floor(rise / step) + smooth(part, 0.5, 0.92)) * step, 0.8);
  y += 0.7 * noise(x / 9, 116, z / 9) + 0.25 * noise(x / 3.7, 117, z / 3.7);
  // A strip of sand by the water.
  y = mix(y, SEA + 0.9 + 0.5 * noise(x / 7, 118, z / 7), 1 - smooth(-wet, 1, 9));
  if (wet > -4) {
    const bed = SEA - 3 - 17 * smooth(wet, 2, 34) + 2 * noise(x / 23, 119, z / 23);
    y = mix(y, bed, smooth(wet, -3, 6));
  }
  // The island in the middle.
  const off = hypot(x - ring.at[0], z - ring.at[2]) + 3 * noise(x / 14, 120, z / 14);
  return mix(y, ring.at[1] - 1.2, 1 - smooth(off, ring.island - 5, ring.island + 5));
}
function roof(x: number, z: number): number {
  const inside = max(0, -wall(x, z));
  const t = min(1, inside / 100);
  let y = SEA + 17 + 104 * (1 - (1 - t) ** 2.1);
  // The rock hangs down in folds, and in teeth where water comes through it.
  y -= 9 * smooth(noise(x / 34, 121, z / 34), 0, 0.6) + 5 * abs(noise(x / 15, 122, z / 15));
  const tooth = noise(x / 7.3, 123, z / 7.3) + 0.5 * noise(x / 3.1, 124, z / 3.1);
  return y - 15 * smooth(tooth, 0.42, 1.1) * smooth(inside, 2, 20);
}

/** Remembers what a column of ground is like, because the carver comes back for each metre up. */
function remember(of: (x: number, z: number) => number): (x: number, z: number) => number {
  const known = new Map<number, number>();
  return (x, z) => {
    if (!Number.isInteger(x) || !Number.isInteger(z)) return of(x, z);
    const key = (z + 2048) * 4096 + x + 2048;
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = of(x, z)));
    return value;
  };
}

function hall(): Piece {
  const [w, f, r] = [remember(wall), remember(floor), remember(roof)];
  const xs = halls.flatMap(([x, , far]) => [x - far, x + far]),
    zs = halls.flatMap(([, z, far]) => [z - far, z + far]);
  return {
    add: false,
    k: 1,
    box: [min(...xs) - 18, SEA - 34, min(...zs) - 18, max(...xs) + 18, SEA + 126, max(...zs) + 18],
    d(x, y, z) {
      const side = w(x, z) + 0.16 * max(0, y - SEA - 14);
      // Far off, only the sign matters.
      if (side > 9) return side;
      const top = (y - r(x, z)) * 0.6,
        bed = (f(x, z) - y) * 0.85;
      let d = smax(smax(side, top, 12), bed, 1.6);
      if (abs(d) < 6 && top > bed)
        d += 1.7 * rough(x / 11, y / 9, z / 11) + 0.9 * laterFace(x, y, z);
      return d;
    },
  };
}

/** A pillar from the floor to the roof, thin in the middle. */
function pillar(x0: number, z0: number, r: number, waist = 0): Piece {
  const low = SEA - 24,
    high = SEA + 122;
  const middle = SEA + 34 + waist;
  const wide = r * 2.7 + 6;
  return {
    add: true,
    k: 5,
    paint: 'rock',
    box: [x0 - wide, low, z0 - wide, x0 + wide, high, z0 + wide],
    d(x, y, z) {
      const lean = 0.05 * (y - middle);
      const off = hypot(x - x0 - lean, z - z0 + 0.6 * lean);
      const at = r * (0.78 + min(1.9, ((y - middle) / 46) ** 2 * 1.2));
      const turn = noise((x - x0) / 7 + x0, 8, (z - z0) / 7);
      let d = (off - at * (1 + 0.2 * turn)) * 0.8;
      if (abs(d) < 5) d += 1.1 * laterFace(x, y, z) + 0.6 * rough(x / 5, y / 9, z / 5);
      return max(d, low - y, y - high);
    },
  };
}

/** The crack itself, wider in some places than in others. */
function split(): Piece {
  const { head, foot, half, open } = seam;
  return {
    add: false,
    k: 1,
    paint: 'rock',
    box: [
      min(head[0], foot[0]) - half - 8,
      foot[1] - 8,
      foot[2] - 14,
      max(head[0], foot[0]) + half + 8,
      head[1] + 6,
      head[2] + 14,
    ],
    d(x, y, z) {
      const [off, past] = crack(x, y, z);
      const wide =
        open * (0.5 + 0.28 * noise(x / 26, y / 34, 131) + 0.1 * noise(x / 9, y / 11, 132));
      let d = smax(abs(off) - wide, past, 5);
      if (abs(d) < 5) d += 0.9 * laterFace(x, y, z) + 0.6 * rough(x / 6, y / 5, z / 6);
      return d;
    },
  };
}
/** The path in it, turning back at each end. */
export const flights: readonly Step[] = (() => {
  const { head, foot } = seam;
  const turns = 6;
  const list: Step[] = [];
  for (let i = 0; i <= turns; i++) {
    const t = i / turns;
    const x = mix(head[0], foot[0], t),
      y = mix(head[1], foot[1], t),
      z = mix(head[2], foot[2], t);
    // It starts and ends in the middle.
    const side = i === 0 || i === turns ? 0 : i % 2 ? 1 : -1;
    // Along the lower side of the crack, which is the southern one.
    list.push([x + side * (seam.half - 7), y, z + 3.4, 2.1, 5]);
  }
  return list;
})();

export function pieces(): Piece[] {
  const list: Piece[] = [hall()];
  // Rock all the way up, but for the hall in it.
  const climb = climber(() => 300, list);
  // ---- What holds the roof up at the lower ends. ----
  for (const [x, z, r, waist] of [
    [-196, -8, 9, -6],
    [-92, -20, 7, -8],
    [-262, 92, 8, -4],
    [-226, 126, 11, 4],
    [-292, 34, 6.5, -10],
    [-118, 236, 8.5, -4],
    [-196, 246, 6, -8],
    [-58, 212, 10, 2],
    [10, 168, 7, -4],
    [26, 226, 6, -8],
    [-20, 116, 9, 6],
    [-344, 104, 5, -12],
  ] as const)
    list.push(pillar(x, z, r, waist));

  // ---- Shelves in the walls, to look out from. ----
  const shelf = (edge: readonly P2[], top: number) =>
    mesa(edge, {
      top: (x, z) => top + 0.6 * noise(x / 9, 125, z / 9),
      foot: SEA - 10,
      soft: [[top - 7, 3, 3]],
      wander: 0.7,
      steep: 0.05,
      paint: 'rock',
    });
  list.push(
    shelf(
      [
        [-300, 6],
        [-276, 8],
        [-262, 24],
        [-276, 36],
        [-304, 30],
      ],
      SEA + 27,
    ),
    ...climb(
      [
        [-252, SEA + 5, 44, 2.4],
        [-250, SEA + 12, 24, 2],
        [-262, SEA + 20, 8, 2],
        [-280, SEA + 27, 16, 2.4],
      ],
      { lean: 0.05, run: 0.15, loose: 0.3, top: SEA + 46 },
    ),
    shelf(
      [
        [30, 196],
        [56, 200],
        [60, 224],
        [40, 238],
        [24, 222],
      ],
      SEA + 20,
    ),
    ...climb(
      [
        [-4, SEA + 5, 250, 2.4],
        [14, SEA + 12, 246, 2],
        [34, SEA + 20, 228, 2.4],
      ],
      { lean: 0.05, run: 0.15, loose: 0.3, top: SEA + 40 },
    ),
  );

  // ---- Side chambers, low and close after all that height. ----
  list.push(
    passage(
      [
        [-326, SEA + 7.4, 100, 3, 6],
        [-331, SEA + 9, 114, 2.6, 5],
        [-342, SEA + 12, 134, 2, 3.4],
        [-332, SEA + 13, 156, 2.2, 3.6],
        [-312, SEA + 11, 170, 5, 6],
        [-288, SEA + 9, 178, 2.4, 3.6],
        [-268, SEA + 6.4, 180, 2.6, 5],
        [-255, SEA + 4, 175, 3, 5],
      ],
      { wild: 0.7 },
    ),
    blob([-312, SEA + 13, 172], [9, 5, 8], { floor: SEA + 11, wild: 1, paint: 'sand' }),
    passage(
      [
        [27, SEA + 9, 85, 3, 6],
        [42, SEA + 8, 70, 2.6, 5],
        [58, SEA + 8, 52, 1.8, 3.2],
        [54, SEA + 13, 30, 1.7, 3],
        [34, SEA + 18, 22, 2, 3.4],
        [16, SEA + 23, 34, 2.4, 4],
        [10, SEA + 25, 52, 3, 5],
        [14, SEA + 22, 62, 3, 6],
      ],
      { wild: 0.6 },
    ),
    passage(
      [
        [-197, SEA + 14.6, -56, 3, 5],
        [-212, SEA + 13, -63, 2.4, 4],
        [-226, SEA + 12, -72, 1.8, 3],
        [-244, SEA + 14, -56, 1.8, 3.2],
        [-246, SEA + 17, -30, 2, 3.6],
        [-240, SEA + 11, -8, 3, 5],
        [-236, SEA + 4, 2, 3, 6],
      ],
      { wild: 0.6 },
    ),
  );

  // ---- The drowned ways in. ----
  const way = (points: readonly (readonly [number, number, number, number, number])[]) =>
    passage(points, { wild: 1.3 });
  list.push(way(northGate), way(westGate));
  list.push(
    blob([-140, -284, -244], [15, 8, 12], { floor: -293, wild: 1.6 }),
    blob([-446, -256, 46], [14, 8, 11], { floor: -262, wild: 1.6 }),
  );

  // ---- The dry way down. ----
  list.push(split());
  const path = flights.map((step): Step => step);
  list.push(
    causeway(
      path.map(([x, y, z, half]): Step => [x, y, z + 0.6, half + 1.4]),
      { lean: 0.12, wild: 0.4, foot: -330 },
    ),
  );
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (a && b) list.push(passage([a, b], { wild: 0.25 }));
  }
  // Rubble on the ledges beside it, for anybody who has slipped down to one and wants to be back up.
  for (const [x, y, z, rx, ry, rz] of [
    [-170, -17.6, 400.5, 4.4, 2, 2.4],
    [-167, -52, 383.5, 6, 2.7, 3],
    [31.5, -223.4, 228.5, 3.4, 1.5, 3.6],
  ] as const)
    list.push(blob([x, y, z], [rx, ry, rz], { add: true, wild: 0.3, paint: 'rock' }));
  // Others are level with the path further down, and only had to be let through to it.
  for (const [a, b] of [
    [
      [-154, -19.4, 397],
      [-145.6, -19.3, 401.7],
    ],
    [
      [-153, -113.4, 357.5],
      [-163.3, -113.3, 361.5],
    ],
    [
      [-181, -146.6, 344.5],
      [-167, -146, 347.6],
    ],
    [
      [-168, -151.6, 341],
      [-154.3, -151.5, 345.2],
    ],
  ] as const)
    list.push(
      passage(
        [
          [...a, 1.6, 3],
          [...b, 1.6, 3],
        ],
        { wild: 0.25 },
      ),
    );
  list.push(
    passage(
      [
        [-155, -22.4, 397, 1.6, 3],
        [-147, -23.4, 396.5, 1.6, 3],
        [-143, -25.4, 397, 1.6, 3],
        [-138.4, -25.8, 399, 1.6, 3],
      ],
      { wild: 0.25 },
    ),
    // Out of a pocket under the path.
    passage(
      [
        [-143.2, -172.4, 334, 1.3, 2.4],
        [-142.4, -173.1, 331, 1.4, 2.6],
        [-138, -173, 331.6, 1.4, 2.6],
      ],
      { wild: 0.2 },
    ),
  );
  // A landing at each turn.
  for (const [x, y, z] of path.slice(1, -1))
    list.push(blob([x, y + 2, z], [4.4, 3.4, 3.6], { floor: y, wild: 0.3 }));
  const [bx, by, bz] = balcony.at;
  list.push(
    passage(
      [
        [seam.foot[0], by, seam.foot[2] + 4, 3, 6],
        [bx, by, bz + 8, 5, 8],
        [bx, by, bz - 6, 9, 16],
        [bx + 4, by, bz - 30, 12, 26],
      ],
      { wild: 0.9 },
    ),
    mesa(
      Array.from({ length: 10 }, (_, i): P2 => {
        const a = (i * PI) / 5;
        return [bx + balcony.r * cos(a), bz + (balcony.r - 1) * sin(a)];
      }),
      {
        top: by,
        foot: SEA - 10,
        soft: [[by - 9, 4, 3.6]],
        wander: 0.4,
        steep: 0.06,
        paint: 'rock',
      },
    ),
    ...climb(
      descent.map(([x, y, z]): Step => [x, y, z, 2.3]),
      { lean: 0.05, run: 0.2, wild: 0.6, top: SEA + 80 },
    ),
  );

  // ---- A place to work, open to the water on one side and to the eastern hall on the other. ----
  list.push(
    passage(
      [
        [-28, -219.6, 97, 6, 10],
        [-26, -219.6, 105, 7.5, 12],
        [-25, -219.6, 113, 8, 13],
        [-26, -220.7, 121, 8, 13],
        [-25.5, -220.7, 130, 7.5, 12],
        [-25, -219.6, 139, 5, 8],
      ],
      { wild: 0.8 },
    ),
    passage(
      [
        [-24, -219.7, 114, 8, 13],
        [-38, -221.2, 112, 8, 14],
        [-46, -226, 108, 7, 14],
      ],
      { wild: 0.8 },
    ),
    passage(
      [
        [-22, -219.6, 111, 4.5, 8],
        [-12, -219.8, 114, 4, 7],
        [-4, -220.3, 113, 5, 8],
      ],
      { wild: 0.9 },
    ),
  );

  // ---- Over the water to the middle. ----
  for (const line of causeways)
    list.push(
      causeway(
        line.map(([x, y, z]): Step => [x, y, z, 2.6]),
        { lean: 0.22, wild: 0.9, foot: SEA - 30 },
      ),
    );
  // Stones to cross by from the west, for whoever finds them.
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const at: P3 = [
      mix(-226, -156, t) + 3 * noise(i * 1.7, 2, 0),
      SEA + 0.5,
      mix(100, 118, t) + 5 * noise(i * 1.3, 5, 0),
    ];
    list.push(boulder(at, 2.6 + 0.8 * abs(noise(i, 7, 0)), 900 + i, 1.7));
  }
  list.push(
    ...fallen(
      floor,
      [
        [-214, 176],
        [-150, 226],
        [-60, 246],
        [0, 246],
        [40, 160],
        [0, 84],
        [-70, 10],
        [-190, -40],
        [-290, 40],
        [-300, 110],
        [-240, 160],
      ],
      60,
      [0.8, 4.4],
      91,
      14,
    ),
  );
  return list;
}

/** How much a point belongs to the hollow, for the colour of its rock. */
export const share = (x: number, y: number, z: number) =>
  y > -60 ? 0 : smooth(y, -80, -130) * (1 - smooth(walls(x, z), 26, 90));
/** Whether anything of it lies under this square of the map. */
export const touches = (x0: number, z0: number, x1: number, z1: number) => {
  for (let x = x0; x <= x1; x += 8)
    for (let z = z0; z <= z1; z += 8) if (walls(x, z) < 18) return true;
  const along = (points: readonly (readonly (number | undefined)[])[], pad: number) =>
    points.some(([bx = 0, , bz = 0], i) => {
      const [ax = bx, , az = bz] = points[i - 1] ?? [];
      const n = Math.ceil(hypot(bx - ax, bz - az) / 4) + 1;
      return Array.from({ length: n + 1 }, (_, k) => k / n).some((t) => {
        const x = mix(ax, bx, t),
          z = mix(az, bz, t);
        return x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad;
      });
    });
  return along(northGate, 14) || along(westGate, 14) || along(flights, 12);
};
