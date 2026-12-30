import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { Growth, ball, blend, dice, smooth, type Paint, type Triple } from './growth';
import type { Form } from './land-forms';

const TURN = Math.PI * 2;

export interface StoneTone {
  readonly foot: number;
  readonly body: number;
  /** What has settled on whatever faces up. */
  readonly dust: number;
  readonly seam: number;
}
export const dryTone: StoneTone = {
  foot: 0x67534e,
  body: 0x9c877c,
  dust: 0xdcc4a0,
  seam: 0xa9634a,
};
export const seaTone: StoneTone = {
  foot: 0x4b6067,
  body: 0x7f9a9d,
  dust: 0xa9bf9c,
  seam: 0x7a5f78,
};

/** Colour stone by which way each part of it looks, and by the beds that it was laid down in. */
function weather(geometry: BufferGeometry, tone: StoneTone, beds: number): BufferGeometry {
  const at = geometry.getAttribute('position');
  const up = geometry.getAttribute('normal');
  const paint = new Growth();
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    // No two beds are as thick as each other.
    const band = Math.sin(y * beds + x * 1.3 + 1.7 * Math.sin(y * beds * 0.37 + z));
    let tint = blend(tone.foot, tone.body, smooth(y, -0.15, 0.5));
    tint = blend(tint, tone.seam, 0.42 * smooth(band, 0.5, 0.95));
    tint = blend(tint, tone.dust, smooth(up.getY(i), 0.3, 0.95) * 0.8);
    // Less light finds its way in under an overhang.
    tint = blend(tint, tone.foot, 0.6 * smooth(-up.getY(i), 0.15, 0.9));
    paint.point(0, 0, 0, [tint]);
  }
  const painted = paint.build();
  geometry.setAttribute('color', painted.getAttribute('color'));
  geometry.setAttribute('living', new Float32BufferAttribute(new Float32Array(at.count * 2), 2));
  return geometry;
}

/** One face that a stone broke along: the way it looks, and how far out it is. */
interface Break {
  readonly way: Vector3;
  readonly at: number;
}
/** Faces to all sides, and more of them above than below. */
const breaks = (roll: () => number, count: number, least: number, spread: number): Break[] =>
  Array.from({ length: count }, () => {
    const up = roll() * 1.7 - 0.7;
    const flat = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up)));
    const angle = roll() * TURN;
    return {
      way: new Vector3(Math.cos(angle) * flat, up, Math.sin(angle) * flat).normalize(),
      at: least + spread * roll(),
    };
  });
/**
 * How far out a ball is once it has broken along all of these. The edges between them have worn
 * round: the lower `keen` is, the longer the stone has been rolled about.
 */
function worn(p: Vector3, faces: readonly Break[], keen: number): number {
  let sum = 1;
  for (const { way, at } of faces) {
    const facing = way.dot(p) / at;
    if (facing > 0) sum += facing ** keen;
  }
  return sum ** (-1 / keen);
}

/** A ball that broke along flat faces and has worn since. Its lowest quarter is under the ground. */
export function boulder(seed: number, tone: StoneTone, [wx, wy, wz]: Triple, cuts = 13): Form {
  return (far) => {
    const roll = dice(seed);
    const faces = breaks(roll, cuts, 0.62, 0.26);
    // A joint runs through it, and the weather has opened that a little.
    const [turn, tip] = [roll() * TURN, 0.5 * roll()];
    const joint = new Vector3(Math.cos(turn), tip, Math.sin(turn)).normalize();
    const off = 0.24 * (roll() - 0.5);
    const { points, faces: corners } = ball(far ? 1 : 3);
    const g = new Growth();
    for (const p of points) {
      let r = worn(p, faces, far ? 24 : 44);
      const lump =
        Math.sin(p.x * 3.1 + seed) * Math.sin(p.y * 3.7 + 1.3) +
        Math.sin(p.z * 4.3 + 0.7 * seed) * Math.cos(p.x * 2.3 + p.y * 2.9);
      r *= 1 + 0.02 * lump;
      if (!far) r *= 1 - 0.055 * Math.exp(-(((joint.dot(p) * r - off) / 0.075) ** 2));
      g.point(p.x * r * wx, (p.y * r + 0.48) * wy, p.z * r * wz, [0]);
    }
    for (const [a, b, c] of corners) g.face(a, b, c);
    return weather(g.build(), tone, 9);
  };
}

type Flat = readonly [x: number, z: number];
/** What is left of an outline on the near side of the line halfway between two points. */
function halved(loop: readonly Flat[], from: Flat, to: Flat): Flat[] {
  const [nx, nz] = [to[0] - from[0], to[1] - from[1]];
  const mid = (nx * (from[0] + to[0]) + nz * (from[1] + to[1])) / 2;
  const kept: Flat[] = [];
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length] ?? a;
    const [da, db] = [a[0] * nx + a[1] * nz - mid, b[0] * nx + b[1] * nz - mid];
    if (da <= 0) kept.push(a);
    if (da <= 0 === db <= 0) return;
    const t = da / (da - db);
    kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  });
  return kept;
}

/**
 * Columns that stood side by side as the rock cooled, so that each fits its neighbours and no two
 * have the same outline. They are broken off in steps, lower and lower away from the last tall ones.
 */
export function columns(seed: number, tone: StoneTone, count = 11): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    const wide = 0.17;
    // A honeycomb that was never quite even.
    const seeds: Flat[] = [];
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++)
        seeds.push([
          wide * (i + j / 2 + 0.5 * (roll() - 0.5)),
          wide * (j * 0.866 + 0.5 * (roll() - 0.5)),
        ]);
    const [cx, cz] = [0.05 * (roll() - 0.5), 0.05 * (roll() - 0.5)];
    const away = (at: Flat) => Math.hypot(at[0] - cx, (at[1] - cz) * 1.15);
    const standing = [...seeds].sort((a, b) => away(a) - away(b)).slice(0, count);
    // The side that has fallen away the most.
    const lost = roll() * TURN;
    standing.forEach((at, i) => {
      let cell: Flat[] = [
        [at[0] - 1, at[1] - 1],
        [at[0] + 1, at[1] - 1],
        [at[0] + 1, at[1] + 1],
        [at[0] - 1, at[1] + 1],
      ];
      for (const other of seeds) if (other !== at) cell = halved(cell, at, other);
      const out = away(at) / wide;
      const fallen = 0.13 * (1 + Math.cos(Math.atan2(at[1], at[0]) - lost)) * Math.min(1, out);
      const high = i ? Math.max(0.13, 1.02 - 0.31 * out - fallen + 0.2 * (roll() - 0.5)) : 1;
      // Every corner is worn into a narrow edge of its own, so that the sides stay flat to the light.
      const loop = far
        ? cell
        : cell.flatMap((here, n): Flat[] => {
            const [a, b] = [cell.at(n - 1) ?? here, cell[(n + 1) % cell.length] ?? here];
            const near = (to: Flat): Flat => {
              const t = Math.min(0.4, 0.016 / Math.hypot(to[0] - here[0], to[1] - here[1]));
              return [here[0] + (to[0] - here[0]) * t, here[1] + (to[1] - here[1]) * t];
            };
            return [near(a), near(b)];
          });
      const [tx, tz] = [0.34 * (roll() - 0.5), 0.34 * (roll() - 0.5)];
      const [snap, slip] = [high * (0.3 + 0.4 * roll()), 0.012 * (roll() - 0.5)];
      const lean = 0.05 * out;
      const ring = (share: number, height: (x: number, z: number) => number, shift = 0): number[] =>
        loop.map(([x, z]) => {
          const [dx, dz] = [(x - at[0]) * share, (z - at[1]) * share];
          const y = height(dx, dz);
          return g.point(
            at[0] * (1 + lean * y) + dx + shift,
            y,
            at[1] * (1 + lean * y) + dz - shift,
            [0],
          );
        });
      const top = (x: number, z: number) => high + tx * x + tz * z;
      const rings = far
        ? [ring(0.93, top), ring(0.97, () => -0.4)]
        : [
            ring(0.82, top),
            ring(0.955, (x, z) => top(x, z) - 0.018),
            ring(0.97, () => snap + 0.01),
            ring(0.945, () => snap - 0.008, slip),
            ring(1, () => -0.4),
          ];
      // The break is a shallow dish, as it is when a column snaps where it cooled last.
      const middle = g.point(
        at[0] * (1 + lean * high),
        high - 0.012,
        at[1] * (1 + lean * high),
        [0],
      );
      const n = loop.length;
      const [first] = rings;
      for (let k = 0; k < n; k++) g.face(middle, first?.[(k + 1) % n] ?? 0, first?.[k] ?? 0);
      for (let row = 1; row < rings.length; row++)
        for (let k = 0; k < n; k++) {
          const next = (k + 1) % n;
          const [a, b] = [rings[row - 1]?.[k] ?? 0, rings[row - 1]?.[next] ?? 0];
          const [c, d] = [rings[row]?.[k] ?? 0, rings[row]?.[next] ?? 0];
          g.face(a, d, c);
          g.face(a, b, d);
        }
    });
    return weather(far ? g.chipped() : g.build(), tone, 16);
  };
}

export const caveTone: StoneTone = {
  foot: 0x3f3633,
  body: 0x8f7d6c,
  dust: 0xd9c6a4,
  seam: 0xb98a5e,
};

/** What a drip leaves under it in a few thousand years: a stack of worn rings, and lesser ones. */
export function spires(seed: number, tone: StoneTone): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    let angle = roll() * TURN;
    for (let i = 0; i < (far ? 3 : 5); i++) {
      const high = i ? 0.2 + 0.42 * roll() : 1;
      const r = 0.07 + 0.1 * high;
      const away = i ? 0.17 + 0.25 * roll() : 0;
      angle += 0.9 + 1.5 * roll();
      const [swell, phase] = [0.06 + 0.07 * roll(), roll() * TURN];
      const rings = far ? 3 : 8;
      const profile: (readonly [number, number])[] = [[high, 0]];
      for (let k = 0; k <= rings; k++) {
        // The rings are close together where it is round, at the top.
        const t = (k / rings) ** 1.4;
        // It grew faster in some ages than in others.
        const bulge = far ? 1 : 1 + swell * (Math.sin(t * 13 + phase) + Math.sin(t * 7.3 + i));
        const skirt = 0.35 * smooth(t, 0.72, 1);
        profile.push([
          high * (0.985 - 1.06 * t),
          r * ((0.3 + 0.6 * t ** 0.8) * bulge + skirt) * (k ? 1 : 0.7),
        ]);
      }
      g.turned(profile, far ? 5 : 11, (): Paint => [0], {
        at: [Math.cos(angle) * away, 0, Math.sin(angle) * away],
        lobes: 3,
        depth: 0.08,
        turn: i * 1.7,
        lean: [0.07 * (roll() - 0.5), 0.07 * (roll() - 0.5)],
      });
    }
    return weather(g.build(), tone, 34);
  };
}

/**
 * The end of a few tilted beds, still lying as they were laid. The same joints cut through all of
 * them. The soft ones have worn back, and here and there a corner of a hard one is gone.
 */
export function ledges(seed: number, tone: StoneTone): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    // Whatever is left between the joints.
    const joints = Array.from({ length: 7 }, (_, i) => ({
      angle: ((i + 0.7 * roll()) / 7) * TURN,
      at: 0.62 + 0.24 * roll(),
    }));
    const outline = (angle: number, gone: number, side: number) => {
      let sum = 1;
      joints.forEach((joint, i) => {
        const facing = Math.cos(angle - joint.angle) / (joint.at - (i === side ? gone : 0));
        if (facing > 0) sum += facing ** 11;
      });
      return sum ** (-1 / 11);
    };
    /** What has crumbled off the edge of a bed since, here more and there less. */
    const crumbled = (angle: number, bed: number) =>
      0.035 * Math.sin(3 * angle + 2.1 * bed + seed) +
      0.03 * Math.sin(7 * angle - 1.7 * bed) +
      0.09 * Math.max(0, Math.sin(2 * angle + 2.6 * bed + 0.5 * seed)) ** 6;
    const sides = far ? 9 : 22;
    const beds = far ? 3 : 4;
    const thick = Array.from({ length: beds }, () => 0.5 + 1.1 * roll() ** 1.4);
    const whole = thick.reduce((sum, v) => sum + v, 0);
    const [slope, across] = [0.13 + 0.06 * roll(), 0.05];
    /** Each lies further out than the one that it carries, though not by the same step. */
    const shares = thick.map((_, bed) => 0.72 + 0.4 * ((bed + 0.9 * roll()) / beds));
    let before = -1;
    const ring = (y: number, share: number, gone: number, side: number, bed: number, rim = 0) => {
      let first = -1;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * TURN;
        const lost = crumbled(angle, bed);
        const r = outline(angle, gone, side) * share * (1 - lost);
        const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r];
        const low = rim * (0.012 + 0.45 * Math.max(0, lost));
        const point = g.point(x, y - low + slope * x + across * z, z, [0]);
        if (!i) first = point;
      }
      if (before >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          g.face(before + i, first + j, first + i);
          g.face(before + i, before + j, first + j);
        }
      before = first;
      return first;
    };
    let y = 0.86;
    const middle = g.point(0.02, y + 0.012, 0, [0]);
    shares.forEach((share, bed) => {
      const deep = (1.12 * (thick[bed] ?? 1)) / whole;
      const [gone, side] = [0.26 * roll(), Math.floor(roll() * joints.length)];
      const top = ring(y, share * 0.92, gone, side, bed, 1);
      if (!bed) for (let i = 0; i < sides; i++) g.face(middle, top + ((i + 1) % sides), top + i);
      if (!far) ring(y - 0.045, share, gone, side, bed, 1);
      ring(y - deep * (far ? 0.8 : 0.86), share, gone, side, bed);
      y -= deep;
      const next = shares[bed + 1];
      if (far || next === undefined) return;
      // Back in under it, to where the next one starts. That is a crease, so the light breaks there.
      const back = 0.9 * Math.min(share, next);
      ring(y, back, 0.27, side, bed);
      before = -1;
      ring(y, back, 0.27, side, bed);
    });
    return weather(g.build(), tone, 22);
  };
}

/** What a larger stone has come apart into. Most of it lies on one side, against the largest piece. */
export function rubble(seed: number, tone: StoneTone): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    const [fine, plain] = [ball(2), ball(far ? 0 : 1)];
    const fell = roll() * TURN;
    const lying: [x: number, z: number, r: number][] = [];
    for (let i = 0; i < (far ? 6 : 10); i++) {
      const size = i === 0 ? 0.42 : 0.07 + 0.27 * (1 - i / 10) ** 1.6 * (0.6 + 0.6 * roll());
      const [wx, wy, wz] = [size * (0.85 + 0.4 * roll()), size * (0.6 + 0.3 * roll()), size];
      // Down against whatever is there already, without sinking into it.
      const angle = fell + (roll() + roll() - 1) * 2.3;
      const [ax, az] = [Math.cos(angle), Math.sin(angle)];
      let away = 0;
      for (const [x, z, r] of lying) {
        const [along, off] = [x * ax + z * az, x * az - z * ax];
        const room = (r + size) * 0.86;
        if (Math.abs(off) < room) away = Math.max(away, along + Math.sqrt(room * room - off * off));
      }
      if (i > 5) away += 0.3 * roll();
      away = Math.min(away, 1.05);
      lying.push([ax * away, az * away, size]);
      const turn = roll() * TURN;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const faces = breaks(roll, 10, 0.6, 0.3);
      const { points, faces: corners } = i === 0 && !far ? fine : plain;
      const keen = i === 0 && !far ? 32 : 16;
      let first = -1;
      for (const p of points) {
        const r = 1.08 * worn(p, faces, keen);
        const [x, z] = [p.x * r * wx, p.z * r * wz];
        const point = g.point(
          ax * away + x * c - z * s,
          (p.y * r + 0.42) * wy,
          az * away + x * s + z * c,
          [0],
        );
        if (first < 0) first = point;
      }
      for (const [a, b, d] of corners) g.face(first + a, first + b, first + d);
    }
    return weather(g.build(), tone, 12);
  };
}

/**
 * A flat patch that fades out towards its edge: the dark that gathers under something, or the light
 * that falls from it. Alpha is in the vertex colour.
 */
function pool(
  tint: readonly [number, number, number],
  middle: number,
  rings: readonly (readonly [out: number, alpha: number])[],
  round: number,
): BufferGeometry {
  const geometry = new BufferGeometry();
  const [at, rgba, living, faces]: [number[], number[], number[], number[]] = [
    [0, 0, 0],
    [...tint, middle],
    [0, 0],
    [],
  ];
  for (const [ring, [r, alpha]] of rings.entries()) {
    for (let i = 0; i < round; i++) {
      const angle = (i / round) * TURN;
      at.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
      rgba.push(...tint, alpha);
      living.push(0, 0);
      const [here, next] = [1 + ring * round + i, 1 + ring * round + ((i + 1) % round)];
      if (ring === 0) faces.push(0, next, here);
      else faces.push(here - round, next, here, here - round, next - round, next);
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgba, 4));
  geometry.setAttribute('living', new Float32BufferAttribute(living, 2));
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute(
      at.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setIndex(faces);
  return geometry;
}

/**
 * The same patch from ever fewer triangles, and how far each may be from the first. All of them
 * lay down as much dark or light in all.
 */
export function pools(tint: readonly [number, number, number], strength: number) {
  const of = (middle: number, rings: readonly (readonly [number, number])[], round: number) =>
    pool(
      tint,
      middle * strength,
      rings.map(([out, alpha]) => [out, alpha * strength] as const),
      round,
    );
  const whole = [
    [0.42, 0.8],
    [0.72, 0.3],
    [1, 0],
  ] as const;
  const plain = [
    [0.56, 0.65],
    [0.98, 0],
  ] as const;
  return [
    { shape: of(1, whole, 14), error: 0 },
    { shape: of(1, plain, 8), error: 0.02 },
    { shape: of(1.2, [[1.1, 0]], 6), error: 0.05 },
  ] as const;
}
