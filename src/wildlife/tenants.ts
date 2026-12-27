import {
  SYSTEM_ORDER,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Vec3,
} from '../contracts';
import type { Footing, Ground } from './land';
import type { LivingSea } from './living-sea';
import type { OpenLife } from './open-life';
import { Picker } from './picker';
import { apart, clamp } from './sea';
import { Folding, Hearing } from './schools';
import { Shoal } from './shoal';

/** Metres within which some of a kind have to live already, along the bed and down. */
const [NEAR, STEP] = [340, 48];
/** The most that there are in a school of these. */
const SCHOOL = 24;
/** Metres from which nobody notices that there is one more. */
const NOTICED = 13;
/** Seconds that a small swimmer takes to join. */
const JOINS = 5;
/** Metres over the floor of a hall that a school keeps to. */
const ROOM = 14;

const FAR: Vec3 = [Infinity, 0, 0];

function drop<T>(from: T[], one: T): void {
  const at = from.indexOf(one);
  if (at >= 0) from.splice(at, 1);
}

const schools = ['shoals', 'stops_dead', 'hears_all'] as const;

/** A place on or beside something that was built, where animals can move in. */
export interface Lodging {
  /** Where a school can turn in open water. */
  readonly swim: Vec3 | null;
  /** Where something small can walk about, and on what, if that is not the bed. */
  readonly walks: readonly {
    readonly at: Vec3;
    readonly radius: number;
    readonly land?: Footing;
  }[];
  /** How much of a reef it is by now, from 0 to 1. */
  share: number;
}

interface School {
  readonly shoal: Shoal;
  readonly leave: () => void;
}
interface House {
  readonly lodging: Lodging;
  readonly school: School | null;
  readonly walks: Lodging['walks'];
  readonly walkers: Picker[];
  /** Nobody has seen it yet, so all of them can be there already. */
  fresh: boolean;
}

/**
 * Small animals of the waters around that come to live on a reef, on whatever that has grown. They
 * are the same as all the others of their kind, and `LivingSea` and `OpenLife` look after them.
 */
export class Tenants implements GameSystem {
  readonly id = 'tenants';
  /** Before any of them is moved in this frame. */
  readonly order = SYSTEM_ORDER.gameplay - 1;
  private services: GameServices | null = null;
  private readonly houses = new Map<string, House>();
  private homes: readonly { readonly habit: string; readonly ground: Ground }[] = [];
  private lots = 0;

  constructor(
    private readonly living: LivingSea,
    private readonly open: OpenLife,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.homes = services.content.bundle.creatures.flatMap(
      ({ habit, grounds = [], deprecated }: CreatureDefinition) =>
        habit && !deprecated ? grounds.map((ground) => ({ habit, ground })) : [],
    );
  }

  /** The nearest ground of any of these habits to a place, or null if they live too far off. */
  private kin(at: Vec3, habits: readonly string[]) {
    let least = 1;
    let best: (typeof this.homes)[number] | null = null;
    for (const one of this.homes) {
      if (!habits.includes(one.habit)) continue;
      const [x, y, z] = one.ground.at;
      const far = Math.hypot((x - at[0]) / NEAR, (z - at[2]) / NEAR, (y - at[1]) / STEP);
      if (far < least) [least, best] = [far, one];
    }
    return best;
  }

  /** Who could live there from now on, or null for nobody. Whoever lives there already stays put. */
  house(id: string, lodging: Lodging | null): void {
    const before = this.houses.get(id);
    this.houses.delete(id);
    if (!lodging) {
      if (before) this.empty(before);
      return;
    }
    const walks = lodging.walks.filter(({ at }) => this.kin(at, ['clears_falls']));
    const walkers = (before?.walkers ?? []).filter((walker) => {
      const place = walks.findIndex(({ at }) => apart(at, walker.ground.at) < 0.1);
      if (place < 0) drop(this.open.pickers, walker);
      return place >= 0;
    });
    const stays =
      before?.school && lodging.swim && apart(before.lodging.swim ?? FAR, lodging.swim) < 0.1;
    if (!stays) before?.school?.leave();
    const school = stays ? before.school : lodging.swim && this.gather(lodging.swim);
    this.houses.set(id, { lodging, school, walks, walkers, fresh: !before });
  }

  /** A school of whatever small swimmers live closest, or null if none do. */
  private gather(swim: Vec3): School | null {
    const { living, open } = this;
    const kin = this.kin(swim, schools);
    if (!kin) return null;
    const seed = 1000 + 7 * this.lots++;
    const familiar = living.familiars.of(kin.habit, swim);
    const count = Math.min(SCHOOL, kin.ground.count);
    const ground: Ground = { at: swim, radius: 1.6, count };
    const join = <T>(list: T[], one: T, shoal: Shoal): School => {
      shoal.here.fill(0);
      list.push(one);
      const leave = () => {
        drop(list, one);
      };
      return { shoal, leave };
    };
    if (kin.habit === 'shoals') {
      const shoal = new Shoal([...swim], ground.radius, count, seed);
      shoal.familiar = familiar;
      return join(living.shoals, shoal, shoal);
    }
    if (kin.habit === 'stops_dead') {
      const one = new Folding(ground, seed);
      one.shoal.familiar = familiar;
      return join(open.folding, one, one.shoal);
    }
    const one = new Hearing(ground, seed, swim[1] + ROOM);
    one.shoal.familiar = familiar;
    return join(open.hearing, one, one.shoal);
  }

  private empty({ school, walkers }: House): void {
    school?.leave();
    for (const walker of walkers) drop(this.open.pickers, walker);
  }

  update(dt: number): void {
    const { services, open, houses } = this;
    if (!services || !houses.size) return;
    const { x, y, z } = services.render.camera.position;
    const eye: Vec3 = [x, y, z];
    for (const house of houses.values()) {
      const { lodging, school, walks, walkers, fresh } = house;
      const shoal = school?.shoal;
      const { share } = lodging;
      // First a few, and in the end a whole school.
      const want = shoal && share >= 0.2 ? Math.round(shoal.count * clamp(0.2 + share * 0.8)) : 0;
      for (let i = 0; shoal && i < want; i++) {
        const here = shoal.here[i] ?? 1;
        // One that was eaten is made up for by the shoal itself.
        if (here < 1 && !shoal.misses(i))
          shoal.here[i] = fresh ? 1 : Math.min(1, here + dt / JOINS);
      }
      const most = share < 0.3 ? 0 : Math.round(walks.length * clamp(share));
      const next =
        walkers.length < most
          ? walks.find(({ at }) => !walkers.some(({ ground }) => apart(ground.at, at) < 0.1))
          : undefined;
      if (!next) {
        house.fresh = false;
        continue;
      }
      if (!fresh && apart(next.at, eye) < NOTICED) continue;
      const walker = new Picker({ ...next, count: 1 }, 1000 + this.lots++, next.land);
      walker.familiar = this.living.familiars.of('clears_falls', next.at);
      walkers.push(walker);
      open.pickers.push(walker);
    }
  }

  dispose(): void {
    for (const house of this.houses.values()) this.empty(house);
    this.houses.clear();
    this.services = null;
  }
}
