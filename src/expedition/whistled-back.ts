import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  WHISTLES,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
  type Call,
} from '../contracts';

/** So many whistles, in so many seconds, before anything thinks of answering in kind. */
const OFTEN = 3;
const WITHIN = 150;
/** How likely it is then, each time. */
const LUCK = 0.3;
/** Seconds until it can happen again, and before it happens at all. */
const SELDOM = 900;
const FIRST = 240;
/** How dark it has to be, and the metres down at which it always is. */
const DUSK = 0.25;
const DEEP = 60;
/** Seconds that it lets go by first, and then once more for whoever is not put off by that. */
const WAITS = [5, 11] as const;
const AGAIN = [2.6, 4.2] as const;
/** Seconds that somebody has to try it again in. */
const DARES = 22;
/** Metres behind them that it is, and how much nearer the second time. */
const FAR = 36;
const NEARER = 21;
/** Hertz that so much water leaves of it. */
const DULL = 1500;

const between = ([low, high]: readonly [number, number], luck: number) => low + (high - low) * luck;

/**
 * It is their own whistle, a little too slow, and it comes from behind. Only in the dark, only for
 * somebody who has whistled more than once, and nobody is there. Whoever whistles again gets an answer
 * from closer by, and then never another word.
 */
export class WhistledBack implements GameSystem {
  readonly id = 'whistled-back';
  readonly order = SYSTEM_ORDER.gameplay + 6;
  private heard: number[] = [];
  private time = 0;
  private silent = FIRST;
  /** What it will say, when, and whether that is the last of it. */
  private due: {
    readonly call: Call;
    readonly at: number;
    readonly last: boolean;
    /** How many of a row it has whistled already, and from where. */
    readonly done?: number;
    readonly place?: Vec3;
  } | null = null;
  /** Until when somebody can try it again. */
  private open = 0;
  private services: GameServices | null = null;
  private readonly told = new Set<string>();
  private readonly off: Unsubscribe[] = [];
  private readonly gaze = new Vector3();

  constructor(
    /** Where somebody already is, or null while nobody has to be anywhere. */
    private readonly from: () => Vec3 | null = () => null,
    private readonly luck: () => number = Math.random,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:called', ({ call, open, under, position }) => {
        if (open && under) this.listen(call, position[1]);
      }),
      bus.on('save:loaded', () => {
        this.heard = [];
        this.due = null;
        this.open = 0;
        this.silent = this.time + FIRST;
      }),
    );
  }

  private listen(call: Call, height: number): void {
    const { time, services } = this;
    if (this.due) return;
    if (time < this.open) {
      this.open = 0;
      this.due = { call, at: time + between(AGAIN, this.luck()), last: true };
      return;
    }
    const dark = height < -DEEP || (services?.sky?.daylight ?? 1) < DUSK;
    this.heard = [...this.heard.filter((at) => time - at < WITHIN), time];
    if (!dark || time < this.silent || this.heard.length < OFTEN || this.luck() > LUCK) return;
    this.due = { call, at: time + between(WAITS, this.luck()), last: false };
    this.silent = time + SELDOM;
    this.heard = [];
  }

  /** Behind them and to one side, over the bed and under the waves. Null where there is no room. */
  private behind({ render, world }: GameServices, metres: number): Vec3 | null {
    const { camera } = render;
    const { x, y, z } = camera.position;
    camera.getWorldDirection(this.gaze);
    const turn = Math.atan2(-this.gaze.x, -this.gaze.z) + (this.luck() - 0.5) * 1.1;
    const at: [number, number, number] = [
      x + Math.sin(turn) * metres,
      Math.min(y - 1.5, -1.5),
      z + Math.cos(turn) * metres,
    ];
    const bed = world.heightAt(at[0], at[2], y + 6);
    if (bed !== null) at[1] = Math.max(at[1], bed + 1);
    return at[1] < -0.5 ? at : null;
  }

  update(dt: number): void {
    const { services, due } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.time += dt;
    if (!due || this.time < due.at) return;
    this.due = null;
    const { call, last, done = 0 } = due;
    const at = due.place ?? this.from() ?? this.behind(services, last ? NEARER : FAR);
    if (!at) return;
    const row = WHISTLES[call];
    const rises = row[done] === 'rising';
    if (done + 1 < row.length)
      this.due = { call, last, at: this.time + (rises ? 1.3 : 2.9), done: done + 1, place: at };
    const name = rises ? 'whistle_back' : 'whistle_back_low';
    const before = this.told.has(name);
    this.told.add(name);
    services.audio.play(audioCueId(before ? `${name}_on` : name), { position: at, dull: DULL });
    if (!last) this.open = this.time + DARES;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
