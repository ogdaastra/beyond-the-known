import { BufferAttribute, BufferGeometry, Color, MathUtils, Vector3 } from 'three';
import type { Vec3 } from '../contracts';

/** What it is all painted with: skin, lips, hair, the edge of the hood, and the parts of an eye. */
const SKIN = new Color(0x8f7060);
const LIPS = new Color(0x7a4a42);
const HAIR = new Color(0x2a1f1a);
const WHITE = new Color(0x5f5750);
const IRIS = new Color(0x33291f);
const PUPIL = new Color(0x080706);
const GLINT = new Color(0xb8b0a0);

/** Metres from between the eyes. Everything here is a height towards -Z, over X and Y. */
const EYE = { x: 0.0315, half: 0.0145, radius: 0.0122, front: 0.0385 } as const;
/** The opening of the hood: its middle, half its width, and how far it goes up and down. */
const OPEN = { y: -0.024, wide: 0.0665, up: 0.077, down: 0.093 } as const;

const { smoothstep, lerp } = MathUtils;
/** A soft bump. */
const bump = (x: number, y: number, wide: number, high: number) =>
  Math.exp(-((x / wide) ** 2) - (y / high) ** 2);

/** The middle of a face from the chin up, without its nose and lips: how high, and how far out. */
const PROFILE = [
  [-0.14, 0.012],
  [-0.124, 0.033],
  [-0.108, 0.048],
  [-0.09, 0.046],
  [-0.068, 0.049],
  [-0.045, 0.047],
  [0, 0.045],
  [0.022, 0.05],
  [0.045, 0.049],
  [0.07, 0.039],
  [0.1, 0.015],
] as const;
/** Half as wide as the face is there. */
const WIDTH = [
  [-0.14, 0.034],
  [-0.115, 0.046],
  [-0.075, 0.062],
  [-0.02, 0.073],
  [0.03, 0.072],
  [0.1, 0.06],
] as const;
/** Along a line of points, without corners. */
function along(line: readonly (readonly [number, number])[], at: number): number {
  const next = line.findIndex(([y]) => y > at);
  const point = (i: number) => line[MathUtils.clamp(i, 0, line.length - 1)] ?? ([0, 0] as const);
  if (next <= 0) return point(next < 0 ? line.length : 0)[1];
  const [from, to] = [point(next - 1), point(next)];
  const slope = (i: number) => {
    const [a, b] = [point(i - 1), point(i + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const gap = to[0] - from[0];
  const t = (at - from[0]) / gap;
  const [t2, t3] = [t * t, t * t * t];
  return (
    (2 * t3 - 3 * t2 + 1) * from[1] +
    (t3 - 2 * t2 + t) * gap * slope(next - 1) +
    (3 * t2 - 2 * t3) * to[1] +
    (t3 - t2) * gap * slope(next)
  );
}

/** How far the lids stand open there, above the middle of the eye and below it. */
const lids = (x: number): readonly [up: number, down: number] => {
  const across = (Math.abs(x) - EYE.x) / EYE.half;
  const open = Math.max(0, 1 - across * across);
  return [0.0029 * open ** 0.7, 0.0027 * open];
};

/** The skin, as one surface. */
function skinAt(x: number, y: number): number {
  const side = Math.abs(x);
  const k = Math.min(0.995, side / along(WIDTH, y));
  let out = along(PROFILE, y) - 0.062 * (1 - (1 - k ** 2.3) ** 0.5);
  // Brow, sockets, cheekbones and the hollow under them.
  out += 0.0045 * bump(side - 0.028, y - 0.02, 0.022, 0.0085);
  out -= 0.0062 * bump(side - 0.03, y - 0.002, 0.02, 0.0125);
  out -= 0.004 * bump(side - 0.0145, y - 0.004, 0.006, 0.011);
  out += 0.0045 * bump(side - 0.046, y + 0.022, 0.02, 0.014);
  out -= 0.003 * bump(side - 0.044, y + 0.062, 0.016, 0.02);
  // The lids lie over a ball.
  const [ex, ey] = [side - EYE.x, y];
  const r2 = (EYE.radius + 0.0012) ** 2 - ex * ex * 0.8 - ey * ey;
  if (r2 > 0) {
    const lid = EYE.front - EYE.radius + Math.sqrt(r2);
    out = Math.max(out, lerp(out, lid, smoothstep(r2, 0, 0.00012)));
  }
  // The nose: a ridge that comes forward down to its tip, and two wings.
  const down = smoothstep(-y, -0.018, 0.035);
  const under = 1 - smoothstep(-y, 0.037, 0.049);
  out += lerp(0.001, 0.019, down ** 1.1) * under * bump(side, 0, lerp(0.009, 0.0118, down), 1);
  out += 0.0075 * bump(side - 0.0118, y + 0.0395, 0.0056, 0.0062);
  out -= 0.003 * bump(side - 0.0062, y + 0.0468, 0.0036, 0.0026);
  // From the wings of the nose to the corners of the mouth, and the mouth itself.
  out -= 0.0014 * bump(side - 0.021 - (-0.045 - y) * 0.35, y + 0.055, 0.005, 0.013);
  out -= 0.0012 * bump(side, y + 0.055, 0.0032, 0.005);
  out += 0.0042 * bump(side, y + 0.0635, 0.0155, 0.0046);
  out += 0.005 * bump(side, y + 0.0735, 0.014, 0.0056);
  out -= 0.004 * bump(side, y + 0.0682 - side * side * 0.9, 0.0185, 0.0018);
  out -= 0.001 * bump(side - 0.024, y + 0.069, 0.006, 0.007);
  out -= 0.003 * bump(side, y + 0.085, 0.018, 0.0055);
  out += 0.0045 * bump(side, y + 0.102, 0.017, 0.012);
  return out;
}

const tint = new Color();
/** The colour of the skin there, with the shade that lies in every fold of it. */
function paintAt(x: number, y: number): Color {
  const side = Math.abs(x);
  tint.copy(SKIN);
  tint.r *=
    1 + 0.1 * bump(side - 0.04, y + 0.03, 0.02, 0.016) + 0.08 * bump(side, y + 0.036, 0.012, 0.01);
  const line = -0.0682 + side * side * 0.9;
  const lip = (1 - smoothstep(side, 0.013, 0.023)) * (1 - side * 12);
  const upper = smoothstep(-y, 0.0575, 0.0615);
  const lower = 1 - smoothstep(-y, 0.0765, 0.0805);
  tint.lerp(LIPS, 0.75 * lip * upper * lower);
  // Brows, thinner on the outside, and the lashes along the upper lid.
  const arch = 0.0195 + 0.0035 * Math.sin((MathUtils.clamp(side - 0.012, 0, 0.04) / 0.04) * 2.4);
  const thick = lerp(0.0036, 0.0019, smoothstep(side, 0.02, 0.05));
  const hair = smoothstep(side, 0.009, 0.017) * (1 - smoothstep(side, 0.042, 0.053));
  tint.lerp(HAIR, 0.72 * hair * bump(0, y - arch, 1, thick));
  const [up] = lids(x);
  if (up > 0) tint.lerp(HAIR, 0.8 * bump(0, y - up, 1, 0.0011));
  let around = 0;
  const here = skinAt(x, y);
  for (const [reach, many] of [
    [0.004, 4],
    [0.011, 6],
  ] as const)
    for (let i = 0; i < many; i++) {
      const angle = ((i + 0.5) * Math.PI * 2) / many;
      const more = skinAt(x + reach * Math.cos(angle), y + reach * Math.sin(angle)) - here;
      around += MathUtils.clamp(more / reach, -0.4, 1.2) / (2 * many);
    }
  const shade = 1 - 1.5 * MathUtils.clamp(around, 0, 0.5);
  const slit = 1 - 0.75 * bump(side * 0.9, y - line, 0.019, 0.0011);
  const nostril = 1 - 0.8 * bump(side - 0.0064, y + 0.0462, 0.0034, 0.0021);
  return tint.multiplyScalar(shade * slit * nostril);
}

/** Lines across it from one end to the other, close together where there is much to see. */
function lines(from: number, to: number, many: number, busy: (at: number) => number): number[] {
  const fine = 400;
  const sums = [0];
  for (let i = 0; i < fine; i++)
    sums.push((sums[i] ?? 0) + busy(from + ((to - from) * (i + 0.5)) / fine));
  const all = sums[fine] ?? 1;
  return Array.from({ length: many + 1 }, (_, i) => {
    const at = sums.findIndex((sum) => sum >= (all * i) / many - 1e-9);
    return from + ((to - from) * at) / fine;
  });
}

const edge = (angle: number, share: number): readonly [number, number] => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [c * OPEN.wide * share, OPEN.y + s * (s > 0 ? OPEN.up : OPEN.down) * share];
};
/** Whether the hood leaves that place free, as a share of the way out to its edge. */
const freed = (x: number, y: number): number =>
  Math.hypot(x / OPEN.wide, (y - OPEN.y) / (y > OPEN.y ? OPEN.up : OPEN.down));

/**
 * A bare face and the hood round it. It is one surface with normals of its own, because
 * pieces that are put on one by one read as a mask, and `Forge` smooths no detail this small.
 */
export function bareFace(hood: number): BufferGeometry {
  const at: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const corner = (place: Vec3, normal: Vector3, colour: Color) => {
    at.push(...place);
    normals.push(normal.x, normal.y, normal.z);
    colours.push(colour.r, colour.g, colour.b);
  };
  interface Point {
    readonly place: Vec3;
    readonly normal: Vector3;
    readonly colour: Color;
  }
  const quad = (a: Point, b: Point, c: Point, d: Point) => {
    for (const { place, normal, colour } of [a, b, c, a, c, d]) corner(place, normal, colour);
  };

  const half = lines(
    0,
    0.074,
    26,
    (x) => 1 + 1.3 * bump(x - EYE.x, 0, 0.018, 1) + 1.2 * bump(x, 0, 0.018, 1),
  );
  const SLIT = 0.0003;
  const above = lines(
    SLIT,
    0.062,
    20,
    (y) => 1 + 5 * bump(0, y, 1, 0.007) + bump(0, y - 0.02, 1, 0.008),
  );
  const below = lines(
    SLIT,
    0.128,
    42,
    (y) =>
      1 +
      5 * bump(0, y, 1, 0.007) +
      2 * bump(0, y - 0.043, 1, 0.008) +
      3 * bump(0, y - 0.068, 1, 0.009),
  );
  const rows = [...below.map((y) => -y).reverse(), ...above];
  const slit = below.length - 1;
  const step = 0.0006;
  const pointAt = (x: number, y: number): Point => {
    const normal = new Vector3(
      (skinAt(x + step, y) - skinAt(x - step, y)) / (2 * step),
      (skinAt(x, y + step) - skinAt(x, y - step)) / (2 * step),
      1,
    )
      .normalize()
      .multiplyScalar(-1);
    return { place: [x, y, -skinAt(x, y)], normal, colour: paintAt(x, y).clone() };
  };
  // Both halves are alike, so one is worked out and the other turned over.
  const grid = rows.map((row) => {
    const right = half.map((x) => {
      const [up, down] = lids(x);
      // The rows on both sides of the slit part to let the eye through.
      const parts = Math.exp(-(Math.abs(row) - SLIT) / 0.0065);
      const y = row + parts * (row > 0 ? up : -down);
      // What would lie past the edge of the hood ends right under it.
      const out = Math.max(1, freed(x, y));
      return out > 1.3 ? null : pointAt(x / out, OPEN.y + (y - OPEN.y) / out);
    });
    const left = right.slice(1).map((point) => {
      if (!point) return null;
      const { place, normal, colour } = point;
      const over = normal.clone().setX(-normal.x);
      return { place: [-place[0], place[1], place[2]] as Vec3, normal: over, colour };
    });
    return [...left.reverse(), ...right];
  });
  for (const [j, row] of grid.entries())
    for (const [i, a] of row.entries()) {
      const [b, c, d] = [row[i + 1], grid[j + 1]?.[i + 1], grid[j + 1]?.[i]];
      if (!a || !b || !c || !d) continue;
      if ([a, b, c, d].every(({ place: [x, y] }) => freed(x, y) > 0.999)) continue;
      const open = Math.max(lids(a.place[0])[0], lids(b.place[0])[0]);
      if (j === slit && open > 0) continue;
      quad(a, d, c, b);
    }

  // An eye: rings round the way it looks, each of one colour, and the light in it.
  const ball = (x: number, angle: number, round: number, colour: Color, off = 0): Point => {
    const normal = new Vector3(
      Math.sin(angle) * Math.cos(round),
      Math.sin(angle) * Math.sin(round),
      -Math.cos(angle),
    );
    const r = EYE.radius + off;
    const middle = EYE.radius - EYE.front;
    return { place: [x + normal.x * r, normal.y * r, middle + normal.z * r], normal, colour };
  };
  const RINGS = [
    [0, 0.23, PUPIL],
    [0.23, 0.49, IRIS],
    [0.49, 0.95, WHITE],
    [0.95, 1.5, WHITE],
  ] as const;
  const AROUND = 16;
  for (const x of [-EYE.x, EYE.x])
    for (let i = 0; i < AROUND; i++) {
      const [from, to] = [i, i + 1].map((n) => (n * Math.PI * 2) / AROUND) as [number, number];
      for (const [inner, outer, colour] of RINGS) {
        // The upper lid and the corners keep the light off the white of it.
        const dim = (round: number, angle: number) =>
          colour.clone().multiplyScalar(1 - 0.6 * angle * Math.max(0.35, Math.sin(round)));
        quad(
          ball(x, inner, from, dim(from, inner)),
          ball(x, inner, to, dim(to, inner)),
          ball(x, outer, to, dim(to, outer)),
          ball(x, outer, from, dim(from, outer)),
        );
      }
    }
  for (const x of [-EYE.x, EYE.x]) {
    const spot = (n: number): Point => {
      const point = ball(x, 0.24, 2.1, GLINT, 0.0002);
      const [px, py, pz] = point.place;
      const angle = (n * Math.PI) / 2;
      return {
        ...point,
        place: [px + 0.0008 * Math.cos(angle), py + 0.0008 * Math.sin(angle), pz],
      };
    };
    quad(spot(3), spot(2), spot(1), spot(0));
  }

  // The hood ends in a soft roll, and goes back from there round the cheeks and under the chin.
  const cloth = new Color(hood);
  const inner = cloth.clone().multiplyScalar(0.45);
  const ROLL = [
    [0.97, 0.004, inner],
    [0.965, -0.0015, inner],
    [0.985, -0.0045, cloth],
    [1.03, -0.0045, cloth],
  ] as const;
  /** From there it lies on the skull: radians from the front of it to the back. */
  const SKULL = [0.95, 1.2, 1.5, 1.8, 2.1, 2.45, 2.8, Math.PI];
  const RINGS_OF_HOOD = ROLL.length + SKULL.length;
  const TURNS = 48;
  const place = (ring: number, turn: number): Vector3 => {
    const angle = (turn * Math.PI * 2) / TURNS;
    const round = SKULL[Math.min(ring - ROLL.length, SKULL.length - 1)];
    if (round !== undefined)
      return new Vector3(
        0.104 * Math.sin(round) * Math.cos(angle),
        0.01 + 0.132 * Math.sin(round) * Math.sin(angle),
        0.075 - 0.123 * Math.cos(round),
      );
    const [share, back] = ROLL[Math.max(0, ring)] ?? ROLL[0];
    const [x, y] = edge(angle, share);
    const [ex, ey] = edge(angle, 1);
    return new Vector3(x, y, back - skinAt(ex, ey));
  };
  const rolled = (ring: number, turn: number): Point => {
    const normal = place(ring, turn + 1)
      .sub(place(ring, turn - 1))
      .cross(place(ring + 1, turn).sub(place(ring - 1, turn)))
      .normalize();
    return { place: place(ring, turn).toArray(), normal, colour: ROLL[ring]?.[2] ?? cloth };
  };
  for (let ring = 0; ring + 1 < RINGS_OF_HOOD; ring++)
    for (let turn = 0; turn < TURNS; turn++)
      quad(
        rolled(ring, turn),
        rolled(ring, turn + 1),
        rolled(ring + 1, turn + 1),
        rolled(ring + 1, turn),
      );

  const geometry = new BufferGeometry();
  for (const [name, values] of [
    ['position', at],
    ['normal', normals],
    ['color', colours],
  ] as const)
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), 3));
  return geometry;
}
