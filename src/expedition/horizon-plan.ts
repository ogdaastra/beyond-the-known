import type { Fixture } from './moving-room';
import type { Station } from './forge';

type Triple = readonly [number, number, number];
/** x0, x1, y0, y1, z0, z1 on the plan. */
type Block = readonly [number, number, number, number, number, number];

/**
 * How the Horizon is laid out. Everything here is written on the plan, with +X forward, +Z to
 * starboard and the sea at 0 when she floats, and turned by `place` into her own frame, where -Z is
 * forward. Her shape, what stops somebody aboard and what the sea bed can touch all start from it.
 */
export const place = ([x, y, z]: Triple): Triple => [z, y, -x];

/** Metres above the waterline of the floor of her rooms, the lining overhead and the open deck. */
export const FLOOR = -0.9;
export const CEILING = 1.65;
export const DECK = 2.1;
/** Metres from the waterline to the bottom of her keel, and to the top of her mast. */
export const KEEL = -4;
export const TOP = 6.6;

/** Her outer skin from the bow back. The model is built on these, and so is what she can hit. */
const section = (x: number, half: number, low: number, high: number, square = 3.2): Station => ({
  x,
  half,
  low,
  high,
  square,
});
export const sections: readonly Station[] = [
  section(17.3, 0.35, -1.6, 0.1, 2),
  section(17.05, 1.1, -2.25, 0.85, 2.1),
  section(16.5, 1.85, -2.8, 1.35, 2.3),
  section(15.6, 2.6, -3.2, 1.75, 2.5),
  section(14.4, 3.25, -3.5, 1.98, 2.7),
  section(13, 3.8, -3.75, 2.08, 2.9),
  section(11, 4.3, -3.92, 2.1, 3.1),
  section(8.5, 4.6, KEEL, 2.1),
  section(5, 4.7, KEEL, 2.1),
  section(0, 4.7, KEEL, 2.1),
  section(-5, 4.7, KEEL, 2.1),
  section(-9, 4.65, KEEL, 2.1),
  section(-13, 4.45, -3.9, 2.1),
  section(-15.5, 4.05, -3.6, 2.08),
  section(-17.5, 3.45, -3, 2),
  section(-19.2, 2.65, -2.3, 1.8, 3),
  section(-20.2, 1.8, -1.7, 1.45, 2.6),
];

/** The rooms, from their floors up to the lining: `air` for whoever breathes in there. */
export const rooms = {
  bridge: [9.5, 16.6, FLOOR, CEILING, -3.3, 3.3],
  saloon: [3.4, 9.2, FLOOR, CEILING, -3.7, 3.7],
  quarters: [-2.3, 3.1, FLOOR, CEILING, -3.7, -0.97],
  laboratory: [-2.3, 3.1, FLOOR, CEILING, 0.97, 3.7],
  passage: [-7.4, 3.1, FLOOR, CEILING, -0.85, 0.85],
  workshop: [-7.4, -2.6, FLOOR, CEILING, -3.7, -0.97],
  stores: [-7.4, -4.5, FLOOR, CEILING, 0.97, 3.7],
  stair: [-4.3, -2.6, FLOOR, CEILING, 0.85, 2.1],
  bay: [-14.6, -7.7, FLOOR, CEILING, -3.7, 3.7],
  engines: [-19.3, -14.9, FLOOR, CEILING, -2.9, 2.9],
} as const satisfies Record<string, Block>;
export type RoomName = keyof typeof rooms;

/** The hollow tower on the deck that the ladder comes up into. Its door is at its after end. */
export const sail = { fore: -1.4, aft: -5.4, half: 1.5, top: 4.9, door: 0.55 } as const;
/** Where somebody can walk on the open deck, and how far out the rails are. */
export const deck = { fore: 8, aft: -13.6, half: 3 } as const;

/** The opening in the floor of the bay, straight down through her keel. */
export const pool = { fore: -8.5, aft: -14.1, half: 2.75, water: -1.35 } as const;
/** The middle of a Manta that is held in there, with its nose towards the bow. */
export const CLAMPS = place([-11.3, -1.5, 0]);

/** Eyes, for whoever takes the wheel: in the seat on the bridge, and standing at the one on deck. */
export const EYE = place([12.62, 0.68, 0]);
export const OPEN_EYE = place([-0.55, DECK + 1.62, 0]);

/** Where feet go. */
export const BESIDE = place([11.3, FLOOR, 0]);
export const LADDER_FOOT = place([-3.4, FLOOR, 0.35]);
export const LADDER_HEAD = place([-4.3, DECK, 0]);
export const POOLSIDE = place([-8.1, FLOOR, 0]);
export const GANGWAY = place([-12.4, DECK, 2.3]);
export const BUNKSIDE = place([-1.1, FLOOR, -2.1]);
export const OPEN_BESIDE = place([-0.75, DECK, 0.9]);

const T = 0.15;
/** Taller than anybody can jump, so nobody goes over it by mistake. */
const GUARD = 1.6;

/** A wall across her at `x`, with a doorway this wide in the middle of it. */
const bulkhead = (x: number, door: number): Block[] => [
  [x - T, x + T, FLOOR, CEILING, -4, -door],
  [x - T, x + T, FLOOR, CEILING, door, 4],
  [x - T, x + T, FLOOR + 2.1, CEILING, -door, door],
];
/** A wall along her on one side of the passage, with doorways in it. */
const partition = (
  side: 1 | -1,
  from: number,
  to: number,
  doorways: readonly (readonly [open: number, shut: number])[],
) => {
  const [a, b] = side > 0 ? [0.85, 0.97] : [-0.97, -0.85];
  const list: Block[] = [];
  let at = from;
  for (const [open, shut] of doorways) {
    list.push([at, open, FLOOR, CEILING, a, b], [open, shut, FLOOR + 2.1, CEILING, a, b]);
    at = shut;
  }
  list.push([at, to, FLOOR, CEILING, a, b]);
  return list;
};

/** Doorways off the passage: from and to along her, and which side they are on. */
export const doors = {
  workshop: [-5.7, -4.5],
  stores: [-6.6, -5.4],
  quarters: [-0.4, 0.8],
  laboratory: [-0.4, 0.8],
} as const;

/** Furniture that is built in, by the room it stands in. Tops are at these heights. */
export const built = {
  seat: [12.15, 12.7, FLOOR, 0.5, -0.32, 0.32],
  dash: [13.6, 14.6, FLOOR, 0.02, -1.45, 1.45],
  chart: [9.95, 11.05, FLOOR, -0.02, -3.0, -1.75],
  board: [9.95, 11.35, FLOOR, 0.15, 2.65, 3.4],
  sofa: [4.3, 8.1, FLOOR, -0.42, -3.75, -2.75],
  table: [5.3, 7.1, FLOOR, -0.18, -2.15, -1.25],
  galley: [3.5, 5.9, FLOOR, 0.05, 2.95, 3.75],
  window_bench: [6.5, 9, FLOOR, -0.42, 2.85, 3.75],
  bunk: [-2.25, -0.05, FLOOR, -0.25, -3.75, -2.65],
  desk: [1, 2.2, FLOOR, -0.15, -3.75, -3],
  wardrobe: [2.35, 3.1, FLOOR, 1.2, -3.75, -2.9],
  lab_bench: [-2.25, 3.05, FLOOR, 0.05, 2.95, 3.75],
  tool_bench: [-7.3, -4.2, FLOOR, 0.05, -3.75, -2.95],
  maker: [-4.16, -2.64, FLOOR, 1.19, -3.75, -2.7],
  racks: [-7.3, -4.6, FLOOR, 1.35, 2.85, 3.75],
  port_engine: [-18.9, -16, FLOOR, 0.65, -2.95, -1.2],
  starboard_engine: [-18.9, -16, FLOOR, 0.65, 1.2, 2.95],
  core: [-19.4, -18.5, FLOOR, CEILING, -0.75, 0.75],
} as const satisfies Record<string, Block>;

/** Everything that stops somebody who is aboard, on the plan. */
const blocks: readonly Block[] = [
  // Floors, with the pool left open.
  [-19.6, pool.aft, FLOOR - 0.4, FLOOR, -4, 4],
  [pool.fore, 15.2, FLOOR - 0.4, FLOOR, -4, 4],
  [pool.aft, pool.fore, FLOOR - 0.4, FLOOR, -4, -pool.half],
  [pool.aft, pool.fore, FLOOR - 0.4, FLOOR, pool.half, 4],
  // The lining, and the deck on top of it.
  [-20, 15.2, CEILING, DECK, -4.4, 4.4],
  // Her sides, narrower towards both ends.
  [-14.75, 9.35, FLOOR, CEILING, -4.6, -3.7],
  [-14.75, 9.35, FLOOR, CEILING, 3.7, 4.6],
  [9.35, 12, FLOOR, CEILING, -4.4, -3.3],
  [9.35, 12, FLOOR, CEILING, 3.3, 4.4],
  [12, 14.8, FLOOR, CEILING, -4, -2.7],
  [12, 14.8, FLOOR, CEILING, 2.7, 4],
  [14.6, 15.2, FLOOR, CEILING, -4, 4],
  [-19.6, -14.75, FLOOR, CEILING, -4, -2.9],
  [-19.6, -14.75, FLOOR, CEILING, 2.9, 4],
  [-19.8, -19.4, FLOOR, CEILING, -4, 4],
  ...bulkhead(9.35, 1.5),
  ...bulkhead(3.25, 0.65),
  ...bulkhead(-7.55, 0.65),
  ...bulkhead(-14.75, 0.55),
  // Between the rooms on either side of the passage.
  ...partition(-1, -7.4, 3.1, [doors.workshop, doors.quarters]),
  ...partition(1, -7.4, -4.35, [doors.stores]),
  ...partition(1, -2.5, 3.1, [doors.laboratory]),
  [-2.6, -2.3, FLOOR, CEILING, -3.7, -0.9],
  [-2.6, -2.3, FLOOR, CEILING, 0.9, 3.7],
  [-4.5, -4.35, FLOOR, CEILING, 0.9, 3.7],
  [-4.35, -2.6, FLOOR, CEILING, 1.75, 3.7],
  // Round the pool.
  [pool.fore, pool.fore + 0.1, FLOOR, FLOOR + GUARD, -pool.half - 0.1, pool.half + 0.1],
  [pool.aft - 0.1, pool.aft, FLOOR, FLOOR + GUARD, -pool.half - 0.1, pool.half + 0.1],
  [pool.aft, pool.fore, FLOOR, FLOOR + GUARD, -pool.half - 0.1, -pool.half],
  [pool.aft, pool.fore, FLOOR, FLOOR + GUARD, pool.half, pool.half + 0.1],
  // Rails round the deck, and the tower on it.
  [deck.fore, deck.fore + 0.15, DECK, DECK + GUARD, -deck.half, deck.half],
  [deck.aft - 0.15, deck.aft, DECK, DECK + GUARD, -deck.half, deck.half],
  [deck.aft, deck.fore, DECK, DECK + GUARD, -deck.half - 0.15, -deck.half],
  [deck.aft, deck.fore, DECK, DECK + GUARD, deck.half, deck.half + 0.15],
  [sail.aft, sail.fore, DECK, sail.top, -sail.half, -sail.half + 0.2],
  [sail.aft, sail.fore, DECK, sail.top, sail.half - 0.2, sail.half],
  [sail.fore - 1.1, sail.fore, DECK, sail.top, -sail.half, sail.half],
  [sail.aft, sail.aft + 0.2, DECK, sail.top, -sail.half, -sail.door],
  [sail.aft, sail.aft + 0.2, DECK, sail.top, sail.door, sail.half],
  [sail.aft, sail.fore, DECK + 2.2, sail.top, -sail.half, sail.half],
  ...Object.values(built),
];

const solid = ([x0, x1, y0, y1, z0, z1]: Block): Fixture => ({
  at: place([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]),
  half: [(z1 - z0) / 2, (y1 - y0) / 2, (x1 - x0) / 2],
});
export const solids: readonly Fixture[] = blocks.map(solid);

/** What can be used aboard, a hand's width out from whatever it belongs to. */
const useful = {
  // On the bridge.
  helm: [12.0, 12.75, FLOOR, 0.55, -0.37, 0.37],
  course: [12.25, 12.6, -0.45, 0.1, 0.62, 0.86],
  anchor: [12.25, 12.6, -0.45, 0.1, -0.86, -0.62],
  chart: [9.9, 11.1, -0.75, 0.2, -3.05, -1.7],
  board: [9.9, 11.4, -0.6, 0.75, 2.6, 3.4],
  // In the saloon and the rooms along the passage.
  galley: [3.45, 5.4, -0.7, 0.75, 2.88, 3.75],
  music: [5.5, 5.9, 0.05, 0.55, 2.88, 3.75],
  bunk: [-2.3, 0, -0.85, 0.2, -3.75, -2.58],
  desk: [0.95, 2.25, -0.6, 0.5, -3.75, -2.93],
  laboratory: [-1.4, 2.2, -0.6, 0.8, 2.88, 3.75],
  bench: [-7.3, -4.24, -0.6, 0.8, -3.75, -2.88],
  maker: [-4.2, -2.61, FLOOR, 1.2, -3.75, -2.63],
  hold: [-7.35, -4.55, FLOOR, 1.4, 2.78, 3.75],
  // The ladder, from both ends of it.
  ladder: [-4.3, -2.65, FLOOR, 1.6, 1.62, 1.78],
  hatch: [-2.6, -2.45, DECK, DECK + 1.6, -0.6, 0.6],
  // In the bay: into the water, into whatever is held there, and the rack for a skimmer.
  dive: [-8.62, -8.32, FLOOR, 0.4, -2.6, -1.3],
  craft: [-8.62, -8.32, FLOOR, 0.4, -0.75, 0.75],
  cradle: [-10.4, -9.2, -0.5, 0.75, 3.6, 3.75],
  // In the engine room: one breaker for each circuit, and the handle that drops them all.
  drive: [-15.05, -14.88, -0.05, 0.75, -1.02, -0.72],
  pumps: [-15.05, -14.88, -0.05, 0.75, -1.42, -1.12],
  house: [-15.05, -14.88, -0.05, 0.75, -1.82, -1.52],
  bay: [-15.05, -14.88, -0.05, 0.75, -2.22, -1.92],
  stop: [-15.05, -14.88, -0.1, 0.8, 0.75, 1.35],
  // Out on the deck.
  wheel: [-0.35, 0.05, DECK + 0.6, DECK + 1.4, -0.45, 0.45],
  overboard: [-12.9, -11.9, DECK, DECK + 1.2, deck.half - 0.08, deck.half],
} as const satisfies Record<string, Block>;
export type FixtureName = keyof typeof useful;
export const fixtures = Object.entries(useful).map(([name, block]) => ({
  name: name,
  ...solid(block),
}));

/** Seams that can open under a blow or a weight of water: on the plan, facing into the room. */
export const seams: readonly { readonly at: Triple; readonly out: Triple }[] = [
  { at: [7.4, 0.95, 3.66], out: [0, -0.3, -1] },
  { at: [2.4, -0.2, 3.66], out: [0, 0.2, -1] },
  { at: [0.6, 0.9, -3.66], out: [0, -0.2, 1] },
  { at: [-7, 0.9, -3.66], out: [0, -0.3, 1] },
  { at: [-10, 0.7, -3.66], out: [0, 0, 1] },
  { at: [-15.6, 0.9, 2.86], out: [0, -0.2, -1] },
];

/** Places that whoever lives aboard can fill with something of their own. */
export type Stand = 'floor' | 'top' | 'wall';
export const spots: readonly {
  readonly at: Triple;
  readonly turn: number;
  readonly stand: Stand;
}[] = [
  { at: [8.7, FLOOR, -2.1], turn: -0.5, stand: 'floor' },
  { at: [3.9, FLOOR, -2.9], turn: 0.6, stand: 'floor' },
  { at: [6.2, -0.18, -1.7], turn: 0, stand: 'top' },
  { at: [6.1, FLOOR, 0.9], turn: 0, stand: 'floor' },
  { at: [1.6, -0.15, -3.4], turn: 0.3, stand: 'top' },
  { at: [2.5, FLOOR, -1.6], turn: 0, stand: 'floor' },
  { at: [0.5, 0.75, -3.62], turn: 0, stand: 'wall' },
  { at: [-2.15, FLOOR, 2.4], turn: 0, stand: 'floor' },
  { at: [9.9, FLOOR, 2.2], turn: 0, stand: 'floor' },
  { at: [3.45, 0.75, -2.3], turn: Math.PI / 2, stand: 'wall' },
];

/** What is lit, on the plan: beams ahead, and the lamps along her sides. */
export const HEADLAMPS: readonly Triple[] = [
  place([15.9, -2.3, -1.5]),
  place([15.9, -2.3, 1.5]),
  place([-1.2, 4.2, 0]),
];
/** The middle of each of the two screws, and of the thrusters that turn her on the spot. */
export const SCREWS: readonly Triple[] = [place([-20.6, -1.2, -3]), place([-20.6, -1.2, 3])];
export const THRUSTERS: readonly Triple[] = [place([12.6, -2.9, 0]), place([-17.2, -2.2, 0])];
/** Where the anchor leaves the hull. */
export const HAWSE = place([14.9, -1.2, 2.55]);

/** Her body as boxes, for whatever swims into her while she lies still. The bay is left open. */
export const bodies: readonly Fixture[] = (
  [
    [pool.fore, 13.5, KEEL + 0.15, DECK, -4.4, 4.4],
    [13.5, 16.6, -3, 1.6, -2.3, 2.3],
    [pool.aft, pool.fore, CEILING, DECK, -4.4, 4.4],
    [pool.aft, pool.fore, KEEL + 0.15, DECK, -4.5, -pool.half],
    [pool.aft, pool.fore, KEEL + 0.15, DECK, pool.half, 4.5],
    [-17, pool.aft, -3.4, DECK, -3.8, 3.8],
    [-20.2, -17, -2.2, 1.9, -2.9, 2.9],
    [sail.aft, sail.fore, DECK, sail.top, -sail.half, sail.half],
  ] as const
).map(solid);

/** The stages she is built in. Each adds its own parts to what is there. */
export const STAGES = ['frame', 'shell', 'works', 'rooms'] as const;
export type Stage = (typeof STAGES)[number];
