import { type BufferGeometry, Vector3 } from 'three';
import { paints, pull, roomAir } from './cabin-bits';
import {
  bar,
  cornice,
  course,
  doorway,
  FRAME,
  joint,
  panelled,
  plate,
  strip,
  type Course,
} from './cabin-walls';
import { Forge, type Lamp } from './forge';
import { DOOR_HALF, DOOR_HEIGHT } from './habitat-shapes';
import { ease, Joiner, made, rounded, type Look } from './joinery';

/** The inside of the window room: a bay of glass with a seat along it, made for lying about in. */
type Triple = readonly [number, number, number];
const { abs, cos, exp, floor, max, min, PI, sin, sqrt } = Math;

/** The wall that the door is in, the walls at either end, and the ceiling. */
const [BACK, END, ROOF] = [-0.8, 1.45, 2.4];
/** The panes stand in this many leaves, between these heights. */
export const LEAVES = 7;
export const bayRows = [0.42, 1.7, 2.24, 2.5] as const;
/** A point on the glass. The first leaf begins at -Z. */
export const bayLine = (i: number, y: number): Triple => {
  const angle = -PI / 2 + (i / LEAVES) * PI;
  const bow = y < 0.5 ? 0.82 : y < 1.8 ? 0.94 : y < 2.3 ? 0.8 : 0.2;
  return [0.24 + bow * cos(angle), y, 1.5 * sin(angle)];
};

/** The front of the seat. In the middle it bends back, to leave room for feet. */
const [FRONT, WELL, DEEP] = [0.24, 0.45, 0.246];
const SEAT = 0.42;
/** From the wall at -Z to the one at +Z, seen from the room. */
const front: Course = course(
  [
    [FRONT, -END - 0.01],
    [FRONT, -WELL],
    ...Array.from({ length: 9 }, (_, i): readonly [number, number] => {
      const angle = -PI / 2 + ((i + 1) / 10) * PI;
      return [FRONT + DEEP * cos(angle), WELL * sin(angle)];
    }),
    [FRONT, WELL],
    [FRONT, END + 0.01],
  ],
  0.012,
  { cell: 0.4 },
);

export function windowInside(): { cabin: BufferGeometry; glow: BufferGeometry } {
  const [j, glow] = [new Joiner(), new Forge(0)];
  shell(j);
  frame(j);
  seat(j);
  j.group({ turn: [0, PI, 0] }, () => {
    doorway(j, -BACK, 1);
  });
  glow.tube(0xffe2b4, 0.041, 0.041, 0.006, 20, { at: [-0.85, DOOR_HEIGHT - 0.001, 0], grain: 0 });
  glow.box(0xffcf90, [0.04, 0.012, 2.5], { at: [0.095, 2.353, 0], grain: 0 });
  const lamps: Lamp[] = [
    ...[-1, 0, 1].map((side): Lamp => ({
      at: [0, 2.2, side * 0.9],
      colour: 0xffd9a8,
      power: 0.62,
      reach: 1.1,
    })),
    ...[-0.7, 0.7].map((z): Lamp => ({
      at: [0.9, 1.4, z],
      colour: 0x9fdcec,
      power: 0.42,
      reach: 1,
    })),
  ];
  return { cabin: j.bake(lamps, roomAir), glow: glow.build(0.001) };
}

/** The floor, the walls round the door and at both ends, and the ceiling. */
function shell(j: Joiner): void {
  const { pale, cream, teak } = paints;
  const behind = DOOR_HALF + 0.03;
  const top = 2.1;
  const stop = FRAME - behind + 0.004;
  const inner = BACK + 0.012;
  for (const side of [-1, 1]) {
    const line = [
      [inner, -behind],
      [inner, -END],
      [0.32, -END],
    ] as const;
    const wall =
      side < 0
        ? course(line, 0.1)
        : course(
            [...line].reverse().map(([x, z]) => [x, -z]),
            0.1,
          );
    const { long } = wall;
    const both = side < 0 ? ([stop, long] as const) : ([0, long - stop] as const);
    panelled(j, wall, { from: 0, to: long, top });
    cornice(j, wall, both, top + 0.012, [side < 0 ? stop : long - stop]);
    // A small hollow between it and the ceiling, where the light runs up.
    j.sheet(
      { ...pale, dim: (_x, y) => 0.85 + 0.8 * exp(-(y - 2.18) * 9) },
      (x, v) => {
        const turn = v * (PI / 2);
        const z = END + 0.004 - 0.094 * (1 - cos(turn));
        return [-side * x, 2.18 + (ROOF - 2.18) * sin(turn), side * z];
      },
      side < 0 ? [inner, -0.4, 0, 0.32] : [-0.32, 0, 0.4, -inner],
      5,
    );
  }
  // Over the door.
  j.sheet(
    { ...cream, dim: 0.9 },
    (z, y) => [inner - 0.002, y, -z],
    [-END - 0.01, -0.6, 0.6, END + 0.01],
    [2, ROOF + 0.01],
  );
  j.sheet(
    { ...pale, gloss: 0.12, dim: 0.86 },
    (x, z) => [x, ROOF, z],
    [BACK, -0.3, 0.2],
    [-END - 0.01, -0.7, 0, 0.7, END + 0.01],
  );
  const deck: Look = {
    tint: 0x9a6a44,
    of: made.deck,
    gloss: 0.56,
    dim: (x, _y, z) => (1 - 0.35 * ease((abs(z) - 1.1) / 0.4)) * (1 - 0.3 * ease((x - 0.02) / 0.3)),
  };
  j.sheet(deck, (x, z) => [x, 0, -z], [BACK + 0.12, -0.4, 0, 0.6], [-1.36, -0.7, 0, 0.7, 1.36], {
    uv: ([x, , z]) => [x, z],
  });
  const border = { ...teak, dim: 0.72 };
  for (const [a, b] of [
    [-1.52, -1.366],
    [1.366, 1.52],
  ] as const)
    j.sheet(border, (x, z) => [x, 0.0005, -z], [BACK + 0.12, 0, 0.4], [a, b], {
      uv: (_at, x, z) => [x, z],
    });
  j.sheet(border, (x, z) => [x, 0.0005, -z], [BACK - 0.06, BACK + 0.114], [-1.52, 0, 1.52], {
    uv: (_at, x, z) => [z, x],
  });
  j.sheet({ tint: 0x17120e }, (x, z) => [x, -0.001, -z], [BACK, 0.4], [-1.5, 1.5]);
}

/** Bars of grey enamel between the panes, and the heavy frame that they are bolted into. */
function frame(j: Joiner): void {
  const { grey, oak, steel } = paints;
  const eye: Triple = [-0.3, 1.45, 0];
  for (let i = 0; i <= LEAVES; i++) {
    for (const [r, y] of bayRows.entries()) {
      const next = bayRows[r + 1];
      const here = bayLine(i, y);
      const edge = i === 0 || i === LEAVES;
      if (next && !edge)
        bar(j, grey, here, bayLine(i, next), { wide: 0.075, deep: 0.06, from: eye });
      if (!r || !next) continue;
      if (i < LEAVES) bar(j, grey, here, bayLine(i + 1, y), { wide: 0.066, deep: 0.05, from: eye });
      if (edge) continue;
      const at = new Vector3(...here);
      const way = new Vector3(eye[0], y, eye[2] + here[2] * 0.4).sub(at).normalize();
      joint(j, at.addScaledVector(way, 0.058), way, 0.058);
    }
  }
  // A post at either end, and a beam along the top that holds the light.
  for (const side of [-1, 1]) {
    j.block(grey, [0.12, ROOF - SEAT + 0.12, 0.1], {
      at: [0.3, (ROOF + SEAT) / 2, side * (END + 0.006)],
      edge: 0.016,
      steps: 2,
      cells: [1, 4, 1],
      bare: '-y+y',
    });
    for (const y of [0.7, 1.15, 1.6, 2.05])
      j.turned(
        steel,
        [
          [0.0135, 0],
          [0.0125, 0.008],
          [0, 0.013],
        ],
        { sides: 7, at: [0.3, y, side * (END - 0.044)], turn: [side * (-PI / 2), 0, 0] },
      );
  }
  j.block(grey, [0.2, 0.2, END * 2 + 0.1], {
    at: [0.18, 2.46, 0],
    edge: 0.016,
    steps: 2,
    cells: [1, 1, 6],
    bare: '-z+z+y',
  });
  // What closes the roof between it and the ends of the glass.
  j.sheet(
    { ...grey, dim: 0.8 },
    (t, v) => {
      const i = min(LEAVES - 1, max(0, floor(t)));
      const [p, q] = [bayLine(i, 2.5), bayLine(i + 1, 2.5)];
      const x = p[0] + (q[0] - p[0]) * (t - i);
      return [0.26 + (max(0.27, x + 0.02) - 0.26) * v, 2.502, p[2] + (q[2] - p[2]) * (t - i)];
    },
    Array.from({ length: LEAVES + 1 }, (_, i) => LEAVES - i),
    1,
  );
  // A lip of oak in front of the light.
  j.block(oak, [0.022, 0.075, END * 2 - 0.02], {
    at: [0.068, 2.362, 0],
    edge: 0.007,
    cells: [1, 1, 4],
    bare: '-z+z',
  });
}

/** Drawers of oak below, one long cushion on top, and a ledge along the glass to put a mug on. */
function seat(j: Joiner): void {
  const { oak, brass, rubber, navy, rust, linen } = paints;
  const { long } = front;
  const all = [0, long] as const;
  strip(j, front, { ...rubber, dim: 0.6 }, all, [
    [0.045, -0.002],
    [0.045, 0.06],
  ]);
  strip(j, front, { ...oak, dim: 0.86 }, all, [
    [0.004, 0.055],
    [0, 0.06],
    [0, 0.285],
    [0.02, 0.29],
  ]);
  // Two drawers on either side of the hollow.
  const flat = END - WELL;
  for (const start of [0.06, long - flat + 0.03]) {
    const wide = (flat - 0.09) / 2;
    for (const n of [0, 1]) {
      const s = start + n * (wide + 0.008);
      plate(
        j,
        oak,
        [s, s + wide - 0.004, 0.082, 0.266],
        [s + wide / 2],
        (at, y, deep) => front.on(at, y, deep - 0.014),
        0.014,
      );
      const { x, z } = front.at(s + wide / 2);
      pull(j, brass, 0.09, { at: [x - 0.015, 0.185, z], turn: [0, PI, 0] });
    }
  }
  const cloth: Look = { ...navy, tint: 0x4a6f86 };
  // The side of the cushion, piped above and below, bulges over the oak.
  strip(j, front, cloth, all, [
    [0.012, 0.288],
    [-0.004, 0.296],
    [-0.013, 0.318],
    [-0.015, 0.34],
    [-0.012, 0.362],
    [-0.004, 0.378],
    [0.004, 0.384],
  ]);
  // Its top goes from the front, where it is round, to the ledge at the glass, in three parts.
  const parts = [-PI / 5.2, PI / 5.2];
  const round = (angle: number): readonly [Triple, Triple] => {
    const t = ((angle + PI / 2) / PI) * LEAVES;
    const i = min(LEAVES - 1, max(0, floor(t)));
    const [a, b] = [bayLine(i, SEAT), bayLine(i + 1, SEAT)];
    const f = t - i;
    const far: Triple = [
      FRONT + (a[0] + (b[0] - a[0]) * f - FRONT) * 0.9,
      SEAT,
      (a[2] + (b[2] - a[2]) * f) * 0.965,
    ];
    return [[FRONT + DEEP * cos(angle), SEAT, WELL * sin(angle)], far];
  };
  const fall = (angle: number, v: number) => {
    const [near, far] = round(angle);
    const x = near[0] + (far[0] - near[0]) * v;
    const z = near[2] + (far[2] - near[2]) * v;
    const long = Math.hypot(far[0] - near[0], far[2] - near[2]);
    // How near this is to the front, to the ledge and to a seam.
    const front = min(1, max(0, abs(z) > WELL ? min(x - FRONT, v * long) : v * long) / 0.05);
    const back = min(1, ((1 - v) * long) / 0.03);
    const seam = min(...parts.map((at) => (abs(angle - at) * Math.hypot(x - FRONT, z)) / 0.02), 1);
    const dip = (t: number, deep: number) => deep * (1 - sqrt(max(0, t * (2 - t))));
    return { x, z, down: max(dip(front, 0.036), dip(back, 0.03), dip(seam, 0.016)) };
  };
  const angles = [
    ...[0, 0.012, 0.03, 0.06, 0.1, 0.18, 0.28].flatMap((t) => [-PI / 2 + t * PI, PI / 2 - t * PI]),
    ...parts.flatMap((at) => [-0.05, -0.025, -0.01, 0, 0.01, 0.025, 0.05].map((d) => at + d)),
    ...[-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42],
  ].sort((a, b) => a - b);
  j.sheet(
    { ...cloth, dim: (_x, y) => 1 - 0.5 * ease((SEAT - 0.003 - y) / 0.03) },
    (angle, v) => {
      const { x, z, down } = fall(angle, v);
      return [x - (v < 0.001 ? 0.004 : 0), SEAT - down, z];
    },
    angles,
    [0, 0.012, 0.035, 0.08, 0.3, 0.6, 0.94, 0.97, 1],
    { uv: ([x, , z]) => [x, z] },
  );
  // The ledge.
  const spots = Array.from({ length: LEAVES + 1 }, (_, i) => i);
  const outline = rounded(
    [
      [0.095, 0.37],
      [0.095, 0.474, 0.016],
      [-0.03, 0.474],
    ],
    3,
    false,
  );
  j.sheet(
    { ...oak, gloss: 0.5 },
    (t, u) => {
      const k = min(outline.length - 2, floor(u));
      const [a, b] = [outline[k] ?? [0, 0], outline[k + 1] ?? [0, 0]];
      const [off, y] = [a[0] + (b[0] - a[0]) * (u - k), a[1] + (b[1] - a[1]) * (u - k)];
      const i = min(LEAVES - 1, max(0, floor(t)));
      const [p, q] = [bayLine(i, SEAT), bayLine(i + 1, SEAT)];
      const f = t - i;
      const x = p[0] + (q[0] - p[0]) * f - FRONT;
      return [
        FRONT + x * (1 - off / 0.82),
        y,
        (p[2] + (q[2] - p[2]) * f) * (1 - (off * 0.62) / 1.5),
      ];
    },
    spots,
    outline.map((_, i) => i),
    { uv: (_at, t, u) => [t * 0.6, u * 0.03] },
  );
  // Pillows against either end.
  const pillow = (look: Look, at: Triple, turn: Triple, size: number) => {
    j.group({ at, turn }, () => {
      j.cushion(look, [0.13, size, size * 1.08], { full: 5, steps: 6 });
    });
  };
  pillow(rust, [0.6, 0.6, -1.0], [0, 0.62, 0.3], 0.38);
  pillow({ ...linen, tint: 0xe6dcc0 }, [0.58, 0.6, 1.04], [0, -0.7, 0.3], 0.38);
  pillow({ ...paints.sand, tint: 0xd9a24f }, [0.44, 0.56, -1.2], [0.1, 1.15, 0.36], 0.3);
}
