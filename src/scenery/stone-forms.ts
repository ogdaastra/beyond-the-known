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
  foot: 0x4d4044,
  body: 0x8a7a76,
  dust: 0xdcc4a0,
  seam: 0xa9634a,
};
export const seaTone: StoneTone = {
  foot: 0x22323f,
  body: 0x55707a,
  dust: 0xa9bf9c,
  seam: 0x7a5f78,
};

/** Colour stone by which way each face looks, and by the beds that it was laid down in. */
function weather(geometry: BufferGeometry, tone: StoneTone, beds: number): BufferGeometry {
  const at = geometry.getAttribute('position');
  const up = geometry.getAttribute('normal');
  const paint = new Growth();
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    const band = Math.sin(y * beds + at.getX(i) * 1.3);
    let tint = blend(tone.foot, tone.body, smooth(y, -0.15, 0.55));
    tint = blend(tint, tone.seam, 0.42 * smooth(band, 0.55, 0.95));
    tint = blend(tint, tone.dust, smooth(up.getY(i), 0.35, 0.9) * 0.8);
    paint.point(0, 0, 0, [tint]);
  }
  const painted = paint.build();
  geometry.setAttribute('color', painted.getAttribute('color'));
  geometry.setAttribute('living', new Float32BufferAttribute(new Float32Array(at.count * 2), 2));
  return geometry;
}

/** A ball cut down by planes until it is a boulder. Its lowest quarter is under the ground. */
export function boulder(seed: number, tone: StoneTone, [wx, wy, wz]: Triple, cuts = 13): Form {
  return (far) => {
    const roll = dice(seed);
    const planes = Array.from({ length: cuts }, () => {
      const up = roll() * 1.7 - 0.7;
      const flat = Math.sqrt(Math.max(0, 1 - Math.min(1, up * up)));
      const angle = roll() * TURN;
      return {
        way: new Vector3(Math.cos(angle) * flat, up, Math.sin(angle) * flat).normalize(),
        at: 0.62 + 0.26 * roll(),
      };
    });
    const { points, faces } = ball(far ? 1 : 3);
    const g = new Growth();
    for (const p of points) {
      let r = 1;
      for (const { way, at } of planes) {
        const facing = way.dot(p);
        if (facing > 0.05) r = Math.min(r, at / facing);
      }
      r *= 1 + 0.018 * Math.sin(p.x * 9 + p.y * 7) * Math.sin(p.z * 8);
      g.point(p.x * r * wx, (p.y * r + 0.48) * wy, p.z * r * wz, [0]);
    }
    for (const [a, b, c] of faces) g.face(a, b, c);
    return weather(g.chipped(), tone, 9);
  };
}

/** Six-sided columns, broken off at different heights. */
export function columns(seed: number, tone: StoneTone, count = 11): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    const r = 0.095;
    for (let i = 0; i < count; i++) {
      // A honeycomb, from the middle out.
      const ring = i === 0 ? 0 : i < 7 ? 1 : 2;
      const angle = ring === 0 ? 0 : ((i - 1) / (ring === 1 ? 6 : 12)) * TURN + 0.52 * ring;
      const away = r * 1.75 * ring;
      const high = Math.max(0.16, (1 - 0.3 * ring) * (0.62 + 0.42 * roll()));
      const at: Triple = [Math.cos(angle) * away, 0, Math.sin(angle) * away];
      const tilt = 0.05 * ring;
      const cut = 0.05 * (roll() - 0.5);
      const profile: (readonly [number, number])[] = far
        ? [
            [high, 0],
            [high - 0.012, r * 0.95],
            [-0.12, r],
          ]
        : [
            [high + cut, 0],
            [high, r * 0.84],
            [high - 0.022, r * 0.98],
            [high * 0.72, r],
            [high * 0.7, r * 0.93],
            [high * 0.68, r],
            [high * 0.38, r * 1.01],
            [high * 0.365, r * 0.94],
            [high * 0.35, r * 1.02],
            [-0.12, r * 1.05],
          ];
      g.turned(profile, 6, (): Paint => [0], {
        at,
        turn: 0.52,
        lean: [Math.cos(angle) * tilt, Math.sin(angle) * tilt],
      });
    }
    return weather(g.chipped(), tone, 16);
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
    for (let i = 0; i < (far ? 3 : 5); i++) {
      const high = i ? 0.22 + 0.4 * roll() : 1;
      const r = 0.075 + 0.1 * high;
      const away = i ? 0.2 + 0.22 * roll() : 0;
      const rings = far ? 3 : 9;
      const profile: (readonly [number, number])[] = [[high, 0]];
      for (let k = 0; k <= rings; k++) {
        const t = k / rings;
        const bulge = far ? 1 : 1 + 0.13 * Math.sin(k * 2.4 + i);
        profile.push([high * (0.985 - 1.06 * t), r * (0.28 + 0.72 * t ** 0.8) * bulge]);
      }
      g.turned(profile, far ? 5 : 10, (): Paint => [0], {
        at: [Math.cos(i * 2.4 + seed) * away, 0, Math.sin(i * 2.4 + seed) * away],
        lobes: 5,
        depth: 0.07,
        turn: i,
        lean: [0.05 * (roll() - 0.5), 0.05 * (roll() - 0.5)],
      });
    }
    return weather(g.build(), tone, 34);
  };
}

/** Tilted beds, each worn back further than the one below it. */
export function ledges(seed: number, tone: StoneTone): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    let [y, r] = [-0.2, 0.72];
    for (let i = 0; i < 6; i++) {
      const thick = 0.13 + 0.12 * roll();
      const at: Triple = [(roll() - 0.5) * 0.22, y, (roll() - 0.5) * 0.22];
      const lip = r * (0.9 + 0.2 * roll());
      g.turned(
        far
          ? [
              [thick, 0],
              [thick, lip * 0.9],
              [0, lip],
            ]
          : [
              [thick, 0],
              [thick * 0.98, lip * 0.62],
              [thick * 0.9, lip * 0.93],
              [thick * 0.6, lip],
              [thick * 0.35, lip * 0.9],
              [-0.02, lip * 0.86],
            ],
        far ? 7 : 11,
        (): Paint => [0],
        { at, turn: i * 0.9, lobes: 3 + (i % 3), depth: 0.13, lean: [0.12, 0.05] },
      );
      y += thick * 0.93;
      r *= 0.84;
    }
    return weather(g.chipped(), tone, 22);
  };
}

/** A handful of broken pieces that have come to rest together. */
export function rubble(seed: number, tone: StoneTone): Form {
  return (far) => {
    const roll = dice(seed);
    const g = new Growth();
    const { points, faces } = ball(far ? 0 : 1);
    for (let i = 0; i < (far ? 6 : 13); i++) {
      const size = i === 0 ? 0.42 : 0.1 + 0.24 * roll() ** 2;
      const away = i === 0 ? 0 : 0.3 + 0.75 * roll();
      const angle = i * 2.39996;
      const [wx, wy, wz] = [size * (0.7 + 0.6 * roll()), size * (0.5 + 0.5 * roll()), size];
      const turn = roll() * TURN;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const first = points.map((p) => {
        const r =
          0.82 + 0.3 * Math.sin(p.x * 5 + i * 2.1) * Math.sin(p.y * 4 + i) * Math.cos(p.z * 6);
        const [x, z] = [p.x * r * wx, p.z * r * wz];
        return g.point(
          Math.cos(angle) * away + x * c - z * s,
          (p.y * r + 0.4) * wy,
          Math.sin(angle) * away + x * s + z * c,
          [0],
        );
      })[0];
      if (first === undefined) continue;
      for (const [a, b, d] of faces) g.face(first + a, first + b, first + d);
    }
    return weather(g.chipped(), tone, 12);
  };
}

/**
 * A flat patch that fades out towards its edge: the dark that gathers under something, or the light
 * that falls from it. Alpha is in the vertex colour.
 */
export function pool(tint: readonly [number, number, number], strength: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const [at, rgba, living, faces]: [number[], number[], number[], number[]] = [
    [0, 0, 0],
    [...tint, strength],
    [0, 0],
    [],
  ];
  const round = 14;
  for (const [ring, [r, alpha]] of [
    [0.42, 0.8 * strength],
    [0.72, 0.3 * strength],
    [1, 0],
  ].entries()) {
    for (let i = 0; i < round; i++) {
      const angle = (i / round) * TURN;
      at.push(Math.cos(angle) * (r ?? 1), 0, Math.sin(angle) * (r ?? 1));
      rgba.push(...tint, alpha ?? 0);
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
