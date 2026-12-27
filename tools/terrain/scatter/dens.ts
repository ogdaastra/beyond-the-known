import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../../src/contracts';
import { GROUND as BULWARK } from '../../../src/wildlife/bulwark';
import { Cinderback } from '../../../src/wildlife/cinderback';
import { Cleftjaw } from '../../../src/wildlife/cleftjaw';
import { Lampline } from '../../../src/wildlife/lampline';
import { Latelight } from '../../../src/wildlife/latelight';
import { Round } from '../../../src/wildlife/round';
import { Stoop } from '../../../src/wildlife/stoop';
import type { Nature } from '../../../src/wildlife/temper';
import { GROUND as WARDEN } from '../../../src/wildlife/warden';

/** Ground that an animal keeps for itself. It warns whoever comes in, and strikes whoever stays. */
export interface Den {
  readonly habit: string;
  /** The middle of it, or all along the way for one that drifts. */
  readonly posts: readonly Vec3[];
  /** Metres from there to where it stops minding. */
  readonly ground: number;
  /** Metres round the middle that it needs for itself. */
  readonly bare: number;
  /** How it goes about it, for those that share one mind. */
  readonly nature?: Nature;
}
interface Creature {
  readonly habit?: string;
  readonly deprecated?: boolean;
  readonly grounds?: readonly { readonly at: Vec3; readonly radius: number; count: number }[];
  readonly rounds?: readonly (readonly Vec3[])[];
}
type Grounds = NonNullable<Creature['grounds']>[number];

/** Metres that somebody's middle is over what they take from the ground. */
const OVER = 1.2;
/** And that a string of lights hangs to one side of its own way, now and then. */
const SWAYS = 1;
const content = join(import.meta.dirname, '../../../content/creatures');

const minds = ({ nature }: { readonly nature: Nature }, bare: number) => ({
  ground: nature.ground,
  bare,
  nature,
});
/** How far each of them goes, as the game has it. The one that turns its cloak out touches nobody. */
const keepers: Readonly<Record<string, (one: Grounds) => Pick<Den, 'ground' | 'bare' | 'nature'>>> =
  {
    keeps_ground: () => ({ ground: WARDEN, bare: 3 }),
    // It walks about on the inner part of its own ground.
    stands_ground: ({ radius }) => ({ ground: BULWARK, bare: 0.7 * radius + 1.6 }),
    guards_heat: (one) => minds(new Cinderback(one, 0).temper, 6.4),
    rears_up: (one) => minds(new Cleftjaw(one, 0).temper, 2.8),
    lies_in_wait: (one) => minds(new Latelight(one, 0).temper, 3),
    haunts_walls: (one) => minds(new Stoop(one, 0).temper, 0),
  };

export function dens(): Den[] {
  return readdirSync(content).flatMap((file): Den[] => {
    if (!file.endsWith('.json')) return [];
    const text = readFileSync(join(content, file), 'utf8');
    const { habit = '', deprecated, grounds = [], rounds = [] } = JSON.parse(text) as Creature;
    if (deprecated) return [];
    if (habit === 'strings_lights')
      return rounds.map((marks) => {
        const round = new Round(marks);
        const posts = Array.from({ length: Math.floor(round.length / 2) }, (_, i): Vec3 => {
          const at: [number, number, number] = [0, 0, 0];
          round.sample(2 * i, at);
          return at;
        });
        const { ground } = new Lampline(round, 0).temper.nature;
        return { habit, posts, ground: ground + SWAYS, bare: 0 };
      });
    const keeps = keepers[habit];
    return keeps ? grounds.map((one) => ({ habit, posts: [one.at], ...keeps(one) })) : [];
  });
}

/** Metres to the nearest of its posts for somebody who takes something from this spot. */
export const inside = ({ posts }: Den, [x, y, z]: Vec3): number =>
  Math.min(...posts.map((post) => Math.hypot(post[0] - x, post[1] - y - OVER, post[2] - z)));
