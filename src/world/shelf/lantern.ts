import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { among, corner, laid, rows, type Surface } from '../city/laid';
import type { Mason } from '../city/mason';
import { outline, oval, upright } from '../city/upright';
import { flags, old, pick } from '../basin/stone';
import { blades, hollow, landing } from './plan';

const { cos, exp, floor, max, min, PI, round, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const [hx, hy, hz] = hollow.at;

/** From the middle to where the blades are cut away: one large hollow that goes through them all. */
const cut = (x: number, y: number) =>
  1.5 + 4.6 * exp(-1.1 * (((x - hx) / 9.5) ** 2 + ((y - hy) / 13) ** 2));

const END = 0.9;
const LONG = 3.4;
const ROUND = 2 * (2 * END + LONG);
const paints = [0x667680, 0x71818a, 0x7b8a91, 0x6c7b83, 0x5f6f79];

interface Blade {
  readonly x: number;
  readonly side: number;
  /** From and to over the foot of the drop. */
  readonly low: number;
  readonly high: number;
  /** It was broken across at its head. */
  readonly broken?: boolean;
  /** It came down, and lies where this puts it. */
  readonly to?: (p: Vec3) => Vec3;
}

/** Where a place on a blade lies. The stones of its head lie more and more on the slant. */
function shape({ x, side, low, high, broken, to = (p) => p }: Blade): Surface {
  const tall = high - low;
  return (s, up, out) => {
    const { t, side: across, nose } = outline(s, END, LONG);
    const y = low + up;
    const part = max(0, min(1, (y - hollow.foot) / 33));
    const thick = mix(0.66, 0.4, part);
    const inner = cut(x, y);
    const outer = 8.6 - 2 * part + 0.35 * sin(part * 9);
    const [a, b] = [inner + thick, outer - 0.3];
    const far = mix(a, b, t) + nose * (t < 0.5 ? thick + out : 0.3 + out);
    const over = (far - inner) / (outer - inner) - 0.5;
    const lean = broken ? 0.9 * (pick(floor(over * 7), x, side) - 0.5) - 1.3 * over : 2.3 * over;
    return to([
      x + across * thick + Math.sign(across) * (nose ? Math.abs(across) : 1) * out,
      y + lean * max(0, up / tall) ** 7,
      hz + side * far,
    ]);
  };
}

function blade(m: Mason, metal: Mason, own: Blade, n: number) {
  const face = shape(own);
  const tall = own.high - own.low;
  const many = round(tall / 1.32);
  const levels = Array.from({ length: many + 1 }, (_, i) =>
    i === 0 || i === many ? (tall * i) / many : (tall * (i + 0.34 * (pick(i, n, 3) - 0.5))) / many,
  );
  upright(m, face, {
    ...{ half: oval(END, LONG, 2), rows: rows(...levels), wide: [1.5, 2.7], seed: n },
    ...{ wear: 0.13, edge: 0.045, sole: !!own.to },
    colour: (_, chance) => paints[floor(chance * 4.99)] ?? old.mid,
    head: () => (own.broken ? 0x84929a : 0x7f8e95),
  });
  // A line of metal down the edge of the hollow, in lengths. It goes on over the head.
  const line = (
    at: (k: number) => readonly [s: number, up: number, out: number],
    parts: number,
  ) => {
    const ring = (k: number): Vec3[] => {
      const [, up, out] = at(k);
      const w = 0.075;
      return [
        face(ROUND - w, up, out - 0.05),
        face(w, up, out - 0.05),
        face(w * 0.7, up, out + 0.045),
        face(ROUND - w * 0.7, up, out + 0.045),
      ];
    };
    const rings = Array.from({ length: parts + 1 }, (_, k) => ring(k / parts));
    metal.chain(rings, () => old.bright, { loose: true });
  };
  if (own.to) return;
  const top = tall - (own.broken ? 1.6 : 0.15);
  let from = 1.2;
  for (let i = 0; from < top - 0.8; i++) {
    const to = min(top, from + 4.2 + 3 * pick(i, n, 8));
    const [a, b] = [from, to];
    line((k) => [0, mix(a, b, k), 0], max(2, round((b - a) / 1.3)));
    from = to + 0.07;
  }
}

/** Broad stones round the lowest place, that the sand has got at. */
function drain(m: Mason) {
  const y = -51.95;
  laid(
    m,
    (s, up, out) => {
      const a = s / 3;
      return [hx + up * cos(a), y + out + 0.012 * up, hz + up * sin(a)];
    },
    {
      ...{ from: 0, to: 6 * PI, ring: true, lost: 0.12, seed: 5, wear: 0.2, proud: 0.09 },
      rows: rows(1.3, 2.6, 4.1, 5.8),
      wide: [1.5, 2.7],
      bends: (a, b) => among(corner(0, 6 * PI, 24), a, b),
      colour: (_, chance) => flags.colours[floor(chance * 2.99)] ?? old.floor,
    },
  );
  hoop(m, (a, out, up) => [hx + (1.12 + out) * cos(a), y + 0.05 + up, hz + (1.12 + out) * sin(a)], {
    ...{ parts: 24, thick: 0.17, wide: 0.12, bevel: 0.3 },
    colour: (i) => (i % 9 === 4 ? old.bright : old.alloy),
  });
}

/** Half a round of paving over the drop, on stones that come out further and further to carry it. */
function nest(m: Mason) {
  const { at, r } = landing;
  const [x, y, z] = at;
  const [from, to] = [PI / 2 - 0.12, (3 * PI) / 2 + 0.12];
  const long = (to - from) * r;
  const bends = (many: number) => (a: number, b: number) => among(corner(0, long, many), a, b);
  const point = (s: number, far: number, up: number): Vec3 => {
    const a = from + s / r;
    return [min(x, x + far * cos(a)), y + up, z + far * sin(a)];
  };
  laid(m, (s, up, out) => point(s, up, out), {
    ...{ from: 0, to: long, rows: rows(0.05, 1.7, r - 0.5), wide: [1.7, 2.8], seed: 8 },
    bends: bends(14),
    colour: (_, chance) => flags.colours[floor(chance * 2.99)] ?? old.floor,
  });
  // Its edge is one round moulding, worn hollow where they stood and looked down.
  const joints = [0, 0.16, 0.29, 0.47, 0.6, 0.81, 1];
  for (let i = 1; i < joints.length; i++) {
    const [a, b] = [joints[i - 1] ?? 0, joints[i] ?? 1];
    hoop(
      m,
      (s, out, up) => {
        const worn = 0.07 * exp(-(((s - 0.5) / 0.09) ** 2));
        return point(s * long, r - 0.22 + out, up - 0.16 - (up > 0 ? worn : 0));
      },
      {
        ...{ from: a + 0.0015, to: b - 0.0015, parts: max(2, round((b - a) * 16)) },
        ...{ thick: 0.32, wide: 0.2, bevel: 0.3 },
        colour: () => (i % 2 ? 0x7f8e95 : 0x73838b),
      },
    );
  }
  const tiers = [
    [-0.34, -1.25, r - 0.16, r - 0.75],
    [-1.25, -2.3, r - 0.62, r - 1.5],
    [-2.3, -3.6, r - 1.36, r - 2.4],
    [-3.6, -5.6, r - 2.25, r - 3.1],
  ] as const;
  tiers.forEach(([high, low, wide, slim], i) => {
    laid(
      m,
      (s, up, out) => {
        const t = max(0, (up - low) / (high - low));
        return point(s, mix(slim, wide, sin((t * PI) / 2) ** 1.2) + out, up);
      },
      {
        ...{ from: 0, to: long, rows: [{ low, high, bends: 3 }], seed: 20 + i },
        wide: [2 + 0.4 * i, 3.4 + 0.6 * i],
        bends: bends(14),
        colour: (_, chance) => paints[floor(chance * 4.99)] ?? old.mid,
      },
    );
  });
}

/** Blades of stone that go down into the drop, and the hollow that was cut through all of them. */
export function buildLantern(m: Mason, metal: Mason) {
  nest(m);
  blades.forEach(({ x, top }, i) => {
    for (const side of [-1, 1]) {
      const n = 2 * i + (side + 1) / 2;
      const broken = i === 2 && side < 0;
      blade(m, metal, { x, side, low: hollow.foot, high: broken ? -37.4 : top, broken }, n);
    }
  });
  // What broke off lies on the bottom to the north, in two pieces.
  const lie =
    (at: Vec3, from: number, turn: number, tip: number) =>
    ([x, y, z]: Vec3): Vec3 => {
      const [along, across, up] = [y - from, z - hz + 5.5, x - hx];
      return [
        at[0] + across * cos(turn) + along * sin(turn),
        at[1] + up + tip * along,
        at[2] + across * sin(turn) - along * cos(turn),
      ];
    };
  blade(
    m,
    metal,
    { x: hx, side: -1, low: -36.6, high: -30.8, to: lie([-30.6, -48.35, -234.5], -36.6, 0.24, 0.05) },
    21,
  );
  blade(
    m,
    metal,
    {
      x: hx,
      side: -1,
      low: -30.2,
      high: -24.4,
      to: lie([-31.8, -48.55, -242.5], -30.2, -0.36, -0.02),
    },
    22,
  );
  drain(m);
}
