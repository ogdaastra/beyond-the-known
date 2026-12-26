import type { Vec3 } from '../contracts';
import { shapeOf } from './habitat-shapes';
import type { Habitats, Home } from './habitats';
import { craftOrigin } from './survey-craft';

/** Something that runs, for whoever wants to listen to it. */
interface Machine {
  readonly key: string;
  readonly kind: string;
  readonly position: Vec3;
  /** 0 when it is off, 1 when it works as hard as it can. */
  readonly level: number;
}

/** The landing craft never loses its power. Its works are behind the bench. */
const craft: Machine = {
  key: 'craft',
  kind: 'craft',
  position: [craftOrigin[0] + 0.6, craftOrigin[1] + 1.1, craftOrigin[2]],
  level: 1,
};

/**
 * Every machine at home, and how hard it is working. A home without power has none that run,
 * except the ones that would be making it.
 */
export function machinesOf(habitats: Habitats, lit: (home: Home) => boolean): readonly Machine[] {
  const found: Machine[] = [craft];
  for (const home of habitats.homes) {
    const on = lit(home);
    for (const piece of home.pieces) {
      const { shape, power } = habitats.module(piece.module);
      const { inside, top } = shapeOf(shape);
      // Rooms have a voice of their own. A dock is a room with pumps in it.
      if (inside && shape !== 'dock') continue;
      const { x, y, z } = habitats.pose(home, piece);
      // Embers ask for no power.
      const runs = on || shape === 'hearth';
      const made = power > 0 ? habitats.output(piece) / power : runs ? 0.8 : 0;
      found.push({
        key: `${String(home.id)}:${String(piece.id)}`,
        kind: shape,
        position: home.toWorld(x, y + Math.min(1.2, top * 0.5), z),
        level: made,
      });
    }
  }
  return found;
}
