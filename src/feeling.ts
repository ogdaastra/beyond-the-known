import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import type { Shock } from './nerves';
import type { BodyMotion } from './player/body';
import { Rumble } from './player/rumble';

const { abs, exp, hypot, max, min, sin } = Math;

/** What only the composition root can say about the explorer. */
export interface Felt {
  /** How they move, or null at the controls of something. */
  motion(): BodyMotion | null;
  /** A tool is held to the work and is running. */
  cutting(): boolean;
  /** How far a scan has got, from 0 to 1. */
  scan(): number;
  /** Their hand is on an animal. */
  strokes(): boolean;
  /** Something large that they hold on to: how its voices are called, and where in a stroke it is. */
  carrier(): { readonly voices: readonly string[]; readonly beat: number } | null;
  looming(): readonly Looming[];
  /** Behind a wall that is not theirs to feel anything through. */
  indoors(): boolean;
}

/** In the recordings of a heart its first sound comes so many seconds in, and the second after that. */
const LUB = 0.07;
const DUB = 0.26;
/** Metres in which the water that a large animal pushes aside can be felt. */
const WAKE = 26;
/** Metres a second at which it pushes as much of it as can be felt. */
const RUSHES = 9;
/** Metres from anywhere on the back of a large animal to any part of it that makes a sound. */
const BODY = 28;
/** A part of a scan for each tick. */
const NOTCH = 0.125;

/**
 * What the explorer feels, handed on to whoever holds a controller. Most of it is so faint that it is
 * only missed when it stops, because a hand soon stops believing in something that always shakes.
 */
export class Feeling implements GameSystem {
  readonly id = 'feeling';
  /** After everything that moves them, and with this frame's steps and strokes. */
  readonly order = SYSTEM_ORDER.render - 3;
  private readonly rumble: Rumble;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly counts = { steps: 0, pulls: 0, holds: 0, touches: 0 };
  /** Before the first frame nothing has happened yet. */
  private known = false;
  private scanned = 0;
  private wet = false;
  private surfaced = -Infinity;
  /** What each engine does, and what the hand has got used to. */
  private readonly engines = new Map<string, { load: number; used: number }>();
  private lookIn = 0;
  private wake = 0;
  private pushes = 0;
  private near: { readonly at: Vec3; readonly time: number } | null = null;

  constructor(private readonly felt: Felt) {
    this.rumble = new Rumble((low, high, pull) => {
      this.services?.input.shake?.(low, high, pull);
    });
  }

  init(services: GameServices): void {
    this.services = services;
    const { rumble } = this;
    this.off.push(
      services.bus.on('interaction:performed', () => {
        rumble.tap({ high: 0.22, long: 0.05 });
      }),
      services.bus.on('scanner:scan-completed', () => {
        rumble.tap({ high: 0.32, long: 0.05 });
        rumble.tap({ low: 0.16, high: 0.4, long: 0.08, wait: 0.12 });
      }),
      services.bus.on('audio:cue', ({ cue, position }) => {
        this.sings(cue, position);
        // Worst of all is to feel how slow it is.
        if (cue === 'pulse' || cue === 'pulse_on') this.beat(0, 1, 1);
        else if (cue === 'mask_lock' || cue === 'mask_unlock' || cue === 'mask_clips')
          rumble.tap({ high: 0.3, long: 0.05 });
        else if (cue === 'trap_blow' || cue === 'trap_slap')
          rumble.tap({ low: 0.6, high: 0.45, pull: 0.55, long: 0.1 });
        else if (cue === 'trap_pry') rumble.tap({ low: 0.2, high: 0.4, long: 0.06 });
        else if (cue === 'trap_strain')
          rumble.tap({ low: 0.45, high: 0.12, long: 0.4, swells: true });
        // It gets heavier the further it comes off the ground, and then it is on their back.
        else if (cue.startsWith('heft_lift'))
          rumble.tap({ low: 0.5, high: 0.1, long: 0.75, swells: true });
        else if (cue === 'drill_bind') rumble.tap({ low: 0.6, high: 0.4, long: 0.3 });
        else if (cue === 'drill_jam') rumble.tap({ low: 0.7, high: 0.35, long: 0.8, swells: true });
        else if (cue === 'drill_scrape') rumble.tap({ low: 0.15, high: 0.35, long: 0.09 });
        else if (cue === 'heft_set') rumble.tap({ low: 0.5, high: 0.2, long: 0.13, wait: 0.2 });
      }),
      services.bus.on('weather:thunder', ({ distance }) => {
        const close = max(0, 1 - 1.6 * distance);
        if (close > 0 && !this.felt.indoors())
          rumble.tap({ low: 0.5 * close, long: 1.1, swells: true });
      }),
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water' && around === undefined;
        if (wet === this.wet) return;
        this.wet = wet;
        const { elapsed } = services.clock;
        const fresh = elapsed - this.surfaced > 2;
        this.surfaced = elapsed;
        // A head that bobs in the swell goes through it all the time.
        if (!fresh) return;
        const fast = min(1, abs(this.felt.motion()?.rise ?? 0) / 8);
        if (wet) rumble.tap({ low: 0.15 + 0.5 * fast, high: 0.25 + 0.3 * fast, long: 0.32 });
        else rumble.tap({ high: 0.18, long: 0.24, swells: true });
      }),
      services.bus.on('engine:load', ({ engine, load }) => {
        const one = this.engines.get(engine);
        if (one) one.load = load;
        else this.engines.set(engine, { load, used: 0 });
      }),
      services.bus.on('save:loaded', () => {
        this.forget();
      }),
    );
  }

  /** What it says goes through its whole body, and so into both of their hands. */
  private sings(cue: string, position: Readonly<Vec3> | null): void {
    const voices = this.felt.carrier()?.voices ?? [];
    if (!position || !voices.some((voice) => cue.startsWith(voice))) return;
    const { x, y, z } = this.services?.render.camera.position ?? { x: 0, y: 0, z: 0 };
    // There may be another one of its kind about.
    if (hypot(position[0] - x, position[1] - y, position[2] - z) > BODY) return;
    const { rumble } = this;
    if (cue.endsWith('_step')) rumble.tap({ low: 0.34, high: 0.06, long: 0.12 });
    else {
      rumble.tap({ low: 0.5, high: 0.16, long: 1.1, swells: true });
      rumble.tap({ low: 0.34, high: 0.08, long: 1.8, wait: 0.9, swells: true });
    }
  }

  private forget(): void {
    this.known = false;
    this.near = null;
    this.wake = this.pushes = 0;
    this.engines.clear();
    this.rumble.quiet();
  }

  /** One beat of their heart, so many seconds from now. */
  beat(wait: number, rate: number, loud: number): void {
    if (loud < 0.05) return;
    const lub = wait + LUB / rate;
    this.rumble.tap({ low: 0.1 + 0.34 * loud, long: 0.09, wait: lub });
    this.rumble.tap({ low: 0.06 + 0.17 * loud, long: 0.08, wait: lub + DUB / rate });
  }

  /** What the rock hands on to a palm that lies on it. */
  through(what: 'beat' | 'step', loud: number): void {
    if (what === 'beat') this.rumble.tap({ low: 0.2 * loud, long: 0.3, swells: true });
    else this.rumble.tap({ low: 0.16 * loud, long: 0.09 });
  }

  /** Their chest pulls against a breath that they hold. */
  heave(strength: number): void {
    this.rumble.tap({ low: 0.12 + 0.3 * strength, long: 0.3, swells: true });
  }

  shock(what: Shock, strength: number): void {
    const { rumble } = this;
    if (what === 'roar') {
      // It is in their chest before it is anywhere else, and goes on for as long as the breath lasts.
      rumble.tap({ low: 0.95 * strength, high: 0.35 * strength, long: 0.5 });
      rumble.tap({ low: 0.7 * strength, high: 0.25 * strength, long: 1.9, swells: true });
    } else rumble.tap({ low: strength, high: 0.8 * strength, pull: 0.3 * strength, long: 0.34 });
  }

  /** A breaking wave goes over them, this hard from 0 to 1. */
  washed(hard: number): void {
    this.rumble.tap({ low: 0.35 + 0.45 * hard, high: 0.3 * hard, long: 0.7, swells: true });
  }

  /** Their own weight and their own hands. */
  private body(motion: BodyMotion): void {
    const { rumble, counts, known } = this;
    const { steps, pulls, holds, touches } = motion;
    const now = { steps, pulls, holds, touches };
    if (known) {
      const { run, wet, load, sodden } = motion;
      if (steps > counts.steps && wet < 0.5)
        rumble.tap({
          ...{ low: 0.13 + 0.14 * run + 0.16 * Math.max(load, sodden), high: 0.09 + 0.09 * run },
          long: 0.08 + 0.05 * Math.max(load, sodden),
        });
      // The water leans on their palms for as long as the pull lasts.
      if (pulls > counts.pulls) rumble.tap({ low: 0.12, high: 0.05, long: 0.42, swells: true });
      if (holds > counts.holds) rumble.tap({ low: 0.1, high: 0.26, long: 0.06 });
      if (touches > counts.touches)
        rumble.tap({
          low: 0.4 * max(0, motion.touch - 0.3),
          high: 0.16 + 0.3 * motion.touch,
          long: 0.07,
        });
      if (motion.landed > 1.5) {
        const hard = min(1, motion.landed / 13);
        rumble.tap({ low: 0.12 + 0.8 * hard, high: 0.5 * hard, long: 0.09 + 0.16 * hard });
      }
      if (motion.struck) rumble.tap({ low: 0.6, high: 0.45, pull: 0.55, long: 0.1 });
    }
    Object.assign(counts, now);
    this.known = true;
  }

  /** The nearest of the large ones, by how much water it pushes past them. */
  private pass(dt: number, now: number): void {
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.2;
      this.pushes = 0;
      let next: Looming | null = null;
      if (this.wet && !this.felt.indoors())
        for (const one of this.felt.looming())
          if (one.far < WAKE && one.far < (next?.far ?? Infinity)) next = one;
      const { near } = this;
      if (next && near) {
        const [a, b] = [next.at, near.at];
        const moved = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const speed = moved / max(0.05, now - near.time);
        // Nothing alive goes that fast, so this is another one.
        if (speed < 40) this.pushes = (1 - next.far / WAKE) ** 1.5 * min(1, speed / RUSHES);
      }
      this.near = next && { at: [...next.at], time: now };
    }
    this.wake += (this.pushes - this.wake) * (1 - exp(-2.5 * dt));
    if (this.wake < 0.02) return;
    // It comes in slow swells and not as a hum.
    this.rumble.hum(0.62 * this.wake * (0.6 + 0.4 * sin(now * 4.3) * sin(now * 1.7)));
  }

  update(dt: number): void {
    const { services, rumble, felt } = this;
    if (!services) return;
    const { clock } = services;
    if (clock.paused) {
      rumble.quiet();
      return;
    }
    const now = clock.elapsed;
    const motion = felt.motion();
    if (motion) this.body(motion);
    else this.known = false;

    for (const engine of this.engines.values()) {
      engine.used += (engine.load - engine.used) * (1 - exp(-0.7 * dt));
      // A steady motor is soon forgotten. What is felt is that it takes hold, or lets go.
      const load = 0.05 * engine.load + 0.4 * abs(engine.load - engine.used);
      if (load > 0.012) rumble.hum(load, 0.4 * load);
    }
    if (felt.cutting()) rumble.hum(0.05, 0.16 + 0.04 * sin(now * 31), 0.16);
    if (felt.strokes()) rumble.hum(0.09 * max(0, sin(now * 3.4)));
    const scan = felt.scan();
    if (scan > 0 && scan < 1 && Math.floor(scan / NOTCH) > Math.floor(this.scanned / NOTCH))
      rumble.tap({ high: 0.12 + 0.1 * scan, long: 0.045 });
    this.scanned = scan;
    const carrier = felt.carrier();
    // Its muscles pull under their palms, once in each stroke. Its own water goes with them.
    if (carrier) rumble.hum(0.02 + 0.11 * max(0, sin(carrier.beat)) ** 2);
    else this.pass(dt, now);
    rumble.update(dt);
  }

  dispose(): void {
    this.rumble.quiet();
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
