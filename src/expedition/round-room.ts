import { type BufferGeometry, Matrix4 } from 'three';
import {
  cornice,
  course,
  doorway,
  FRAME,
  joined,
  padding,
  panelled,
  strip,
  type Course,
} from './cabin-walls';
import { paints, RING, roomAir, roomLamps } from './cabin-bits';
import { Forge, type Lamp } from './forge';
import { DOOR_HALF, DOOR_HEIGHT } from './habitat-shapes';
import { ease, Joiner, made, rounded, RUG, TAU, type Look } from './joinery';

/**
 * The inside of the round room, which every home begins with. All its sizes are those of the plain
 * eight-sided box that keeps people in (`drum` in habitat-solids.ts): no wall stands further into the
 * room than that, so whatever hung on one before still hangs there.
 */
type Triple = readonly [number, number, number];
const { abs, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;

/** The sizes of a room with four doors and cut corners. */
interface Sizes {
  /** From the middle to a flat wall, and half the length of that wall. */
  readonly wall: number;
  readonly side: number;
  /** How round it is where a flat wall and a cut corner meet. */
  readonly bend: number;
  /** From the middle to where the next room begins. */
  readonly end: number;
  /** Half the width of the opening in the middle of the ceiling, and of the rug below it. */
  readonly eye: number;
  readonly rug: number;
  /** Where the plate of a light switch fits: beside a door, or only on its frame. */
  readonly plate?: 'wall' | 'frame';
}
/** With the wall from the middle of the -Z side to the middle of the +X side. */
export interface Plan extends Sizes {
  readonly around: Course;
}
export function plan(sizes: Sizes): Plan {
  const { wall, side, bend } = sizes;
  const line = [
    [0, -wall],
    [side, -wall],
    [wall, -side],
    [wall, 0],
  ] as const;
  return { ...sizes, around: course(line, bend) };
}
const round = plan({ wall: 2.72, side: 1.55, bend: 0.42, end: 3, eye: 1.44, rug: 1.362 });

/** Where the ceiling starts to bend in, where it is level, and how far the ring of light is sunk into it. */
export const [SPRING, LEVEL, SUNK] = [2.35, 2.64, 2.725];
/** The opening in the middle of the ceiling of the round room. */
const EYE = round.eye;

/** Between the cornice and the ring in the middle, `t` from 0 to 1. */
function vault({ around, eye }: Plan, s: number, t: number, down = 0): Triple {
  const { x, z } = around.at(s);
  const angle = (s / around.long) * (PI / 2) - PI / 2;
  const [c, d] = [cos(angle) * eye, sin(angle) * eye];
  const turn = t * (PI / 2);
  const on = 1 - cos(turn);
  const y = SPRING + (LEVEL - SPRING) * sin(turn);
  // Down is square to the curve, towards the room.
  const span = hypot(c - x, d - z);
  const [nx, ny] = [-cos(turn) * (LEVEL - SPRING), -sin(turn) * span];
  const far = hypot(nx, ny);
  const back = (-nx / far) * down;
  return [
    x + (c - x) * on + ((c - x) / span) * back,
    y + (ny / far) * down,
    z + (d - z) * on + ((d - z) / span) * back,
  ];
}

/** Metres along that line to the middle of its first bend. */
export const cornerOf = ({ side, bend }: Plan): number =>
  side - bend * Math.tan(PI / 8) + (bend * PI) / 8;

/**
 * The walls of one corner up to the cornice, and the door to the right of it. Where something else
 * stands in the corner itself, they only go `until` there.
 */
export function sides(j: Joiner, room: Plan, until?: number): void {
  const { cream } = paints;
  const { around, side } = room;
  const { long } = around;
  const seam = side - 0.2;
  const seams = seam > FRAME + 0.2 ? [seam] : [];
  const [from, to] = [FRAME - 0.01, long - FRAME + 0.01];
  const spans: readonly (readonly [number, number])[] =
    until === undefined
      ? [[0, long]]
      : [
          [0, until],
          [long - until, long],
        ];
  for (const [a, b] of spans) {
    panelled(j, around, {
      ...{ from: max(from, a), to: min(to, b) },
      seams: until === undefined ? [...seams, ...seams.map((s) => long - s)] : [],
    });
    // Over the doors as well: a band, and a cornice of oak with a strip of light hidden behind it.
    strip(
      j,
      around,
      cream,
      [a, b],
      [
        [0.004, 2.194],
        [0, 2.2],
        [0, 2.285],
      ],
    );
    cornice(
      j,
      around,
      [a, b],
      2.284,
      [a, b].filter((s) => s > 0 && s < long),
    );
  }
  doorway(j, room.wall, room.end, room.plate ?? 'wall');
}

/** One corner of the room with the door to the right of it. The other three are the same. */
export function quarter(j: Joiner, room: Plan): void {
  const { pale, oak } = paints;
  const { around, eye } = room;
  sides(j, room);
  // The light from behind it runs up the vault and dies away towards the middle.
  const washed: Look = {
    ...pale,
    gloss: 0.12,
    dim: (_x, _y, _z, _u, v) => 0.8 + 1.25 * exp(-v * 4.2) * ease(v * 9 + 0.35),
  };
  const on = (s: number, t: number) => vault(room, s, t);
  j.sheet(washed, on, around.stops(0, around.long), [0, 0.05, 0.12, 0.24, 0.42, 0.68, 1]);
  // Ribs, like the frames of a boat.
  const bent = cornerOf(room);
  for (const s of [bent, around.long - bent]) {
    const half = eye < 1 ? 0.02 : 0.026;
    const outline = rounded(
      [
        [-half, -0.004],
        [-half, 0.03, 0.007],
        [half, 0.03, 0.007],
        [half, -0.004],
      ],
      1,
      false,
    );
    j.sheet(
      { ...oak, dim: (_x, _y, _z, _u, v) => 0.8 + 0.9 * exp(-v * 4.2) },
      (u, v) => {
        const i = min(outline.length - 2, Math.floor(u));
        const [a, b] = [outline[i] ?? [0, 0], outline[i + 1] ?? [0, 0]];
        const f = u - i;
        const [side, down] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        return vault(room, s + side * (1 + 0.6 * v), v, down);
      },
      outline.map((_, i) => i),
      [0, 0.16, 0.34, 0.54, 0.76, 1],
      { uv: (_at, u, v) => [v * 1.5, u * 0.012] },
    );
  }
}

/** What the surface takes its half width to be. */
const RUG_WIDE = round.rug;
/** An opening in a floor. */
export interface Hole {
  readonly x0: number;
  readonly x1: number;
  readonly half: number;
}
/** Something level from the walls to the middle, or to the hole in it, `border` metres from the wall. */
export function level(
  j: Joiner,
  { around, rug }: Plan,
  look: Look,
  at: { y?: number; border?: number; hole?: Hole; down?: boolean } = {},
): void {
  const { y = 0, border = 0, hole, down = false } = at;
  const under = max(0, rug - 0.032);
  for (let k = 0; k < 4; k++) {
    const [c, s] = [Math.round(cos((k * PI) / 2)), Math.round(sin((k * PI) / 2))];
    const us = [
      ...Array.from({ length: 9 }, (_, i) => i / 8),
      ...around
        .stops(0, around.long)
        .slice(1, -1)
        .map((s) => s / around.long),
    ];
    if (hole)
      for (const x of [hole.x0, hole.x1])
        for (const z of [-hole.half, hole.half]) {
          // Where a corner of the hole lies, as this quarter sees it.
          const u = Math.atan2(z * c + x * s, x * c - z * s) / (PI / 2) + 1;
          if (u > 0.001 && u < 0.999) us.push(u);
        }
    us.sort((a, b) => a - b);
    const spots = us.filter((u, i) => u - (us[i - 1] ?? -1) > 1e-3);
    const inner = (u: number): readonly [number, number] => {
      const angle = (u * PI) / 2 - PI / 2;
      const [ax, az] = [cos(angle), sin(angle)];
      if (!hole) return [ax * under, az * under];
      const [x, z] = [ax * c + az * s, az * c - ax * s];
      const far = min(
        (x > 0 ? hole.x1 : -hole.x0) / max(1e-6, abs(x)),
        hole.half / max(1e-6, abs(z)),
      );
      return [ax * far, az * far];
    };
    j.sheet(
      look,
      (u, t) => {
        const v = down ? 1 - t : t;
        const [x1, , z1] = around.on(u * around.long, 0, -border);
        const [x0, z0] = inner(u);
        const [x, z] = [x0 + (x1 - x0) * v, z0 + (z1 - z0) * v];
        return [x * c + z * s, y, z * c - x * s];
      },
      spots,
      down ? [0, 0.15, 0.4, 0.7, 1] : [0, 0.3, 0.6, 0.85, 1],
      { uv: ([x, , z]) => [x, z] },
    );
  }
}

/** Planks, a border of one plank along the walls, and a rug where there is room for one. */
export function floor(j: Joiner, room: Plan, hole?: Hole): void {
  const { teak } = paints;
  const { around, wall, rug } = room;
  const deck: Look = {
    tint: 0x9a6a44,
    of: made.deck,
    gloss: 0.56,
    dim: (x, _y, z) => 1 - 0.35 * ease((hypot(x, z) - wall + 0.52) / 1),
  };
  const border = 0.115;
  const stops = around.stops(0, around.long);
  level(j, room, deck, { border, ...(hole && { hole }) });
  for (let k = 0; k < 4; k++) {
    const turned = ([x, y, z]: Triple): Triple => {
      const [c, s] = [Math.round(cos((k * PI) / 2)), Math.round(sin((k * PI) / 2))];
      return [x * c + z * s, y, z * c - x * s];
    };
    j.sheet(
      { ...teak, dim: 0.72 },
      (s, v) => turned(around.on(s, 0.0005, 0.004 - border + (border + 0.054) * v)),
      stops,
      1,
      { uv: (_at, s, v) => [s, v * 0.16 + k] },
    );
    j.sheet(
      { tint: 0x17120e },
      (s, v) => turned(around.on(s, 0.0002, 0.012 * v - border - 0.006)),
      stops,
      1,
    );
  }
  if (!rug) return;
  // Its rings of colour are drawn by the surface (`bands` in cabin-skin.ts).
  j.turned(
    { of: made.rug, tint: RUG },
    [
      [rug, 0],
      [rug - 0.006, 0.0045],
      [rug * 0.8, 0.0045],
      [rug * 0.44, 0.0045],
      [0, 0.0045],
    ],
    // The same rug everywhere, only smaller.
    { sides: 72, uv: ([x, , z]) => [(x * RUG_WIDE) / rug, (z * RUG_WIDE) / rug] },
  );
}

/** Inside the ring of light: a tray, the channel that holds it, and where the air comes in. */
function middle(j: Joiner): void {
  const { pale, oak, steel, cream } = paints;
  const down = (outline: readonly (readonly [number, number])[]) => [...outline].reverse();
  // Its rim is oak, like the ribs that run up to it.
  j.turned(
    oak,
    down(
      rounded(
        [
          [EYE + 0.012, LEVEL + 0.01],
          [EYE + 0.012, LEVEL - 0.034, 0.012],
          [EYE - 0.052, LEVEL - 0.034, 0.012],
          [EYE - 0.052, LEVEL + 0.012],
        ],
        2,
        false,
      ),
    ),
    { sides: 56 },
  );
  const lit: Look = {
    ...pale,
    gloss: 0.15,
    dim: (x, _y, z) => 0.62 + 0.95 * exp(-(((hypot(x, z) - RING) / 0.26) ** 2)),
  };
  j.turned(
    lit,
    down([
      [EYE - 0.05, LEVEL],
      [EYE - 0.05, SUNK - 0.03],
      [EYE - 0.075, SUNK],
      [RING + 0.08, SUNK],
      [RING - 0.08, SUNK],
      [0.85, SUNK],
      [0.44, SUNK],
    ]),
    { sides: 56 },
  );
  // The channel that carries the light.
  j.turned(
    steel,
    down([
      [RING + 0.05, SUNK],
      [RING + 0.05, SUNK - 0.03],
      [RING + 0.038, SUNK - 0.034],
      [RING - 0.038, SUNK - 0.034],
      [RING - 0.05, SUNK - 0.03],
      [RING - 0.05, SUNK],
    ]),
    { sides: 56 },
  );
  // Three rings, one inside the other, that spread the fresh air out along the ceiling.
  for (const [r, low] of [
    [0.44, 0.05],
    [0.33, 0.066],
    [0.22, 0.082],
  ] as const)
    j.turned(
      { ...cream, dim: (_x, y) => 1 - 0.55 * ease((y - SUNK + low) / low) },
      down([
        [r + 0.03, SUNK - low + 0.018],
        [r + 0.026, SUNK - low + 0.008],
        [r - 0.045, SUNK - 0.004],
      ]),
      { sides: 40 },
    );
  j.turned(
    { tint: 0x8a857a, dim: 0.7 },
    down([
      [0.47, SUNK - 0.002],
      [0, SUNK - 0.002],
    ]),
    { sides: 32 },
  );
}

/** The same shape again after a quarter turn, and again, and again. */
export function fourfold(part: BufferGeometry): BufferGeometry[] {
  return [0, 1, 2, 3].map((k) =>
    k ? part.clone().applyMatrix4(new Matrix4().makeRotationY((k * PI) / 2)) : part,
  );
}
/** Walls, floor and ceiling, with their light in them. */
export function roomCabin(): BufferGeometry {
  const [corner, rest] = [new Joiner(), new Joiner()];
  quarter(corner, round);
  floor(rest, round);
  middle(rest);
  const one = corner.bake(roomLamps, roomAir);
  return joined([...fourfold(one), rest.bake(roomLamps, roomAir)]);
}

/** The light behind the cornice, all round or along the doors alone, and that over each door. */
export function edges(g: Forge, { around, wall, end }: Plan, until = around.long / 2): void {
  for (let k = 0; k < 4; k++) {
    const turn = (k * PI) / 2;
    const place = (s: number, deep: number): Triple => {
      const [x, , z] = around.on(s, 0, deep);
      return [x * cos(turn) + z * sin(turn), 2.353, z * cos(turn) - x * sin(turn)];
    };
    for (let i = 0; i < 22; i++) {
      const at = (n: number) => {
        const t = n < 11 ? n / 11 : (22 - n) / 11;
        return n < 11 ? t * until : around.long - t * until;
      };
      const [a, b] = [i === 11 ? around.long - until : at(i), i === 10 ? until : at(i + 1)];
      g.quad(place(a, -0.04), place(b, -0.04), place(b, -0.006), place(a, -0.006), [0xffca8c]);
    }
    if (end - wall < 0.19) continue;
    const [x, z] = [cos(turn) * (end - 0.15), -sin(turn) * (end - 0.15)];
    g.tube(0xffe2b4, 0.041, 0.041, 0.006, 20, { at: [x, DOOR_HEIGHT - 0.001, z], grain: 0 });
  }
}

/** Everything in the room that shines by itself. */
export function roomGlow(): BufferGeometry {
  const g = new Forge(0);
  const flat = { turn: [PI / 2, 0, 0] as const, grain: 0 };
  g.hoop(0xffe9c9, RING, 0.034, 56, { at: [0, SUNK - 0.024, 0], ...flat });
  g.tube(0xffe0b4, 0.085, 0.11, 0.02, 32, { at: [0, SUNK - 0.09, 0], grain: 0 });
  g.tube(0xffe0b4, 0.11, 0.06, 0.03, 32, { at: [0, SUNK - 0.115, 0], grain: 0 });
  edges(g, round);
  return g.build(0.001);
}

/**
 * What closes an opening that leads nowhere yet: a plate with a round window in a heavy frame. Its
 * origin is on the floor in the opening, with +X out of the room.
 */
export const pane = { radius: 0.6, middle: 1.38 } as const;
export function roomCover(): BufferGeometry {
  const j = new Joiner();
  const { cream, orange, navy, steel, brass, rubber, grey } = paints;
  const { radius, middle: up } = pane;
  const face = -0.16;
  const half = DOOR_HALF;
  /** Seen from inside, -Z is to the left here, so along the plate is along +Z the other way. */
  const on = (s: number, y: number, deep: number): Triple => [face + deep, y, s];
  // What is behind the gaps. Nothing may stand behind the window.
  const shut: Look = { ...rubber, dim: 0.5 };
  j.sheet(shut, (u, v) => [face + 0.02, v * 0.74, -half + 2 * half * u], 1, 1);
  padding(j, navy, [-half + 0.004, half - 0.004, 0.03, 0.655], on);
  j.block(orange, [0.02, 0.05, half * 2 - 0.008], {
    at: [face + 0.007, 0.692, 0],
    edge: 0.008,
    cells: [1, 1, 4],
    bare: '+x',
  });
  // The plate goes round the window in rings, which turn from square to round.
  const [low, high] = [0.728, DOOR_HEIGHT - 0.006];
  const wide = half - 0.006;
  const corner = 0.05;
  const rim = (angle: number, inset: number): readonly [number, number] => {
    const [c, s] = [cos(angle), sin(angle)];
    const [w, t] = [wide - inset, (s > 0 ? high - up : up - low) - inset];
    let far = min(w / max(1e-6, abs(c)), t / max(1e-6, abs(s)));
    const r = corner - inset;
    // Where that would be in the corner, it is on the arc instead.
    const [px, py] = [abs(c) * far - (w - r), abs(s) * far - (t - r)];
    if (px > 0 && py > 0) {
      const [mx, my] = [w - r, t - r];
      const along = abs(c) * mx + abs(s) * my;
      far = along + sqrt(max(0, along * along - (mx * mx + my * my - r * r)));
    }
    return [c * far, up + s * far];
  };
  const turns = [
    ...Array.from({ length: 48 }, (_, i) => (i / 48) * TAU),
    ...[-1, 1].flatMap((side) =>
      [high - up - corner / 2, low - up + corner / 2, high - up, low - up].map(
        (y) => (Math.atan2(y, side * (wide - corner * 0.3)) + TAU) % TAU,
      ),
    ),
  ].sort((a, b) => a - b);
  turns.push((turns[0] ?? 0) + TAU);
  j.sheet(
    shut,
    (turn, t) => {
      const [z, y] = rim(turn, -0.006);
      const [c, d] = [cos(turn) * (radius + 0.06), up + sin(turn) * (radius + 0.06)];
      return [face + 0.021, y + (d - y) * t, z + (c - z) * t];
    },
    turns,
    1,
  );
  j.sheet(
    cream,
    (turn, t) => {
      const [z0, y0] = rim(turn, 0);
      const [z1, y1] = rim(turn, 0.009);
      const [z2, y2] = [cos(turn) * (radius + 0.05), up + sin(turn) * (radius + 0.05)];
      if (t <= 1)
        return on(z0 + (z1 - z0) * t, y0 + (y1 - y0) * t, 0.012 * (1 - sqrt(max(0, t * (2 - t)))));
      return on(z1 + (z2 - z1) * (t - 1), y1 + (y2 - y1) * (t - 1), 0);
    },
    turns,
    [0, 0.35, 1, 2],
  );
  // The frame of the window: a broad flange, a step, and a throat that goes down to the glass.
  const out = { turn: [0, 0, PI / 2] as const, at: [face, up, 0] as const, sides: 56 };
  j.turned(
    grey,
    rounded(
      [
        [radius + 0.098, -0.002],
        [radius + 0.098, 0.018, 0.009],
        [radius + 0.036, 0.018, 0.006],
        [radius + 0.03, 0.042, 0.012],
        [radius + 0.004, 0.042, 0.01],
        [radius + 0.001, -0.02],
      ],
      2,
      false,
    ),
    out,
  );
  j.turned(
    { ...rubber, dim: 0.8 },
    [
      [radius + 0.002, -0.018],
      [radius - 0.012, -0.03],
      [radius - 0.008, -0.05],
    ],
    out,
  );
  // Domed nuts on the flange.
  for (let i = 0; i < 12; i++) {
    const turn = ((i + 0.5) / 12) * TAU;
    j.turned(
      steel,
      [
        [0.0135, 0],
        [0.0125, 0.008],
        [0, 0.013],
      ],
      {
        sides: 7,
        at: [face - 0.018, up + sin(turn) * (radius + 0.068), cos(turn) * (radius + 0.068)],
        turn: [0, 0, PI / 2],
      },
    );
  }
  // Two clamps of brass that hold it shut, with a wing to turn them by.
  for (const turn of [0.42, PI - 0.42]) {
    const r = radius + 0.05;
    j.group({ at: [face - 0.04, up + sin(turn) * r, cos(turn) * r], turn: [turn, 0, 0] }, () => {
      j.block(brass, [0.018, 0.034, 0.1], { edge: 0.007 });
      j.turned(
        brass,
        [
          [0.017, 0],
          [0.016, 0.02],
          [0, 0.026],
        ],
        { sides: 10, at: [-0.008, 0, 0.022], turn: [0, 0, PI / 2] },
      );
      j.block(brass, [0.02, 0.072, 0.009], { at: [-0.034, 0, 0.022], edge: 0.0042 });
    });
  }
  // A picture lamp over it, which is lit with the room.
  j.block(brass, [0.07, 0.014, 0.05], { at: [face - 0.03, 2.128, 0], edge: 0.005 });
  j.tube(
    brass,
    [
      [face - 0.066, 2.128, -0.3],
      [face - 0.066, 2.128, 0],
      [face - 0.066, 2.128, 0.3],
    ],
    0.0165,
    { sides: 14 },
  );
  // The room is on its -X side, and its light with it.
  const lamps = roomLamps.map((lamp): Lamp => ({
    ...lamp,
    at: [lamp.at[0] - 3, lamp.at[1], lamp.at[2]],
  }));
  return j.bake(
    [
      ...lamps.slice(0, 8),
      { at: [face - 0.09, 2.08, 0], colour: 0xffc27a, power: 0.8, reach: 0.22 },
    ],
    { ...roomAir, shut: [{ n: [0, 1, 0], d: 0 }] },
  );
}
export function coverGlow(): BufferGeometry {
  return new Forge(0)
    .box(0xffd9a0, [0.018, 0.004, 0.56], { at: [-0.226, 2.112, 0], grain: 0 })
    .build(0.001);
}
