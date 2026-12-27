import {
  SYSTEM_ORDER,
  WHISTLES,
  audioCueId,
  type Call,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Whistle,
} from '../contracts';

/** Seconds that the key is down for before it is the long one. A tap is always shorter. */
export const LONG = 0.28;
/** Whoever cannot hold a key presses it twice instead, and has this many seconds for that. */
export const TWICE = 0.42;
/** Seconds that each of them can be heard for. The next one begins no sooner. */
const LASTS: Readonly<Record<Whistle, number>> = { rising: 0.95, falling: 2.35 };
/** Seconds of silence after which they have said all that they wanted to. */
export const DONE = 0.75;
/** Seconds after one in which a microphone may still pick that one up from the headphones. */
const ECHO = 0.5;
/** No row is longer than this. */
const MOST = 3;

/** What a row of them amounts to. One that means nothing is only as good as its last. */
const read = (row: readonly Whistle[]): Call => {
  const said = row.join();
  const known = (Object.keys(WHISTLES) as Call[]).find((call) => WHISTLES[call].join() === said);
  return known ?? row.at(-1) ?? 'rising';
};
/** Nothing that could follow would make anything else of it. */
const whole = (row: readonly Whistle[]) =>
  row.length >= MOST || (row.length > 1 && row.includes('falling'));

/** What only the composition root can say about the explorer. */
export interface Lips {
  /** Nothing else has their mouth, their mind or their keys. */
  free(): boolean;
  /** Behind the glass of the mask. */
  masked(): boolean;
  /** Nothing is round them that would keep it in. */
  open(): boolean;
  /** They are whistling into a real microphone just now. */
  blowing?(): boolean;
}

/**
 * Whistling. There are only two: a short one that goes up at the end, and a long one that goes down.
 * Up to three of them in a row are one call. Keys may be quicker than a mouth is: whatever is pressed
 * during one whistle comes after it. What any of them means is up to whoever hears it, and nothing here says who that was.
 */
export class Whistling implements GameSystem {
  readonly id = 'whistling';
  /** Before the breath that goes on without them (breath.ts), and after the one that they hold. */
  readonly order = SYSTEM_ORDER.gameplay + 5;
  /** Seconds that the last one still takes. */
  busy = 0;
  /** What has been whistled of this row, and what is still to come. */
  private readonly row: Whistle[] = [];
  private readonly next: Whistle[] = [];
  private silent = 0;
  private echo = 0;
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
        this.busy = this.held = this.again = this.echo = 0;
        this.row.length = this.next.length = 0;
        this.drowning = false;
      }),
    );
  }

  /**
   * One that has just come from their own lips, through a microphone. It is over already, and they have
   * heard it, so it isn't played.
   */
  blown(call: Whistle): void {
    const { services, row, next } = this;
    if (!services || services.clock.paused || this.drowning || !this.lips.free()) return;
    if (this.echo > 0 || row.length + next.length >= MOST) return;
    this.tell(call);
  }

  /** Whatever they let out now goes into the water. */
  get under(): boolean {
    return this.wet;
  }

  private whistle(call: Whistle): void {
    const { services, lips, told } = this;
    if (!services) return;
    this.busy = LASTS[call];
    this.echo = this.busy + ECHO;
    const name = `whistle_${call}${lips.masked() ? '_mask' : ''}`;
    // In words the first time. After that it is known.
    const before = told.has(name);
    told.add(name);
    services.audio.play(audioCueId(before ? `${name}_on` : name));
    this.tell(call);
  }

  private tell(call: Whistle): void {
    const { services, lips, wet: under } = this;
    if (!services) return;
    this.silent = 0;
    this.row.push(call);
    const { x, y, z } = services.render.camera.position;
    services.bus.emit('player:whistled', { call, position: [x, y, z], open: lips.open(), under });
  }

  /** That was all of it, and now it can be answered. */
  private say(): void {
    const { services, lips, row, wet: under } = this;
    const call = read(row);
    row.length = 0;
    if (!services) return;
    const { x, y, z } = services.render.camera.position;
    services.bus.emit('player:called', { call, position: [x, y, z], open: lips.open(), under });
  }

  /** What the key has just asked for, if it is clear by now. */
  private asked(dt: number, input: GameServices['input']): Whistle | null {
    // The quickest tap has come and gone between two frames.
    const down = input.isDown('whistle') || input.wasPressed('whistle');
    if (this.drowning || !this.lips.free()) {
      // Whatever was begun is over, and a key that is still down begins nothing by itself.
      this.held = this.again = this.next.length = 0;
      this.stuck = down;
      return null;
    }
    if (this.again > 0) {
      this.again -= dt;
      if (down) {
        this.again = 0;
        this.stuck = true;
        return 'falling';
      }
      return this.again <= 0 ? 'rising' : null;
    }
    if (this.stuck) {
      this.stuck = down;
      return null;
    }
    if (down) {
      this.held += dt;
      if (this.held < LONG) return null;
      this.held = 0;
      this.stuck = true;
      return 'falling';
    }
    if (this.held <= 0) return null;
    this.held = 0;
    // On a controller the other stick has gone in as well, and that is for their eyes.
    if (input.wasPressed('close_eyes')) return null;
    if (!input.once) return 'rising';
    this.again = TWICE;
    return null;
  }

  update(dt: number): void {
    const { services, row, next } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.echo = Math.max(0, this.echo - dt);
    const over = this.busy <= dt;
    this.busy = Math.max(0, this.busy - dt);
    const asked = this.asked(dt, services.input);
    if (asked && row.length + next.length < MOST) next.push(asked);
    if (!over) return;
    if (whole(row)) this.say();
    const now = next.shift();
    if (now) {
      this.whistle(now);
      return;
    }
    // A key that is down may still become a part of it.
    if (!row.length || this.held > 0 || this.again > 0 || this.lips.blowing?.()) return;
    this.silent += dt;
    if (this.silent >= DONE) this.say();
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
