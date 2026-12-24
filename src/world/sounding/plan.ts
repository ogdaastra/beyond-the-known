import type { Vec3 } from '../../contracts';

/**
 * The four great rooms under the floor of the trench, one below the other. The tool that bakes the
 * land cuts them from these numbers, and the game puts its light, its air and its dangers in them by
 * the same ones. It is all one sea with the open water above, so there is no surface in here.
 */

export type LevelId = 'fall' | 'wood' | 'kilns' | 'still';
/** A round part of a room: middle and how far the walls are. */
export type Hall = readonly [x: number, z: number, r: number];
/** Points along the floor of a way: where it is, half its width and its height. */
export type Way = readonly (readonly [
  x: number,
  y: number,
  z: number,
  half: number,
  high: number,
])[];
/** Points along the middle of a round one. */
export type Pipe = readonly (readonly [x: number, y: number, z: number, r: number])[];

export interface Level {
  readonly id: LevelId;
  /** What the plants and the animals of this level know it by. */
  readonly home: `sounding_${LevelId}`;
  /** Level that its floor lies about, and the highest that its roof goes. */
  readonly floor: number;
  readonly roof: number;
  /** Where it ends and the next one begins, for whoever is on the way between them. */
  readonly foot: number;
  readonly halls: readonly Hall[];
}

export const levels: readonly [Level, Level, Level, Level] = [
  {
    id: 'fall',
    home: 'sounding_fall',
    floor: -424,
    roof: -349,
    foot: -442,
    halls: [
      [66, -484, 76],
      [138, -556, 58],
      [10, -578, 54],
    ],
  },
  {
    id: 'wood',
    home: 'sounding_wood',
    floor: -545,
    roof: -452,
    foot: -562,
    halls: [
      [-150, -600, 92],
      [-245, -532, 72],
      [-236, -650, 56],
      [-105, -515, 48],
    ],
  },
  {
    id: 'kilns',
    home: 'sounding_kilns',
    floor: -655,
    roof: -572,
    foot: -668,
    halls: [
      [-425, -502, 78],
      [-512, -560, 56],
      [-392, -585, 48],
    ],
  },
  {
    id: 'still',
    home: 'sounding_still',
    floor: -745,
    roof: -676,
    foot: -900,
    halls: [
      [-250, -500, 82],
      [-120, -560, 98],
      [16, -560, 104],
      [118, -498, 66],
    ],
  },
];
/** Nothing of it is above this but the two holes in the floor of the trench. */
export const TOP = -335;
/** The floor of the trench round them. */
export const LIP = -318;

/** The hole that the sand runs into: its middle, and its radius at the lip and at the throat. */
export const mouth = { x: 66, z: -474, lip: 25, throat: 15 } as const;
/** The sand under it. */
export const cone = { x: 66, z: -474, r: 60, high: 37 } as const;
/** From the first room to the second, from there to the third, and on to the last. */
export const ways: readonly Way[] = [
  [
    [-18, -425, -584, 13, 20],
    [-50, -450, -596, 13, 20],
    [-88, -490, -602, 14, 24],
  ],
  [
    [-300, -543, -530, 11, 16],
    [-335, -563, -522, 11, 16],
    [-374, -602, -510, 13, 22],
  ],
  [
    [-384, -654, -474, 12, 17],
    [-344, -680, -466, 12, 18],
    [-300, -716, -478, 14, 24],
  ],
];
/** The hole in the floor of the second room, straight down into the last. Something uses it. */
export const well = { x: -152, z: -622, r: 17, top: -538, foot: -690 } as const;
/** Warm water goes up here, from the last room to the first and out into the trench. */
export const rise: readonly [Pipe, Pipe] = [
  [
    [122, -704, -500, 15],
    [150, -662, -524, 10],
    [178, -590, -556, 8.5],
    [176, -500, -588, 8.5],
    [160, -440, -584, 9],
    [148, -412, -572, 11],
  ],
  [
    [132, -372, -556, 11],
    [120, -346, -550, 8.5],
    [111, -308, -545, 9.5],
  ],
];
/** Places in the roofs that gas has collected in, down to `y`: middle, radius, level and top. */
export interface Dome {
  readonly id: string;
  readonly at: Vec3;
  readonly r: number;
  readonly top: number;
}
export const domes: readonly Dome[] = [
  { id: 'fall_near', at: [30, -357, -520], r: 11, top: -347 },
  { id: 'fall_far', at: [4, -372, -598], r: 9, top: -362 },
  { id: 'fall_east', at: [172, -378, -540], r: 9, top: -367 },
  { id: 'kilns_near', at: [-398, -583, -530], r: 11, top: -573 },
  { id: 'kilns_far', at: [-524, -590, -574], r: 9, top: -580 },
];
/**
 * Small rooms in the walls of the great ones, with a level floor and one way in: the room it opens
 * from, which part of that, and the direction from the middle of it.
 */
export interface Den {
  readonly level: LevelId;
  readonly hall: number;
  readonly turn: number;
}
export const dens: readonly Den[] = [
  { level: 'fall', hall: 0, turn: 0.45 },
  { level: 'fall', hall: 2, turn: 4.1 },
  { level: 'wood', hall: 1, turn: 2.6 },
  { level: 'wood', hall: 2, turn: 4.4 },
  { level: 'wood', hall: 0, turn: 5.4 },
  { level: 'kilns', hall: 1, turn: 3.4 },
  { level: 'kilns', hall: 0, turn: 1.2 },
  { level: 'still', hall: 0, turn: 1.9 },
  { level: 'still', hall: 2, turn: 4.5 },
  { level: 'still', hall: 3, turn: 0.9 },
];
/** A point in one of them, `out` metres past the wall of the great room. The middle is at 8. */
export function denAt({ level, hall, turn }: Den, out = 8): readonly [x: number, z: number] {
  const [x, z, r] = levels.find(({ id }) => id === level)?.halls[hall] ?? [0, 0, 0];
  return [Math.round(x + (r + out) * Math.cos(turn)), Math.round(z + (r + out) * Math.sin(turn))];
}
/** Water so salt that it lies in the hollows of the third room like another sea. */
export const BRINE = -656.5;
export const lakes: readonly Hall[] = [
  [-446, -478, 21],
  [-418, -462, 15],
  [-520, -578, 24],
  [-388, -596, 15],
];
/** Chimneys that the third room is named after: foot, radius and height. */
export const chimneys: readonly (readonly [x: number, z: number, r: number, high: number])[] = [
  [-404, -512, 6.5, 34],
  [-392, -520, 4.4, 21],
  [-452, -524, 7.5, 45],
  [-464, -532, 4.6, 26],
  [-442, -536, 3.8, 17],
  [-486, -548, 6, 31],
  [-540, -544, 5, 24],
  [-372, -566, 5.4, 28],
  [-404, -574, 4, 16],
  [-470, -462, 5, 22],
];
/**
 * Cracks in the floor of the third room, as points along the middle of each. They are about 3 m wide
 * and 4 m deep, and something glows at the bottom.
 */
export const cracks: readonly (readonly (readonly [x: number, z: number])[])[] = [
  [
    [-412, -518],
    [-424, -526],
    [-430, -520],
    [-443, -522],
  ],
  [
    [-398, -504],
    [-388, -496],
    [-390, -484],
    [-378, -474],
  ],
  [
    [-458, -518],
    [-470, -506],
    [-472, -496],
    [-480, -484],
    [-478, -472],
  ],
  [
    [-472, -538],
    [-482, -540],
    [-492, -554],
    [-504, -552],
    [-514, -544],
    [-532, -548],
  ],
  [
    [-376, -560],
    [-384, -548],
    [-396, -546],
    [-398, -530],
  ],
  [
    [-446, -546],
    [-456, -556],
    [-452, -566],
  ],
];

const { abs, hypot, max, min } = Math;
/** Metres to the nearest wall of one level before it is broken up, below zero inside. */
export function wallsOf(halls: readonly Hall[], x: number, z: number): number {
  let least = Infinity;
  for (const [hx, hz, r] of halls) {
    const d = hypot(x - hx, z - hz) - r;
    const k = 34;
    const h = max(k - abs(least - d), 0) / k;
    least = min(least, d) - (least === Infinity ? 0 : h * h * k * 0.25);
  }
  return least;
}
/** The level that a depth belongs to, or null above all of them. */
export function levelAt(y: number): Level | null {
  if (y > TOP) return null;
  return levels.find(({ foot }) => y > foot) ?? null;
}
/** The square that holds all of it. */
export const field: Readonly<Record<'minX' | 'maxX' | 'minZ' | 'maxZ', number>> = {
  minX: -576,
  maxX: 208,
  minZ: -720,
  maxZ: -400,
};
/** Whether this is in one of the rooms or on the way between two, and not in the open sea. */
export function within([x, y, z]: Vec3): boolean {
  return y < TOP && x > field.minX && x < field.maxX && z > field.minZ && z < field.maxZ;
}
/** Where the warm water comes out into the trench. */
export const outlet = { x: 111, z: -545, r: 9.5 } as const;
/** How far it is to the nearer of the two holes, across the ground. */
export const toMouth = (x: number, z: number) =>
  min(hypot(x - mouth.x, z - mouth.z), hypot(x - outlet.x, z - outlet.z));
/** Metres from either hole at which what is under it can be seen into. */
const LOOK = 110;
/** What is worth drawing from here: the trench over these rooms, and the rooms themselves. */
export function drawn(at: Vec3): { readonly over: boolean; readonly under: boolean } {
  const inside = within(at);
  return {
    // Out of the first room the lip can be seen, and out of the others nothing can.
    over: !inside || at[1] > levels[0].foot,
    under: inside || (at[1] < -200 && toMouth(at[0], at[2]) < LOOK),
  };
}

/** Everything alive here keeps this time, in seconds, and so does the water at the top. */
export const BEAT = 12;
/** How hard the water is drawn down through the first hole now, from 0 to 1. It rests in between. */
export function draught(seconds: number): number {
  const t = (((seconds / BEAT) % 1) + 1) % 1;
  const ease = (v: number) => v * v * (3 - 2 * v);
  return t < 0.12 ? ease(t / 0.12) : t < 0.45 ? 1 : t < 0.62 ? ease((0.62 - t) / 0.17) : 0;
}

/** Sand that comes down out of the roof of the first room: middle, radius, and where it starts. */
export const sandfalls: readonly {
  readonly id: string;
  readonly at: Vec3;
  readonly r: number;
}[] = [
  // The great one, under the hole itself.
  { id: 'sand_mouth', at: [mouth.x, -350, mouth.z], r: 9 },
  { id: 'sand_north', at: [2, -364, -566], r: 2.6 },
  { id: 'sand_east', at: [148, -362, -552], r: 3.4 },
  { id: 'sand_south', at: [96, -368, -432], r: 2.2 },
];
/** Which of the chimneys boil over, by their number, and how many seconds after each other. */
export const eruptions: readonly {
  readonly chimney: number;
  readonly every: number;
  readonly from: number;
}[] = [
  { chimney: 0, every: 48, from: 0 },
  { chimney: 2, every: 72, from: 21 },
  { chimney: 5, every: 60, from: 40 },
  { chimney: 7, every: 54, from: 12 },
];
/** Seconds that a chimney can be heard and seen working up to it, and that it then boils over for. */
export const WARNS = 7,
  BOILS = 6;
/** From -1 to 0 while it works up to it, 0 to 1 while it boils over, and null in between. */
export function boiling(n: number, seconds: number): number | null {
  const each = eruptions[n];
  if (!each) return null;
  const t = (((seconds - each.from) % each.every) + each.every) % each.every;
  if (t < WARNS) return t / WARNS - 1;
  return t < WARNS + BOILS ? (t - WARNS) / BOILS : null;
}

/** A shelf over the second room, where the last thing that anybody built here stands. */
export const post = { at: [-86, -508.1, -604.5] as Vec3, turn: -Math.PI / 2 } as const;
/**
 * The way that the great one takes, round and round: out of the last room by the straight hole, past
 * the shelf, through the first room and out over the trench, and then the same way home. It turns in
 * a wide ring at either end, so the last point leads on to the first. Its body is no thicker than
 * 7 m, and it may not leave this line by more than that.
 */
const climb: readonly Vec3[] = [
  [well.x, -706, well.z],
  [well.x, -640, well.z],
  [well.x, -560, well.z],
  [-140, -514, -608],
  [-112, -492, -603],
  [-82, -472, -602],
  [-50, -440, -596],
  [-16, -412, -584],
  [28, -400, -568],
  [56, -391, -538],
  [62, -381, -504],
  [65, -371, -484],
  [mouth.x, -352, mouth.z],
  [mouth.x, -312, mouth.z],
];
export const round: readonly Vec3[] = [
  ...climb,
  [80, -286, -492],
  [112, -270, -504],
  [125, -264, -479],
  [126, -266, -448],
  [92, -282, -444],
  ...climb.toReversed(),
  [-190, -714, -572],
  [-236, -716, -530],
  [-250, -716, -484],
  [-216, -714, -470],
  [-188, -712, -494],
  [-150, -712, -514],
  [-112, -712, -548],
  [-116, -710, -598],
];
