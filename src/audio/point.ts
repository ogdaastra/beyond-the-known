import type { Vec3 } from '../contracts';
import { closeness, PARTS, REACH, WARMTH, warmth } from './closeness';
import type { Seat, WornEars } from './worn-ears';

/** Where somebody's ears are, and which way they face. */
export interface Head {
  readonly at: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  /** How well they listen for what is far off, from 0 to 1: with their eyes shut, that is. */
  readonly heed?: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = ([x, y, z]: Vec3): Vec3 => {
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
};

export function headOf(at: Vec3, forward: Vec3, top: Vec3): Head {
  const ahead = unit(forward);
  const right = unit(cross(ahead, top));
  return { at, ahead, right, up: cross(right, ahead) };
}

/** A sound this little out of its direction is left there. Nobody can tell two degrees. */
const SAME = Math.cos((2 * Math.PI) / 180);
/** Seconds that sound takes from the middle of a head to an ear, in the ears that browsers have. */
const EAR = 0.00026;
/** Seconds that everything is held up, so that an ear can also hear something sooner. */
const HELD = 0.001;
/** Seconds for the ears to follow a head that turns. */
const FOLLOWS = 0.02;

/** How much later than the middle of the head each ear hears a sound from there, left and then right. */
export function lateness([x, y, z]: Vec3): Both {
  const right = x / (Math.hypot(x, y, z) || 1);
  // Straight to the ear on its own side, and round the head to the other.
  const late = (side: number) => EAR * (side > 0 ? -side : Math.asin(Math.min(1, -side)));
  return [late(-right), late(right)];
}

/** Seconds that a panner has to itself after it was turned, and to take over from the other one. */
const SETTLES = 0.034;
const TAKES_OVER = 0.04;
/** Seconds for a new distance to be heard. */
const NEARS = 0.03;

/**
 * Of what a distance takes from a sound, somebody who listens for it hears a third of the decibels. What
 * is right beside them is as loud as ever.
 */
const REACHES = 0.65;
/** What they turn to comes forward, and what is behind them goes back, so that they know when they face it. */
const [FACED, BEHIND] = [1.35, 0.55];
/** How narrow that is. */
const NARROW = 2.5;

/** How loud something is for somebody who listens that well, by what is left of it over the distance. */
export function heeded(level: number, cosine: number, heed: number): number {
  if (!heed) return level;
  const faced = BEHIND + (FACED - BEHIND) * ((1 + cosine) / 2) ** NARROW;
  return level ** (1 - REACHES * heed) * (1 + (faced - 1) * heed);
}

type Both = readonly [left: number, right: number];

/** Metres at which something that was close is not any more. A little further off than where it began. */
const LEAVES = 1.15 * REACH;
/** Metres to something that has no distance. */
const NOWHERE = 100;

/** What closeness adds to one way of hearing a sound. Whatever is further off has none of these. */
interface Near {
  readonly warm: BiquadFilterNode;
  readonly ears: readonly { readonly high: BiquadFilterNode; readonly level: GainNode }[];
}

/** One way of hearing a sound: a panner, and how much each ear's share of it is held up. */
interface Side {
  /** Shut, nothing goes in, and a panner with nothing in it costs nothing. */
  readonly feed: GainNode;
  readonly panner: PannerNode;
  /** Two of them, unless both ears hear everything at once. */
  readonly holds: readonly DelayNode[];
  readonly fade: GainNode;
  readonly nodes: readonly AudioNode[];
  readonly near: Near | null;
  way: Vec3;
  /** Whole samples. Anything in between takes the edge off a sound. */
  late: Both;
}

/**
 * One place that sound comes from. A browser's own ears crackle whenever a direction changes while
 * something is heard through them: each turn of the head breaks the wave in every sound there is, and
 * a splash full of that sounds crushed. So here no panner is ever turned while anybody hears it. There are
 * two. The one that is silent is turned to where the sound is now, and then takes over from the other.
 *
 * Each ear hears a sound from a new direction a little sooner or later. If both panners were heard like
 * that while one takes over, they would wipe out part of each other, a dozen times in every second of
 * a turn: wind and surf chopped to pieces. So behind each panner both ears are held up until they hear
 * it when they would from where the sound is at this moment, which slides.
 */
export class Point {
  /** What is connected here comes from there. */
  readonly input: GainNode;
  /** Metres within which it is as loud as it gets, and how fast it fades beyond them. */
  refDistance = 1;
  rolloffFactor = 1;
  private readonly sides: Side[] = [];
  private live = 0;
  private position: Vec3 | null = null;
  /** For something with a direction and no distance. */
  private direction: Vec3 = [0, 0, -1];
  private path: ((now: number) => Vec3) | null = null;
  private level = 1;
  private busyUntil = 0;
  /** Samples by which each ear should be late, by which it is, and when that was so. */
  private aimed: Both = [0, 0];
  private slid: Both = [0, 0];
  private since = 0;
  private begun = false;
  /** Its place among what is heard through real ears, and where it was last said to be. */
  private seat: Seat | null = null;
  private said: readonly [way: Vec3, far: number] | null = null;

  constructor(
    private readonly context: BaseAudioContext,
    /** Null for one that stays left and right, whatever the others are. */
    private model: PanningModelType | null,
    private readonly output: AudioNode,
    private head: Head,
    private readonly dropped: (point: Point) => void,
    /** Somebody's ears in place of the browser's own, and where what they hear goes. */
    private ears: WornEars | null = null,
    private readonly bare: AudioNode = output,
  ) {
    this.input = context.createGain();
  }

  /** Metres in the world. */
  place(position: Vec3): void {
    this.position = position;
    this.path = null;
    this.look();
  }

  /** A direction, from no distance: it is as loud from everywhere. */
  toward(direction: Vec3): void {
    this.direction = direction;
    this.position = this.path = null;
    this.look();
  }

  /** Something that goes by: where it is at each moment of the audio clock. */
  along(path: (now: number) => Vec3): void {
    this.path = path;
    this.look();
  }

  /** The head has moved, or may have. Call it with every frame. */
  turn(head: Head): void {
    this.head = head;
    this.look();
  }

  fit(model: PanningModelType, ears: WornEars | null = null): void {
    if (!this.model) return;
    const other = ears !== this.ears || (!!ears && model !== this.model);
    this.model = model;
    this.aimed = this.slid = [0, 0];
    if (other) {
      this.input.disconnect();
      this.leave();
      this.ears = ears;
      for (const side of this.sides.splice(0)) this.undo(side);
      this.live = this.busyUntil = 0;
    }
    for (const side of this.sides) {
      side.panner.panningModel = model;
      side.late = this.late(side.way);
      this.follow(side, this.context.currentTime);
    }
    this.look();
  }

  drop(): void {
    this.input.disconnect();
    this.leave();
    for (const side of this.sides) this.undo(side);
    this.dropped(this);
  }

  private undo({ nodes }: Side): void {
    for (const node of nodes) node.disconnect();
  }

  private leave(): void {
    this.seat?.leave();
    this.seat = this.said = null;
  }

  /** Through somebody's ears, if they have any to spare. */
  private sit(way: Vec3, far: number): boolean {
    const { ears, model, said } = this;
    if (!ears || model !== 'HRTF') return false;
    if (!this.seat) {
      // Whatever began without one goes on without one.
      if (this.sides.length) return false;
      this.seat = ears.seat(this.bare);
      if (!this.seat) return false;
      this.input.connect(this.seat.node, 0, this.seat.input);
    }
    const near = Math.min(far, LEAVES);
    if (said && dot(said[0], way) > 0.99999 && Math.abs(said[1] - near) < 0.004) return true;
    this.said = [way, near];
    this.seat.aim(way, near);
    return true;
  }

  private look(): void {
    const { context, head, sides } = this;
    const now = context.currentTime;
    if (this.path) this.position = this.path(now);
    const { position } = this;
    const from: Vec3 = position
      ? [position[0] - head.at[0], position[1] - head.at[1], position[2] - head.at[2]]
      : this.direction;
    const seen = unit([dot(from, head.right), dot(from, head.up), -dot(from, head.ahead)]);
    const far = position ? Math.hypot(...from) : NOWHERE;
    if (position) this.carry(far, -seen[2], now);
    this.begun = true;
    // Right between the ears it has no direction, and ahead is as good as any.
    const way: Vec3 = dot(seen, seen) > 0.5 ? seen : [0, 0, -1];
    if (this.sit(way, far)) return;
    this.slide(way, now);
    const live = sides[this.live];
    if (!live) {
      sides.push(this.side(way, 1, this.model === 'HRTF' && far < REACH ? far : null));
      return;
    }
    const close = this.model === 'HRTF' && far < (live.near ? LEAVES : REACH);
    for (const { near } of sides) if (near) this.approach(near, way, far, now);
    if (now < this.busyUntil || (dot(live.way, way) > SAME && !!live.near === close)) return;
    const next = 1 - this.live;
    let other = sides[next];
    if (other && !!other.near !== close) {
      // Nobody hears that one now, so it can be made anew.
      this.input.disconnect(other.feed);
      this.undo(other);
      other = undefined;
    }
    other ??= this.side(way, 0, close ? far : null);
    sides[next] = other;
    this.aim(other, way, now);
    const [begins, ends] = [now + SETTLES, now + SETTLES + TAKES_OVER];
    other.feed.gain.setValueAtTime(1, now);
    for (const [{ fade }, to] of [
      [other, 1],
      [live, 0],
    ] as const) {
      fade.gain.setValueAtTime(1 - to, begins);
      fade.gain.linearRampToValueAtTime(to, ends);
    }
    live.feed.gain.setValueAtTime(0, ends);
    this.live = next;
    this.busyUntil = ends;
  }

  /** Lets both ears follow to when they would hear something from there. */
  private slide(way: Vec3, now: number): void {
    const { aimed, slid, sides } = this;
    const left = Math.exp((this.since - now) / FOLLOWS);
    const to = this.late(way);
    const by = (ear: 0 | 1) => aimed[ear] + (slid[ear] - aimed[ear]) * left;
    this.slid = sides.length ? [by(0), by(1)] : to;
    this.since = now;
    if (to[0] === aimed[0] && to[1] === aimed[1]) return;
    this.aimed = to;
    for (const [i, side] of sides.entries())
      if (i === this.live || now < this.busyUntil) this.follow(side, now);
  }

  private follow({ holds, late }: Side, now: number): void {
    for (const [i, { delayTime }] of holds.entries())
      delayTime.setTargetAtTime(this.hold(this.aimed, late, i as 0 | 1), now, FOLLOWS);
  }

  /** Seconds that an ear has to wait for what comes out of a panner. */
  private hold(wanted: Both, late: Both, ear: 0 | 1): number {
    return HELD + (wanted[ear] - late[ear]) / this.context.sampleRate;
  }

  /** As a panner would by itself, but without a step in it. */
  private carry(far: number, ahead: number, now: number): void {
    const { refDistance: near, rolloffFactor, input, head } = this;
    const left = near / (near + rolloffFactor * (Math.max(far, near) - near));
    const level = heeded(left, ahead, head.heed ?? 0);
    if (!this.begun) input.gain.value = level;
    else if (Math.abs(level - this.level) < 0.003 * this.level) return;
    else input.gain.setTargetAtTime(level, now, NEARS);
    this.level = level;
  }

  /** Samples by which each ear is late. Only ears with a head between them ever are. */
  private late(way: Vec3): Both {
    if (this.model !== 'HRTF') return [0, 0];
    const [left, right] = lateness(way);
    const { sampleRate } = this.context;
    return [Math.round(left * sampleRate), Math.round(right * sampleRate)];
  }

  private aim(side: Side, way: Vec3, now: number): void {
    side.way = way;
    side.late = this.late(way);
    for (const [i, { delayTime }] of side.holds.entries())
      delayTime.setValueAtTime(this.hold(this.slid, side.late, i as 0 | 1), now);
    this.follow(side, now);
    const { positionX, positionY, positionZ } = side.panner;
    [positionX.value, positionY.value, positionZ.value] = way;
  }

  /** Follows something that is close. At arm's length there is nothing left of all this. */
  private approach({ warm, ears }: Near, [x]: Vec3, far: number, now: number | null): void {
    const to = (param: AudioParam, value: number) => {
      if (now === null) param.value = value;
      else param.setTargetAtTime(value, now, NEARS);
    };
    to(warm.gain, warmth(far));
    for (const [i, { high, level }] of ears.entries()) {
      const close = closeness(far, i ? x : -x);
      to(high.gain, close.high - close.low);
      to(level.gain, 10 ** (close.low / 20));
    }
  }

  private near(way: Vec3, far: number): Near {
    const { context } = this;
    const shelf = (type: BiquadFilterType, hertz: number) => {
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hertz;
      return filter;
    };
    const ears = [0, 1].map(() => {
      const [high, level] = [shelf('highshelf', PARTS), context.createGain()];
      high.connect(level);
      return { high, level };
    });
    const near = { warm: shelf('lowshelf', WARMTH), ears };
    this.approach(near, way, far, null);
    return near;
  }

  /** `far` is null for everything that is not close. */
  private side(way: Vec3, open: 0 | 1, far: number | null): Side {
    const { context, input, output, model } = this;
    const [feed, fade] = [context.createGain(), context.createGain()];
    feed.gain.value = fade.gain.value = open;
    const panner = context.createPanner();
    panner.panningModel = model ?? 'equalpower';
    panner.rolloffFactor = 0;
    [panner.positionX.value, panner.positionY.value, panner.positionZ.value] = way;
    input.connect(feed);
    const near = far === null ? null : this.near(way, far);
    feed.connect(near?.warm ?? panner);
    near?.warm.connect(panner);
    fade.connect(output);
    const nodes: AudioNode[] = [feed, panner, fade];
    if (near) nodes.push(near.warm, ...near.ears.flatMap(({ high, level }) => [high, level]));
    const holds: DelayNode[] = [];
    if (model) {
      const [split, both] = [context.createChannelSplitter(2), context.createChannelMerger(2)];
      panner.connect(split);
      both.connect(fade);
      nodes.push(split, both);
      for (const ear of [0, 1]) {
        const delay = context.createDelay(2 * HELD);
        delay.delayTime.value = HELD;
        split.connect(delay, ear);
        const close = near?.ears[ear];
        if (close) delay.connect(close.high);
        (close?.level ?? delay).connect(both, 0, ear);
        holds.push(delay);
        nodes.push(delay);
      }
    } else panner.connect(fade);
    return { feed, panner, holds, fade, nodes, near, way, late: this.late(way) };
  }
}
