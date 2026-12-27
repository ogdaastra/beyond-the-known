import type { Vec3 } from '../contracts';
import { Gaps, type Floor } from './gaps';
import type { Point } from './point';
import { Ways, type Heard, type Sight, type Way } from './ways';

const { abs, acos, exp, hypot, log10, max, min, sin } = Math;

/** Hertz at the top of a sound that has gone round the first slight bend. */
const TOP = 18000;
/** Octaves off the top, and decibels off all of it, for a way that turns back on itself. */
const DULL = 4.6;
const SOFT = 6.5;
/** At most so many octaves and decibels go. What is dangerous or has no body has to be heard. */
const KEPT = { octaves: 3, loss: 3.5 } as const;
const OTHERS = { octaves: 6.5, loss: 17 } as const;
/** What a cold layer takes on top of that. Of what is dangerous enough is left to know that it is there. */
const COLD = { octaves: 4.5, loss: 30 } as const;
const HEARD = { octaves: 2.5, loss: 11 } as const;

/** Rays to find a way when a sound begins, and for all that begin in one frame. */
const FIRST = 36;
const BURST = 80;
/** Rays in every frame for all that are followed, and for one of them. */
const RAYS = 7;
const EACH = 6;
/** One of them can use this many while it is looking through the land, and then nobody else does. */
const LOOKING = 14;
/** So many times as far as it carries, a sound is 24 decibels down, and nobody looks for a way for it. */
const FAINT = 16;
/** Metres round them that somebody under rock knows their way about, and as high as a roof can be. */
const LEARN = 30;
const ROOFS = 600;
/** Seconds between two looks at something in plain sight, at something that is not, and at a shut door. */
const PLAIN = 0.07;
const HIDDEN = 0.03;
const SHUT = 0.2;
/** Seconds after which land that was not there is asked for again. */
const RENEW = 2;
/** Seconds in which a sound comes most of the way to a new place, and radians a second at most. */
const EASE = 0.1;
const CATCH = 0.2;
const SWING = 4.5;

const distance = (a: Vec3, b: Vec3): number => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** What there is to know about a sound before it begins. */
export interface Manner {
  /** Metres it carries before it begins to fade, and how fast it does. */
  readonly carry: number;
  readonly rolloff?: number;
  readonly danger?: boolean;
  /** Its place was made up, to have a direction. */
  readonly loose?: boolean;
  /** Metres round it that belong to it. */
  readonly girth?: number;
  /** So low and so large that it comes through a cold layer as if there were none. */
  readonly deep?: boolean;
}

/** What stands between a sound and the ear besides rock. */
export type Between =
  | null
  /** A hull, or the surface of the sea. The sound comes straight through, but not through rock. */
  | 'skin'
  /** The walls of a room. If no door stands open, the sound comes through those. */
  | 'wall';

/** What there is to know about everything that a sound could go round. */
export interface Around {
  /** Highest ground at a place that is not above a height. */
  readonly floor: Floor;
  /** Past everything solid that does not let a sound through. */
  readonly sight: Sight;
  /** Past the land alone. */
  readonly rock: Sight;
  between(source: Vec3): Between;
  /** The doorways on the way through the rooms, open or shut. */
  readonly doors?: (ear: Vec3, source: Vec3) => readonly Vec3[];
  /** How much of a cold layer lies over the ear and under the sound, from 0 to 1. */
  veil?(source: Vec3, ear: Vec3): number;
}

/** What a way takes from a sound: octaves off its top, and decibels off all of it. */
export function toll(
  { bend, far, rock }: Pick<Heard, 'bend' | 'far' | 'rock'>,
  straight: number,
  { carry, rolloff = 1, danger, loose }: Manner,
): { readonly octaves: number; readonly loss: number } {
  const most = danger || loose ? KEPT : OTHERS;
  const octaves = DULL * (1 - exp(-bend)) + min(1, max(0, far - straight) / 45) + min(4, rock / 7);
  const fades = (metres: number) => 1 + (rolloff * (max(carry, metres) - carry)) / carry;
  const longer = 20 * log10(fades(far) / fades(straight));
  const loss = SOFT * (1 - exp(-bend / 1.1)) + min(9, rock / 4) + max(0, longer);
  return { octaves: min(most.octaves, octaves), loss: min(most.loss, loss) };
}

/** A sound that is being led to the ear. */
export class Led {
  /** Which way it is heard from, how dull it is and how soft. */
  private readonly from: [number, number, number] = [0, 0, 0];
  private octaves = 0;
  private loss = 0;
  /** What the nodes were last told. */
  private readonly at: [number, number, number] = [NaN, NaN, NaN];
  private told: readonly [octaves: number, loss: number] = [0, 0];
  private ease = EASE;
  /** It is heard from where it is, as if nobody had touched it. */
  plain = true;
  begun = false;
  wait = 0;
  between: Between = null;
  /** How much of a cold layer it has to come down through, from 0 to 1. */
  veil = 0;
  private heard: Point | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;

  constructor(
    readonly way: Way,
    readonly manner: Manner,
    /** Where it is. The way to it may end just outside whatever it is in. */
    private readonly source: [number, number, number],
  ) {}

  /** Nothing stands open, so a wall is what it comes through. */
  get walled(): boolean {
    return this.between === 'wall' && this.way.state === 'shut';
  }

  /**
   * Two nodes that do nothing at all until there is something in the way. The first makes it dull,
   * and is for the room to hear too. The second makes it soft, which the room does not.
   */
  connect(context: BaseAudioContext): readonly [dull: AudioNode, soft: AudioNode] {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    // No bump at the edge. With the edge at half the sample rate it is exactly nothing.
    filter.Q.value = -3;
    filter.frequency.automationRate = 'k-rate';
    filter.frequency.value = context.sampleRate / 2;
    const gain = context.createGain();
    filter.connect(gain);
    this.filter = filter;
    this.gain = gain;
    if (!this.plain) this.set(context.currentTime, 0);
    return [filter, gain];
  }

  /** What it is heard from is moved with it from here on. */
  place(heard: Point, ear: Vec3): void {
    this.heard = heard;
    this.point(ear);
  }

  private point(ear: Vec3): void {
    const { heard, at } = this;
    if (!heard) return;
    const to = this.where(ear);
    // Every change costs something, and nobody hears a third of a degree. In sight it is exact.
    if (!this.plain && distance(at, to) < 0.005 * distance(ear, to)) return;
    for (const k of [0, 1, 2] as const) at[k] = to[k];
    heard.place(to);
  }

  /** Where it is heard from, for whoever has to be told in words. */
  where(ear: Vec3): Vec3 {
    if (this.plain) return this.source;
    const far = distance(ear, this.source);
    const [x, y, z] = this.from;
    return [ear[0] + x * far, ear[1] + y * far, ear[2] + z * far];
  }

  /** Comes closer to what it should be. The first time it is that at once. */
  follow(ways: Ways, ear: Vec3, dt: number): void {
    const { way, from, source, manner } = this;
    const open = way.state === 'clear' || this.walled;
    const clear = open && !this.veil;
    if (clear && this.plain && this.begun) return;
    const straight = distance(ear, source);
    const heard = open ? null : ways.hear(way, ear);
    const cold = manner.danger ? HEARD : COLD;
    const turned = heard ? toll(heard, straight, manner) : { octaves: 0, loss: 0 };
    const cost = {
      octaves: turned.octaves + cold.octaves * this.veil,
      loss: turned.loss + cold.loss * this.veil,
    };
    const long = straight || 1;
    const to: Vec3 = heard?.from ?? [
      (source[0] - ear[0]) / long,
      (source[1] - ear[1]) / long,
      (source[2] - ear[2]) / long,
    ];
    if (!this.begun) {
      this.begun = true;
      this.plain = clear;
      for (const k of [0, 1, 2] as const) from[k] = to[k];
      ({ octaves: this.octaves, loss: this.loss } = cost);
      return;
    }
    if (this.plain) {
      // It has only now gone out of sight, and was exactly there until then.
      for (const k of [0, 1, 2] as const) from[k] = (source[k] - ear[k]) / long;
      this.plain = false;
    }
    // Once it is in sight it must not lag behind for as long as they walk.
    this.ease = open ? max(0, this.ease - dt * CATCH) : EASE;
    const share = this.ease ? 1 - exp(-dt / this.ease) : 1;
    const angle = acos(max(-1, min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])));
    swing(from, to, angle, min(angle * share, SWING * dt));
    this.octaves += (cost.octaves - this.octaves) * share;
    this.loss += (cost.loss - this.loss) * share;
    if (clear && angle < 0.012 && this.octaves < 0.03 && this.loss < 0.06) {
      this.plain = true;
      this.octaves = this.loss = 0;
    }
  }

  /** Tells the nodes. */
  set(now: number, seconds = 0.02, ear?: Vec3): void {
    const { filter, gain, plain, octaves, loss, told } = this;
    if (ear) this.point(ear);
    if (!filter || !gain) return;
    // The very last word has to be nothing at all.
    if (seconds && !plain && abs(octaves - told[0]) < 0.03 && abs(loss - told[1]) < 0.1) return;
    this.told = [octaves, loss];
    const hertz = plain ? filter.context.sampleRate / 2 : TOP * 2 ** -octaves;
    const level = 10 ** (-loss / 20);
    if (seconds) {
      filter.frequency.setTargetAtTime(hertz, now, seconds);
      gain.gain.setTargetAtTime(level, now, seconds);
    } else {
      filter.frequency.value = hertz;
      gain.gain.value = level;
    }
  }

  /** What makes it has moved. */
  move(to: Vec3): void {
    for (const k of [0, 1, 2] as const) {
      this.way.source[k] += to[k] - this.source[k];
      this.source[k] = to[k];
    }
  }
}

/** Turns one direction towards another by so many of the radians between them. */
function swing(from: [number, number, number], to: Vec3, angle: number, by: number): void {
  if (angle < 1e-5) return;
  // Behind and in front at once: any way round will do, and level is the least strange.
  const back = angle > 3.1;
  const goal: Vec3 = back ? [-from[2], 0, from[0]] : to;
  const whole = back ? 1.5708 : angle;
  const [a, b] = [sin(whole - by) / sin(whole), sin(by) / sin(whole)];
  for (const k of [0, 1, 2] as const) from[k] = from[k] * a + goal[k] * b;
  const long = hypot(...from) || 1;
  for (const k of [0, 1, 2] as const) from[k] /= long;
}

/**
 * Leads sounds round corners. What has rock or a wall between it and the ear is heard from the opening
 * that it comes through, and is duller and softer the more it had to turn. As soon as it can be seen
 * it is where it is, and nothing here touches it.
 */
export class Corners {
  private readonly led = new Set<Led>();
  private readonly gaps: Gaps;
  /** Round everything solid, and round the land alone. */
  private readonly all: Ways;
  private readonly land: Ways;
  private burst = BURST;
  private next = 0;
  private renewIn = RENEW;

  constructor(
    private readonly around: Around,
    random: () => number = Math.random,
  ) {
    const { floor, sight, rock } = around;
    this.gaps = new Gaps(floor, ([x, y, z]) => rock([x, y, z], [x, y + ROOFS, z]));
    this.all = new Ways(sight, this.gaps, random);
    this.land = new Ways(rock, this.gaps, random);
  }

  private map({ between }: Led): Ways {
    return between === 'skin' ? this.land : this.all;
  }

  private tend(led: Led, ear: Vec3, rays: number, closed: boolean): number {
    const { way } = led;
    led.veil = led.manner.deep ? 0 : (this.around.veil?.(way.source, ear) ?? 0);
    const between = this.around.between(way.source);
    if (between !== led.between) {
      led.between = between;
      // They have gone through a door, and what was known is about another side of it.
      if (way.state !== 'clear') this.all.drop(way);
      way.last = null;
    }
    const { doors } = this.around;
    const rooms = between === 'wall' ? () => doors?.(ear, way.source) ?? [] : null;
    return this.map(led).tend(way, ear, rays, closed && !rooms, rooms);
  }

  /** A machine hums inside of a box, and nothing gets out of that. Just over it something does. */
  private outside([x, y, z]: Vec3): Vec3 {
    for (let up = 0; up < 2; up += 0.45)
      if (this.around.sight([x, y + up, z], [x, y + up + 0.3, z]) > 0) return [x, y + up, z];
    return [x, y, z];
  }

  /** Finds out where a sound will be heard from. It is not followed until somebody says so. */
  find(source: Vec3, manner: Manner, ear: Vec3, closed: boolean): Led {
    const { girth = 1.2, loose = false, danger, carry } = manner;
    const reach = danger || loose ? Infinity : FAINT * carry;
    const way = this.all.begin(this.outside(source), girth, loose, reach);
    const led = new Led(way, manner, [...source]);
    const rays = max(4, min(FIRST, this.burst));
    this.burst += this.tend(led, ear, rays, closed) - rays;
    led.follow(this.map(led), ear, 0);
    return led;
  }

  follow(led: Led): void {
    this.led.add(led);
  }
  leave(led: Led): void {
    this.led.delete(led);
  }
  /** Something has been built, or another land lies here now. */
  clear(): void {
    this.gaps.clear();
  }

  update(dt: number, now: number, ear: Vec3, closed: boolean): void {
    this.burst = BURST;
    this.renewIn -= dt;
    if (this.renewIn < 0) {
      this.renewIn = RENEW;
      this.gaps.renew();
    }
    const all = [...this.led];
    let left = RAYS;
    // What is dangerous first, and then whoever's turn it is.
    const order = all.map((_, i) => all[(i + this.next) % all.length]);
    order.sort((a, b) => Number(b?.manner.danger ?? 0) - Number(a?.manner.danger ?? 0));
    this.next = (this.next + 1) % max(1, all.length);
    let hidden = false;
    for (const led of order) {
      if (!led) continue;
      led.wait -= dt;
      hidden ||= led.way.state !== 'clear' && !led.walled;
      if (left > 1 && led.wait <= 0) {
        const { state, search } = led.way;
        led.wait = search ? 0 : led.walled ? SHUT : state === 'round' ? HIDDEN : PLAIN;
        const rays = led.way.search ? LOOKING : min(EACH, left);
        left += this.tend(led, ear, rays, closed) - rays;
      }
      const was = led.plain;
      led.follow(this.map(led), ear, dt);
      if (!was || !led.plain) led.set(now, 0.02, ear);
    }
    // Whoever is in a cave learns their way about before there is anything to hear.
    if (closed || hidden) this.gaps.learn(ear, LEARN, 1);
  }
}
