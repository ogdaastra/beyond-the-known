import type { Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { fallen, steps } from './beds';

const { abs, cos, max, min, PI, sin } = Math;
/** Which way its head lies, about +Y. */
const TURN = 0.62;
/** Metres of spine, and how many rays go out of it on each side. */
const LONG = 8.6;
const RAYS = 13;
const bones = [0xcfc4a8, 0xbfb497, 0xdad0b6, 0xb3a98f] as const;

/** Bed under a place on the shelf where the animal came down. */
export function bedAt(x: number, z: number): number {
  const { middle, step, rows } = fallen;
  const half = ((rows.length - 1) * step) / 2;
  const last = rows.length - 1.001;
  const [i, k] = [
    max(0, min(last, (x - middle[0] + half) / step)),
    max(0, min(last, (z - middle[1] + half) / step)),
  ];
  const [a, b] = [Math.floor(i), Math.floor(k)];
  const at = (n: number, m: number) => rows[m]?.[n] ?? 0;
  const [u, v] = [i - a, k - b];
  const near = at(a, b) + (at(a + 1, b) - at(a, b)) * u;
  return near + (at(a, b + 1) + (at(a + 1, b + 1) - at(a, b + 1)) * u - near) * v;
}
/** A point beside the spine, so far along it, out from it and over the bed. +along is the head. */
function place(along: number, out: number, high: number): Vec3 {
  const [x, z] = [
    fallen.middle[0] + along * sin(TURN) + out * cos(TURN),
    fallen.middle[1] + along * cos(TURN) - out * sin(TURN),
  ];
  return [x, bedAt(x, z) + high, z];
}
/** Between its jaws, where the wings open towards whoever is there. */
export const throat: Vec3 = place(LONG / 2 + 0.9, 0, 1.2);
/** The same small difference every time. */
const own = (n: number) => abs(sin(n * 12.9898) * 43758.5453) % 1;

/** A wing of thin rays on either side of a spine, and a jaw that still stands open. */
export function buildFall(m: Mason, lights: Mason): void {
  const middle = [fallen.middle[0], fallen.middle[1]] as const;
  m.within(middle, () => {
    m.mark('expanse_great_fall', () => {
      spine(m);
      jaw(m);
    });
  });
  for (const side of [-1, 1])
    for (let i = 0; i < RAYS; i++)
      m.mark('expanse_great_fall', () => {
        ray(m, lights, side, i);
      });
}

function spine(m: Mason): void {
  const many = 27;
  const at = (i: number): Vec3 => {
    const t = i / many;
    return place((t - 0.5) * LONG, 0.16 * sin(t * 5), 0.28 + 0.62 * sin(PI * t) ** 0.8);
  };
  for (let i = 0; i < many; i++) {
    // Two of them have rolled out of the row.
    if (i === 5 || i === 6) continue;
    const [a, b] = [at(i), at(i + 1)];
    const thick = 0.1 + 0.11 * sin((PI * (i + 1)) / (many + 2));
    const end: Vec3 = [
      a[0] + (b[0] - a[0]) * 0.8,
      a[1] + (b[1] - a[1]) * 0.8,
      a[2] + (b[2] - a[2]) * 0.8,
    ];
    m.rod(a, end, thick, bones[i % 4] ?? 0, { sides: 8, loose: false });
    // A short spur stands up on each.
    m.rod(a, [a[0], a[1] + thick * 2.6, a[2]], thick * 0.32, bones[(i + 1) % 4] ?? 0, { sides: 5 });
  }
  for (const [along, out] of [
    [-2.6, 0.9],
    [-1.7, 1.5],
  ] as const)
    m.rod(place(along, out, 0.1), place(along + 0.2, out + 0.2, 0.12), 0.16, bones[2], {
      sides: 8,
    });
}

/** Two hoops of bone, one over the other, that a swimmer fits through. */
function jaw(m: Mason): void {
  const hoop = (along: number, wide: number, high: number, lean: number, thick: number) => {
    const many = 18;
    const at = (i: number) => {
      const a = (PI * i) / many;
      const h = high * sin(a) ** 0.8;
      return place(along + lean * h, wide * cos(a), h - 0.1);
    };
    for (let i = 0; i < many; i++)
      m.rod(
        at(i),
        at(i + 1),
        thick * (0.75 + 0.4 * sin((PI * (i + 0.5)) / many)),
        bones[i % 3] ?? 0,
        {
          sides: 9,
          loose: false,
        },
      );
  };
  hoop(LONG / 2 + 0.5, 1.75, 2.5, 0.22, 0.17);
  hoop(LONG / 2 + 1.6, 1.45, 1.5, 0.75, 0.13);
  for (const side of [-1, 1])
    m.rod(
      place(LONG / 2 - 0.1, 0.12 * side, 0.4),
      place(LONG / 2 + 0.95, side, 1.95),
      0.1,
      bones[1],
    );
}

/** One ray of a wing: high at the spine, and down on the sand at the tip. */
function ray(m: Mason, lights: Mason, side: number, i: number): void {
  const t = i / (RAYS - 1);
  const from = (0.42 - 0.84 * t) * LONG;
  // The wing is widest a third of the way back, and all of it sweeps to the rear.
  const out = 11 * sin(PI * (0.16 + 0.74 * t)) ** 0.8 * (0.94 + 0.1 * own(i + side));
  const back = 1.1 + 2.6 * t;
  // Some have snapped, and what is left of them lies further down.
  const broken = own(i * 3.1 + side) > 0.74;
  const many = 9;
  const at = (k: number): Vec3 => {
    const u = k / many;
    const high = 0.85 * (1 - u) ** 1.4 + 0.95 * sin(PI * u) * (1 - 0.6 * t);
    const slump = broken && u > 0.45 ? 0.1 : 1;
    return place(
      from - back * u ** 1.7 + (broken && u > 0.45 ? 0.5 : 0),
      side * (0.1 + out * u),
      max(0.05, high * slump),
    );
  };
  for (let k = 0; k < many; k++) {
    if (broken && k === 4) continue;
    const [a, b] = [at(k), at(k + 1)];
    const thick = 0.13 * (1 - 0.7 * (k / many));
    m.within([a[0], a[2]], () => {
      m.rod(a, b, thick, bones[(i + k) % 4] ?? 0, { sides: 5 });
      // The joints are a little thicker, as they are in a finger.
      if (k && k % 2 === 0)
        m.rod(
          [a[0] - 0.05 * side, a[1], a[2]],
          [a[0] + 0.05 * side, a[1], a[2]],
          thick * 1.45,
          bones[2],
          { sides: 6 },
        );
    });
    // Small lamps have settled on what is highest.
    const lit = own(i * 7.7 + k * 2.3 + side);
    if (lit > 0.5 && k < 8)
      for (let n = 0; n < 1 + (lit > 0.8 ? 1 : 0); n++) {
        const u = own(lit * 90 + n);
        const p: Vec3 = [
          a[0] + (b[0] - a[0]) * u,
          a[1] + (b[1] - a[1]) * u + thick,
          a[2] + (b[2] - a[2]) * u,
        ];
        const tall = 0.1 + 0.3 * own(lit * 50 + n);
        lights.within([p[0], p[2]], () => {
          lights.rod(p, [p[0] + 0.02, p[1] + tall, p[2]], 0.014, 0x5f8f98, { sides: 3 });
          // A bead: a narrow one through a wide one.
          const colour = lit > 0.8 ? 0xffd9a0 : 0x9fe8ff;
          const bead = (low: number, high: number, wide: number) => {
            const [x, y, z] = [p[0] + 0.02, p[1] + tall, p[2]];
            lights.rod([x, y + low, z], [x, y + high, z], wide, colour, { sides: 5 });
          };
          bead(0, 0.07, 0.034);
          bead(0.018, 0.052, 0.054);
        });
      }
  }
  // Every third one has been cut into, at one and the same distance.
  if (i % 3 === 1) {
    const [a, b] = [at(3), at(4)];
    m.rod(
      a,
      [a[0] + (b[0] - a[0]) * 0.07, a[1] + (b[1] - a[1]) * 0.07, a[2] + (b[2] - a[2]) * 0.07],
      0.115,
      0x39342c,
      { sides: 5 },
    );
  }
}

/** Feet that went one after another in the same prints, and at the end of them a row. */
export function buildSteps(m: Mason): void {
  m.mark('expanse_same_prints', () => {
    for (const [n, [x, y, z, turn, ahead, left]] of steps.entries()) {
      const [s, c] = [sin(turn), cos(turn)];
      const at = (a: number, r: number, h: number): Vec3 => {
        const [u, v] = [sin(a) * r * 0.42 * (1 - 0.18 * cos(a)), cos(a) * r];
        return [x + s * v + c * u, y + h + ahead * v + left * u, z + c * v - s * u];
      };
      const sides = 10;
      const ring = (r: number, h: number) =>
        Array.from({ length: sides }, (_, i) => at((2 * PI * i) / sides, r, h));
      const deep = 0.9 + 0.2 * own(n);
      const [inner, crest, outer] = [ring(0.15, 0.012), ring(0.2, 0.05 * deep), ring(0.27, -0.03)];
      const under: Vec3 = [x, y - 1, z];
      m.within([x, z], () => {
        m.outward(inner, under, 0x1d1c1a, 1, false);
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides;
          for (const [a, b, light] of [
            [inner, crest, 0.8],
            [crest, outer, 1.15],
          ] as const) {
            const quad = [a[i], a[k], b[k], b[i]].filter((p) => p !== undefined);
            m.outward(quad, under, 0x6e675a, light, true);
          }
        }
      });
    }
  });
}
