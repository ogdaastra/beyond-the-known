import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import type { GameServices, Vec3 } from '../../contracts';
import { tone, type CityServices, type Mason } from '../city/mason';
import { put } from '../city/stands';
import { turned as cut } from '../city/turned';

const { abs, cos, hypot, max, min, PI, sin } = Math;

/** The same scatter for the same numbers, from 0 to 1. */
export const roll = (a: number, b = 0, c = 0) => {
  const n = sin(a * 12.9898 + b * 47.233 + c * 78.233) * 43758.5453;
  return n - Math.floor(n);
};
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Two directions square to this one, and to each other. */
function square([x, y, z]: Vec3): [Vec3, Vec3] {
  const n = new Vector3(x, y, z).normalize();
  const u = new Vector3(0, abs(n.y) > 0.9 ? 0 : 1, abs(n.y) > 0.9 ? 1 : 0).cross(n).normalize();
  const v = n.clone().cross(u);
  return [u.toArray(), v.toArray()];
}

/** Grown things, with corners that are shared, so that the light goes round them. */
export class Form {
  private readonly at: number[] = [];
  private readonly rgb: number[] = [];
  private readonly faces: number[] = [];
  private readonly tint = new Color();

  corner([x, y, z]: Vec3, colour: number, light = 1): number {
    this.at.push(x, y, z);
    this.tint.setHex(colour);
    this.rgb.push(this.tint.r * light, this.tint.g * light, this.tint.b * light);
    return this.at.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.faces.push(a, b, c, a, c, d);
  }
  triangle(a: number, b: number, c: number) {
    this.faces.push(a, b, c);
  }

  /** Something long and round, as thick at each point as it says there. */
  limb(
    points: readonly Vec3[],
    /** How thick it is so far along it, and there round it, in radians. */
    thick: (t: number, turn: number) => number,
    colour: number,
    { sides = 5, light = (_t: number, _turn: number): number => 1, flat = 1 } = {},
  ) {
    const rings = points.map((p, i) => {
      const [a, b] = [points[max(0, i - 1)] ?? p, points[min(points.length - 1, i + 1)] ?? p];
      const [u, v] = square([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const t = i / (points.length - 1);
      return Array.from({ length: sides }, (_, k) => {
        const turn = (k * 2 * PI) / sides;
        const r = thick(t, turn);
        const [c, s] = [r * cos(turn) * flat, r * sin(turn)];
        return this.corner(
          [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s],
          colour,
          light(t, turn),
        );
      });
    });
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const [a, b] = [rings[i - 1] ?? [], rings[i] ?? []];
        const n = (k + 1) % sides;
        this.quad(a[k] ?? 0, a[n] ?? 0, b[n] ?? 0, b[k] ?? 0);
      }
    for (const [end, back] of [
      [rings[0], true],
      [rings.at(-1), false],
    ] as const)
      for (let k = 2; k < sides; k++) {
        const [a = 0, b = 0, c = 0] = [end?.[0], end?.[k - 1], end?.[k]];
        if (back) this.triangle(a, c, b);
        else this.triangle(a, b, c);
      }
  }

  geometry(): BufferGeometry {
    const made = new BufferGeometry();
    made.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
    made.setAttribute('color', new BufferAttribute(new Float32Array(this.rgb), 3));
    made.setIndex(new BufferAttribute(new Uint32Array(this.faces), 1));
    made.computeVertexNormals();
    return made;
  }
}

/** Turned metal: how far along from its foot, and how wide it is there. */
export function turned(
  m: Mason,
  foot: Vec3,
  way: Vec3,
  shape: readonly (readonly [along: number, r: number])[],
  colour: number,
  { sides = 12, hollow = false, loose = false, ends = true } = {},
) {
  const long = hypot(...way);
  const n: Vec3 = [way[0] / long, way[1] / long, way[2] / long];
  const [u, v] = square(n);
  const axis = (along: number): Vec3 => [
    foot[0] + n[0] * along,
    foot[1] + n[1] * along,
    foot[2] + n[2] * along,
  ];
  const ring = ([along, r]: readonly [number, number]) => {
    const [x, y, z] = axis(along);
    return Array.from({ length: sides }, (_, k): Vec3 => {
      const a = (k * 2 * PI) / sides;
      const [c, s] = [r * cos(a), r * sin(a)];
      return [x + u[0] * c + v[0] * s, y + u[1] * c + v[1] * s, z + u[2] * c + v[2] * s];
    });
  };
  m.within([foot[0], foot[2]], () => {
    const rings = shape.map(ring);
    for (let i = 1; i < shape.length; i++) {
      const [a = [], b = []] = [rings[i - 1], rings[i]];
      const middle = axis(((shape[i - 1]?.[0] ?? 0) + (shape[i]?.[0] ?? 0)) / 2);
      for (let k = 0; k < sides; k++) {
        const next = (k + 1) % sides;
        const quad = [a[k], a[next], b[next], b[k]].filter((p) => p !== undefined);
        const light = 0.82 + 0.22 * sin((k * 2 * PI) / sides + 0.8);
        m.outward(quad, middle, colour, light, loose);
        if (!hollow) continue;
        // The same wall from inside, which looks towards the middle.
        const p = quad[0] ?? middle;
        const out: Vec3 = [
          p[0] + 9 * (p[0] - middle[0]),
          p[1] + 9 * (p[1] - middle[1]),
          p[2] + 9 * (p[2] - middle[2]),
        ];
        m.outward(quad, out, colour, light * 0.55, true);
      }
    }
    if (!ends) return;
    const [first, last] = [shape[0]?.[0] ?? 0, shape.at(-1)?.[0] ?? 0];
    m.outward([...(rings[0] ?? [])], axis(last), colour, 0.8, loose);
    if (!hollow) m.outward([...(rings.at(-1) ?? [])], axis(first), colour, 1, loose);
  });
}

/** A flat stone that somebody stood on for so long that two feet are worn into it. */
export function standing(m: Mason, at: Vec3, turn: number, up: number, on: number) {
  cut(
    m,
    (u, h, v) => put(at, turn, u, up + h, on + v),
    [
      { wide: 0.7, deep: 0.47, up: -0.24 },
      { wide: 0.68, deep: 0.45, up: 0.03 },
      { wide: 0.63, deep: 0.4, up: 0.07 },
    ],
    [0x4a5568],
    { square: 4, sides: 20 },
  );
  for (const side of [-1, 1])
    // As long as a foot, narrower at the heel, and turned a little outwards.
    m.within([at[0], at[2]], () => {
      const ring = (size: number, h: number) =>
        Array.from({ length: 14 }, (_, i): Vec3 => {
          const a = (i * 2 * PI) / 14;
          const long = 0.17 * cos(a);
          const wide = (0.066 + 0.017 * cos(a) + 0.008 * cos(2 * a)) * sin(a);
          const [u, v] = [size * wide + 0.09 * side * long, size * long];
          return put(at, turn, side * 0.19 + u, up + h, on + 0.02 + v);
        });
      const [rim, sole] = [ring(1.12, 0.073), ring(0.8, 0.071)];
      rim.forEach((a, i) => {
        const k = (i + 1) % rim.length;
        const quad = [a, rim[k], sole[k], sole[i]].filter((p) => p !== undefined);
        m.outward(quad, [at[0], at[1] - 9, at[2]], 0x39434f, 1, true);
      });
      m.outward(sole, [at[0], at[1] - 9, at[2]], tone.basalt, 1.2, true);
    });
}

/** A line of twisted metal through these points. Nobody is stopped by it. */
export function rope(m: Mason, points: readonly Vec3[], colour = 0x8a6a4c, r = 0.05) {
  points.forEach((p, i) => {
    const next = points[i + 1];
    if (next) m.rod(p, next, r, colour, { sides: 4 });
  });
}

export type World = GameServices['world'];
/** The ground near this height, or this height where it is somewhere else altogether. */
export function footing(world: World, x: number, y: number, z: number, most = 4): number {
  const here = world.heightAt(x, z, y + most);
  return here === null || abs(here - y) > most ? y : here;
}

/** Something that is put down once somebody comes near, and only drawn while they are. */
export interface Piece {
  /** A point of it, which tells when the ground is there. */
  readonly at: Vec3;
  readonly near: (eye: Vec3) => boolean;
  /** Puts it down, and gives back what takes it away. One that takes long rests now and then. */
  readonly lay: (services: CityServices) => (() => void) | Generator<void, () => void>;
}
/** Milliseconds of a frame for what is still being made, unless somebody is this near already. */
const LAY_MS = 2;
const AT_HAND = 50;
export function pieces(services: CityServices, all: readonly Piece[]) {
  const { render, world } = services;
  const states = all.map((piece) => {
    const parts: Parameters<CityServices['render']['add']>[0][] = [];
    const own: CityServices = {
      ...services,
      render: {
        add: (part, layer) => {
          parts.push(part);
          render.add(part, layer);
        },
        remove: (part) => {
          render.remove(part);
        },
      },
    };
    return {
      ...{ piece, parts, own, seen: true },
      off: null as (() => void) | null,
      making: null as Generator<void, () => void> | null,
    };
  });
  /** Goes on with a piece until it lies there, or until this frame has no more time for it. */
  function make(each: (typeof states)[number], eye: Vec3) {
    if (!each.making) {
      const made = each.piece.lay(each.own);
      if (typeof made === 'function') {
        each.off = made;
        return;
      }
      each.making = made;
    }
    const { at } = each.piece;
    const near = hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) < AT_HAND;
    const until = near ? Infinity : performance.now() + LAY_MS;
    do {
      const { done, value } = each.making.next();
      if (!done) continue;
      each.off = value;
      each.making = null;
    } while (each.making && performance.now() < until);
  }
  return {
    update(eye: Vec3) {
      for (const each of states) {
        const { at, near } = each.piece;
        const seen = near(eye);
        if (seen && !each.off && world.heightAt(at[0], at[2], at[1] + 6) !== null) make(each, eye);
        if (each.off && seen !== each.seen)
          for (const part of each.parts) part.visible = each.seen = seen;
      }
    },
    dispose() {
      for (const { off } of states) off?.();
    },
  };
}
/** Within so many metres across the ground, and between two levels. */
export const round =
  (x: number, z: number, far: number, low: number, high: number) =>
  ([ex, ey, ez]: Vec3) =>
    ey > low && ey < high && hypot(ex - x, ez - z) < far;
