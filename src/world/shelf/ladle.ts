import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { among, corner, laid, rows } from '../city/laid';
import type { Mason } from '../city/mason';
import { skin } from '../city/voussoirs';
import { old, pick } from '../basin/stone';
import { ladle } from './plan';

const { cos, floor, max, PI, sin } = Math;
const [x, y, z] = ladle;

/** How much of its high side is here, from nothing to one. It has its back to the north. */
const back = (a: number) => ((1 + cos(a + PI / 2 - 0.16)) / 2) ** 1.7;
const rise = (a: number) => 0.34 + 2.75 * back(a);
const reach = (a: number) => 4.1 + 0.75 * back(a);

const FAR = 4;
const point = (a: number, r: number, up: number): Vec3 => [x + r * cos(a), y + up, z + r * sin(a)];

/** A dish with one side drawn up high, like a hand held behind an ear. */
export function buildLadle(m: Mason, metal: Mason) {
  const bends = (a: number, b: number) => among(corner(0, 2 * PI * FAR, 26), a, b);
  // The inside of it, course over course up to the rim.
  laid(
    m,
    (s, up, out) => {
      const a = s / FAR;
      const t = max(0, up / FAR);
      const steep = (2.3 * rise(a) * t ** 1.3) / reach(a);
      const long = Math.hypot(1, steep);
      return point(a, reach(a) * t - (out * steep) / long, 0.06 + rise(a) * t ** 2.3 + out / long);
    },
    {
      ...{ from: 0, to: 2 * PI * FAR, ring: true, seed: 3, wear: 0.12, proud: 0.03 },
      rows: rows(0.62, 1.5, 2.45, 3.25, FAR).map((row) => ({ ...row, bends: 2 })),
      wide: [2, 3.6],
      bends,
      colour: (row, chance) =>
        [0x7f8e95, 0x74848c, 0x697982, 0x74848c][(row + floor(chance * 2)) % 4] ?? old.mid,
    },
  );
  // Outside it goes down to the sand in one hollow sweep.
  laid(
    m,
    (s, up, out) => {
      const a = s / FAR;
      const high = rise(a) + 0.02;
      const t = max(0, 1 - up / 3);
      const far = reach(a) + 0.42 + (0.35 + 1.15 * back(a)) * t ** 2.4;
      return point(a, far + out, -0.6 + (high + 0.6) * (up / 3) + out * 0.3 * t);
    },
    {
      ...{ from: 0, to: 2 * PI * FAR, ring: true, seed: 6, wear: 0.16, lost: 0.02 },
      rows: rows(0, 1.25, 2.2, 3).map((row) => ({ ...row, bends: 2 })),
      wide: [2.2, 3.8],
      bends,
      colour: (_, chance) => [0x5c6b74, 0x66757e, 0x70808a][floor(chance * 2.99)] ?? old.mid,
    },
  );
  // Round stones along the rim, with the metal let in on top of them.
  const joints = Array.from({ length: 16 }, (_, i) => (i + 0.4 * pick(i, 2, 6)) * ((2 * PI) / 16));
  joints.forEach((from, i) => {
    const to = joints[i + 1] ?? (joints[0] ?? 0) + 2 * PI;
    const chance = pick(i, 7, 7);
    hoop(m, (a, out, up) => point(a, reach(a) + 0.21 + out, rise(a) + 0.08 + up - 0.02 * chance), {
      ...{ from: from + 0.0035, to: to - 0.0035, parts: 3, thick: 0.31, wide: 0.17, bevel: 0.34 },
      colour: () => (chance > 0.6 ? 0x84939a : 0x76868e),
    });
  });
  hoop(metal, (a, out, up) => point(a, reach(a) + 0.21 + out, rise(a) + 0.255 + up), {
    ...{ parts: 60, thick: 0.075, wide: 0.03, bevel: 0.3, loose: true },
    colour: () => old.bright,
  });
  // A boss in the middle, worn to a shine.
  const ring = (r: number, up: number) =>
    Array.from({ length: 22 }, (_, i) => point(-(i / 22) * 2 * PI, r, up));
  m.within([x, z], () => {
    const boss = [ring(0.72, -0.1), ring(0.66, 0.13), ring(0.5, 0.19), ring(0.16, 0.13)];
    boss.forEach((far, i) => {
      const near = boss[i - 1];
      if (near) skin(m, near, far, i > 1 ? old.bright : old.alloy, [0.92, 1.05]);
    });
    m.face(boss.at(-1) ?? [], old.alloy, [1]);
  });
}
