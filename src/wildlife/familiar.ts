import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../contracts';
import { clamp, ease, type Visitor } from './sea';

const { exp, floor, hypot, max, min, round } = Math;
/** Metres across each of the places that somebody becomes known in. */
const PLACE = 64;
/** Seconds side by side after which most of what one kind can learn is learned. */
const LONG = 3000;
/** Nobody further off than this has any part in it. */
const MATTERS = 40;
/** Seconds apart after which nobody saw how they came to be as they are. */
const APART = 8;
/** Metres at which it begins to count that somebody is there, and at which all of it does. */
const [THERE, BESIDE] = [18, 5];
/** Faster than the one and nothing is learned from it. Faster than the other is a fright. */
const [EASY, HASTY] = [3, 3.3];
/** Metres round somebody in a hurry, and round their motors at full load, and what is not loud yet. */
const RUSHES = 6;
const CARRIES = 17;
const LOUD = 0.35;
/** Seconds of that until most of it is forgotten, and of a hull at speed right in among them. */
const UNDOES = 900;
const BATTERS = 14;
const [HULL, RAMS] = [4, 4.5];
/** Seconds for which nobody quite trusts them after a fright. */
const SHAKEN = 45;
/** What is learned from a hull that somebody sits in, and through a window. */
const IN_A_HULL = 0.4;
const THROUGH_GLASS = 0.3;
/** What one kind takes from another that has known somebody for longer. */
const TAKES = 0.4;
/** For a save from before anybody kept count: metres round a home, and how much of a day was spent there. */
const ROUND_HOME = [30, 110] as const;
const AT_HOME = 0.12;
const GUESSED = 0.6;
/** Below this it is not worth a line in a save. */
const TRACE = 0.004;

const share = z.number().min(0).max(1);
const saveSchema = z.object({
  /** Thousandths, by kind and by place. */
  known: z.record(z.string(), z.record(z.string(), z.number().int().min(0).max(1000))).default({}),
  /** Where they had lived for a while before any of this was written down: x, z, and how well. */
  before: z.array(z.tuple([z.number(), z.number(), share])).default([]),
});
type FamiliarSave = z.infer<typeof saveSchema>;

/** Somewhere that the explorer has lived, and for how many seconds. */
export interface Haunt {
  readonly at: Vec3;
  readonly seconds: number;
}

/**
 * What one kind of animal in one place makes of the explorer. Whoever looks after such an animal
 * says how near they are with `meets`, and lets `known` decide how much it minds. At 0 every animal
 * is as it always was.
 */
export class Familiar {
  /** What it has learned, from 0 to 1. It takes many hours. */
  learned = 0;
  /** How much of that shows. After a fright that is little, for a while. */
  known = 0;
  /** How much of the last fright is left. */
  shaken = 0;
  /** When any of them was last near enough to matter, by the clock of whoever keeps this. */
  since = -Infinity;
  private nearest = Infinity;

  /** One of them is this many metres from the explorer. */
  meets(far: number): void {
    if (far < this.nearest && far < MATTERS) this.nearest = far;
  }

  /** How near the nearest was in the frame before this one. */
  take(): number {
    const { nearest } = this;
    this.nearest = Infinity;
    return nearest;
  }
}

interface Place {
  readonly kinds: Map<string, Familiar>;
}

/** Which animals know the explorer, where, and how well. A save keeps it. Nobody is ever told. */
export class Familiars {
  private readonly places = new Map<string, Place>();
  private saved: FamiliarSave['known'] = {};
  private before: FamiliarSave['before'] = [];
  private clock = 0;
  /** The same person as those on land see them. In the water nobody asks what they do up there. */
  ashore: Visitor | null = null;
  /** A save has just been loaded that says nothing about any of this. */
  unwritten = false;

  private static name([x, , z]: Vec3): string {
    return `${String(floor(x / PLACE))},${String(floor(z / PLACE))}`;
  }

  /** What animals of this kind that live there make of the explorer. */
  of(kind: string, at: Vec3): Familiar {
    const name = Familiars.name(at);
    let place = this.places.get(name);
    if (!place) this.places.set(name, (place = { kinds: new Map() }));
    let one = place.kinds.get(kind);
    if (!one) {
      place.kinds.set(kind, (one = new Familiar()));
      this.recall(one, kind, name);
    }
    return one;
  }

  /** What was there before, for a place that nothing else is known about. */
  private guess(name: string): number {
    const [i = 0, j = 0] = name.split(',').map(Number);
    const [x, z] = [(i + 0.5) * PLACE, (j + 0.5) * PLACE];
    let most = 0;
    for (const [hx, hz, well] of this.before)
      most = max(most, well * (1 - ease(hypot(x - hx, z - hz), ...ROUND_HOME)));
    return most;
  }

  private recall(one: Familiar, kind: string, name: string): void {
    const own = this.saved[kind]?.[name];
    one.learned = own === undefined ? this.guess(name) : own / 1000;
    one.known = one.learned;
    one.shaken = 0;
    one.since = this.clock;
    one.take();
  }

  private recallAll(): void {
    for (const [name, { kinds }] of this.places)
      for (const [kind, one] of kinds) this.recall(one, kind, name);
  }

  /**
   * Makes a fair guess for somebody who has played for a long time already: whoever lives round a
   * home that has stood for days has seen them come and go.
   */
  suppose(haunts: readonly Haunt[]): void {
    this.unwritten = false;
    this.before = haunts
      .map(({ at: [x, , z], seconds }): [number, number, number] => [
        round(x),
        round(z),
        round(1000 * min(GUESSED, 1 - exp((-AT_HOME * max(0, seconds)) / LONG))) / 1000,
      ])
      .filter(([, , well]) => well > 0.02);
    this.recallAll();
  }

  /** Once in every frame, for whoever was met in the last one. */
  learn(swimmer: Visitor, dt: number): void {
    const visitor = !swimmer.near && this.ashore?.near ? this.ashore : swimmer;
    const { speed, noise, craft, near, under } = visitor;
    const hasty = near && speed > HASTY;
    const gentle = near ? (1 - ease(speed, 0.8, EASY)) * (1 - ease(noise, 0.1, LOUD)) : 1;
    const glass = near ? (craft ? IN_A_HULL : 1) : under ? THROUGH_GLASS : 0;
    this.clock += dt;
    for (const { kinds } of this.places.values()) {
      let best = -1;
      for (const one of kinds.values()) {
        const far = one.take();
        if (far === Infinity) continue;
        if (best < 0)
          for (const { learned, shaken } of kinds.values())
            best = max(best, learned * (1 - shaken));
        // They got over it by themselves in the meantime.
        const gap = max(0, this.clock - one.since - dt);
        one.since = this.clock;
        if (gap) one.shaken = max(0, one.shaken - gap / SHAKEN);
        const motors = near && noise > LOUD && far < 4 + CARRIES * noise;
        const rushed = hasty && far < RUSHES + (craft ? 3 : 0);
        if (motors || rushed) {
          const rams = craft && speed > RAMS && far < HULL;
          // A home was never a quiet place. What they do when they are there is what counts.
          one.learned *= exp(-dt / (rams ? BATTERS : UNDOES));
          one.shaken = min(1, one.shaken + dt * (rams ? 4 : 1.2));
        } else {
          const beside = glass * gentle * (1 - ease(far, BESIDE, THERE));
          one.learned += ((1 - one.learned) * beside * dt) / LONG;
          one.shaken = max(0, one.shaken - dt / SHAKEN);
        }
        const shows = max(one.learned, TAKES * best) * (1 - one.shaken);
        if (gap > APART) one.known = shows;
        one.known += (shows - one.known) * (1 - exp(-(shows < one.known ? 2.5 : 0.25) * dt));
      }
    }
  }

  saveProvider(): SaveSectionProvider<FamiliarSave> {
    const start = (saved: FamiliarSave) => {
      this.saved = saved.known;
      this.before = saved.before;
      this.recallAll();
    };
    return {
      key: 'familiars',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => {
        // Kinds that are not about in this session keep what they knew.
        const known: FamiliarSave['known'] = {};
        for (const [kind, all] of Object.entries(this.saved)) known[kind] = { ...all };
        for (const [name, { kinds }] of this.places)
          for (const [kind, { learned }] of kinds) {
            const told = this.saved[kind]?.[name] !== undefined;
            if (!told && Math.abs(learned - this.guess(name)) < TRACE) continue;
            (known[kind] ??= {})[name] = round(1000 * clamp(learned));
          }
        return { known, before: this.before.map((one) => [...one]) };
      },
      restore: (saved) => {
        this.unwritten = false;
        start(saved);
      },
      reset: () => {
        this.unwritten = true;
        start({ known: {}, before: [] });
      },
    };
  }
}
