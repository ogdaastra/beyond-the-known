import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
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

/** From the middle to a flat wall, and half the length of that wall. The corners are cut between them. */
const WALL = 2.72;
const SIDE = 1.55;
/** The outer edge of a door frame. */
const FRAME = DOOR_HALF + 0.095;

/** A point on the wall, `s` metres along it from the middle of one side, and the way out of it. */
interface Along {
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
}
/** How round the wall is where two sides of the room meet. */
const BEND = 0.42;
const reach = BEND * Math.tan(PI / 8);
const flat = SIDE - reach;
const arc = (BEND * PI) / 4;
const slant = (WALL - SIDE) * sqrt(2) - reach * 2;
/** All the way from the middle of one side to the middle of the next. */
export const QUARTER = (flat + arc) * 2 + slant;

/** From the middle of the -Z side to the middle of the +X side, seen from inside to the right. */
function along(s: number): Along {
  if (s > QUARTER / 2) {
    // The second half is the first one in a mirror that stands across the corner.
    const { x, z, nx, nz } = along(QUARTER - s);
    return { x: -z, z: -x, nx: -nz, nz: -nx };
  }
  if (s <= flat) return { x: s, z: -WALL, nx: 0, nz: 1 };
  const turn = min(PI / 4, (s - flat) / BEND);
  const [mx, mz] = [flat, BEND - WALL];
  const [x, z] = [mx + sin(turn) * BEND, mz - cos(turn) * BEND];
  const over = max(0, s - flat - arc) / sqrt(2);
  return { x: x + over, z: z + over, nx: -sin(turn), nz: cos(turn) };
}
/** Out of the wall is less than nothing, and into it is more. */
const wall = (s: number, y: number, deep = 0): Triple => {
  const { x, z, nx, nz } = along(s);
  return [x - nx * deep, y, z - nz * deep];
};

/** Where a strip needs points between these two places: few on the straights, and more in the bends. */
function stops(from: number, to: number): number[] {
  const bend = (start: number) => [0, 1, 2, 3, 4, 5].map((i) => start + (arc * i) / 5);
  const second = QUARTER - flat - arc;
  const all = [flat * 0.55, ...bend(flat), QUARTER / 2, ...bend(second), QUARTER - flat * 0.55];
  return [from, ...all.filter((s) => s > from + 0.03 && s < to - 0.03), to];
}

/** A pressed plate that lies on the wall, with round corners and a soft edge all round. */
function plate(
  j: Joiner,
  look: Look,
  [s0, s1, y0, y1]: readonly [number, number, number, number],
  lines: readonly number[],
  on: (s: number, y: number, deep: number) => Triple,
  round = 0.05,
  thick = 0.012,
): void {
  const rim = [0, 0.004, 0.012, round * 0.55, round];
  j.sheet(
    look,
    (u, v) => {
      let [s, y] = [u, v];
      // Into the corner, squares become quarters of a circle.
      const [p, q] = [max(s0 + round - s, s - s1 + round), max(y0 + round - y, y - y1 + round)];
      let gap = min(s - s0, s1 - s, y - y0, y1 - y);
      if (p > 0 && q > 0) {
        const far = max(p, q);
        const turn = (PI / 4) * (q / p);
        const [np, nq] =
          q > p ? [sin((PI / 4) * (p / q)), cos((PI / 4) * (p / q))] : [cos(turn), sin(turn)];
        s += (np * far - p) * (s < (s0 + s1) / 2 ? -1 : 1);
        y += (nq * far - q) * (y < (y0 + y1) / 2 ? -1 : 1);
        gap = round - far;
      }
      const t = min(1, gap / 0.009);
      return on(s, y, thick * (1 - sqrt(max(0, t * (2 - t)))));
    },
    [...rim.map((e) => s0 + e), ...lines, ...[...rim].reverse().map((e) => s1 - e)],
    [...rim.map((e) => y0 + e), ...[...rim].reverse().map((e) => y1 - e)],
  );
}

/** Padding in upright channels, stitched between them. */
function padding(
  j: Joiner,
  look: Look,
  [s0, s1, y0, y1]: readonly [number, number, number, number],
  on: (s: number, y: number, deep: number) => Triple,
  pitch = 0.125,
): void {
  const count = max(1, Math.round((s1 - s0) / pitch));
  const wide = (s1 - s0) / count;
  const us = Array.from({ length: count }, (_, i) =>
    [0, 0.16, 0.5, 0.84].map((t) => s0 + (i + t) * wide),
  )
    .flat()
    .concat(s1);
  const fall = (s: number, y: number) => {
    const t = ((s - s0) / wide) % 1;
    const over = min(1, (y - y0) / 0.02, (y1 - y) / 0.02);
    return (1 - max(0, sin(t * PI)) ** 0.55) * 0.02 + (1 - sqrt(max(0, over * (2 - over)))) * 0.02;
  };
  j.sheet(
    { ...look, dim: (_x, _y, _z, u, v) => 1 - 0.62 * min(1, fall(u, v) / 0.02) ** 1.5 },
    (s, y) => on(s, y, fall(s, y)),
    us,
    [y0, y0 + 0.02, y1 - 0.02, y1],
  );
}

/** A strip along the wall with this outline, drawn from its foot over the front to its top. */
function strip(
  j: Joiner,
  look: Look,
  [s0, s1]: readonly [number, number],
  outline: readonly (readonly [deep: number, y: number])[],
): void {
  const lengths = outline.map((at, i) =>
    outline
      .slice(1, i + 1)
      .reduce(
        (sum, [d, y], n) => sum + hypot(d - (outline[n]?.[0] ?? 0), y - (outline[n]?.[1] ?? 0)),
        0 * at[0],
      ),
  );
  const last = outline.length - 1;
  j.sheet(
    look,
    (s, t) => {
      const i = min(last - 1, Math.floor(t));
      const [a, b] = [outline[i] ?? [0, 0], outline[i + 1] ?? [0, 0]];
      const f = t - i;
      return wall(s, a[1] + (b[1] - a[1]) * f, a[0] + (b[0] - a[0]) * f);
    },
    stops(s0, s1),
    outline.map((_, i) => i),
    { uv: (_at, s, t) => [s, lengths[Math.round(t)] ?? 0] },
  );
}

/** Where the ceiling starts to bend in, where it is level, and how far the ring of light is sunk into it. */
const [SPRING, LEVEL, SUNK] = [2.35, 2.64, 2.725];
/** The opening in the middle of the ceiling. */
const EYE = 1.44;

/** Between the cornice and the ring in the middle, `t` from 0 to 1. */
function vault(s: number, t: number, down = 0): Triple {
  const [x, , z] = wall(s, 0);
  const angle = (s / QUARTER) * (PI / 2) - PI / 2;
  const [c, d] = [cos(angle) * EYE, sin(angle) * EYE];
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

/** One corner of the room with the door to the right of it. The other three are the same. */
function quarter(j: Joiner): void {
  const { cream, pale, orange, navy, grey, steel, rubber, oak } = paints;
  const [from, to] = [FRAME - 0.01, QUARTER - FRAME + 0.01];
  const both = [from, to] as const;
  // Set back at the floor, so that the wall seems to stand clear of it.
  strip(j, { ...rubber, dim: 0.6 }, both, [
    [0.05, 0],
    [0.05, 0.08],
    [0.0, 0.082],
  ]);
  padding(j, navy, [from, to, 0.084, 0.985], wall);
  // One line of orange all round, between two dark gaps.
  strip(j, { tint: 0x20282e }, both, [
    [0.02, 0.984],
    [0.018, 1.1],
  ]);
  strip(
    j,
    orange,
    both,
    rounded(
      [
        [0.016, 1.004],
        [-0.003, 1.004, 0.009],
        [-0.003, 1.082, 0.009],
        [0.016, 1.082],
      ],
      3,
      false,
    ),
  );
  // Three pressed plates, and what is behind the gaps between them.
  strip(j, { tint: 0x3a3d3c, dim: 0.6 }, both, [
    [0.014, 1.09],
    [0.014, 2.3],
  ]);
  const seam = SIDE - 0.2;
  const [y0, y1] = [1.098, 2.186];
  for (const [s0, s1] of [
    [from, seam - 0.004],
    [seam + 0.004, QUARTER - seam - 0.004],
    [QUARTER - seam + 0.004, to],
  ] as const) {
    plate(j, cream, [s0, s1, y0, y1], stops(s0 + 0.04, s1 - 0.04).slice(1, -1), wall, 0.04);
    // Held by a screw near each corner.
    for (const s of [s0 + 0.045, s1 - 0.045])
      for (const y of [y0 + 0.045, y1 - 0.045]) {
        const { x, z, nx, nz } = along(s);
        j.screw(steel, 0.0085, {
          at: [x, y, z],
          turn: [PI / 2, 0, -Math.atan2(nx, nz)],
        });
      }
  }
  // Over the doors as well: a band, and a cornice of oak with a strip of light hidden behind it.
  const whole = [0, QUARTER] as const;
  strip(j, cream, whole, [
    [0.004, 2.194],
    [0, 2.2],
    [0, 2.285],
  ]);
  strip(
    j,
    oak,
    whole,
    rounded(
      [
        [0, 2.284],
        [-0.03, 2.284, 0.008],
        [-0.062, 2.318, 0.014],
        [-0.062, 2.372, 0.007],
        [-0.046, 2.372, 0.005],
        [-0.046, 2.35],
        [0.004, 2.35],
      ],
      2,
      false,
    ),
  );
  // The light from behind it runs up the vault and dies away towards the middle.
  const washed: Look = {
    ...pale,
    gloss: 0.12,
    dim: (_x, _y, _z, _u, v) => 0.8 + 1.25 * exp(-v * 4.2) * ease(v * 9 + 0.35),
  };
  j.sheet(washed, vault, stops(0, QUARTER), [0, 0.05, 0.12, 0.24, 0.42, 0.68, 1]);
  // Ribs, like the frames of a boat.
  for (const s of [flat + arc / 2, QUARTER - flat - arc / 2]) {
    const half = 0.026;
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
        return vault(s + side * (1 + 0.6 * v), v, down);
      },
      outline.map((_, i) => i),
      [0, 0.16, 0.34, 0.54, 0.76, 1],
      { uv: (_at, u, v) => [v * 1.5, u * 0.012] },
    );
  }
  doorway(j, { cream, orange, grey, steel, rubber });
}

/** What is round an opening in the +X side: a frame, the lining and a sill. */
function doorway(
  j: Joiner,
  {
    cream,
    orange,
    grey,
    steel,
    rubber,
  }: Record<'cream' | 'orange' | 'grey' | 'steel' | 'rubber', Look>,
): void {
  const [half, high] = [DOOR_HALF, DOOR_HEIGHT];
  const [out, top] = [FRAME, high + 0.082];
  const steps = [0.25, 0.6, 1.1, 1.6, 2];
  j.board(
    grey,
    [
      [half, 0],
      [out, 0],
      ...steps.map((y) => [out, y] as const),
      ...rounded(
        [
          [out, 2],
          [out, top, 0.07],
          [0, top],
        ],
        5,
        false,
      ).slice(1, -1),
      [0.3, top],
      [-0.3, top],
      ...rounded(
        [
          [0, top],
          [-out, top, 0.07],
          [-out, 2],
        ],
        5,
        false,
      ).slice(1, -1),
      ...[...steps].reverse().map((y) => [-out, y] as const),
      [-out, 0],
      [-half, 0],
      ...steps.map((y) => [-half, y] as const),
      [-half, high],
      [-0.3, high],
      [0.3, high],
      [half, high],
      ...[...steps].reverse().map((y) => [half, y] as const),
    ],
    0.064,
    { at: [WALL - 0.013, 0, 0], turn: [0, -PI / 2, 0], edge: 0.011 },
  );
  const face = WALL - 0.045;
  for (const [y, z] of [
    ...[0.16, 0.72, 1.28, 1.84].flatMap((y) => [-1, 1].map((side) => [y, side] as const)),
  ])
    j.screw(steel, 0.0095, { at: [face, y, z * (half + 0.048)], turn: [0, 0, PI / 2] });
  // The lining, with a seal let into it where the next room begins.
  const [x0, x1] = [WALL, 3];
  const wallOf =
    (side: number) =>
    (u: number, v: number): Triple => {
      const x = side > 0 ? x1 + (x0 - x1) * u : x0 + (x1 - x0) * u;
      return [x, v * high, side * (half + 0.0012)];
    };
  for (const side of [-1, 1]) {
    j.sheet(orange, wallOf(side), 2, [0, 0.06, 0.2, 0.5, 0.8, 1], { size: [0.3, 2.2] });
    j.block(rubber, [0.022, high, 0.008], {
      at: [2.95, high / 2, side * (half - 0.001)],
      edge: 0.003,
    });
  }
  j.sheet(cream, (u, v) => [x0 + (x1 - x0) * v, high + 0.0012, half - 2 * half * u], 5, 2);
  j.turned(
    steel,
    [
      [0.056, 0],
      [0.052, 0.008],
      [0.042, 0.004],
    ],
    { at: [2.85, high, 0], turn: [PI, 0, 0] },
  );
  // Ridges underfoot.
  j.block({ ...steel, tint: 0x8d979b }, [0.31, 0.012, half * 2], {
    at: [2.857, -0.0025, 0],
    edge: 0.003,
    cells: [1, 1, 4],
    bare: '-y',
  });
  const ridge = half - 0.08;
  const over = [
    [-0.008, 0.002],
    [-0.005, 0.007],
    [0.005, 0.007],
    [0.008, 0.002],
  ] as const;
  for (let i = 0; i < 6; i++)
    j.sheet(
      { ...steel, tint: 0x6d777c },
      (u, v) => {
        const [x, y] = over[Math.round(v)] ?? [0, 0];
        return [2.76 + i * 0.037 - x, y, (u * 2 - 1) * ridge];
      },
      1,
      [0, 1, 2, 3],
      { size: [ridge * 2, 0.01] },
    );
  // The plate of the switch beside it.
  j.block({ ...rubber, tint: 0x232d35, gloss: 0.35 }, [0.02, 0.24, 0.13], {
    at: [WALL - 0.012, 1.32, half + 0.21],
    edge: 0.007,
    steps: 2,
    bare: '+x',
  });
  for (const y of [1.225, 1.415])
    j.screw(steel, 0.006, { at: [WALL - 0.022, y, half + 0.21], turn: [0, 0, PI / 2] });
}

/** Planks, a border of one plank along the walls, and a rug. */
function floor(j: Joiner): void {
  const { teak } = paints;
  const deck: Look = {
    tint: 0x9a6a44,
    of: made.deck,
    gloss: 0.56,
    dim: (x, _y, z) => 1 - 0.35 * ease((hypot(x, z) - 2.2) / 1),
  };
  const border = 0.115;
  for (let k = 0; k < 4; k++) {
    const turned = ([x, y, z]: Triple): Triple => {
      const [c, s] = [Math.round(cos((k * PI) / 2)), Math.round(sin((k * PI) / 2))];
      return [x * c + z * s, y, z * c - x * s];
    };
    j.sheet(
      deck,
      (u, v) => {
        const [x, , z] = wall(u * QUARTER, 0, -border);
        const angle = (u * PI) / 2 - PI / 2;
        const [c, d] = [cos(angle) * 1.33, sin(angle) * 1.33];
        return turned([c + (x - c) * v, 0, d + (z - d) * v]);
      },
      16,
      [0, 0.3, 0.6, 0.85, 1],
      { uv: ([x, , z]) => [x, z] },
    );
    j.sheet(
      { ...teak, dim: 0.72 },
      (u, v) => turned(wall(u * QUARTER, 0.0005, 0.004 - border + (border + 0.046) * v)),
      24,
      1,
      { uv: (_at, u, v) => [u * QUARTER, v * 0.16 + k] },
    );
    j.sheet(
      { tint: 0x17120e },
      (u, v) => turned(wall(u * QUARTER, 0.0002, 0.012 * v - border - 0.006)),
      24,
      1,
    );
  }
  // Its rings of colour are drawn by the surface (`bands` in cabin-skin.ts).
  j.turned(
    { of: made.rug, tint: RUG },
    [
      [1.362, 0],
      [1.356, 0.0045],
      [1.1, 0.0045],
      [0.6, 0.0045],
      [0, 0.0045],
    ],
    { sides: 72, uv: ([x, , z]) => [x, z] },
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
function fourfold(part: BufferGeometry): BufferGeometry[] {
  return [0, 1, 2, 3].map((k) =>
    k ? part.clone().applyMatrix4(new Matrix4().makeRotationY((k * PI) / 2)) : part,
  );
}
function joined(parts: readonly BufferGeometry[]): BufferGeometry {
  const whole = new BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'skin']) {
    const lists = parts.map((part) => part.getAttribute(name));
    const each = lists[0]?.itemSize ?? 3;
    const all = new Float32Array(lists.reduce((sum, { array }) => sum + array.length, 0));
    let at = 0;
    for (const { array } of lists) {
      all.set(array, at);
      at += array.length;
    }
    whole.setAttribute(name, new Float32BufferAttribute(all, each));
  }
  for (const part of parts) part.dispose();
  whole.computeBoundingSphere();
  return whole;
}

/** Walls, floor and ceiling, with their light in them. */
export function roomCabin(): BufferGeometry {
  const [corner, rest] = [new Joiner(), new Joiner()];
  quarter(corner);
  floor(rest);
  middle(rest);
  const one = corner.bake(roomLamps, roomAir);
  return joined([...fourfold(one), rest.bake(roomLamps, roomAir)]);
}

/** Everything in the room that shines by itself. */
export function roomGlow(): BufferGeometry {
  const g = new Forge(0);
  const flat = { turn: [PI / 2, 0, 0] as const, grain: 0 };
  g.hoop(0xffe9c9, RING, 0.034, 56, { at: [0, SUNK - 0.024, 0], ...flat });
  g.tube(0xffe0b4, 0.085, 0.11, 0.02, 32, { at: [0, SUNK - 0.09, 0], grain: 0 });
  g.tube(0xffe0b4, 0.11, 0.06, 0.03, 32, { at: [0, SUNK - 0.115, 0], grain: 0 });
  for (let k = 0; k < 4; k++) {
    const turn = (k * PI) / 2;
    const place = (s: number, deep: number): Triple => {
      const [x, , z] = wall(s, 0, deep);
      return [x * cos(turn) + z * sin(turn), 2.353, z * cos(turn) - x * sin(turn)];
    };
    for (let i = 0; i < 22; i++) {
      const [a, b] = [(i / 22) * QUARTER, ((i + 1) / 22) * QUARTER];
      g.quad(place(a, -0.04), place(b, -0.04), place(b, -0.006), place(a, -0.006), [0xffca8c]);
    }
    const [x, z] = [cos(turn) * 2.85, -sin(turn) * 2.85];
    g.tube(0xffe2b4, 0.041, 0.041, 0.006, 20, { at: [x, DOOR_HEIGHT - 0.001, z], grain: 0 });
  }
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
