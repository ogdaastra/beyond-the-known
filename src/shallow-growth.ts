import type { Favour } from './scenery/scenery';
import { atMouth } from './world/deep/mouths';
import { sharesAt, toTrail, type Shallow } from './world/shallows/plan';

/** What a place has more or less of than the rest of the sea, and how much taller it gets there. */
type Mix = Readonly<Record<string, number | readonly [chance: number, tall: number]>>;

/**
 * What grows in each place near the shore. `rest` is for every sea plant that it does not name: each
 * place is made by the two or three that it has a lot of, and by what is missing.
 */
const mixes: Record<Shallow, Mix & { readonly rest: number }> = {
  // Kelp up to the light, and so dark under it that hardly anything else is there.
  forest: { rest: 0.12, kelp: [2, 1.55], 'sea-fan': 0.5, feathers: 0.6, urchin: 1 },
  garden: {
    rest: 0.5,
    kelp: 0,
    whip: 0,
    tables: [3.4, 1.3],
    antlers: [3.6, 1.35],
    labyrinth: [2.6, 1.2],
    polyps: 2.4,
    anemone: 2.2,
    streamers: 1.4,
  },
  narrows: {
    rest: 0.15,
    kelp: 0,
    'sea-fan': [4, 1.6],
    harp: [1.1, 1.1],
    feathers: 1.6,
    starlet: 1.5,
    'sunken-rubble': 1.6,
  },
  springs: {
    rest: 0.05,
    kelp: 0,
    tubes: [1.6, 1.15],
    chimneys: [2.4, 1.7],
    starlet: 1.2,
    'sunken-rubble': 1.4,
  },
  canopy: {
    rest: 0.12,
    kelp: 0,
    cap: [2.2, 1],
    feathers: 1.2,
    starlet: 1.4,
    anemone: 0.8,
    lantern: 0,
  },
  tables: { rest: 0.12, kelp: 0, redblade: [2.4, 1], 'sea-fan': 1, barrel: [1.6, 1.4], quill: 0.6 },
  // Nothing holds on where the ground moves, but what can pull itself back into it.
  dunes: {
    rest: 0,
    kelp: 0,
    quill: [2.4, 1.3],
    necks: [3, 1.3],
    urchin: 0.3,
    'sunken-boulder-1': 0.1,
    'sunken-boulder-2': 0.1,
  },
  columns: {
    rest: 0.25,
    kelp: 0.25,
    whip: [3, 1.5],
    starlet: 1.6,
    anemone: 2,
    'sunken-columns': 2.5,
  },
  basins: { rest: 0.08, kelp: 0, pearls: [4, 1.5], polyps: 2.4, chimneys: 0.5, labyrinth: 0.5 },
  gullies: {
    rest: 0.3,
    kelp: 0,
    harp: [1.8, 1.5],
    'sea-fan': [2.2, 1.3],
    barrel: 1.6,
    whip: 1.6,
    'sunken-boulder-1': 1.6,
  },
};

/** In the caves between them. What makes its own light is at home there, and nothing else is. */
const inCaves: Mix = {
  wicks: 1.5,
  starlet: [2, 1.4],
  anemone: [2, 1.3],
  feathers: 1.4,
  pearls: 0.5,
};
/** Round the mouths of the deeper caves: more of what shines, and larger than anywhere else. */
const atMouths: Mix = {
  starlet: [3, 1.6],
  harp: [2, 1.5],
  pearls: [2.4, 1.5],
  anemone: [2, 1.4],
  feathers: [1.8, 1.4],
};
/** Metres from the middle of a cave to where nothing of it is left, which is past its widest room. */
const CAVE = 17;

/** The ones that grow in these places and nowhere else. */
const OWN: ReadonlySet<string> = new Set(['cap', 'tubes', 'pearls', 'redblade', 'harp', 'wicks']);

/** How much of a kind there is at a point, or nothing to say where it is not in any of the places. */
export function favourAt(kind: string, x: number, z: number, open: number): Favour | undefined {
  if (open < 0.4 && toTrail(x, z) < CAVE) {
    const own = inCaves[kind];
    if (own !== undefined || OWN.has(kind)) return favourOf(own ?? 0);
  }
  const rare = OWN.has(kind);
  const usual = placeFavour(kind, x, z, rare);
  const lit = atMouths[kind];
  const near = lit === undefined ? 0 : atMouth(x, z);
  if (lit === undefined || !near) return usual;
  const own = favourOf(lit);
  const { chance, tall } = usual ?? { chance: rare ? 0 : 1, tall: 1 };
  return { chance: chance + near * own.chance, tall: Math.max(tall, 1 + near * (own.tall - 1)) };
}
/** The same by the places near the shore alone. */
function placeFavour(kind: string, x: number, z: number, rare: boolean): Favour | undefined {
  const all = sharesAt(x, z, 9);
  if (!all.length) return undefined;
  let left = 1;
  let [chance, tall] = [0, 0];
  for (const [id, share] of all) {
    const mix = mixes[id];
    const own = favourOf(mix[kind] ?? (rare ? 0 : kind.startsWith('sunken-') ? 1 : mix.rest));
    left -= share;
    chance += share * own.chance;
    tall += share * own.tall;
  }
  return { chance: chance + (rare ? 0 : left), tall: tall + left };
}
function favourOf(own: Mix[string]): Favour {
  return typeof own === 'number' ? { chance: own, tall: 1 } : { chance: own[0], tall: own[1] };
}
