import {
  CatmullRomCurve3,
  Color,
  Vector3,
  type BufferGeometry,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Vec3 } from '../contracts';
import { Forge, sectionPoint, type Station } from './forge';

/**
 * The survey craft is a listening horn that somebody lives in. Its doors open into a bell, the
 * hull narrows to a pipe, and the pipe comes back over the roof to a small horn above the pillow.
 * It has no windscreen, because it finds its way by ear.
 */

/** The lacquer inside the horn. Nothing else that the expedition owns is this colour. */
export const lacquer = 0x3a7a61;
export const deep = 0x245745;
/** Out on the petals, which mostly hang in their own shade. */
const open = 0x58a98a;
const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const steel = 0x7d8a92;
const dark = 0x1c2731;

type Triple = readonly [number, number, number];
const TAU = Math.PI * 2;

/** The rim of the hull, which the petals are hinged to. */
const PETALS = 7;
const SPAN = (Math.PI * 1.42) / PETALS;
const THICK = 0.055;

/** The bell at `v`, from 0 at the hinges to 1 at the edge. It turns outwards like a trumpet's. */
function bell(v: number): Station {
  const bend = v * Math.PI * 0.47;
  const out = 1 - Math.cos(bend);
  return {
    x: -3.38 - 1.5 * Math.sin(bend),
    half: 1.98 + 1.2 * out,
    low: 0.2 - 0.2 * out,
    high: 3.14 + 1.5 * out,
    square: 3.4 - 0.9 * v,
  };
}
const middleOf = (petal: number) => Math.PI / 2 + (petal - (PETALS - 1) / 2) * SPAN;

/** A place on a petal: `u` from edge to edge, -1 to 1, and `v` from the hinge to the tip. */
function onPetal(petal: number, u: number, v: number): Vector3 {
  // The tip is round, and the petals stand a little apart, more so further out.
  const reach = v * (1 - 0.13 * Math.abs(u) ** 3);
  const width = 0.985 - 0.035 * reach ** 2;
  const [x, y, z] = sectionPoint(bell(reach), middleOf(petal) + (u * width * SPAN) / 2);
  return new Vector3(x, y, z);
}

/** Which way the horn's inside is, at a place on a petal. */
function inwards(petal: number, u: number, v: number): Vector3 {
  const e = 0.02;
  const across = onPetal(petal, u + e, v).sub(onPetal(petal, u - e, v));
  const along = onPetal(petal, u, v + e).sub(onPetal(petal, u, v - e));
  const n = across.cross(along).normalize();
  const middle = new Vector3(-4.6, 1.7, 0).sub(onPetal(petal, u, v));
  return n.dot(middle) < 0 ? n.negate() : n;
}

/** Lighter towards the edge, where more of the sky gets to it. */
const lacquered = (v: number) => between(lacquer, open, v * 1.4);

/** The colour of a petal's inside: lacquer, with one cream line that keeps off the edge. */
function lining(u: number, v: number): number {
  const side = Math.abs(u);
  const line = (side > 0.83 && side < 0.875 && v < 0.93) || (v > 0.9 && v < 0.93 && side < 0.875);
  if (line) return pale;
  return lacquered(v);
}
const between = (from: number, to: number, part: number) =>
  new Color(from).lerp(new Color(to), Math.min(1, Math.max(0, part))).getHex();

const across = [
  -1, -0.94, -0.876, -0.874, -0.831, -0.829, -0.6, -0.36, -0.12, 0.12, 0.36, 0.6, 0.829, 0.831,
  0.874, 0.876, 0.94, 1,
];
const along = [0, 0.09, 0.11, 0.25, 0.4, 0.55, 0.7, 0.82, 0.899, 0.901, 0.929, 0.931, 1];

function face(f: Forge, corners: readonly Vector3[], out: Vector3, tints: readonly number[]) {
  const [a, b, c, d] = corners;
  if (!a || !b || !c || !d) return;
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  const t = (p: Vector3): Triple => [p.x, p.y, p.z];
  if (n.dot(out) >= 0) f.quad(t(a), t(b), t(c), t(d), tints);
  else f.quad(t(d), t(c), t(b), t(a), [...tints].reverse());
}

function petals(f: Forge): void {
  for (let petal = 0; petal < PETALS; petal++) {
    const inner = across.map((u) => along.map((v) => onPetal(petal, u, v)));
    const ways = across.map((u) => along.map((v) => inwards(petal, u, v)));
    const outer = inner.map((row, i) =>
      row.map((p, k) => p.clone().addScaledVector(ways[i]?.[k] ?? p, -THICK)),
    );
    const cell = (grid: readonly (readonly Vector3[])[], i: number, k: number) =>
      [grid[i]?.[k], grid[i + 1]?.[k], grid[i + 1]?.[k + 1], grid[i]?.[k + 1]] as Vector3[];
    for (let i = 0; i + 1 < across.length; i++)
      for (let k = 0; k + 1 < along.length; k++) {
        const way = ways[i]?.[k] ?? new Vector3();
        // The line is one tint to a cell, so that it has clean edges.
        const u = ((across[i] ?? 0) + (across[i + 1] ?? 0)) / 2;
        const v = ((along[k] ?? 0) + (along[k + 1] ?? 0)) / 2;
        const tint = lining(u, v);
        const [near, far] = [along[k] ?? 0, along[k + 1] ?? 0].map((at) =>
          tint === pale ? pale : lacquered(at),
        ) as [number, number];
        face(f, cell(inner, i, k), way, [near, near, far, far]);
        face(f, cell(outer, i, k), way.clone().negate(), [v < 0.1 ? dark : cream]);
      }
    // The edge all the way round.
    const last = across.length - 1;
    const end = along.length - 1;
    const rim: (readonly [number, number])[] = [
      ...along.map((_, k) => [0, k] as const),
      ...across.slice(1).map((_, i) => [i + 1, end] as const),
      ...along.slice(1).map((_, k) => [last, end - 1 - k] as const),
    ];
    const heart = onPetal(petal, 0, 0.5);
    for (let i = 0; i + 1 < rim.length; i++) {
      const [[a, b] = [0, 0], [c, d] = [0, 0]] = [rim[i], rim[i + 1]];
      const corners = [inner[a]?.[b], inner[c]?.[d], outer[c]?.[d], outer[a]?.[b]] as Vector3[];
      const away = corners[0]?.clone().sub(heart) ?? heart;
      face(f, corners, away, [pale]);
    }
    // Two hinges, and the ram that holds it open.
    for (const u of [-0.5, 0.5]) {
      const at = onPetal(petal, u, 0.02).addScaledVector(inwards(petal, u, 0.02), -THICK - 0.02);
      f.rock(steel, 0.075, { at: at.toArray(), grain: 0 }, 1);
    }
    const turn = middleOf(petal);
    const [, y, z] = sectionPoint({ x: 0, half: 2.17, low: 0.05, high: 3.42, square: 3.4 }, turn);
    const foot = new Vector3(-2.72, y, z);
    const head = onPetal(petal, 0, 0.56).addScaledVector(inwards(petal, 0, 0.56), -THICK);
    rod(f, foot, foot.clone().lerp(head, 0.55), 0.042, dark);
    rod(f, foot, head, 0.022, steel);
    f.rock(steel, 0.06, { at: foot.toArray(), grain: 0 }, 1);
    f.rock(steel, 0.05, { at: head.toArray(), grain: 0 }, 1);
  }
}

/** A straight one. */
function rod(f: Forge, from: Vector3, to: Vector3, radius: number, tint: number): void {
  bend(
    f,
    [from.toArray(), to.toArray()],
    1,
    8,
    () => radius,
    () => tint,
  );
}

/** A round pipe through some points, as wide as `radius` says at each part of its length. */
function bend(
  f: Forge,
  points: readonly Triple[],
  rows: number,
  sides: number,
  radius: (part: number) => number,
  tint: (part: number) => number,
  inside = false,
): void {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    false,
    'centripetal',
  );
  const { normals, binormals } = curve.computeFrenetFrames(rows);
  const middles = curve.getSpacedPoints(rows);
  const none = new Vector3();
  const at = (row: number, side: number): Triple => {
    const a = (side / sides) * TAU;
    const r = radius(row / rows);
    const p = (middles[row] ?? none).clone();
    p.addScaledVector(normals[row] ?? none, r * Math.cos(a));
    p.addScaledVector(binormals[row] ?? none, r * Math.sin(a));
    return p.toArray();
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < sides; side++) {
      const ring = [at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side)];
      const [a, b, c, d] = inside ? [...ring].reverse() : ring;
      if (a && b && c && d) f.quad(a, b, c, d, [tint((row + 0.5) / rows)]);
    }
}

/** The hull behind the cabin, down to the width of the pipe. */
export const throat: readonly Station[] = [
  { x: 1.3, half: 1.97, low: 0.18, high: 3.1, square: 3 },
  { x: 1.32, half: 1.93, low: 0.22, high: 3.06, square: 3 },
  { x: 1.36, half: 1.92, low: 0.22, high: 3.05, square: 3 },
  { x: 1.38, half: 1.94, low: 0.2, high: 3.05, square: 3 },
  { x: 1.65, half: 1.72, low: 0.29, high: 2.76, square: 2.8 },
  { x: 1.95, half: 1.4, low: 0.42, high: 2.42, square: 2.6 },
  { x: 2.25, half: 1.08, low: 0.56, high: 2.1, square: 2.4 },
  { x: 2.55, half: 0.81, low: 0.69, high: 1.86, square: 2.2 },
  { x: 2.85, half: 0.6, low: 0.79, high: 1.68, square: 2 },
  { x: 3.15, half: 0.45, low: 0.85, high: 1.57, square: 2 },
  { x: 3.45, half: 0.35, low: 0.88, high: 1.5, square: 2 },
];

/** Where the pipe goes through the roof, over the pillow. */
const inlet = { x: -0.55, z: -1.08 };
const loop: readonly Triple[] = [
  [3.42, 1.19, 0],
  [3.8, 1.2, 0],
  [4.32, 1.4, 0],
  [4.75, 1.86, -0.01],
  [4.9, 2.5, -0.03],
  [4.75, 3.14, -0.07],
  [4.32, 3.62, -0.13],
  [3.7, 3.84, -0.22],
  [2.8, 3.9, -0.4],
  [1.6, 3.9, -0.7],
  [0.5, 3.88, -0.95],
  [-0.2, 3.8, -1.06],
  [-0.5, 3.56, inlet.z],
  [inlet.x, 3.05, inlet.z],
];
const narrowing = (part: number) => 0.32 - 0.17 * part ** 0.8;

/** Everything of the horn that is out of doors. */
export function hornOutside(f: Forge): void {
  petals(f);
  bend(f, loop, 64, 18, narrowing, () => lacquer);
  // Ferrules, where one length of pipe goes into the next.
  const curve = new CatmullRomCurve3(
    loop.map((p) => new Vector3(...p)),
    false,
    'centripetal',
  );
  for (const part of [0.02, 0.2, 0.42, 0.62, 0.8]) {
    const [a, b] = [curve.getPointAt(part - 0.014), curve.getPointAt(part + 0.014)];
    const wide = narrowing(part);
    bend(
      f,
      [a.toArray(), b.toArray()],
      8,
      18,
      (t) => wide - 0.01 + 0.05 * Math.sin(Math.PI * t) ** 0.35,
      () => pale,
    );
  }
  // A stay between the two ends of the bend, as on any horn, and a foot on the roof.
  rod(f, new Vector3(3.72, 1.42, 0), new Vector3(3.72, 3.68, -0.2), 0.035, steel);
  for (const [y, z] of [
    [1.5, -0.01],
    [3.6, -0.2],
  ] as const)
    f.rock(steel, 0.07, { at: [3.72, y, z], grain: 0 }, 1);
  f.tube(steel, 0.03, 0.05, 0.6, 8, { at: [1.1, 3.5, -0.82], grain: 0 });
  f.tube(dark, 0.27, 0.31, 0.1, 18, { at: [inlet.x, 3.32, inlet.z], grain: 0 });
}

/** The light of the cabin falls out onto the petals and the ramp, so that home shows at night. */
export function litFromCabin(material: Material): void {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader =
      'varying float cabinLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 toDoor = vec3(-3.95, 2.1, 0.0) - position;
        float doorFar = length(toDoor);
        cabinLight = position.x > -3.36 ? 0.0
          : max(0.0, dot(normal, toDoor / doorFar) + 0.15) / (1.0 + 0.55 * doorFar * doorFar);`,
      );
    shader.fragmentShader =
      'varying float cabinLight;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.48) * cabinLight * 0.9;`,
      );
  };
  material.customProgramCacheKey = () => 'survey-craft';
}

/** Points that the petals, the throat and the pipe are solid between, from the craft's origin. */
export function hornSolids(): Float32Array[] {
  const solids: Vector3[][] = [];
  for (let petal = 0; petal < PETALS; petal++)
    for (const [from, to] of [
      [0, 0.5],
      [0.5, 1],
    ] as const)
      solids.push(
        [-1, 0, 1].flatMap((u) =>
          [from, to].flatMap((v) => {
            const p = onPetal(petal, u, v);
            return [p, p.clone().addScaledVector(inwards(petal, u, v), -THICK)];
          }),
        ),
      );
  const ring = Array.from({ length: 12 }, (_, i) => (i / 12) * TAU);
  for (const [from, to] of [
    [0, 5],
    [5, 7],
    [7, 10],
  ] as const)
    solids.push(
      [throat[from], throat[to]].flatMap((station) =>
        station ? ring.map((a) => new Vector3(...sectionPoint(station, a))) : [],
      ),
    );
  for (let i = 0; i + 1 < loop.length; i++) {
    const r = narrowing(i / (loop.length - 1));
    solids.push(
      [loop[i], loop[i + 1]].flatMap((p) =>
        p
          ? [-1, 1].flatMap((a) =>
              [-1, 1].map((b) =>
                // Round enough for a pipe that is mostly over everybody's head.
                new Vector3(...p).add(
                  new Vector3(i < 4 ? 0 : a * r * 0.7, a * r * 0.8, b * r * 0.8),
                ),
              ),
            )
          : [],
      ),
    );
  }
  return solids.map((points) => new Float32Array(points.flatMap((p) => p.toArray())));
}

/** The other end of the horn, in the cabin: a pipe down the wall and an ear over the pillow. */
export function hornInside(f: Forge): void {
  const ear: readonly Triple[] = [
    [inlet.x, 2.45, inlet.z],
    [inlet.x, 2.1, inlet.z],
    [inlet.x, 1.86, inlet.z + 0.005],
    [inlet.x - 0.03, 1.69, inlet.z + 0.04],
    [inlet.x - 0.11, 1.56, inlet.z + 0.1],
    [inlet.x - 0.22, 1.47, inlet.z + 0.18],
    [inlet.x - 0.32, 1.41, inlet.z + 0.25],
  ];
  const flare = (part: number) =>
    0.05 + 0.03 * part + 0.115 * Math.max(0, (part - 0.6) / 0.4) ** 3.2;
  bend(f, ear, 36, 20, flare, (part) => (part > 0.98 ? pale : cream));
  bend(
    f,
    ear,
    36,
    20,
    (part) => flare(part) - 0.006,
    (part) => between(0x0d2a20, lacquer, (part - 0.75) / 0.2),
    true,
  );
  f.tube(pale, 0.085, 0.1, 0.04, 16, { at: [inlet.x, 2.4, inlet.z], grain: 0 });
  // Two clips hold it to the wall.
  for (const y of [2.18, 1.84]) {
    f.tube(steel, 0.066, 0.066, 0.03, 16, { at: [inlet.x, y, inlet.z], grain: 0 });
    f.box(steel, [0.04, 0.03, 0.17], { at: [inlet.x, y, inlet.z - 0.13], grain: 0 });
  }
}

/** The pen recorder hangs between the lockers and the bench. Its drum turns once in five beats. */
export const recorderPlace: Vec3 = [-0.03, 1.5, 1.14];
const DRUM = { radius: 0.115, long: 0.42, beats: 5 } as const;
/** The pen is on the last of these. */
const LINES = 8;
const lineAt = (i: number) => -0.17 + i * 0.045;

export function recorderCase(f: Forge): void {
  const [x, y, z] = recorderPlace;
  const put = (tint: number, size: Triple, [dx, dy, dz]: Triple, edge = 0.012) =>
    f.panel(tint, size, { at: [x + dx, y + dy, z + dz], grain: 0 }, edge);
  put(cream, [0.6, 0.42, 0.03], [0, 0, 0.145]);
  for (const side of [-1, 1]) {
    put(cream, [0.05, 0.34, 0.27], [side * 0.265, 0, 0.02]);
    f.tube(steel, 0.022, 0.022, 0.02, 12, {
      at: [x + side * 0.292, y, z],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
  }
  put(cream, [0.6, 0.05, 0.27], [0, -0.17, 0.02]);
  put(lacquer, [0.6, 0.034, 0.012], [0, -0.17, -0.118], 0.004);
  put(pale, [0.16, 0.05, 0.004], [-0.17, 0.17, 0.127], 0.001);
  // The rail that the pen rides on.
  f.tube(steel, 0.007, 0.007, 0.5, 8, {
    at: [x, y + 0.075, z - 0.15],
    turn: [0, 0, Math.PI / 2],
    grain: 0,
  });
}

/** The paper, with the same mark five times round it on every line, always one under another. */
export function recorderDrum(): BufferGeometry {
  const f = new Forge(0);
  const { radius, long, beats } = DRUM;
  const paper = 0xb5ad94;
  f.tube(paper, radius, radius, long, 40, { turn: [0, 0, Math.PI / 2], grain: 0 });
  for (const side of [-1, 1])
    f.tube(0x59646a, radius + 0.008, radius + 0.008, 0.014, 40, {
      at: [(side * long) / 2, 0, 0],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
  // Close together where the mark is, and far apart along the plain line.
  const steps = Array.from({ length: beats }, (_, beat) =>
    [...Array.from({ length: 15 }, (_, i) => i * 0.013), 0.4, 0.6, 0.8].map((t) => beat + t),
  ).flat();
  const r = radius + 0.002;
  for (let line = 0; line < LINES; line++) {
    const at = (beat: number, wide: number): Triple => {
      const turn = (beat / beats) * TAU;
      return [lineAt(line) + kick(beat) + wide, r * Math.cos(turn), r * Math.sin(turn)];
    };
    for (const [i, from] of steps.entries()) {
      const to = steps[i + 1] ?? beats;
      f.quad(at(from, 0.0016), at(from, -0.0016), at(to, -0.0016), at(to, 0.0016), [0x2a2f3a]);
    }
  }
  return f.buildSmooth();
}

/** How far the pen is pushed aside, `beats` after some beat. It rings a little and settles. */
export function kick(beats: number): number {
  const t = beats - Math.floor(beats);
  return t > 0.3 ? 0 : 0.026 * Math.exp(-t * 16) * Math.sin(t * 95) * Math.min(1, t * 60);
}

/** The turn of the drum, in radians, that puts what is drawn now under the pen. */
export const drumTurn = (beats: number) => -((beats / DRUM.beats) % 1) * TAU - Math.PI / 2;

/** The pen, drawn from where it rests on the paper. */
export const penPlace: Vec3 = [
  recorderPlace[0] + lineAt(LINES - 1),
  recorderPlace[1],
  recorderPlace[2] - DRUM.radius - 0.003,
];
export function recorderPen(): BufferGeometry {
  const f = new Forge(0);
  f.box(0x2a2f3a, [0.006, 0.006, 0.012], { at: [0, 0, 0], grain: 0 });
  f.box(steel, [0.006, 0.075, 0.004], { at: [0, 0.036, -0.018], turn: [0.35, 0, 0], grain: 0 });
  f.panel(lacquer, [0.03, 0.03, 0.03], { at: [0, 0.075, -0.034], grain: 0 }, 0.006);
  return f.buildSmooth();
}
