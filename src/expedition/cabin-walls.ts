import { BufferGeometry, Euler, Float32BufferAttribute, Quaternion, Vector3 } from 'three';
import { paints } from './cabin-bits';
import { DOOR_HALF, DOOR_HEIGHT, switchAt } from './habitat-shapes';
import { type Joiner, rounded, type Look, type Pair, type Placing } from './joinery';

/**
 * What the walls of every room are made of: a padded lower half, one line of orange, pressed plates
 * held by screws, a cornice of oak with light behind it, and the frames of doors and windows. They
 * follow a line on the floor, whatever shape the room has.
 */
type Triple = readonly [number, number, number];
const { abs, ceil, cos, floor, hypot, max, min, PI, sin, sqrt, tan } = Math;

/** The outer edge of a door frame. */
export const FRAME = DOOR_HALF + 0.095;

/** A point on the wall, `s` metres along it, and the way out of it into the room. */
export interface Along {
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
}
/** A line that a wall follows. Seen from inside the room it runs to the right. */
export interface Course {
  readonly long: number;
  readonly at: (s: number) => Along;
  /** A point on the wall. `deep` is into it, and less than nothing is out of it. */
  readonly on: (s: number, y: number, deep?: number) => Triple;
  /** Where a strip needs points between these two places: few on the straights, more in the bends. */
  readonly stops: (from: number, to: number) => number[];
}

/** A wall along these points of [x, z], bent round by `bend` where it turns. */
export function course(
  points: readonly Pair[],
  bend: number,
  /** The longest piece without a point in it, and places that must have one. */
  { cell = 0.7, cuts = [] }: { readonly cell?: number; readonly cuts?: readonly number[] } = {},
): Course {
  interface Part {
    readonly from: number;
    readonly long: number;
    readonly at: (s: number) => Along;
    readonly steps: number;
  }
  const parts: Part[] = [];
  let far = 0;
  let back = 0;
  for (const [i, [x0, z0]] of points.entries()) {
    const next = points[i + 1];
    if (!next) break;
    const [dx, dz] = [next[0] - x0, next[1] - z0];
    const whole = hypot(dx, dz);
    const [tx, tz] = [dx / whole, dz / whole];
    const after = points[i + 2];
    let turn = 0;
    if (after) {
      const [ex, ez] = [after[0] - next[0], after[1] - next[1]];
      turn = Math.atan2(tx * ez - tz * ex, tx * ex + tz * ez);
    }
    const reach = bend * tan(abs(turn) / 2);
    const [start, long] = [back, whole - back - reach];
    const base = far;
    if (long > 1e-6) {
      const at = (s: number): Along => ({
        x: x0 + tx * (start + s - base),
        z: z0 + tz * (start + s - base),
        nx: -tz,
        nz: tx,
      });
      parts.push({ from: base, long, at, steps: ceil(long / cell - 1e-6) });
      far += long;
    }
    if (turn) {
      const [sx, sz] = [next[0] - tx * reach, next[1] - tz * reach];
      const side = Math.sign(turn);
      // The middle that it bends about, on the side that it turns to.
      const [mx, mz] = [sx - tz * bend * side, sz + tx * bend * side];
      const bent = far;
      const arc = bend * abs(turn);
      const at = (s: number): Along => {
        const angle = ((s - bent) / bend) * side;
        const [c, d] = [cos(angle), sin(angle)];
        const [nx, nz] = [-tz * c - tx * d, tx * c - tz * d];
        return { x: mx - nx * bend * side, z: mz - nz * bend * side, nx, nz };
      };
      parts.push({
        from: bent,
        long: arc,
        at,
        steps: max(2, ceil(abs(turn) / (bend < 0.1 ? 0.4 : 0.17))),
      });
      far += arc;
    }
    back = reach;
  }
  const all = parts.flatMap(({ from, long, steps }) =>
    Array.from({ length: steps }, (_, i) => from + (long * i) / steps),
  );
  all.push(far, ...cuts);
  all.sort((a, b) => a - b);
  const at = (s: number): Along => {
    const part = parts.findLast(({ from }) => s >= from - 1e-9) ?? parts[0];
    if (!part) throw new Error('A wall of no length');
    return part.at(s);
  };
  return {
    long: far,
    at,
    on: (s, y, deep = 0) => {
      const { x, z, nx, nz } = at(s);
      return [x - nx * deep, y, z - nz * deep];
    },
    stops: (from, to) => {
      const between = all.filter((s) => s > from + 0.03 && s < to - 0.03);
      return [from, ...between.filter((s, i) => s - (between[i - 1] ?? -9) > 1e-3), to];
    },
  };
}

/** A pressed plate that lies on the wall, with round corners and a soft edge all round. */
export function plate(
  j: Joiner,
  look: Look,
  [s0, s1, y0, y1]: readonly [number, number, number, number],
  lines: readonly number[],
  on: (s: number, y: number, deep: number) => Triple,
  round = 0.05,
  thick = 0.012,
): void {
  const rim = [0, 0.004, 0.012, round * 0.55, round].sort((a, b) => a - b);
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
export function padding(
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
export function strip(
  j: Joiner,
  wall: Course,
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
      const i = min(last - 1, floor(t));
      const [a, b] = [outline[i] ?? [0, 0], outline[i + 1] ?? [0, 0]];
      const f = t - i;
      return wall.on(s, a[1] + (b[1] - a[1]) * f, a[0] + (b[0] - a[0]) * f);
    },
    wall.stops(s0, s1),
    outline.map((_, i) => i),
    { uv: (_at, s, t) => [s, lengths[Math.round(t)] ?? 0] },
  );
}

/** Heights that all rooms share, so that the lines run on from one into the next. */
const [PLATES, OVER] = [1.098, 2.186];

export interface Panels {
  readonly from: number;
  readonly to: number;
  /** Where one plate ends and the next begins. */
  readonly seams?: readonly number[];
  /** The top of the plates. */
  readonly top?: number;
  /** What the lower half is padded with. */
  readonly soft?: Look;
  /** The top of that half, without the line and the plates over it. */
  readonly sill?: number;
  /** How far it is set back at the floor. */
  readonly kick?: number;
}
/** All of a wall up to its cornice. */
export function panelled(j: Joiner, wall: Course, panels: Panels): void {
  const { cream, orange, navy, steel, rubber } = paints;
  const { from, to, seams = [], top = OVER, soft = navy, sill, kick = 0.05 } = panels;
  const both = [from, to] as const;
  // Set back at the floor, so that the wall seems to stand clear of it.
  strip(j, wall, { ...rubber, dim: 0.6 }, both, [
    [kick, 0],
    [kick, 0.12],
  ]);
  padding(j, soft, [from, to, 0.084, sill ?? 0.985], wall.on);
  if (sill) return;
  // One line of orange all round, between two dark gaps.
  strip(j, wall, { tint: 0x20282e }, both, [
    [0.042, 0.955],
    [0.018, 1.1],
  ]);
  strip(
    j,
    wall,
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
  // Pressed plates, and what is behind the gaps between them.
  strip(j, wall, { tint: 0x3a3d3c, dim: 0.6 }, both, [
    [0.014, 1.09],
    [0.014, top + 0.114],
  ]);
  const ends = [from, ...seams, to];
  for (const [i, end] of ends.slice(1).entries()) {
    const s0 = (ends[i] ?? 0) + (i ? 0.004 : 0);
    const s1 = end - (i + 2 < ends.length ? 0.004 : 0);
    const lines = wall.stops(s0 + 0.04, s1 - 0.04).slice(1, -1);
    plate(j, cream, [s0, s1, PLATES, top], lines, wall.on, 0.04);
    // Held by a screw near each corner.
    for (const s of [s0 + 0.045, s1 - 0.045])
      for (const y of [PLATES + 0.045, top - 0.045]) {
        const { x, z, nx, nz } = wall.at(s);
        j.screw(steel, 0.0085, { at: [x, y, z], turn: [PI / 2, 0, -Math.atan2(nx, nz)] });
      }
  }
}

/** Oak along the top of a wall, `foot` metres up. A strip of light lies hidden behind it. */
export function cornice(
  j: Joiner,
  wall: Course,
  both: readonly [number, number],
  foot: number,
  /** Where along the wall it ends in a block. */
  ends: readonly number[] = [],
): void {
  strip(
    j,
    wall,
    paints.oak,
    both,
    rounded(
      [
        [0, foot],
        [-0.03, foot, 0.008],
        [-0.062, foot + 0.034, 0.014],
        [-0.062, foot + 0.088, 0.007],
        [-0.046, foot + 0.088, 0.005],
        [-0.046, foot + 0.066],
        [0.004, foot + 0.066],
      ],
      2,
      false,
    ),
  );
  for (const s of ends) {
    const { x, z, nx, nz } = wall.at(s);
    j.block(paints.oak, [0.014, 0.1, 0.075], {
      at: [x + nx * 0.034, foot + 0.044, z + nz * 0.034],
      turn: [0, Math.atan2(nx, nz), 0],
      edge: 0.004,
    });
  }
}

/** What is round an opening in a wall at +X: a frame, the lining as far as `end`, and a sill. */
export function doorway(
  j: Joiner,
  wall: number,
  end: number,
  /** Where the plate of a light switch is, if it has one. */
  plate: 'wall' | 'frame' | null = null,
): void {
  const { cream, orange, grey, steel, rubber } = paints;
  const [half, high] = [DOOR_HALF, DOOR_HEIGHT];
  const [out, top] = [FRAME, high + 0.082];
  const steps = [0.3, 1.1, 2];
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
    { at: [wall - 0.013, 0, 0], turn: [0, -PI / 2, 0], edge: 0.011 },
  );
  const face = wall - 0.045;
  for (const [y, z] of [
    ...[0.16, 0.72, 1.28, 1.84].flatMap((y) => [-1, 1].map((side) => [y, side] as const)),
  ])
    j.screw(steel, 0.0095, { at: [face, y, z * (half + 0.048)], turn: [0, 0, PI / 2] });
  // The lining, with a seal let into it where the next room begins.
  const [x0, x1] = [wall, end];
  const long = end - wall;
  const wallOf =
    (side: number) =>
    (u: number, v: number): Triple => {
      const x = side > 0 ? x1 + (x0 - x1) * u : x0 + (x1 - x0) * u;
      return [x, v * (high + 0.012) - 0.012, side * (half + 0.0012)];
    };
  for (const side of [-1, 1]) {
    j.sheet(orange, wallOf(side), 2, [0, 0.06, 0.2, 0.5, 0.8, 1], { size: [0.3, 2.2] });
    j.block(rubber, [0.022, high, 0.008], {
      at: [end - 0.05, high / 2, side * (half - 0.001)],
      edge: 0,
      bare: '-y+y',
    });
  }
  j.sheet(cream, (u, v) => [x0 + (x1 - x0) * v, high + 0.0012, half - 2 * half * u], 5, 2);
  // A lamp in the lintel, where there is room for one.
  if (long > 0.19)
    j.turned(
      steel,
      [
        [0.056, 0],
        [0.052, 0.008],
        [0.042, 0.004],
      ],
      { at: [end - 0.15, high, 0], turn: [PI, 0, 0] },
    );
  // Ridges underfoot.
  j.block({ ...steel, tint: 0x8d979b }, [long + 0.03, 0.012, half * 2], {
    at: [wall - 0.003 + (long + 0.03) / 2 - 0.015, -0.0025, 0],
    edge: 0,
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
  for (let i = 0; i < Math.round((long - 0.06) / 0.037); i++)
    j.sheet(
      { ...steel, tint: 0x6d777c },
      (u, v) => {
        const [x, y] = over[Math.round(v)] ?? [0, 0];
        return [wall + 0.04 + i * 0.037 - x, y, (u * 2 - 1) * ridge];
      },
      1,
      [0, 1, 2, 3],
      { size: [ridge * 2, 0.01] },
    );
  if (!plate) return;
  const [x, , z] = switchAt(wall, plate);
  j.block(
    { ...rubber, tint: 0x232d35, gloss: 0.35 },
    [0.02, 0.24, plate === 'wall' ? 0.13 : 0.088],
    {
      at: [x + 0.003, 1.32, z],
      edge: 0.005,
      bare: '+x',
    },
  );
  for (const y of [1.225, 1.415])
    j.screw(steel, 0.006, { at: [x - 0.007, y, z], turn: [0, 0, PI / 2] });
}

/** Parts that are lit already, as one. */
export function joined(parts: readonly BufferGeometry[]): BufferGeometry {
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

/** One step of a frame: half its width and height there, how round its corners are, and how far out. */
export type Level = readonly [wide: number, high: number, round: number, out: number];
/**
 * A frame round something with round corners, from its outer edge to its inner one. It lies in the
 * plane of X and Y about its middle, and faces +Z. Steps that turn sharply have a hard edge.
 */
export function framed(
  j: Joiner,
  look: Look,
  levels: readonly Level[],
  placing: Placing & { readonly steps?: number } = {},
): void {
  const { steps = 5, ...rest } = placing;
  const count = 4 * (steps + 1);
  const spot = (i: number, [wide, high, round, out]: Level): Triple => {
    const n = ((i % count) + count) % count;
    const corner = floor(n / (steps + 1));
    const angle = (corner + (n % (steps + 1)) / steps) * (PI / 2);
    const [sx, sy] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ][corner] ?? [1, 1];
    return [
      (sx ?? 1) * (wide - round) + cos(angle) * round,
      (sy ?? 1) * (high - round) + sin(angle) * round,
      out,
    ];
  };
  const mix = (a: Triple, b: Triple, t: number): Triple => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const part = (some: readonly Level[]) => {
    const on = (u: number, level: Level) => {
      const i = floor(u);
      return mix(spot(i, level), spot(i + 1, level), u - i);
    };
    const last = some.length - 1;
    j.sheet(
      look,
      (u, v) => {
        const k = min(last - 1, floor(v));
        const [a, b] = [some[k], some[k + 1]];
        return a && b ? mix(on(u, a), on(u, b), v - k) : [0, 0, 0];
      },
      Array.from({ length: count + 1 }, (_, i) => i),
      some.map((_, i) => i),
      { ...rest, uv: ([x, y], _u, v) => [abs(x) > abs(y) ? y : x, v * 0.02] },
    );
  };
  let from = 0;
  for (let i = 1; i + 1 < levels.length; i++) {
    const [a, b, c] = [levels[i - 1], levels[i], levels[i + 1]];
    if (!a || !b || !c) break;
    const lean = (p: Level, q: Level) => Math.atan2(q[3] - p[3], p[0] - q[0]);
    const off = abs(lean(a, b) - lean(b, c));
    if (min(off, 2 * PI - off) < 0.9) continue;
    part(levels.slice(from, i + 1));
    from = i;
  }
  part(levels.slice(from));
}

/** A nut with a round head, on something that faces +Y of its placing. */
export const nut = (j: Joiner, look: Look, placing: Placing): void => {
  j.turned(
    look,
    [
      [0.0135, 0],
      [0.0125, 0.008],
      [0, 0.013],
    ],
    { sides: 7, ...placing },
  );
};
/** A clamp of brass with a wing to turn it by. It faces +Y, and lies along Z. */
export function clamp(j: Joiner, placing: Placing): void {
  const { brass } = paints;
  j.group(placing, () => {
    j.block(brass, [0.034, 0.018, 0.1], { edge: 0.007, bare: '-y' });
    j.turned(
      brass,
      [
        [0.017, 0],
        [0.016, 0.02],
        [0, 0.026],
      ],
      { sides: 10, at: [0, 0.008, 0.022] },
    );
    j.block(brass, [0.072, 0.02, 0.009], { at: [0, 0.034, 0.022], edge: 0, bare: '-y' });
  });
}

/** A bar that holds panes, seen from the side that `from` is on. Its back lies on the glass. */
export function bar(
  j: Joiner,
  look: Look,
  p: Triple,
  q: Triple,
  { wide, deep, from }: { wide: number; deep: number; from: Triple },
): void {
  const [a, b, eye] = [new Vector3(...p), new Vector3(...q), new Vector3(...from)];
  const way = b.clone().sub(a);
  const long = way.length();
  way.normalize();
  const face = eye.sub(a.clone().add(b).multiplyScalar(0.5));
  face.addScaledVector(way, -face.dot(way)).normalize();
  const side = way.clone().cross(face);
  const part = (paint: Look, outline: readonly (readonly [number, number])[]) => {
    j.sheet(
      paint,
      (u, v) => {
        const i = min(outline.length - 2, floor(u));
        const [[x0, y0], [x1, y1]] = [outline[i] ?? [0, 0], outline[i + 1] ?? [0, 0]];
        const [x, y] = [x0 + (x1 - x0) * (u - i), y0 + (y1 - y0) * (u - i)];
        const at = a.clone().addScaledVector(way, v * long);
        at.addScaledVector(side, x).addScaledVector(face, y);
        return [at.x, at.y, at.z];
      },
      outline.map((_, i) => i),
      1,
      { uv: (_at, u, v) => [v * long, u * 0.02] },
    );
  };
  const w = wide / 2;
  part({ ...paints.rubber, dim: 0.8 }, [
    [-w - 0.016, 0.003],
    [w + 0.016, 0.003],
  ]);
  part(look, [
    [-w, 0],
    [-w, deep * 0.72],
    [-w * 0.72, deep],
    [w * 0.72, deep],
    [w, deep * 0.72],
    [w, 0],
  ]);
}
/** What turns +Y of a part that way. */
export const facing = (way: Vector3): Triple => {
  const { x, y, z } = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way),
  );
  return [x, y, z];
};

/** A round plate over the place where bars meet, bolted through to its other half outside. */
export function joint(j: Joiner, at: Vector3, way: Vector3, size: number): void {
  const { steel } = paints;
  j.group({ at: [at.x, at.y, at.z], turn: facing(way), scale: size / 0.078 }, () => {
    j.turned(
      steel,
      [
        [0.078, -0.02],
        [0.078, 0.006],
        [0.07, 0.013],
        [0, 0.015],
      ],
      { sides: 14 },
    );
    for (let i = 0; i < 4; i++)
      nut(j, steel, {
        at: [cos((i * PI) / 2 + 0.6) * 0.048, 0.013, sin((i * PI) / 2 + 0.6) * 0.048],
      });
  });
}
