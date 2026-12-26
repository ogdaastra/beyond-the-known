import type { Listening, Vec3 } from '../contracts';

/** So far off that a step this way or that does not change where it is heard from. */
const FAR = 1e5;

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

/** What a part of the mix can use to put its sounds somewhere. */
export interface Field {
  /** One channel for each of the `stands`. */
  readonly round: AudioNode;
  /** A single point. Its sound is on the way as soon as something is connected to it. */
  point(): PannerNode;
  /** Something wide, in one direction at a time. */
  aim(): Aim;
}

/** Puts a point in a direction, at no distance: it is as loud from everywhere. */
export function toward(panner: PannerNode, [x, y, z]: Vec3): void {
  panner.rolloffFactor = 0;
  panner.positionX.value = x * FAR;
  panner.positionY.value = y * FAR;
  panner.positionZ.value = z * FAR;
}

/** A brook, a fall of sand, an engine under the floor: one thing, in one direction, with some width. */
export class Aim {
  readonly input: AudioNode;
  private readonly points: readonly PannerNode[];

  constructor(
    private readonly context: BaseAudioContext,
    make: () => PannerNode,
  ) {
    const split = context.createChannelSplitter(2);
    this.input = split;
    this.points = [0, 1].map((side) => {
      const panner = make();
      toward(panner, bearing(side ? 90 : 270, 0));
      split.connect(panner, side);
      return panner;
    });
  }

  /** `width` is 0 for a point, and 1 for something that is on both sides at once. */
  point([x, y, z]: Vec3, width = 0.3, seconds = 0.1): void {
    const flat = Math.hypot(x, z);
    // Straight up or down, any two sides are as good as any others.
    const [ax, az] = flat > 1e-4 ? [-z / flat, x / flat] : [1, 0];
    const far = Math.hypot(x, y, z) || 1;
    const now = this.context.currentTime;
    for (const [i, panner] of this.points.entries()) {
      const side = (i ? 1 : -1) * width;
      const ahead = (1 - width) / far;
      const to = [x * ahead + ax * side, y * ahead, z * ahead + az * side] as const;
      panner.positionX.setTargetAtTime(to[0] * FAR, now, seconds);
      panner.positionY.setTargetAtTime(to[1] * FAR, now, seconds);
      panner.positionZ.setTargetAtTime(to[2] * FAR, now, seconds);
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
  /** Points that are never put away. */
  private readonly standing: PannerNode[] = [];
  private model: PanningModelType = 'HRTF';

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
    this.tuned.gain.value = listening === 'inzone' ? INZONE_LEVEL : 1;
    for (const panner of this.standing) panner.panningModel = this.model;
    for (const each of this.ears) this.fit(each);
  }

  private fit({ curve, level }: { readonly curve: Curve; readonly level: GainNode }): void {
    const worn = this.listening !== 'speakers';
    curve.set(worn);
    level.gain.value = worn ? EARS_LEVEL : 1;
  }

  /** Room for sounds with a direction, in one group of the mix. */
  field(output: AudioNode): Field {
    const { context: ctx, standing } = this;
    const level = ctx.createGain();
    level.connect(output);
    const ears = { level, curve: new Curve(ctx, EARS, level) };
    this.ears.push(ears);
    this.fit(ears);
    const point = () => {
      const panner = ctx.createPanner();
      panner.panningModel = this.model;
      panner.connect(ears.curve.input);
      return panner;
    };
    const stay = () => {
      const panner = point();
      standing.push(panner);
      return panner;
    };
    let round: AudioNode | null = null;
    return {
      point,
      aim: () => new Aim(ctx, stay),
      get round() {
        if (round) return round;
        const all = ctx.createGain();
        all.gain.value = AROUND;
        const split = ctx.createChannelSplitter(stands.length);
        all.connect(split);
        for (const [i, way] of stands.entries()) {
          const panner = stay();
          toward(panner, way);
          split.connect(panner, i);
        }
        return (round = all);
      },
    };
  }
}
