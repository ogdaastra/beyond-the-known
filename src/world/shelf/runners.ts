import type { Vec2, Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { beside, track, voussoirs, type Outline, type Track } from '../city/voussoirs';
import { old, pick } from '../basin/stone';
import { runners } from './plan';

const { cos, exp, floor, hypot, max, min, PI, round, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The ground from the edge of the shelf downwards, every two metres north. */
const levels = [
  -10.6, -11.7, -12, -12, -12, -12, -12, -12.1, -12.7, -13.4, -13.85, -14.2, -14.6, -15.2, -15.9,
  -17.1, -18.4, -19.7, -20.6,
];
const bed = (z: number) => {
  const t = max(0, min(levels.length - 1.01, (-168 - z) / 2));
  const i = floor(t);
  return mix(levels[i] ?? 0, levels[i + 1] ?? 0, t - i);
};

type Runner = (typeof runners)[number];
/** Down its front from the head, round the bend, and out along the ground. */
function front({ x, top, end }: Runner): Vec3[] {
  const [deep, tall] = [6.4, top + 11.35];
  const z = -171.4;
  const points: Vec3[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (PI / 2);
    points.push([x, top - tall * sin(a) ** 0.92, z - deep * (1 - cos(a))]);
  }
  const from = z - deep;
  const many = round((from - end) / 1.5);
  for (let i = 1; i <= many; i++) {
    const at = mix(from, end, i / many);
    points.push([x, bed(at) + mix(0.65, -0.25, (i / many) ** 2.4), at]);
  }
  return points;
}

/** How deep it is from its front to its back, so far along: most where it stands on the shelf. */
const depth = (metres: number, { top }: Runner) => {
  const bend = 0.9 * (top + 11.35) + 1.6;
  return 1.25 + 2.3 * exp(-(((metres - bend) / 3) ** 2)) + 0.25 * exp(-metres / 2);
};
const breadth = (t: number) => mix(0.44, 0.36, t) + 0.12 * exp(-(((t - 0.32) / 0.16) ** 2));

/** Rounded shoulders to the front with a channel between them, and a broad back. */
const section: readonly Vec2[] = [
  [1, 0.22],
  [0.97, 0.62],
  [0.72, 0.94],
  [0.1, 1],
  [-0.8, 0.86],
  [-1, 0.5],
  [-1, -0.5],
  [-0.8, -0.86],
  [0.1, -1],
  [0.72, -0.94],
  [0.97, -0.62],
  [1, -0.22],
];

function runner(m: Mason, metal: Mason, own: Runner, n: number) {
  const face = track(front(own), [-1, 0, 0]);
  // Its middle line, from the far end up to the head, so that the head comes last.
  const many = round(face.long / 0.8);
  const middle: Vec3[] = [];
  const far = [0];
  for (let i = many; i >= 0; i--) {
    const at = (face.long * i) / many;
    const p = beside(face.at(at), [-depth(at, own) / 2, 0]);
    const last = middle.at(-1);
    if (last) far.push((far.at(-1) ?? 0) + hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]));
    middle.push(p);
  }
  const way: Track = track(middle, [1, 0, 0]);
  /** So far along the front is a place on the middle line. */
  const across = (metres: number) => {
    let i = 1;
    while (i < far.length - 1 && (far[i] ?? 0) < metres) i++;
    const [a, b] = [far[i - 1] ?? 0, far[i] ?? 1];
    return face.long * (1 - (i - 1 + (metres - a) / (b - a || 1)) / many);
  };
  const up = way.at(way.long * 0.5).u[1] > 0 ? 1 : -1;
  const outline: Outline = (metres) => {
    const at = across(metres);
    const [d, w] = [depth(at, own) / 2, breadth(at / face.long)];
    return section.map(([a, b]): Vec2 => [up * a * d, up * b * w]);
  };
  const cuts = [0];
  for (let at = 0; ;) {
    const t = at / way.long;
    at += mix(2.1, 1.15, t) * (0.8 + 0.4 * pick(at, n, 1));
    if (at > way.long - 0.7) break;
    cuts.push(at);
  }
  cuts.push(way.long);
  const paints = [0x5b6a73, 0x67767e, 0x6f7e85, 0x7a898f];
  voussoirs(m, way, outline, {
    ...{ cuts, slant: -up * 0.34, wear: 0.2 },
    colour: (i) => paints[floor(pick(i, n, 5) * 4)] ?? old.slate,
  });
  // One line of metal lies in the channel, and is torn where the sea bed shifted.
  const ring = (metres: number, lift = 0): Vec3[] => {
    const w = breadth(metres / face.long) * 0.22;
    return (
      [
        [-0.05, w],
        [0.035 + lift, w * 0.8],
        [0.035 + lift, -w * 0.8],
        [-0.05, -w],
      ] as const
    ).map((p) => beside(face.at(metres), p));
  };
  const torn = face.long * (0.46 + 0.2 * pick(n, 2, 2));
  for (const [a, b] of [
    [0.75, torn],
    [torn + 0.9, face.long - 1.6],
  ] as const) {
    const parts = max(2, round((b - a) / 0.8));
    metal.chain(
      Array.from({ length: parts + 1 }, (_, i) =>
        ring(mix(a, b, i / parts), i === parts && b === torn ? 0.12 : 0),
      ),
      () => old.bright,
      { loose: true },
    );
  }
}

/** Ribs that stand up at the edge of the shelf, sweep down, and run on along the ground. */
export function buildRunners(m: Mason, metal: Mason) {
  runners.forEach((each, i) => {
    runner(m, metal, each, i);
  });
}
