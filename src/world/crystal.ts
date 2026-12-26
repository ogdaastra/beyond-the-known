import type { Vec3 } from '../contracts';
import type { Mason } from './city/mason';

const { abs, cos, PI, sin } = Math;

const SIDES = 7;
const outline = ([x, y, z]: Vec3, r: number, turn: number, n: Vec3, slant = 0): Vec3[] => {
  // Square to the run of it, so that one that lies down is as thick as one that stands.
  const s: Vec3 = abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u: Vec3 = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
  const size = Math.hypot(...u);
  const p: Vec3 = [u[0] / size, u[1] / size, u[2] / size];
  const q: Vec3 = [n[1] * p[2] - n[2] * p[1], n[2] * p[0] - n[0] * p[2], n[0] * p[1] - n[1] * p[0]];
  return Array.from({ length: SIDES }, (_, i): Vec3 => {
    // Some faces are wide and others hardly there, as they are on anything that grew.
    const a = turn + ((i + 0.3 * sin(i * 2.4 + 0.7)) * 2 * PI) / SIDES;
    const far = r * (i % 2 ? 0.88 : 1.05);
    const [c, k] = [far * cos(a), far * sin(a)];
    const on = slant * (sin(a + turn * 5) + 0.45 * sin(i * 2.9 + turn));
    return [
      x + p[0] * c + q[0] * k + n[0] * on,
      y + p[1] * c + q[1] * k + n[1] * on,
      z + p[2] * c + q[2] * k + n[2] * on,
    ];
  });
};

/** It never grew quite straight: how far its middle lies off the line, `t` of the way up. */
export const sway = (t: number, low: number, turn: number): readonly [x: number, z: number] =>
  t <= 0 || t >= 1 ? [0, 0] : [0.35 * low * sin(t * 9 + turn), 0.35 * low * cos(t * 7 + turn)];

/** Part mineral and part grown: one long shaft with uneven facets, thinner or thicker at an end. */
export function crystal(
  m: Mason,
  from: Vec3,
  to: Vec3,
  low: number,
  high: number,
  {
    turn = 0.4,
    colours = [0xc9b468, 0xdadc8d, 0xc4a95e, 0xe4dca0],
    loose = false,
    /** It ends in a slanting point that goes this far past `to`. */
    tip = 0,
  } = {},
) {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(...d);
  const n: Vec3 = [d[0] / long, d[1] / long, d[2] / long];
  // It grew in spells. Each began a little inside the last, and left a ledge there.
  const spells = long > 5 ? [0.17, 0.31, 0.56, 0.68, 0.88] : [0.22, 0.47, 0.7];
  const ledge = Math.min(0.012, 0.09 / long);
  const cuts = [0, ...spells.flatMap((t) => [t - ledge, t + ledge]), 1];
  const last = cuts.length - 1;
  const rings = cuts.map((t, i) => {
    const [u, v] = sway(t, low, turn);
    return outline(
      [from[0] + d[0] * t + u, from[1] + d[1] * t, from[2] + d[2] * t + v],
      (low + (high - low) * t) * (i === 0 || i === last ? 1 : i % 2 ? 1.05 : 0.955),
      turn + t * 0.35,
      n,
      // No face stopped at the same height as the one beside it.
      i === 0 || i === last ? 0 : Math.min(0.42 * low, 0.05 * long),
    );
  });
  if (tip) {
    const on = (t: number, out: number): Vec3 => [
      to[0] + n[0] * t + out * cos(turn * 3),
      to[1] + n[1] * t,
      to[2] + n[2] * t + out * sin(turn * 3),
    ];
    rings.push(outline(on(tip, 0.3 * high), 0.1 * high, turn + 0.35, n));
  }
  m.within([(from[0] + to[0]) / 2, (from[2] + to[2]) / 2], () => {
    for (let j = 1; j < rings.length; j++) {
      const [a = [], b = []] = [rings[j - 1], rings[j]];
      const both = [...a, ...b];
      const middle = [0, 1, 2].map(
        (k) => both.reduce((sum, at) => sum + (at[k] ?? 0), 0) / both.length,
      ) as unknown as Vec3;
      for (let i = 0; i < SIDES; i++) {
        const k = (i + 1) % SIDES;
        const quad = [a[i], a[k], b[k], b[i]].filter((p) => p !== undefined);
        m.outward(
          quad,
          middle,
          colours[(i * 3 + (i > 3 ? 1 : 0)) % colours.length] ?? 0xdadc8d,
          // Dull on the ledge, and clearest in the middle of a spell.
          j % 2 ? 0.78 + 0.3 * abs(sin(i * 1.9 + j * 0.35 + turn)) : 0.5,
          loose,
        );
      }
    }
    m.outward([...(rings[0] ?? [])], to, colours[0] ?? 0xdadc8d, 0.9, loose);
    m.outward([...(rings.at(-1) ?? [])], from, colours.at(-1) ?? 0xdadc8d, 1.1, loose);
  });
}
