import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Looming,
  type SaveSectionProvider,
  type Strain,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import type { Shock } from './nerves';

const { hypot, max, min, round } = Math;
const clamp = (value: number) => max(0, min(1, value));

/** Metres from such a place at which a heart begins to go faster, and at which it goes as fast as it will. */
const [REACH, HERE] = [45, 14];
/** So far away, and they have left it. Only somebody who comes back has anything to remember. */
const LEFT = 60;
/** Within so many metres it was the same place. */
const SAME = 30;
/** How frightened it makes them at the most. Whatever is really there is always worse. */
const MOST = 0.4;
/** Seconds there without any harm until they begin to believe it, and until they do. */
const [DOUBTS, TRUSTS] = [20, 60];
/** Seconds there that count, and how much of it each time like that takes away. */
const VISIT = 8;
const LEARNS = 0.25;
/** Less than this is forgotten. */
const FORGOTTEN = 0.2;
/** How well a miss is remembered. A blow, or the end of their strength, is never remembered less than fully. */
const MISS = 0.55;
const KEPT = 24;
/** Seconds after the last of a chase that it is over. */
const OVER = 1.5;
/** Nobody is afraid of a place because they were hungry there. */
const slow: ReadonlySet<Strain> = new Set(['hunger', 'thirst']);

interface Place {
  at: Vec3;
  /** How well it is remembered, from 0 to 1. */
  grip: number;
  /** They have been somewhere else since. */
  left: boolean;
  /** Seconds that they have been back for this time. */
  stayed: number;
}

const section = z.object({
  places: z
    .array(
      z.object({
        at: z.tuple([z.number(), z.number(), z.number()]),
        grip: z.number().min(0).max(1),
        left: z.boolean(),
      }),
    )
    .max(KEPT),
});
type Saved = z.infer<typeof section>;

const apart = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The places where something nearly had them. Their body knows each of them again, and their heart is
 * faster there than it has to be, even when there is nothing. After some visits like that it lets go.
 */
export class CloseCalls implements GameSystem {
  readonly id = 'close-calls';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private places: Place[] = [];
  /** The chase they are in: where it was closest so far, and seconds since it was last after them. */
  private chase: { at: Vec3; grip: number; since: number } | null = null;
  private services: GameServices | null = null;
  private lookIn = 0;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly looming: () => readonly Looming[]) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('survival:collapsed', ({ strain, position }) => {
        this.chase = null;
        // They are carried away from it, however near that is.
        if (!slow.has(strain)) this.mark(position, 1, true);
      }),
      services.bus.on('save:loaded', () => (this.chase = null)),
    );
  }

  private get eye(): Vec3 {
    return this.services?.render.camera.position.toArray() ?? [0, 0, 0];
  }

  /** Something went through them. Only a blow from an animal is worth keeping. */
  shock(what: Shock): void {
    if (what === 'roar') return;
    const by = this.looming().some(
      ({ minds, mood, far, hush }) => minds && mood !== 'calm' && far < 1.5 * hush[1],
    );
    if (by) this.chase = { at: this.eye, grip: 1, since: 0 };
  }

  /** How frightened they are of where they are, from 0 to 1. */
  fear(at: Vec3): number {
    let most = 0;
    for (const place of this.places) {
      if (!place.left) continue;
      const near = clamp((REACH - apart(place.at, at)) / (REACH - HERE));
      const doubt = clamp((TRUSTS - place.stayed) / (TRUSTS - DOUBTS));
      most = max(most, MOST * (0.5 + 0.5 * place.grip) * near * doubt);
    }
    return most;
  }

  private mark(at: Vec3, grip: number, left = false): void {
    const old = this.places.find((place) => apart(place.at, at) < SAME);
    if (old) {
      Object.assign(old, { at, left, stayed: 0, grip: min(1, max(grip, old.grip + 0.2)) });
      return;
    }
    if (this.places.length >= KEPT) {
      const weakest = min(...this.places.map((place) => place.grip));
      this.places.splice(
        this.places.findIndex((place) => place.grip === weakest),
        1,
      );
    }
    this.places.push({ at, grip, left, stayed: 0 });
  }

  update(dt: number): void {
    if (!this.services || this.services.clock.paused) return;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    const passed = 0.2 - this.lookIn;
    this.lookIn = 0.2;
    const { eye } = this;
    this.follow(eye, passed);
    for (const place of this.places) {
      const far = apart(place.at, eye);
      if (far > LEFT) {
        if (place.stayed > VISIT) place.grip -= LEARNS;
        place.stayed = 0;
        place.left = true;
      } else if (place.left && far < REACH) place.stayed += passed;
    }
    if (this.places.some(({ grip }) => grip < FORGOTTEN))
      this.places = this.places.filter(({ grip }) => grip >= FORGOTTEN);
  }

  /** Something is after them. What they will remember is where it was closest. */
  private follow(eye: Vec3, passed: number): void {
    if (this.chase) this.chase.since += passed;
    for (const { minds, mood, far, hush } of this.looming()) {
      if (!minds || mood !== 'striking') continue;
      if (this.chase) this.chase.since = 0;
      if (far > hush[1]) continue;
      const grip = MISS + (0.95 - MISS) * (1 - far / hush[1]);
      if (grip > (this.chase?.grip ?? 0)) this.chase = { at: eye, grip, since: 0 };
    }
    if (!this.chase || this.chase.since < OVER) return;
    const { at, grip } = this.chase;
    this.chase = null;
    this.mark(at, grip);
  }

  saveProvider(): SaveSectionProvider<Saved> {
    return {
      key: 'close_calls',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({
        places: this.places.map(({ at: [x, y, z], grip, left }) => ({
          at: [round(x), round(y), round(z)],
          grip: round(grip * 100) / 100,
          left,
        })),
      }),
      restore: ({ places }) => {
        this.places = places.map((place) => ({ ...place, stayed: 0 }));
      },
      reset: () => {
        this.places = [];
      },
    };
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
