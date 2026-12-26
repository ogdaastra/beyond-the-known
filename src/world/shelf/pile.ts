import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import type { Mason } from '../city/mason';
import { skin } from '../city/voussoirs';
import { old, pick } from '../basin/stone';
import { pile } from './plan';

const { cos, floor, hypot, PI, sin, sqrt } = Math;
const [ax, ay, az] = pile.at;

/** One pipe of the pile: how far round it lies, how high, and how thick it is. */
interface Pipe {
  readonly s: number;
  readonly y: number;
  readonly r: number;
}

/** The thickest lie at one end. Each row rests in the hollows of the one below it. */
function stacked(): Pipe[] {
  const sizes = [0.95, 0.88, 0.8, 0.71, 0.63, 0.55, 0.47, 0.4, 0.34];
  let row: Pipe[] = [];
  let s = -5.7;
  for (const r of sizes) {
    s += r;
    row.push({ s, y: 0.72 * r, r });
    s += r + 0.02;
  }
  const all = [...row];
  for (const keep of [8, 6, 4, 2]) {
    const next: Pipe[] = [];
    for (let i = 1; i < row.length && next.length < keep; i++) {
      const [p, q] = [row[i - 1], row[i]];
      if (!p || !q) continue;
      const r = (p.r + q.r) * 0.47;
      // It touches both of them.
      const [a, b] = [p.r + r + 0.015, q.r + r + 0.015];
      const d = hypot(q.s - p.s, q.y - p.y);
      const t = (a * a - b * b + d * d) / (2 * d);
      const h = sqrt(Math.max(0, a * a - t * t));
      const [u, v] = [(q.s - p.s) / d, (q.y - p.y) / d];
      next.push({ s: p.s + u * t - v * h, y: p.y + v * t + u * h, r });
    }
    all.push(...next);
    row = next;
  }
  return all;
}

const SIDES = 14;
/** A pipe of stone, open at both ends, with flutes down the inside. */
function pipe(m: Mason, { s, y, r }: Pipe, n: number) {
  const turn = s / pile.r;
  const [from, to] = [-0.25 - 0.55 * pick(n, 1, 1), 1.25 + 0.4 * pick(n, 2, 2)];
  const twist = pick(n, 3, 3);
  const point = (far: number, a: number, on: number): Vec3 => {
    const u = far * cos(a);
    const out = pile.r + on;
    return [
      ax + out * cos(turn) - u * sin(turn),
      ay + y + far * sin(a),
      az + out * sin(turn) + u * cos(turn),
    ];
  };
  const ring = (far: number, on: number, flute = 0) =>
    Array.from({ length: SIDES }, (_, i) =>
      point(far * (i % 2 ? 1 - flute : 1), twist + (i / SIDES) * 2 * PI, on),
    );
  const stone = [0x6a7981, 0x75848b, 0x808e93, 0x62717a][floor(pick(n, 4, 4) * 3.99)] ?? old.mid;
  const dark = 0x3a454e;
  const lip = pick(n, 5, 5) > 0.35 ? old.alloy : old.bright;
  const soft = 0.09 * r + 0.02;
  const parts = [
    [ring(0.6 * r, to), dark, 0.5],
    [ring(0.6 * r, from + 0.7 * r, 0.14), dark, 0.55],
    [ring(0.76 * r, from + 0.03, 0.05), 0x4d5a63, 0.95],
    [ring(0.78 * r, from - 0.02), lip, 1],
    [ring(0.85 * r, from - 0.02), lip, 1.05],
    [ring(0.86 * r, from), stone, 1],
    [ring(r - soft, from), stone, 1.06],
    [ring(r, from + soft), stone, 1],
    [ring(r, to - soft), stone, 0.9],
    [ring(r - soft, to), stone, 0.95],
    [ring(0.6 * r, to), stone, 0.9],
  ] as const;
  const middle = point(0, 0, 0.5);
  m.within([middle[0], middle[2]], () => {
    parts.forEach(([far, colour, light], k) => {
      const near = parts[k - 1];
      if (near) skin(m, far, near[0], colour, [light, near[2]]);
    });
  });
}

/** Pipes in a heap, as they were laid: open towards the works, and still at the pitch they had. */
export function buildPile(m: Mason) {
  stacked().forEach((each, i) => {
    pipe(m, each, i);
  });
  // Stones at both ends keep them from rolling away.
  for (const [s, lean, size] of [
    [-6.3, -0.3, 1.15],
    [5.95, 0.3, 0.8],
  ] as const)
    hoop(
      m,
      (up, out, side) => {
        const turn = (s + lean * up * size + out * size) / pile.r;
        const r = pile.r + 0.55 + side * size * (1 - 0.14 * up);
        return [ax + r * cos(turn), ay - 0.6 + up * 0.82 * size, az + r * sin(turn)];
      },
      {
        ...{ from: 0, to: 2, parts: 3, thick: 0.46, wide: 0.95, bevel: 0.36 },
        colour: (i) => (i === 1 ? 0x66757d : 0x596871),
      },
    );
}
