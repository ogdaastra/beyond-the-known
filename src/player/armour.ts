import { Color } from 'three';
import type { SuitLook } from '../contracts';
import { bump, type Skin, type Surface } from './skin';

/** A stretch of a limb for hard pieces to lie on. Millimetres and radians, like the limb itself. */
export interface Site {
  readonly on: Surface;
  /** The higher end first. */
  readonly from: number;
  readonly to: number;
  readonly at: (z: number) => readonly [middle: number, half: number];
}
/** Where a limb bends, or where a finger starts: its place, and how far it reaches from there. */
export interface Spot {
  readonly on: Surface;
  readonly z: number;
  readonly angle: number;
  /** Millimetres along the limb, and radians round it, to either side. */
  readonly long: number;
  readonly half: number;
}

/** How one kind of suit is built up over its cloth. */
interface Build {
  /** Over a forearm, a thigh, the chest or the back of a hand. */
  cover(site: Site, small: boolean): void;
  /** Over an elbow or a knee. */
  joint(spot: Spot): void;
  /** Over the root of a finger, and over each of its bones. */
  knuckle(spot: Spot): void;
  bone(site: Site): void;
}

const [one, other, mixed] = [new Color(), new Color(), new Color()];
/** A colour on the way from one to another. */
export function between(a: number, b: number, share: number): number {
  return mixed
    .copy(one.set(a))
    .lerp(other.set(b), Math.min(1, Math.max(0, share)))
    .getHex();
}

/** How many pieces of about that size fit in there. */
const fit = (site: Site, size: number, least = 1) =>
  Math.max(least, Math.round((site.from - site.to) / size));

function builds(skin: Skin, look: SuitLook): Record<NonNullable<SuitLook['armour']>, Build> {
  const { shell, edge, inlay, pipe, neoprene, metal } = look;
  const around = ({ angle, half }: Spot) => [angle, half] as const;

  /** A round stone in a ring of metal. */
  const stone = ({ on, z, angle, long, half }: Spot, high: number) => {
    const at = () => [angle, half] as const;
    skin.plate(on, {
      ...{ on, at, from: z + long, to: z - long, round: 1, faces: [8, 8] },
      ...{ lift: high * 0.55, bevel: long * 0.16, tint: metal, edge: between(metal, edge, 0.4) },
    });
    const small = 0.74;
    skin.plate(on, {
      ...{ from: z + long * small, to: z - long * small, round: 1, faces: [8, 8] },
      at: () => [angle, half * small],
      lift: (s, t) => high * (0.5 + 0.6 * Math.sqrt(Math.max(0, 1 - 0.8 * (s * s + t * t)))),
      bevel: long * 0.12,
      // A band of light goes across it, as in a polished stone.
      tint: (s, t) => between(inlay, shell, 0.12 + 0.85 * bump(s * 0.6 + t * 0.8 + 0.28, 0.24)),
      edge: inlay,
    });
  };

  const plates: Build = {
    cover(site, small) {
      const { from, to } = site;
      const long = from - to;
      skin.plate(site.on, {
        ...{ ...site, round: 0.5, lift: small ? 2.6 : 3.6, bevel: small ? 1.8 : 2.8 },
        ...{ faces: small ? [8, 8] : [14, 10], tint: shell, edge },
      });
      // A painted band near the top of it, and a slot under that.
      const band = (high: number, low: number, share: number, lift: number, tint: number) => {
        skin.plate(site.on, {
          ...{ from: from - long * high, to: from - long * low, round: 0.2, bevel: 0.6 },
          at: (z) => [site.at(z)[0], site.at(z)[1] * share],
          ...{ lift, tint, faces: [2, 8] },
        });
      };
      if (small) band(0.2, 0.32, 0.5, 3.2, inlay);
      else {
        band(0.1, 0.17, 0.62, 4.4, inlay);
        band(0.72, 0.76, 0.42, 4.1, neoprene);
        band(0.8, 0.84, 0.42, 4.1, neoprene);
      }
    },
    joint(spot) {
      const { on, z, long } = spot;
      for (const i of [-1.5, -0.5, 0.5, 1.5])
        skin.cord(on, {
          path: (t) => [z + (i * long) / 1.7, spot.angle + (2 * t - 1) * (spot.half + 0.7)],
          ...{ steps: 16, wide: long / 4.6, high: 3.2, tint: look.panel, tapered: true },
        });
      skin.plate(on, {
        ...{ from: z + long * 0.62, to: z - long * 0.62, at: () => around(spot), round: 0.8 },
        ...{ lift: (s, t) => 5 + 2.5 * (1 - s * s) * (1 - t * t), tint: shell, edge },
      });
    },
    knuckle({ on, z, angle, long, half }) {
      skin.plate(on, {
        ...{ from: z + long, to: z - long, at: () => [angle, half], round: 0.7, bevel: 1.2 },
        ...{ lift: 2.4, tint: shell, edge, faces: [4, 4] },
      });
    },
    bone(site) {
      skin.plate(site.on, {
        ...{ ...site, round: 0.6, bevel: 1.1, lift: 1.5, tint: shell, edge, faces: [4, 4] },
      });
    },
  };

  const ribs: Build = {
    cover(site, small) {
      const { on, from, to, at } = site;
      const many = fit(site, small ? 13 : 17, 3);
      const step = (from - to) / many;
      // A tight skin, drawn over ribs that go round.
      skin.plate(on, {
        ...{ ...site, round: 0.25, bevel: 1.2, edge: pipe, faces: [many * 4, 10] },
        lift: (s) => {
          const beat = Math.cos((((s + 1) / 2) * many + 0.5) * Math.PI * 2);
          return (small ? 1.4 : 1.8) + (small ? 0.9 : 1.6) * (0.5 + 0.5 * beat);
        },
        tint: (s) => {
          const beat = Math.cos((((s + 1) / 2) * many + 0.5) * Math.PI * 2);
          return between(shell, look.panel, 0.5 - 0.6 * beat);
        },
      });
      // The stone itself, where it comes through along the middle.
      for (let i = 0; i < many; i++) {
        const z = from - step * (i + 0.5);
        const [mid, half] = at(z);
        skin.plate(on, {
          ...{ from: z + step * 0.36, to: z - step * 0.36, at: () => [mid, half * 0.2] },
          ...{ round: 0.5, bevel: 1.1, faces: [3, 3], lift: small ? 3.1 : 4.6 },
          ...{ tint: inlay, edge: between(inlay, metal, 0.5) },
        });
      }
    },
    joint(spot) {
      const { on, z, angle, long, half } = spot;
      for (let i = -2; i <= 2; i++)
        skin.cord(on, {
          path: (t) => [z + i * long * 0.42, angle + (2 * t - 1) * (half + 0.45)],
          ...{ steps: 16, wide: long * 0.17, high: 4.2, tapered: true },
          tint: i % 2 ? look.panel : shell,
        });
    },
    knuckle({ on, z, angle, long, half }) {
      skin.plate(on, {
        ...{ from: z + long, to: z - long, at: () => [angle, half], round: 0.8, bevel: 1.2 },
        ...{ lift: 2.6, tint: inlay, edge: between(inlay, metal, 0.5), faces: [4, 4] },
      });
    },
    bone(site) {
      const { on, from, to, at } = site;
      for (const i of [0.22, 0.5, 0.78]) {
        const z = from - (from - to) * i;
        const [mid, half] = at(z);
        skin.cord(on, {
          path: (t) => [z, mid + (2 * t - 1) * half],
          ...{ steps: 8, wide: 2.3, high: 1.9, tapered: true, tint: shell },
        });
      }
    },
  };

  const stones: Build = {
    cover(site, small) {
      const { on, from, to, at } = site;
      const long = from - to;
      // Two long shells with a packed seam between them.
      for (const side of [-1, 1])
        skin.plate(on, {
          ...{ from, to: small ? to : to + long * 0.02, round: 0.55 },
          at: (z) => {
            const [mid, half] = at(z);
            return [mid + side * half * 0.54, half * 0.46];
          },
          ...{ lift: small ? 2.4 : 3.8, bevel: small ? 1.6 : 2.6, tint: shell, edge },
          faces: small ? [8, 5] : [14, 6],
        });
      skin.cord(on, {
        path: (t) => [from - long * (0.03 + 0.94 * t), at(from - long * t)[0]],
        ...{ steps: 14, wide: small ? 1.6 : 2.6, high: small ? 2.2 : 3.4, tint: pipe },
        tapered: true,
      });
      const z = small ? (from + to) / 2 : from - long * 0.27;
      const [mid, half] = at(z);
      const size = small ? Math.min(12, long * 0.2) : Math.min(19, long * 0.16);
      const reach = half * (small ? 0.36 : 0.44);
      stone({ on, z, angle: mid, long: size, half: reach }, small ? 5 : 7.5);
    },
    joint(spot) {
      const { on, z, angle, long, half } = spot;
      for (const i of [-1, 1])
        skin.cord(on, {
          path: (t) => [
            z + i * long * (0.75 + 0.5 * Math.sin(t * Math.PI)),
            angle + (2 * t - 1) * (half + 0.5),
          ],
          ...{ steps: 18, wide: 3, high: 3, tint: pipe, tapered: true },
        });
      stone({ on, z, angle, long: long * 0.95, half: half * 0.85 }, 9);
    },
    knuckle(spot) {
      stone({ ...spot, half: spot.half * 0.92 }, 3.6);
    },
    bone(site) {
      const { on, from, to, at } = site;
      skin.plate(on, {
        ...{ ...site, round: 0.75, bevel: 1.2, lift: 1.5, tint: shell, edge, faces: [4, 4] },
      });
      const z = to - 1;
      const [mid, half] = at(z);
      if (from - to > 14)
        skin.cord(on, {
          path: (t) => [z, mid + (2 * t - 1) * half * 1.15],
          ...{ steps: 8, wide: 1.3, high: 1.6, tapered: true, tint: pipe },
        });
    },
  };

  /** Blades that all lean the same way, as grass does in a stream. */
  const spars: Build = {
    cover(site, small) {
      const { on, from, to, at } = site;
      const long = from - to;
      const many = fit(site, small ? 15 : 20, 3);
      const lean = long * (small ? 0.42 : 0.3);
      skin.plate(on, {
        ...{ ...site, round: 0.6, bevel: 1.4, lift: 1.6, tint: look.print, edge: inlay },
        faces: [12, 10],
      });
      for (let i = 0; i < many; i++) {
        const start = from - ((long - lean) * i) / Math.max(1, many - 1);
        // Longer ones in the middle, and none like the next.
        const cut = 0.1 * Math.sin(i * 2.4 + 1);
        skin.cord(on, {
          path: (t) => {
            const z = start - lean * t ** 1.25;
            const [mid, half] = at(z);
            return [z, mid + half * (0.96 - cut - 1.9 * t)];
          },
          ...{
            steps: 22,
            wide: small ? 3.6 : 5.6,
            high: small ? 5.6 : 7.4,
            tapered: true,
            blade: true,
          },
          tint: (t) => between(inlay, t > 0.7 ? edge : shell, 0.5 + 1.2 * t),
        });
      }
      for (const side of [-1, 1])
        skin.cord(on, {
          path: (t) => {
            const z = from - long * t;
            const [mid, half] = at(z);
            return [z, mid + side * half * 1.06];
          },
          ...{ steps: 14, wide: 1.7, high: 1.8, tint: pipe, tapered: true },
        });
    },
    joint({ on, z, angle, long, half }) {
      for (let i = -2; i <= 2; i++)
        skin.cord(on, {
          path: (t) => [
            z + long * (0.95 - 1.5 * t) + i * long * 0.36,
            angle + (0.95 - 1.9 * t) * (half + 0.25) * (1 - 0.14 * i * i),
          ],
          ...{ steps: 12, wide: long * 0.17, high: 6, tapered: true, blade: true },
          tint: (t) => between(inlay, t > 0.7 ? edge : shell, 0.5 + 1.2 * t),
        });
    },
    knuckle({ on, z, angle, long, half }) {
      skin.cord(on, {
        path: (t) => [z + long * (1.3 - 2.6 * t), angle + half * (0.7 - 1.4 * t)],
        ...{ steps: 6, wide: 3, high: 3.6, tapered: true, blade: true },
        tint: (t) => between(shell, edge, t),
      });
    },
    bone({ on, from, to, at }) {
      skin.cord(on, {
        path: (t) => {
          const z = from - (from - to) * t;
          const [mid, half] = at(z);
          return [z, mid + half * (0.4 - 0.8 * t)];
        },
        ...{ steps: 6, wide: 2.8, high: 2.3, tapered: true, blade: true },
        tint: (t) => between(shell, edge, t),
      });
    },
  };

  /** Leaves of it that lie over one another, down to the hand. */
  const lapped = (site: Site, many: number, low: number, high: number, bevel: number) => {
    const { on, from, to } = site;
    const step = (from - to) / (many + 0.35);
    for (let i = 0; i < many; i++) {
      const start = from - step * i;
      skin.plate(on, {
        ...{ at: site.at, from: start, to: start - step * 1.35, round: 0.35, bevel },
        ...{ faces: [5, 10], edge },
        lift: (s) => low + ((high - low) * (s + 1)) / 2,
        // Darker where the one before it lies over it.
        tint: (s, t) =>
          between(shell, inlay, i ? 0.95 - 0.9 * (s + 1) : 0.1 * Math.cos(t * 5) - 0.02),
      });
    }
  };
  const lames: Build = {
    cover(site, small) {
      lapped(site, fit(site, small ? 22 : 34, small ? 2 : 3), 1.4, small ? 4.2 : 6.4, 1.8);
    },
    joint({ on, z, angle, long, half }) {
      lapped({ on, from: z + long, to: z - long, at: () => [angle, half * 1.15] }, 3, 2, 7, 1.8);
    },
    knuckle({ on, z, angle, long, half }) {
      lapped({ on, from: z + long, to: z - long, at: () => [angle, half] }, 1, 1.4, 3.4, 1.2);
    },
    bone(site) {
      lapped(site, site.from - site.to > 20 ? 2 : 1, 0.8, 2.4, 0.9);
    },
  };

  /**
   * The colours of the ore run over all of it: green along the middle, then blue and violet, and gold
   * at the tips.
   */
  const ore = (along: number, across: number) => {
    const out = Math.abs(across) + 0.16 * Math.sin(along * 5.2);
    return out < 0.62
      ? between(shell, inlay, (out - 0.12) * 1.5)
      : between(between(shell, inlay, 0.75), metal, (out - 0.62) * 2.3);
  };
  /** Plates like arrowheads, one after the other, on a bed of salt that shows between them. */
  const arrows = (site: Site, many: number, high: number, point: number, bevel: number) => {
    const { on, from, to, at } = site;
    const step = (from - to - point) / many;
    const sweep = (t: number) => point * (1 - Math.abs(t)) ** 1.15;
    skin.plate(on, {
      ...{ at, from: from - 1, to: to + point + 1, round: 0.2, bevel: 1, lift: high * 0.36 },
      ...{ sweep, faces: [many * 3, 12], tint: pipe },
    });
    for (let i = 0; i < many; i++) {
      const start = from - step * i;
      const gap = Math.min(3.2, step * 0.13);
      skin.plate(on, {
        ...{ from: start, to: start - step + gap, round: 0.12, bevel, sweep, edge },
        at: (z) => [at(z)[0], at(z)[1] * 1.03],
        faces: [4, 12],
        // A keel along the middle, and each one rises a little towards its point.
        lift: (s, t) => high * (0.72 + 0.34 * (1 - Math.abs(t)) + 0.12 * s),
        tint: (s, t) => ore((i + (s + 1) / 2) / many, t),
      });
    }
  };
  const scales: Build = {
    cover(site, small) {
      if (small) arrows(site, 3, 3.4, 13, 1.2);
      else arrows(site, fit(site, 34, 3), 5.4, 24, 2);
    },
    joint({ on, z, angle, long, half }) {
      const at = () => [angle, half * 1.15] as const;
      arrows({ on, from: z + long * 1.2, to: z - long * 1.5, at }, 2, 6, long * 0.6, 1.8);
    },
    knuckle({ on, z, angle, long, half }) {
      const at = () => [angle, half] as const;
      arrows({ on, from: z + long * 0.9, to: z - long * 1.3, at }, 1, 3.4, long * 0.7, 1.1);
    },
    bone(site) {
      arrows(site, 1, 2.2, 5, 1);
    },
  };

  return { plates, ribs, stones, spars, lames, scales };
}

const nothing: Build = {
  cover: () => undefined,
  joint: () => undefined,
  knuckle: () => undefined,
  bone: () => undefined,
};

/** What this suit has over its cloth. The one that they land in has nothing. */
export const armour = (skin: Skin, look: SuitLook): Build =>
  look.armour ? builds(skin, look)[look.armour] : nothing;
