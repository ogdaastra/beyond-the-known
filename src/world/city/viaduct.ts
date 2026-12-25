import type { Vec3 } from '../../contracts';
import { Mason, tone, type CityServices } from './mason';
import { viaduct } from './plan';

const { z, half, level } = viaduct;
const west = 129.4;
const east = 177.4;
/** Middle of each pier. The two outer ones stand against the rock. */
const piers = [131.2, 145.7, 160.6, 175.4] as const;
const PIER = 1.35;
const BED = -14;
/** Metres of stone over the crown of an arch. */
const CROWN = 1.5;

/** Underside of the bridge between two piers. A little taller than it is wide. */
function soffit(x: number, a: number, b: number): number {
  const reach = (b - a) / 2;
  const t = Math.max(-1, Math.min(1, (x - (a + b) / 2) / reach));
  return level((a + b) / 2) - CROWN - 9.6 * (1 - Math.sqrt(1 - t * t));
}

/**
 * The finished crossing: three arches over the drowned cut, a paved deck with walls on both sides,
 * and a pair of blades over every pier. It is always open, both ways.
 */
export function buildViaduct(services: CityServices): () => void {
  const m = new Mason();
  m.mark('city_viaduct_span');
  const point = (x: number, y: number, side: number, out = 0): Vec3 => [
    x,
    y,
    z + side * (half + out),
  ];

  for (let i = 1; i < piers.length; i++) {
    const a = (piers[i - 1] ?? 0) + PIER;
    const b = (piers[i] ?? 0) - PIER;
    const steps = 18;
    // Close together near the feet, where the curve is steep.
    const xs = Array.from(
      { length: steps + 1 },
      (_, k) => (a + b) / 2 - ((b - a) / 2) * Math.cos((k / steps) * Math.PI),
    );
    m.within([(a + b) / 2, z], () => {
      for (let k = 1; k <= steps; k++) {
        const p = xs[k - 1] ?? a;
        const q = xs[k] ?? b;
        const yp = soffit(p, a, b);
        const yq = soffit(q, a, b);
        // Underneath.
        m.face(
          [point(p, yp, -1), point(q, yq, -1), point(q, yq, 1), point(p, yp, 1)],
          k % 2 ? tone.slate : tone.deep,
          [0.7],
        );
        for (const side of [-1, 1]) {
          const wall = [
            point(p, yp, side),
            point(q, yq, side),
            point(q, level(q) - 0.2, side),
            point(p, level(p) - 0.2, side),
          ];
          m.face(
            side > 0 ? wall : wall.reverse(),
            tone.slate,
            side > 0 ? [0.8, 0.8, 1, 1] : [1, 1, 0.8, 0.8],
          );
          // Wedge stones stand a hand's width proud of the wall.
          const lift = 0.95 + (k === steps / 2 || k === steps / 2 + 1 ? 0.35 : 0);
          const ring: Vec3[] = [
            point(p, yp - 0.12, side, 0.22),
            point(q, yq - 0.12, side, 0.22),
            point(q, Math.min(level(q) - 0.5, yq + lift), side, 0.22),
            point(p, Math.min(level(p) - 0.5, yp + lift), side, 0.22),
          ];
          m.face(side > 0 ? ring : [...ring].reverse(), k % 2 ? tone.pale : 0x7c748a, [1], true);
          const [u, v, w, t] = ring;
          if (u && v && w && t) {
            const back = (c: Vec3): Vec3 => [c[0], c[1], z + side * (half - 0.05)];
            // Runs up into the vault behind, or daylight shows between the two from below.
            const into = (c: Vec3): Vec3 => [c[0], c[1] + 0.16, z + side * (half - 0.4)];
            const under = [u, into(u), into(v), v];
            const over = [t, w, back(w), back(t)];
            m.face(side > 0 ? under : under.reverse(), tone.deep, [0.8], true);
            m.face(side > 0 ? over : over.reverse(), tone.pale, [1.1], true);
          }
        }
      }
    });
  }

  for (const [i, x] of piers.entries()) {
    const top = level(x) - 0.2;
    // Pointed against the stream on both sides, and drawn in as it climbs.
    const ring = (y: number, w: number, d: number, nose: number): Vec3[] => [
      [x - w, y, z - d],
      [x - w, y, z + d],
      [x, y, z + d + nose],
      [x + w, y, z + d],
      [x + w, y, z - d],
      [x, y, z - d - nose],
    ];
    m.loft(
      [
        ring(BED, PIER + 1, half + 0.9, 2.8),
        ring(-1.4, PIER + 0.8, half + 0.7, 2.4),
        ring(1.1, PIER + 0.8, half + 0.7, 2.4),
        ring(1.7, PIER, half + 0.2, 1.7),
        ring(top - 3.2, PIER, half + 0.2, 1.5),
        ring(top - 2.6, PIER + 0.25, half + 0.5, 1.2),
        ring(top - 0.5, PIER + 0.25, half + 0.5, 1),
      ],
      [tone.deep, tone.basalt, tone.deep, tone.slate, tone.alloy, tone.slate, tone.pale],
    );
    if (i === 0) continue;
    for (const side of [-1, 1]) {
      const zz = z + side * (half + 0.75);
      const tall = 7.4 + (i % 2) * 1.6;
      const blade = (y: number, w: number, d: number, skew = 0): Vec3[] => [
        [x - w, y - skew, zz - d],
        [x - w, y - skew, zz + d],
        [x + w, y + skew, zz + d],
        [x + w, y + skew, zz - d],
      ];
      m.loft(
        [
          blade(top - 0.6, 0.95, 0.6),
          blade(top + 1.5, 0.95, 0.6),
          blade(top + 1.7, 0.7, 0.42),
          blade(top + tall * 0.62, 0.62, 0.36),
          blade(top + tall * 0.66, 0.62, 0.36),
          blade(top + tall, 0.5, 0.27, 0.8),
        ],
        [tone.slate, tone.pale, tone.deep, tone.alloy, tone.slate],
      );
    }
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
    2 * half + 0.5,
    0.7,
    tone.slate,
  );

  // Low walls, with a gap over each arch where somebody can look down.
  for (const side of [-1, 1])
    for (let i = 1; i < piers.length; i++) {
      const a = (piers[i - 1] ?? 0) + (i === 1 ? -1.2 : 0.95);
      const b = (piers[i] ?? 0) - 0.95;
      const middle = (a + b) / 2;
      for (const [from, to] of [
        [a, middle - 1.5],
        [middle + 1.5, b],
      ] as const) {
        const line = (x: number, rise: number): Vec3 => [
          x,
          level(x) + rise,
          z + side * (half + 0.1),
        ];
        m.beam(line(from, 0.42), line(to, 0.42), 0.42, 0.98, tone.slate);
        m.beam(line(from - 0.06, 0.98), line(to + 0.06, 0.98), 0.62, 0.17, tone.pale);
      }
      for (const height of [0.36, 0.86])
        m.beam(
          [middle - 1.6, level(middle) + height, z + side * (half + 0.1)],
          [middle + 1.6, level(middle) + height, z + side * (half + 0.1)],
          0.09,
          0.09,
          tone.alloy,
        );
    }

  // The walls run on past the foot of each blade. A gap there would catch whoever the wind has
  // leaning on the wall.
  for (const x of piers.slice(1))
    for (const side of [-1, 1]) {
      const line = (at: number, rise: number): Vec3 => [
        at,
        level(at) + rise,
        z + side * (half + 0.1),
      ];
      m.beam(line(x - 0.97, 0.42), line(x + 0.97, 0.42), 0.42, 0.98, tone.slate);
      m.beam(line(x - 0.9, 0.98), line(x + 0.9, 0.98), 0.62, 0.17, tone.pale);
    }

  m.mark(null);
  // The gate at the city end stands clear of the way.
  for (const side of [-1, 1]) {
    const ring = (y: number, w: number, d: number, lean = 0): Vec3[] => [
      [east + 1.6 - w, y, z + side * (half + 1.6) - d + lean * side],
      [east + 1.6 - w, y, z + side * (half + 1.6) + d + lean * side],
      [east + 1.6 + w, y, z + side * (half + 1.6) + d + lean * side],
      [east + 1.6 + w, y, z + side * (half + 1.6) - d + lean * side],
    ];
    m.loft(
      [
        ring(23, 1.5, 1.2),
        ring(25.6, 1.5, 1.2),
        ring(25.9, 1.2, 0.9),
        ring(33, 1, 0.7, -0.5),
        ring(33.5, 1, 0.7, -0.5),
        ring(37.5, 0.8, 0.45, -0.8),
      ],
      [tone.slate, tone.pale, tone.deep, tone.alloy, tone.slate],
    );
  }
  return m.build('city-viaduct', services);
}
