import { blend, dice, Growth, smooth, type Paint, type Triple } from './growth';
import { between, type Kind } from './kind';
import type { Form } from './land-forms';

const { cos, sin, PI, max, min } = Math;

/** A small bud, round from every side and drawn out along its height. */
function pip(g: Growth, [x, y, z]: Triple, r: number, skin: Paint, far: boolean): void {
  const sides = far ? 4 : 6;
  const [top, foot] = [g.point(x, y + 1.7 * r, z, skin), g.point(x, y - 1.3 * r, z, skin)];
  const rings = (
    far
      ? [[0, 1]]
      : [
          [0.7, 0.72],
          [-0.45, 0.86],
        ]
  ).map(([up = 0, wide = 1]) =>
    Array.from({ length: sides }, (_, i) => {
      const a = (2 * PI * i) / sides;
      return g.point(x + r * wide * cos(a), y + r * up, z + r * wide * sin(a), skin);
    }),
  );
  const [upper = [], lower = upper] = rings;
  for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides;
    const [a = 0, b = 0, c = 0, d = 0] = [upper[i], upper[k], lower[i], lower[k]];
    g.face(top, b, a);
    if (!far) {
      g.face(a, b, c);
      g.face(b, d, c);
    }
    g.face(foot, c, d);
  }
}

/**
 * Bare stems as tall as a house, bowed over by the current, with small lights along the upper side.
 * Two or three come up from one foot, and none is as long as the next.
 */
const mast: Form = (far) => {
  const g = new Growth();
  const roll = dice(577);
  for (const [n, high] of [1, 0.74, 0.46].entries()) {
    if (far && n === 2) break;
    const steps = far ? 7 : 20;
    const round = 0.6 + n * 2.3;
    const [fx, fz] = [0.014 * cos(round), 0.014 * sin(round)];
    // They all give way to the current, which goes along +Z, and the tip hangs over.
    const bow = 0.16 + 0.05 * roll();
    const wind = 0.012 + 0.008 * roll();
    const turns = 5 + 3 * roll();
    const line = Array.from({ length: steps + 1 }, (_, k): Triple => {
      const t = k / steps;
      const a = t * turns + round;
      return [
        fx + wind * smooth(t, 0, 0.4) * cos(a) + 0.03 * (n - 1) * t,
        high * (t - 0.1 * t ** 5) - 0.012,
        fz + wind * smooth(t, 0, 0.4) * sin(a) + bow * high * t ** 2.4,
      ];
    });
    g.stem(
      line,
      (t) => 0.0052 * (1 - 0.72 * t) * (0.7 + 0.3 * high) + (t < 0.03 ? 0.004 : 0),
      far ? 3 : 5,
      (t) => [blend(0x3b2a35, 0xd98a72, smooth(t, 0.1, 0.9)), 0.75 * t ** 1.6, 0.03 + 0.12 * t],
    );
    // The lights sit in pairs, closer together and larger towards the tip.
    const many = far ? 7 : 15;
    for (let i = 0; i < many; i++) {
      const t = 0.34 + 0.66 * (i / (many - 1)) ** 0.8;
      const at = line[min(steps, Math.round(t * steps))];
      if (!at) continue;
      const side = (i % 2 ? 1 : -1) * (0.55 + 0.5 * roll());
      const size = (far ? 0.0125 : 0.0062) * (0.55 + 0.6 * t + 0.35 * roll());
      const out = 0.009 * (1 - 0.3 * t);
      pip(
        g,
        [at[0] + out * sin(side), at[1] + size, at[2] + out * cos(side * PI * 0.4)],
        size,
        [blend(0xffb48c, 0xfff0d0, max(0, t - 0.4)), 0.75 * t ** 1.6, 1.1 + 0.9 * t],
        far,
      );
    }
  }
  return g.build();
};

/** What grows only where the open slopes begin, below the reach of the first suit. */
export const slopeKinds: readonly Kind[] = [
  {
    name: 'mast',
    form: mast,
    size: [4.5, 14],
    girth: [0.85, 1.2],
    tints: [0xffffff, 0xffc4b0],
    glow: 0xffd9a0,
    always: true,
    across: true,
    sea: true,
    tries: 9,
    cluster: [7, 5.5],
    clear: 1.4,
    tall: true,
    shade: 0.1,
    near: 34,
    reach: 120,
    most: 300,
    stands: true,
    chance: ({ y, up, open, broad, patch }) =>
      between(-y, 34, 78, 3.5) *
      smooth(up, 0.55, 0.78) *
      smooth(open, 0.5, 0.75) *
      smooth(broad * 0.62 + patch * 0.38, 0.5, 0.63),
  },
];
