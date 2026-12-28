import type { Matrix4 } from 'three';
import { CubicBezierCurve3, Vector3 } from 'three';
import type { Shower, ShowerHead, Vec3 } from '../contracts';
import { paints } from './cabin-bits';
import { Forge } from './forge';
import type { Solid } from './habitat-solids';
import type { Joiner } from './joinery';

const { cos, PI, sin } = Math;
const HALF = PI / 2;
const [steel, dark, orange, rubber] = [0x9aa4a4, 0x2a3338, 0xd9743a, 0x20282b] as const;

/** Where the jets come out of the head, and which way: ahead, and a little down. */
const NOZZLE: Vec3 = [0, 0.148, -0.036];
const LEAN = 0.34;
const jet: Vec3 = [0, -sin(LEAN), -cos(LEAN)];

/** Drawn around the foot of its handle, which goes up along Y. */
function head(f: Forge, [x, y, z]: Vec3): void {
  const at = (dx: number, dy: number, dz: number): Vec3 => [x + dx, y + dy, z + dz];
  f.tube(steel, 0.0105, 0.0105, 0.018, 10, { at: at(0, 0.004, 0), grain: 0 });
  // A rubber grip with a ring at each end, and a neck that bends forward.
  f.tube(dark, 0.0145, 0.0135, 0.094, 12, { at: at(0, 0.06, 0), grain: 0 });
  for (const up of [0.014, 0.106])
    f.tube(orange, 0.0152, 0.0152, 0.006, 12, { at: at(0, up, 0), grain: 0 });
  f.tube(steel, 0.0125, 0.013, 0.05, 10, { at: at(0, 0.13, -0.004), turn: [-0.2, 0, 0], grain: 0 });
  const turn = [-HALF - LEAN, 0, 0] as const;
  const along = (far: number): Vec3 =>
    at(NOZZLE[0] + jet[0] * far, NOZZLE[1] + jet[1] * far, NOZZLE[2] + jet[2] * far);
  f.tube(steel, 0.036, 0.018, 0.028, 18, { at: along(-0.022), turn, grain: 0 });
  f.tube(dark, 0.034, 0.036, 0.008, 18, { at: along(-0.004), turn, grain: 0 });
  // The holes that the water comes out of.
  for (const [r, n] of [
    [0.011, 6],
    [0.023, 12],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI;
      const [side, up] = [r * cos(a), r * sin(a)];
      const [px, py, pz] = along(0.001);
      f.box(0xb9c4c2, [0.003, 0.003, 0.002], {
        at: [px + side, py + up * cos(LEAN), pz - up * sin(LEAN)],
        turn: [LEAN, 0, 0],
        grain: 0,
      });
    }
}

/** The head as a hand has it. */
export function showerHead(): ShowerHead {
  const f = new Forge(0);
  head(f, [0, 0, 0]);
  return { shape: f.buildSmooth(0), nozzle: NOZZLE, jet };
}

/** Where it hangs in the lock that it is drawn for, on the wall at +Z, and where its water is. */
const AT: Vec3 = [-0.34, 1.47, 0.9];
const OUT: Vec3 = [-0.25, 1.53, 0.955];
/** In the others: how far along, and on which wall. */
const places: Readonly<Record<string, readonly [along: number, wall: -1 | 1]>> = {
  airlock: [AT[0], 1],
  pod: [0.1, -1],
  bell: [0.1, -1],
};
/** Whether a room of that shape has one. */
export const hasShower = (shape: string): boolean => shape in places;

/** From where it is drawn to where it is in a room of that shape. */
export function showerPlace(shape: string, out: Matrix4): Matrix4 {
  const [along, wall] = places[shape] ?? [AT[0], 1];
  return out.makeRotationY(wall > 0 ? 0 : PI).setPosition(along - wall * AT[0], 0, 0);
}
/** The foot of its handle, and the valve that its hose comes from, where it is drawn. */
export const showerHangs: Shower = { hook: AT, outlet: OUT, works: () => true };

/** What somebody aims at who wants it. */
export function showerSolid(shape: string): Solid[] {
  const place = places[shape];
  if (!place) return [];
  const [along, wall] = place;
  return [
    {
      at: [along + wall * 0.05, 1.5, wall * 0.96],
      half: [0.16, 0.24, 0.06],
      turn: 0,
      shower: true,
    },
  ];
}

/** What stays on the wall: a pipe from the one under the roof, a valve, and a cradle. */
export function showerFitting(j: Joiner, shape: string): void {
  const { steel: chrome, brass, orange: paint, rubber: grip } = paints;
  const [along, wall] = places[shape] ?? [AT[0], 1];
  const [x, y, z] = OUT;
  j.group({ at: [along - wall * AT[0], 0, 0], turn: [0, wall > 0 ? 0 : PI, 0] }, () => {
    j.tube(
      chrome,
      [
        [x, y + 0.08, z],
        [x, 2.07, z],
        [x, 2.12, z - 0.02],
        [x, 2.155, z - 0.1],
      ],
      0.0125,
      { sides: 10 },
    );
    for (const up of [1.78, 2.03])
      j.turned(
        brass,
        [
          [0.0125, -0.009],
          [0.018, -0.007],
          [0.018, 0.007],
          [0.0125, 0.009],
        ],
        { sides: 12, at: [x, up, z] },
      );
    j.block(brass, [0.062, 0.09, 0.05], { at: [x, y + 0.055, z], edge: 0.01, steps: 2 });
    j.turned(
      chrome,
      [
        [0.013, -0.015],
        [0.013, 0.015],
      ],
      { sides: 10, at: [x, y, z] },
    );
    // The lever of the valve.
    j.turned(
      chrome,
      [
        [0.012, 0],
        [0.012, 0.028],
        [0, 0.03],
      ],
      { sides: 12, at: [x, y + 0.06, z - 0.024], turn: [-HALF, 0, 0] },
    );
    j.block(paint, [0.07, 0.014, 0.01], { at: [x + 0.02, y + 0.06, z - 0.052], edge: 0.003 });
    j.block(grip, [0.075, 0.13, 0.016], { at: [AT[0], AT[1] + 0.09, 0.985], edge: 0.006 });
    // Two fingers that the neck rests in.
    for (const side of [-1, 1])
      j.block(chrome, [0.008, 0.02, 0.1], {
        at: [AT[0] + side * 0.021, AT[1] + 0.112, 0.94],
        edge: 0.002,
      });
  });
}

/** What comes off the wall: the head, and the hose that it hangs in a loop from. */
export function showerLoose(): Forge {
  const loose = new Forge(0);
  head(loose, AT);
  const [rings, sides] = [22, 8] as const;
  const points = new CubicBezierCurve3(
    new Vector3(...AT),
    new Vector3(AT[0] - 0.05, AT[1] - 0.62, AT[2] - 0.04),
    new Vector3(OUT[0] + 0.05, OUT[1] - 0.66, AT[2] - 0.04),
    new Vector3(...OUT),
  ).getPoints(rings);
  const ring = (n: number): Vec3[] => {
    const [a, b, p] = [points[Math.max(0, n - 1)], points[Math.min(rings, n + 1)], points[n]];
    if (!a || !b || !p) return [];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy);
    return Array.from({ length: sides }, (_, i): Vec3 => {
      const turn = (i / sides) * 2 * PI;
      const off = (0.0085 * cos(turn)) / long;
      return [p.x + off * dy, p.y - off * dx, p.z + 0.0085 * sin(turn)];
    });
  };
  for (let n = 0; n < rings; n++) {
    const [low, high] = [ring(n), ring(n + 1)];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const [a, b, c, d] = [low[i], low[j], high[j], high[i]];
      if (a && b && c && d) loose.quad(a, d, c, b, [rubber]);
    }
  }
  return loose;
}
