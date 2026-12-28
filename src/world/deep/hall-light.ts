import type { SeaGlow, Vec3 } from '../../contracts';
import { links, type Link } from '../ledges/plan';
import { halls, type Room } from './halls';

const { hypot, max, min } = Math;

/** Metres outside of a room over which the light of what grows in it comes up. */
const EARLY = 26;
/** What hangs from the roofs shines green, and what grows out of the walls is the colour of a flame. */
const BEARDS: Vec3 = [0.2, 0.78, 0.68];
const RIME: Vec3 = [0.34, 0.36, 0.2];

interface Lit {
  readonly room: Room;
  readonly glows: readonly { readonly full: Vec3; readonly colour: [number, number, number] }[];
}

const all: SeaGlow[] = [];
const lit: readonly Lit[] = [
  ...halls.flatMap(({ rooms }): readonly Room[] => rooms),
  // The larger rooms in the slope over them have some of it as well.
  ...Object.values<Link>(links).flatMap(({ rooms = [] }) => rooms),
].map((room, i) => {
  const [x, z, r, floor, roof] = room;
  // No two of them are lit from the same side, or as brightly as each other.
  const turn = 2.4 * i;
  const power = 2.2 + 1.0 * ((i * 0.618) % 1);
  const make = (off: number, up: number, reach: number, full: Vec3) => {
    const colour: [number, number, number] = [0, 0, 0];
    const at: Vec3 = [
      x + off * r * Math.cos(turn),
      floor + up * (roof - floor),
      z + off * r * Math.sin(turn),
    ];
    all.push({ at, colour, reach });
    return { full: full.map((part) => part * power) as unknown as Vec3, colour };
  };
  return {
    room,
    glows: [make(0.2, 0.96, 0.7 * r, BEARDS), make(-1, 0.35, 0.7 * r, RIME)],
  };
});
const none: readonly SeaGlow[] = [];

/** Metres from a room, and 0 in it. */
const gap = ([x, z, r, floor, roof]: Room, [ex, ey, ez]: Vec3) =>
  hypot(max(0, hypot(ex - x, ez - z) - r), max(0, ey - roof, floor - ey));

/**
 * The light of all that grows in a hall, for an eye in it or on its way there. It is gone further
 * out, because it would come through the rock: nothing in the water knows what is in its way.
 */
export function hallGlows(eye: Vec3): readonly SeaGlow[] {
  let some = false;
  for (const { room, glows } of lit) {
    const share = max(0, 1 - gap(room, eye) / EARLY);
    some ||= share > 0;
    for (const { full, colour } of glows)
      for (const i of [0, 1, 2] as const) colour[i] = full[i] * min(1, share * share * 1.2);
  }
  return some ? all : none;
}
