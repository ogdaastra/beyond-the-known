import type { Listening, Vec3 } from '../contracts';
import { headOf, Point } from './point';
import type { WornEars } from './worn-ears';

/** A direction, by degrees clockwise from north and degrees above the horizon. */
export function bearing(turn: number, lift: number): Vec3 {
  const [a, b] = [(turn * Math.PI) / 180, (lift * Math.PI) / 180];
  return [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)];
}

/**
 * Where the sea, the wind and the rain are heard from: six ways round the horizon, four overhead and
 * four underfoot. They stand still in the world, so turning the head turns it through them.
 */
export const stands: readonly Vec3[] = [
  ...[30, 90, 150, 210, 270, 330].map((turn) => bearing(turn, 0)),
  ...[45, 135, 225, 315].map((turn) => bearing(turn, 42)),
  ...[60, 120, 240, 300].map((turn) => bearing(turn, -38)),
];

/** Which channels of how many a recording is laid over, one copy of it in each. */
export interface Lay {
  readonly channels: readonly number[];
  readonly of: number;
}
const lay = (...channels: number[]): Lay => ({ channels, of: stands.length });

/** Ways to lie round somebody. */
export const lays = {
  /** On every side, and from above and below: a diver in open water. */
  sea: lay(5, 2, 7, 9, 10, 12),
  horizon: lay(0, 1, 2, 3, 4, 5),
  /** The whole sky and every way along the ground, so that no side of it stands out. */
  falling: lay(0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
  overhead: lay(6, 7, 8, 9),
  /** Up through the ground, or out of the deep. */
  underfoot: lay(10, 11, 12, 13, 1, 4),
} as const;
/** Two copies side by side, for something with a place of its own: see `Aim`. */
export const pair: Lay = { channels: [0, 1], of: 2 };

/** The sea and the weather stand a little in front of the music. */
const AROUND = 1.35;

/** Seconds for most of one side to go quiet, and to come back. */
const [GOES, COMES] = [0.6, 2];
/** Seconds for that to move to the other ear when the head is turned. */
const TURNS = 0.25;
/**
 * What an ear still gets of the other side when its own has gone quiet. A head stops hardly any of what
 * is low, so without this the sea on the right would go on filling the left ear.
 */
const ACROSS = 0.4;

/** What a part of the mix can use to put its sounds somewhere. */
export interface Field {
  /** One channel for each of the `stands`. */
  readonly round: AudioNode;
  /** How much is left of each side of what lies all round, from 0 to 1. Everything slides there. */
  shade(left: (way: Vec3) => number): void;
  /** What lies all round makes room, down to so much of itself. */
  recede(left: number): void;
  /** A single point. A `plain` one is only to the left or the right, which costs next to nothing. */
  point(plain?: boolean): Point;
  /** Something wide, in one direction at a time. */
  aim(): Aim;
}

/** A brook, a fall of sand, an engine under the floor: one thing, in one direction, with some width. */
export class Aim {
  readonly input: AudioNode;
  private readonly points: readonly Point[];

  constructor(context: BaseAudioContext, make: () => Point) {
    const split = context.createChannelSplitter(2);
    this.input = split;
    this.points = [0, 1].map((side) => {
      const point = make();
      point.toward(bearing(side ? 90 : 270, 0));
      split.connect(point.input, side);
      return point;
    });
  }

  /** `width` is 0 for a point, and 1 for something that is on both sides at once. */
  point([x, y, z]: Vec3, width = 0.3): void {
    const flat = Math.hypot(x, z);
    // Straight up or down, any two sides are as good as any others.
    const [ax, az] = flat > 1e-4 ? [-z / flat, x / flat] : [1, 0];
    const far = Math.hypot(x, y, z) || 1;
    for (const [i, point] of this.points.entries()) {
      const side = (i ? 1 : -1) * width;
      const ahead = (1 - width) / far;
      point.toward([x * ahead + ax * side, y * ahead, z * ahead + az * side]);
    }
  }
}

interface Bend {
  readonly type: BiquadFilterType;
  readonly hertz: number;
  readonly gain: number;
  readonly q?: number;
}

/**
 * What a browser's own ears do to a sound from all round, turned back. They lose 5 dB at 30 Hz and
 * 6 dB at 16 kHz, and add as much as 6 dB at 180 Hz. Measured over 96 directions. With this it is
 * level to within half a decibel, and only the differences between directions are left.
 */
const EARS: readonly Bend[] = [
  { type: 'lowshelf', hertz: 52, gain: 10.1 },
  { type: 'peaking', hertz: 180, gain: -2.2, q: 1.15 },
  { type: 'highshelf', hertz: 725, gain: 4.6 },
  { type: 'peaking', hertz: 14850, gain: 4.9, q: 0.62 },
];
const EARS_LEVEL = 10 ** (-3.93 / 20);

/**
 * Sony's INZONE H6 Air: a 40 mm driver with an open back. By the measurements of SoundGuys it lifts
 * the bass round 150 Hz, which hides what is far off, stands out round 7 kHz, and lets go of the very
 * lowest and of the air above 10 kHz, where up and down are heard. About two thirds of that is
 * taken back, because no two heads wear one alike.
 */
const INZONE: readonly Bend[] = [
  { type: 'peaking', hertz: 25, gain: 3, q: 1.4 },
  { type: 'peaking', hertz: 156, gain: -2.2, q: 0.5 },
  { type: 'peaking', hertz: 2940, gain: -1.2, q: 2.1 },
  { type: 'peaking', hertz: 4500, gain: 2, q: 4 },
  { type: 'peaking', hertz: 7080, gain: -3.8, q: 0.96 },
  { type: 'highshelf', hertz: 12500, gain: 2.5 },
];

/** It takes a little from everything, and this gives that back. */
const INZONE_LEVEL = 1.2;

/** A row of filters that can be laid flat. */
class Curve {
  readonly input: AudioNode;
  private readonly filters: readonly BiquadFilterNode[];

  constructor(
    context: BaseAudioContext,
    private readonly bends: readonly Bend[],
    output: AudioNode,
  ) {
    this.filters = bends.map(({ type, hertz, q }) => {
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hertz;
      if (q) filter.Q.value = q;
      return filter;
    });
    for (const [i, filter] of this.filters.entries()) filter.connect(this.filters[i + 1] ?? output);
    this.input = this.filters[0] ?? output;
  }

  set(on: boolean): void {
    for (const [i, filter] of this.filters.entries())
      filter.gain.value = on ? (this.bends[i]?.gain ?? 0) : 0;
  }
}

/**
 * Everything that has a direction. In headphones each ear is given what it would hear from there,
 * so that behind, above and below are places too. From speakers all of it is only left or right.
 */
export class Surround {
  private readonly tuning: Curve;
  private readonly tuned: GainNode;
  private readonly ears: { readonly curve: Curve; readonly level: GainNode }[] = [];
  /** All that is heard from somewhere now. */
  private readonly points = new Set<Point>();
  private readonly drop = (point: Point) => this.points.delete(point);
  private head = headOf([0, 0, 0], [0, 0, -1], [0, 1, 0]);
  private heed = 0;
  private model: PanningModelType = 'HRTF';
  /** Real ears in place of those of the browser. */
  private worn: WornEars | null = null;

  constructor(
    private readonly context: BaseAudioContext,
    output: AudioNode,
    private listening: Listening,
  ) {
    this.tuned = context.createGain();
    this.tuned.connect(output);
    this.tuning = new Curve(context, INZONE, this.tuned);
    this.listen(listening);
  }

  /** Where the whole mix goes in, on its way to the headphones. */
  get input(): AudioNode {
    return this.tuning.input;
  }

  listen(listening: Listening): void {
    this.listening = listening;
    this.model = listening === 'speakers' ? 'equalpower' : 'HRTF';
    this.tuning.set(listening === 'inzone');
    this.tuned.gain.value = this.level;
    for (const point of this.points) point.fit(this.model, this.worn);
    for (const each of this.ears) this.fit(each);
  }

  /** Changes something about all of it at once, in a moment of silence. */
  blink(change: () => void): void {
    const { gain } = this.tuned;
    gain.setTargetAtTime(0, this.context.currentTime, 0.012);
    setTimeout(() => {
      change();
      gain.setTargetAtTime(this.level, this.context.currentTime, 0.04);
    }, 60);
  }

  private get level(): number {
    return this.listening === 'inzone' ? INZONE_LEVEL : 1;
  }

  /** Hears everything through somebody's ears from now on, or through the usual ones again. */
  wear(ears: WornEars | null): void {
    this.worn = ears;
    for (const point of this.points) point.fit(this.model, ears);
  }

  /** Where the head is now, and which way it is turned. Call it with every frame. */
  turn(at: Vec3, ahead: Vec3, up: Vec3): void {
    this.head = { ...headOf(at, ahead, up), heed: this.heed };
    for (const point of this.points) point.turn(this.head);
  }

  /** How well they listen for what has a place, from 0 to 1. It counts from the next turn on. */
  attend(heed: number): void {
    this.heed = heed;
  }

  private fit({ curve, level }: { readonly curve: Curve; readonly level: GainNode }): void {
    const worn = this.listening !== 'speakers';
    curve.set(worn);
    level.gain.value = worn ? EARS_LEVEL : 1;
  }

  /** Room for sounds with a direction, in one group of the mix. */
  field(output: AudioNode): Field {
    const { context: ctx, points } = this;
    const worn = (to: AudioNode) => {
      const level = ctx.createGain();
      level.connect(to);
      const ears = { level, curve: new Curve(ctx, EARS, level) };
      this.ears.push(ears);
      this.fit(ears);
      return ears.curve.input;
    };
    const anywhere = worn(output);
    const point = (plain = false, to = plain ? output : anywhere, bare = output) => {
      const ears = plain ? null : this.worn;
      const model = plain ? null : this.model;
      const made = new Point(ctx, model, to, this.head, this.drop, ears, bare);
      points.add(made);
      return made;
    };
    const right = () => this.head.right;
    let round: GainNode | null = null;
    let back = 1;
    const sides: { readonly way: Vec3; readonly gain: AudioParam; left: number }[] = [];
    /** What lies all round, in the left ear and in the right one. */
    const each = [-1, 1].map((side) => ({ side, gain: ctx.createGain(), left: 1 }));
    const slide = (one: { left: number }, gain: AudioParam, left: number, seconds: number) => {
      if (left === one.left || (left < 1 && Math.abs(left - one.left) < 0.004)) return;
      gain.setTargetAtTime(left, ctx.currentTime, seconds);
      one.left = left;
    };
    return {
      point: (plain) => point(plain),
      aim: () => new Aim(ctx, () => point()),
      get round() {
        if (round) return round;
        const all = ctx.createGain();
        all.gain.value = AROUND * back;
        const split = ctx.createChannelSplitter(stands.length);
        all.connect(split);
        const [apart, both] = [ctx.createChannelSplitter(2), ctx.createChannelMerger(2)];
        for (const [i, { gain }] of each.entries()) {
          apart.connect(gain, i);
          gain.connect(both, 0, i);
        }
        both.connect(output);
        const around = worn(apart);
        for (const [i, way] of stands.entries()) {
          const from = point(false, around, apart);
          from.toward(way);
          split.connect(from.input, i);
          // It has a direction and no distance, so nothing else ever changes how loud it is.
          sides.push({ way, gain: from.input.gain, left: 1 });
        }
        return (round = all);
      },
      recede(left) {
        back = left;
        round?.gain.setTargetAtTime(AROUND * left, ctx.currentTime, 0.08);
      },
      shade(share) {
        for (const one of sides) {
          const left = share(one.way);
          slide(one, one.gain, left, left < one.left ? GOES : COMES);
        }
        const [x, y, z] = right();
        for (const one of each) {
          const left = Math.max(ACROSS, share([one.side * x, one.side * y, one.side * z]));
          slide(one, one.gain.gain, left, TURNS);
        }
      },
    };
  }
}
