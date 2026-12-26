import type { Vec2, Vec3 } from '../../contracts';
import { raiseFin } from './fin';
import { laid, type Row, type Surface } from './laid';
import { carved, Mason, roll, tone, type CityServices } from './mason';
import { pierced } from './pierced';
import { viaduct, type Fin } from './plan';
import { outline, oval, upright } from './upright';
import { track, voussoirs } from './voussoirs';

const { cos, exp, floor, hypot, max, min, PI, sqrt } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, x: number) => {
  const t = max(0, min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const { z, half, level } = viaduct;
const west = 129.4;
const east = 177.4;
/** Middle of each pier. The two outer ones stand against the rock. */
const piers = [131.2, 145.7, 160.6, 175.4] as const;
const PIER = 1.35;
const BED = -14;
/** Metres of stone over the crown of an arch. */
const CROWN = 1.5;
/** Metres that the stones of an arch are high. */
const RING = 0.95;
const paints = [0x4f4a62, tone.slate, 0x5f5a74, 0x6c6680];
const paint = (chance: number) => paints[floor(chance * 4)] ?? tone.slate;

/**
 * Underside of the bridge between two piers. It climbs slowly from the west, and comes down steeply
 * on the side of the city, the way that everything there leans.
 */
function soffit(x: number, a: number, b: number): number {
  const reach = (b - a) / 2;
  const s = max(-1, min(1, (x - (a + b) / 2) / reach));
  const t = s - 0.2 * (1 - s * s);
  return level((a + b) / 2) - CROWN - 9.6 * (1 - sqrt(max(0, 1 - t * t)));
}

/** One arch: cut stones round it, courses over it on both sides, and a vault under the way. */
function arch(m: Mason, a: number, b: number, n: number) {
  const steps = 26;
  // Close together near the feet, where the curve is steep.
  const xs = Array.from(
    { length: steps + 1 },
    (_, k) => (a + b) / 2 - ((b - a) / 2) * cos((k / steps) * PI),
  );
  for (const side of [-1, 1]) {
    const line = xs.map((x): Vec3 => [x, soffit(x, a, b), z + side * (half - 0.25)]);
    const way = track(line, [0, 0, 1]);
    const up = way.at(way.long / 2).u[1] > 0 ? 1 : -1;
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 1.5)
      cuts.push((cuts.at(-1) ?? 0) + 0.85 + 0.6 * roll(cuts.length, n, side));
    cuts.push(way.long);
    voussoirs(
      m,
      way,
      (metres) => {
        // Heaviest a little past the crown.
        const tall = RING + 0.3 * exp(-(((metres / way.long - 0.56) / 0.1) ** 2));
        return (
          [
            [tall, -0.5],
            [tall, 0.5],
            [-0.12, 0.5],
            [-0.12, -0.5],
          ] as const
        ).map(([r, v]): Vec2 => [up * r, up * v]);
      },
      { cuts, colour: (i) => (i % 2 ? 0x8a8296 : 0x7c748a), wear: 0.14 },
    );
    const over = (x: number) => soffit(x, a, b) + RING - 0.12;
    // They go on behind the prows, to the middle of each pier.
    const along = (s: number) => (a + b) / 2 + side * (s - (b - a) / 2 - PIER);
    const face: Surface = (s, y, out) => {
      const x = along(s);
      const own = y + level(x) - level((a + b) / 2);
      return [x, max(own, min(over(x), level(x) - 0.12)), z + side * (half + out)];
    };
    const top = level((a + b) / 2) - 0.1;
    const levels = [top - 11.4, top - 9.2, top - 7.2, top - 5.4, top - 3.8, top - 2.4];
    const courses = [...levels, top - 1.1, top]
      .map((high, i, own): Row => ({ low: own[i - 1] ?? high, high }))
      .slice(1);
    laid(m, face, {
      ...{ from: 0, to: b - a + 2 * PIER, rows: courses, wide: [1.5, 3], seed: n + side },
      bends: (from, to) =>
        Array.from({ length: floor((to - from) / 0.8) }, (_, i) => from + (i + 1) * 0.8).filter(
          (s) => s < to - 0.25,
        ),
      // What the arch has taken away, and what a prow stands against.
      hidden: (s, y) => {
        const x = along(s);
        return over(x) > y - 0.04 || (y < top - 2.6 && (x < a - 0.7 || x > b + 0.7));
      },
      colour: (_, chance) => paint(chance),
    });
  }
  // Under the way, from side to side.
  m.within([(a + b) / 2, z], () => {
    for (let k = 1; k <= steps; k++) {
      const [p, q] = [xs[k - 1] ?? a, xs[k] ?? b];
      const joint = 1.5 * (roll(k, n, 4) - 0.5);
      for (const [from, to, i] of [
        [-half + 0.2, joint, 0],
        [joint, half - 0.2, 1],
      ] as const) {
        const at = (x: number, v: number): Vec3 => [x, soffit(x, a, b), z + v];
        m.outward(
          [at(p, from), at(q, from), at(q, to), at(p, to)],
          [(p + q) / 2, soffit((p + q) / 2, a, b) + 3, z],
          (k + i) % 3 ? tone.slate : tone.deep,
          0.72,
        );
      }
    }
  });
}

/** Metres round a pier, from one side of the way to the other, and of the prow in front of it. */
const [END, LONG] = [1.1, 3.4];
const HALF = 2 * END + LONG;

/**
 * What parts the stream before a pier. It comes up out of the bed like the bow of a ship, draws in,
 * and goes on over the way as a blade, with a line of metal on it.
 */
function prow(m: Mason, x: number, side: number, high: number | null) {
  const deck = level(x);
  const last = high ?? deck - 0.7;
  /** Metres from the middle of the way to its inner and its outer edge, and half of its width. */
  const outer = (y: number) =>
    half +
    1.55 +
    2.7 * (1 - ease(BED, 9, y)) +
    0.5 * exp(-(((y - deck + 1.2) / 3.2) ** 2)) +
    0.1 * ease(deck + 2, last, y) ** 2;
  const inner = (y: number) =>
    half + mix(-0.6, 0.34, ease(deck - 2.2, deck - 0.6, y)) + 0.25 * ease(deck + 2, last, y) ** 1.6;
  const wide = (y: number) =>
    PIER * mix(1.75, 1, ease(BED, 8, y)) * mix(1, 0.72, ease(deck - 1, deck + 0.6, y)) -
    0.2 * ease(deck, last, y);
  const lean = (y: number) => 1.5 * max(0, (y - deck) / 9) ** 2;
  const face: Surface = (s, y, out) => {
    const around = ((s % (2 * HALF)) + 2 * HALF) % (2 * HALF);
    const { t, side: hand, nose } = outline(around, END, LONG);
    const [from, to] = [inner(y), outer(y)];
    const w = wide(y);
    // Broad where it meets the pier, and narrow in front.
    const own = w * mix(1, 0.62, t ** 1.6);
    const tip = min((to - from) * 0.42, t < 0.5 ? 0.3 : w * 0.95);
    const v = mix(from + tip, to - tip, t) + nose * tip;
    const much = out / (hypot(nose, hand) || 1);
    const climb =
      high === null ? 0 : 1.5 * (mix(-0.6, 0.6, t) + 0.25 * nose) * ease(last - 3, last, y);
    return [x + lean(y) + hand * own + hand * much, y + climb, z + side * (v + nose * much)];
  };
  const levels = [BED, -8.4, -3.8, -0.4, 3, 6.6, 10, 13, 16];
  levels.push(mix(16, deck - 0.7, 0.52), deck - 0.7);
  if (high !== null)
    for (const t of [0.14, 0.36, 0.6, 0.83, 1]) levels.push(mix(deck - 0.7, last, t));
  const rows = levels.slice(1).map((top, i): Row => ({ low: levels[i] ?? BED, high: top }));
  upright(m, face, {
    ...{ half: oval(END, LONG, 3, 2), rows, wide: [1.9, 3.4], shift: 0.9, seed: x + side },
    hidden: (s, y) => y < deck - 2.6 && outline(s % (2 * HALF), END, LONG).t === 0,
    colour: (row, chance) => (row < 3 ? (chance > 0.6 ? tone.deep : 0x46415a) : paint(chance)),
    head: () => tone.pale,
  });
  if (high === null) return;
  for (const hand of [0, 1]) {
    const many = 9;
    const at = (n: number, across: number, out: number) => {
      const s = END + LONG * mix(0.35, 0.62, n / many) + across;
      return face(hand ? 2 * HALF - s : s, mix(deck + 1.6, last + 0.01, n / many), out);
    };
    m.within([x, z], () => {
      for (let n = 1; n <= many; n++) {
        const ring = (k: number) =>
          [
            [-0.13, -0.01],
            [-0.09, 0.05],
            [0.09, 0.05],
            [0.13, -0.01],
          ].map(([a = 0, b = 0]) => at(k, a, b));
        const [p, q] = [ring(n - 1), ring(n)];
        for (let i = 1; i < 4; i++) {
          const quad = [p[i - 1], p[i], q[i], q[i - 1]].filter((c) => c !== undefined);
          m.outward(quad, at(n - 0.5, 0, -0.5), i === 2 ? tone.bright : tone.alloy, 1, true);
        }
      }
    });
  }
}

/**
 * The finished crossing: three arches over the drowned cut, a paved deck with walls on both sides,
 * and a pair of blades over every pier. It is always open, both ways.
 */
export function buildViaduct(services: CityServices): () => void {
  const [m, cut] = [new Mason(), new Mason()];
  m.mark('city_viaduct_span');
  cut.mark('city_viaduct_span');
  for (let i = 1; i < piers.length; i++)
    arch(cut, (piers[i - 1] ?? 0) + PIER, (piers[i] ?? 0) - PIER, i);

  for (const [i, x] of piers.entries()) {
    // Between its two prows.
    for (const s of [-1, 1])
      laid(
        cut,
        (v, y, out) => [x + s * (PIER + 0.02 + out + 0.8 * (1 - ease(BED, 8, y))), y, z - s * v],
        {
          ...{ from: -half - 0.1, to: half + 0.1, wide: [1.5, 2.9], seed: i + s },
          rows: [BED, -8.4, -3.8, -0.4, 3, 6.6, 10, 13.4]
            .map((high, k, own): Row => ({ low: own[k - 1] ?? BED, high }))
            .slice(1),
          colour: (row, chance) => (row < 3 ? tone.deep : paint(chance)),
        },
      );
    for (const side of [-1, 1])
      prow(cut, x, side, i === 0 ? null : level(x) + 7.2 + (i % 2) * 1.6 + 0.5 * side);
  }

  // The deck: long stones across, with a worn strip down the middle and metal set along it.
  const course = 1.6;
  const count = Math.round((east - west) / course);
  for (let i = 0; i < count; i++) {
    const x = west + ((i + 0.5) * (east - west)) / count;
    const y = level(x);
    for (const [offset, wide, colour] of [
      [-2.42, 0.98, i % 3 ? tone.paving : 0x6d667b],
      [0, 1.38, i % 2 ? 0x938b99 : 0x867e8e],
      [2.42, 0.98, i % 3 === 1 ? 0x6d667b : tone.paving],
    ] as const)
      m.block([x, y - 0.15, z + offset], [(east - west) / count / 2 - 0.03, 0.17, wide], colour, {
        bevel: 0.03,
      });
    if (i % 3 === 0)
      for (const side of [-1, 1])
        m.block([x, y - 0.02, z + side * 1.42], [0.5, 0.05, 0.045], tone.alloy, {
          bevel: 0.01,
          loose: true,
        });
  }
  m.beam(
    [west, level(west) - 0.62, z],
    [east, level(east) - 0.62, z],
    2 * half - 0.1,
    0.7,
    tone.slate,
  );
  // A course that stands out a little closes the walls below, and carries the low ones on top.
  for (const side of [-1, 1])
    m.beam(
      [west, level(west) - 0.13, z + side * (half - 0.02)],
      [east, level(east) - 0.13, z + side * (half - 0.02)],
      0.66,
      0.24,
      tone.pale,
    );

  // Low walls, with a gap over each arch where somebody can look down. They rise to the blades, and
  // run on past the foot of each. A gap there would catch whoever the wind has leaning on the wall.
  for (const side of [-1, 1]) {
    const middles = piers.slice(1).map((b, i) => (b + (piers[i] ?? 0)) / 2);
    const ends = [130, ...middles.flatMap((x) => [x - 1.5, x + 1.5]), 176.4];
    for (let i = 0; i < ends.length; i += 2) {
      const [from, to] = [ends[i] ?? 0, ends[i + 1] ?? 0];
      const [c, long] = [(from + to) / 2, (to - from) / 2];
      const pier = piers.find((x) => x > from - 2 && x < to + 2) ?? c;
      const rise = (u: number) => 1.02 + 0.5 * exp(-(((c + side * u - pier) / 1.7) ** 2));
      pierced(
        cut,
        (u, y, v) => [c + side * u, level(c + side * u) + y, z + side * (half + 0.1) - side * v],
        {
          ...{ half: long, deep: 0.22, foot: -0.5, skirt: 0, seed: c + side },
          ...{ top: rise, levels: [-0.5, 0.36, 0.72, 1], wide: [1.1, 2.3], paints },
        },
      );
    }
    for (const x of middles)
      for (const [height, by] of [
        [0.4, 0.05],
        [0.88, 0.09],
      ] as const)
        for (let k = 0; k < 4; k++) {
          const at = (n: number): Vec3 => {
            const u = -1.62 + (3.24 * n) / 4;
            const sag = by * (1 - (u / 1.62) ** 2);
            return [x + u, level(x + u) + height - sag, z + side * (half + 0.1)];
          };
          cut.rod(at(k), at(k + 1), 0.045, tone.alloy, { sides: 6, loose: false });
        }
  }

  m.mark(null);
  cut.mark(null);
  // The stair from the cut comes up beside the near end. Its last step meets a floor of its own there.
  for (const [row, deep] of [
    [28.05, 0.62],
    [29.85, 1.12],
  ] as const)
    for (const [across, wide, colour] of [
      [-1.36, 0.86, tone.paving],
      [0.5, 0.94, row > 29 ? 0x867e8e : 0x6d667b],
      [1.86, 0.36, tone.paving],
    ] as const)
      m.block([133.62 + across, 21.33, row], [wide, 0.78, deep], colour, { bevel: 0.03 });

  // The gate at the city end stands clear of the way.
  for (const side of [-1, 1]) {
    const blade: Fin = [east + 1.6, z + side * (half + 1.75), 1.7, 0.95, 14 + side, 0, 0.7];
    raiseFin(cut, blade, 23.4);
  }
  const off = [m.build('city-viaduct', services), cut.build('city-bridge', services, carved())];
  return () => {
    for (const release of off) release();
  };
}
