import type { WebAudio } from './audio';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import { ease } from './wildlife/sea';
import type { Strata } from './world/strata';

/** Said to somebody who is being chased. */
export const TIP = 'Cold layer below. Dive to lose it.';

/** Metres under the layer in which all of it counts, at which that has worn off, and what is left. */
const [CLOSE, WORN, LEFT] = [8, 36, 0.35];
/** Metres to get through it. */
const THROUGH = 2.6;
/** Seconds between two looks, and between two times that somebody is told what happened. */
const LOOK = 0.2;
const MENTIONED = 120;
/** So little is no layer, and so much of one hides somebody well. */
const NONE = 0.08;
const HIDES = 0.8;
/** Whatever is minded from less than this many metres is a fright, and not a chase. */
const LARGE = 20;
/** Metres that somebody would dive in a hurry, and that they need under the layer. */
const [NEAR, UNDER] = [27, 4];
/** Seconds without anything after them until the next chase is another one. */
const OVER = 8;

/**
 * Water that is suddenly colder, somewhere on the way down. What is above it can't be heard from below
 * and can't hear anybody there either. The bracelet knows of the next one, and says so when it matters.
 */
export class ColdLayer implements GameSystem {
  readonly id = 'cold-layer';
  /** Before anything is mixed. */
  readonly order = SYSTEM_ORDER.audio - 1;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private lookIn = 0;
  private now = 0;
  private under = false;
  private told = -Infinity;
  private advised = false;
  private calm = 0;
  private vessel: { readonly rated: number } | null = null;

  constructor(
    private readonly audio: Pick<WebAudio, 'lid' | 'remark'>,
    private readonly strata: Pick<Strata, 'next'>,
    private readonly about: {
      looming(): readonly Looming[];
      /** In the open sea, or in something that swims there. */
      out(at: Vec3): boolean;
    },
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('vehicle:instruments', (now) => {
        this.vessel = now;
      }),
      services.bus.on('save:loaded', () => {
        this.under = this.advised = false;
        this.calm = 0;
      }),
    );
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.now += dt;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK;
    const eye: Vec3 = services.render.camera.position.toArray();
    const out = services.world.sampleWater(eye).submerged && this.about.out(eye);
    this.listen(eye, out);
    this.advise(eye, out, services);
  }

  private listen(eye: Vec3, out: boolean): void {
    const over = out ? this.strata.next(eye, 'above') : null;
    const down = over ? over.y - eye[1] : 0;
    const wears = 1 - (1 - LEFT) * ease(down, CLOSE, WORN);
    const much = over ? over.much * ease(down, 0, THROUGH) * wears : 0;
    this.audio.lid({ y: over?.y ?? Infinity, much });
    if (much < NONE) this.under = false;
    if (much < HIDES || this.under) return;
    this.under = true;
    if (this.now - this.told < MENTIONED) return;
    this.told = this.now;
    this.audio.remark('The water turns cold. Everything above goes quiet.');
  }

  /** Only once in each chase, and only if it would really help. */
  private advise(eye: Vec3, out: boolean, { bus, survival }: GameServices): void {
    const after = this.about
      .looming()
      .filter(
        ({ minds, hush, mood }) =>
          minds && hush[0] > LARGE && (mood === 'warning' || mood === 'striking'),
      );
    this.calm = after.length ? 0 : this.calm + LOOK;
    if (this.calm > OVER) this.advised = false;
    if (!after.length || this.advised || !out) return;
    const cold = this.strata.next(eye, 'below');
    if (!cold || cold.much < HIDES || eye[1] - cold.y > NEAR) return;
    // One that comes from below is already on the other side of it.
    if (after.some(({ at }) => at[1] < cold.y)) return;
    const bears = this.vessel?.rated ?? survival?.rated ?? Infinity;
    if (UNDER - cold.y > bears) return;
    this.advised = true;
    bus.emit('water:cold-layer', { metres: Math.round(eye[1] - cold.y) });
    bus.emit('ui:notification', { kind: 'system', text: TIP });
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.audio.lid({ y: Infinity, much: 0 });
    this.services = null;
  }
}
