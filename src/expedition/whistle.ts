import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Whistle,
} from '../contracts';

/** Seconds that the key is down for before it is the long one. A tap is always shorter. */
export const LONG = 0.28;
/** Whoever cannot hold a key presses it twice instead, and has this many seconds for that. */
export const TWICE = 0.42;
/** Seconds that each of them takes, with a breath in after it. Nobody whistles over themselves. */
const LASTS: Readonly<Record<Whistle, number>> = { rising: 1.15, falling: 2.5 };

/** What only the composition root can say about the explorer. */
export interface Lips {
  /** Nothing else has their mouth, their mind or their keys. */
  free(): boolean;
  /** Behind the glass of the mask. */
  masked(): boolean;
  /** Nothing is round them that would keep it in. */
  open(): boolean;
}

/**
 * Whistling. There are only two: a short one that goes up at the end, and a long one that goes down.
 * What either of them means is up to whoever hears it, and nothing here says who that was.
 */
export class Whistling implements GameSystem {
  readonly id = 'whistling';
  /** Before the breath that goes on without them (breath.ts), and after the one that they hold. */
  readonly order = SYSTEM_ORDER.gameplay + 5;
  /** Seconds that they still need their mouth for the last one. */
  busy = 0;
  private held = 0;
  /** The key has to come up before it counts again. */
  private stuck = false;
  /** Seconds left for a second press, where one was enough so far. */
  private again = 0;
  private wet = false;
  private drowning = false;
  private readonly told = new Set<string>();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly lips: Lips) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:medium-changed', ({ medium, around }) => {
        this.wet = medium === 'water' && around === undefined;
      }),
      bus.on('player:dive-changed', ({ phase }) => {
        this.drowning = phase === 'ascending';
      }),
      bus.on('save:loaded', () => {
        this.busy = this.held = this.again = 0;
        this.drowning = false;
      }),
    );
  }

  private whistle(call: Whistle): void {
    const { services, lips, told, wet: under } = this;
    if (!services) return;
    this.busy = LASTS[call];
    this.again = 0;
    const name = `whistle_${call}${lips.masked() ? '_mask' : ''}`;
    // In words the first time. After that it is known.
    const before = told.has(name);
    told.add(name);
    services.audio.play(audioCueId(before ? `${name}_on` : name));
    const { x, y, z } = services.render.camera.position;
    services.bus.emit('player:whistled', { call, position: [x, y, z], open: lips.open(), under });
  }

  update(dt: number): void {
    const { services, lips } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.busy = Math.max(0, this.busy - dt);
    const { input } = services;
    // The quickest tap has come and gone between two frames.
    const down = input.isDown('whistle') || input.wasPressed('whistle');
    const able = !this.drowning && lips.free();
    if (!able || this.busy > 0) {
      // Whatever was begun is over, and a key that is still down begins nothing by itself. Only one
      // that went down anew during the last whistle counts, from the end of it.
      this.held = this.again = 0;
      this.stuck = down && (this.stuck || !able);
      return;
    }
    if (this.again > 0) {
      this.again -= dt;
      if (down) {
        this.whistle('falling');
        this.stuck = true;
        return;
      }
      if (this.again <= 0) this.whistle('rising');
      return;
    }
    if (this.stuck) {
      this.stuck = down;
      return;
    }
    if (down) {
      this.held += dt;
      if (this.held < LONG) return;
      this.held = 0;
      this.stuck = true;
      this.whistle('falling');
    } else if (this.held > 0) {
      this.held = 0;
      // On a controller the other stick has gone in as well, and that is for their eyes.
      if (input.wasPressed('close_eyes')) return;
      if (input.once) this.again = TWICE;
      else this.whistle('rising');
    }
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
