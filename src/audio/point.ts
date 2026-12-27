import type { Vec3 } from '../contracts';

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

interface Side {
  /** Shut, nothing goes in, and a panner with nothing in it costs nothing. */
  readonly feed: GainNode;
  readonly panner: PannerNode;
  readonly fade: GainNode;
  way: Vec3;
}

/**
 * One place that sound comes from. A browser's own ears crackle whenever a direction changes while
 * something is heard through them: each turn of the head breaks the wave in every sound there is, and
 * a splash full of that sounds crushed. So here no panner is ever turned while anybody hears it. There are
 * two. The one that is silent is turned to where the sound is now, and then takes over from the other.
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

  constructor(
    private readonly context: BaseAudioContext,
    /** Null for one that stays left and right, whatever the others are. */
    private model: PanningModelType | null,
    private readonly output: AudioNode,
    private head: Head,
    private readonly dropped: (point: Point) => void,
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

  fit(model: PanningModelType): void {
    if (!this.model) return;
    this.model = model;
    for (const { panner } of this.sides) panner.panningModel = model;
  }

  drop(): void {
    this.input.disconnect();
    for (const { feed, panner, fade } of this.sides)
      for (const node of [feed, panner, fade]) node.disconnect();
    this.dropped(this);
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
    if (position) this.carry(Math.hypot(...from), -seen[2], now);
    // Right between the ears it has no direction, and ahead is as good as any.
    const way: Vec3 = dot(seen, seen) > 0.5 ? seen : [0, 0, -1];
    const live = sides[this.live];
    if (!live) {
      sides.push(this.side(way, 1));
      return;
    }
    if (now < this.busyUntil || dot(live.way, way) > SAME) return;
    const next = 1 - this.live;
    const other = (sides[next] ??= this.side(way, 0));
    this.aim(other, way);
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

  /** As a panner would by itself, but without a step in it. */
  private carry(far: number, ahead: number, now: number): void {
    const { refDistance: near, rolloffFactor, input, head } = this;
    const left = near / (near + rolloffFactor * (Math.max(far, near) - near));
    const level = heeded(left, ahead, head.heed ?? 0);
    if (!this.sides.length) input.gain.value = level;
    else if (Math.abs(level - this.level) < 0.003 * this.level) return;
    else input.gain.setTargetAtTime(level, now, NEARS);
    this.level = level;
  }

  private aim(side: Side, way: Vec3): void {
    side.way = way;
    const { positionX, positionY, positionZ } = side.panner;
    [positionX.value, positionY.value, positionZ.value] = way;
  }

  private side(way: Vec3, open: 0 | 1): Side {
    const { context, input, output, model } = this;
    const [feed, fade] = [context.createGain(), context.createGain()];
    feed.gain.value = fade.gain.value = open;
    const panner = context.createPanner();
    panner.panningModel = model ?? 'equalpower';
    panner.rolloffFactor = 0;
    input.connect(feed);
    feed.connect(panner);
    panner.connect(fade);
    fade.connect(output);
    const side = { feed, panner, fade, way };
    this.aim(side, way);
    return side;
  }
}
