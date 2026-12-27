import type { Vec3 } from '../contracts';
import { shapeOf } from './habitat-shapes';
import type { Habitats, Home } from './habitats';
import { chordOf } from './home-chord';
import { craftOrigin } from './survey-craft';

/** Something that runs, for whoever wants to listen to it. */
interface Machine {
  readonly key: string;
  readonly kind: string;
  readonly position: Vec3;
  /** 0 when it is off, 1 when it works as hard as it can. */
  readonly level: number;
  /** Hertz that it may hum at. It takes the nearest to its own. */
  readonly notes?: readonly number[];
  /** The home it is part of, and how many rooms that has. */
  readonly home?: { readonly id: number; readonly rooms: number };
}

/** The landing craft never loses its power. Its works are behind the bench. */
const craft: Machine = {
  key: 'craft',
  kind: 'craft',
  position: [craftOrigin[0] + 0.6, craftOrigin[1] + 1.1, craftOrigin[2]],
  level: 1,
};

/** Things with a coil or a pump in them, which hum under whatever else they do. */
const humming: ReadonlySet<string> = new Set(['fabricator', 'lab', 'holo', 'charger', 'galley']);
/** Metres over the floor at which the works of a room are, at the most. */
const OVERHEAD = 2.3;

/**
 * Every machine at home, and how hard it is working. A home without power has none that run,
 * except the ones that would be making it. Each room hums a note of the chord that belongs to this many
 * rooms, and so does every machine, so that one room more tunes all of them again.
 */
export function machinesOf(habitats: Habitats, lit: (home: Home) => boolean): readonly Machine[] {
  const found: Machine[] = [craft];
  for (const home of habitats.homes) {
    const on = lit(home);
    const rooms = habitats.rooms(home).length;
    const chord = chordOf(home.id, rooms);
    const part = { home: { id: home.id, rooms } };
    const level = on ? 0.8 : 0;
    let [room, work] = [0, 0];
    for (const piece of home.pieces) {
      const { shape, power } = habitats.module(piece.module);
      const { inside, ceiling = 0, top } = shapeOf(shape);
      const { x, y, z } = habitats.pose(home, piece);
      const key = `${String(home.id)}:${String(piece.id)}`;
      if (inside)
        found.push({
          ...{ ...part, key: `${key}:hum`, kind: 'room', level },
          position: home.toWorld(x, y + Math.min(OVERHEAD, ceiling - 0.2), z),
          notes: [chord.rooms[room++ % chord.rooms.length] ?? 0],
        });
      // Nothing else in a room is a machine by itself. A dock is a room with pumps in it.
      if (inside && shape !== 'dock') continue;
      const position = home.toWorld(x, y + Math.min(1.2, top * 0.5), z);
      if (humming.has(shape))
        found.push({
          ...{ ...part, key: `${key}:hum`, kind: 'works', level, position },
          notes: [chord.works[work++ % chord.works.length] ?? 0],
        });
      // Embers ask for no power.
      const runs = on || shape === 'hearth';
      const made = power > 0 ? habitats.output(piece) / power : runs ? 0.8 : 0;
      found.push({ ...part, key, kind: shape, position, level: made, notes: chord.all });
    }
  }
  return found;
}
