import type { Vec3 } from '../contracts';
import { EMPTIEST, answer, echoes, emptied, sized, type Echo, type Place } from './answers';
import type { Field } from './field';
import { noise } from './field-sounds';
import type { Point } from './point';
import type { Mouth, Shape } from './shape';
import { allRound, SPEED, Walls } from './walls';

/** Seconds after which nothing is left of a room that they went out of. */
const LEAVES = 1.6;

export interface Room {
  readonly echo: ConvolverNode;
  readonly gain: GainNode;
  readonly level: number;
  /** When it has died away, once they are out of it. Infinity while they are in it, and when it is not joined up. */
  leaves: number;
}

/** Costs some milliseconds, so each is made once and kept. */
export function build(context: BaseAudioContext, manner: Echo): Room {
  const echo = context.createConvolver();
  echo.buffer = answer(context, manner);
  const gain = context.createGain();
  gain.gain.value = 0;
  echo.connect(gain);
  return { echo, gain, level: manner.level, leaves: Infinity };
}

/** Seconds that a crawl and a hall ring for, heard from outside. */
const RINGS = [1.1, 2.6] as const;
/** What a browser makes of the loudness of an echo, for each second of it, and what goes round them of it. */
const MADE = 0.00125 * 44100;
const ROUND = 2.2;
/** Under water the browser's own rooms are so much louder than that. */
const WET = 1.35;
/** Hertz that come out of a crawl, by where it is. A hall takes more of the top off. */
const TOP = { air: 2600, water: 1500 } as const;
/** Seconds for a mouth to open and shut. */
const OPENS = 0.3;

/** What lies further in, once for each of two mouths, so that they are never quite the same. */
function further(context: BaseAudioContext, seconds: number): AudioBuffer {
  const { sampleRate } = context;
  const length = Math.ceil(sampleRate * seconds);
  const buffer = context.createBuffer(2, length, sampleRate);
  for (const side of [0, 1]) {
    const random = noise(4801 + Math.round(seconds * 100) + side * 31);
    const samples = buffer.getChannelData(side);
    let [last, sum] = [0, 0];
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const soft = 0.6 + 0.3 * t;
      last = last * soft + random() * (1 - soft);
      // Round the corners in there it takes a while to be all there.
      const one = last * Math.exp(-6 * t) * Math.min(1, (t * seconds) / 0.04);
      samples[i] = one;
      sum += one * one;
    }
    const even = 1 / Math.sqrt(sum);
    for (let i = 0; i < length; i++) samples[i] = (samples[i] ?? 0) * even;
  }
  return buffer;
}

/** The answer of a crawl or of a hall to whatever is sent into it. It costs nothing while nobody wants it. */
class Depths {
  readonly out: ChannelSplitterNode;
  private readonly echo: ConvolverNode;
  private joined = false;
  private last = 0;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly from: AudioNode,
    private readonly seconds: number,
  ) {
    this.echo = context.createConvolver();
    this.echo.normalize = false;
    this.echo.channelCount = 1;
    this.echo.channelCountMode = 'explicit';
    this.echo.buffer = further(context, seconds);
    this.out = context.createChannelSplitter(2);
    this.echo.connect(this.out);
  }

  want(wanted: boolean): void {
    const now = this.context.currentTime;
    if (wanted) {
      this.last = now;
      if (!this.joined) this.from.connect(this.echo);
      this.joined = true;
    } else if (this.joined && now > this.last + this.seconds) {
      this.from.disconnect(this.echo);
      this.joined = false;
    }
  }
}

/** What comes back out of a side tunnel, from where it opens. */
class Opening {
  /** Whether it is a hall that lies behind it, or a crawl. */
  hall = false;
  private readonly rings: readonly GainNode[];
  private readonly delay: DelayNode;
  private readonly top: BiquadFilterNode;
  private readonly level: GainNode;
  private readonly point: Point;
  private turn = -1;
  private now: readonly number[] = [0];

  constructor(
    private readonly context: BaseAudioContext,
    field: Field,
    depths: readonly Depths[],
    side: number,
    private readonly late: number,
  ) {
    this.delay = context.createDelay(0.5);
    this.rings = depths.map(({ out }) => {
      const gain = context.createGain();
      gain.gain.value = 0;
      out.connect(gain, side).connect(this.delay);
      return gain;
    });
    this.top = context.createBiquadFilter();
    this.top.type = 'lowpass';
    this.top.Q.value = 0.3;
    this.level = context.createGain();
    this.level.gain.value = 0;
    this.point = field.point();
    this.delay.connect(this.top).connect(this.level).connect(this.point.input);
  }

  set({ way, far, large, share, turn }: Mouth, loud: number, wet: boolean): void {
    const { context, rings, delay, top, level, point } = this;
    const now = context.currentTime;
    const much = loud * Math.sqrt(share);
    if (much > 0) point.toward(way);
    // As often as somebody would hear it, and not in every frame.
    const next = much ? [much, large, far] : [0];
    if (next.every((one, i) => Math.abs(one - (this.now[i] ?? -1)) <= 0.02 * one)) return;
    this.now = next;
    level.gain.setTargetAtTime(much, now, OPENS);
    if (!much) return;
    this.hall = large > (this.hall ? 0.45 : 0.6);
    for (const [i, { gain }] of rings.entries())
      gain.setTargetAtTime(this.hall === i > 0 ? 1 : 0, now, OPENS);
    top.frequency.setTargetAtTime(TOP[wet ? 'water' : 'air'] * (1 - 0.4 * large), now, OPENS);
    // To the middle of it, and back.
    const seconds = Math.max(0, Math.min(0.5, far / SPEED[wet ? 'water' : 'air']) - this.late);
    if (turn === this.turn) delay.delayTime.setTargetAtTime(seconds, now, OPENS);
    else delay.delayTime.setValueAtTime(seconds, now);
    this.turn = turn;
  }

  dispose(): void {
    for (const ring of this.rings) ring.disconnect();
    this.level.disconnect();
    this.point.drop();
  }
}

/**
 * What a place gives back of all that is sent into it: first its walls, each from where it stands, then
 * the whole of it from all round, and what lies further in from where that opens.
 */
export class Echoing {
  /** What goes in here comes back from the place as a whole. */
  readonly send: GainNode;
  /** And here from the nearest rock. */
  readonly walls: Walls;
  /** One for each place that they have been in, by name and size. Only what is heard is joined up. */
  private readonly rooms = new Map<string, Room>();
  private live: Room | null = null;
  private readonly output: GainNode;
  private readonly depths: Depths[] = [];
  private openings: readonly Opening[] = [];
  private leaning = 0;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly field: Field,
    /** Seconds that everything is late already, for a sound that has come in through a microphone. */
    private readonly late = 0,
  ) {
    this.send = context.createGain();
    this.walls = new Walls(context, field, late);
    this.output = context.createGain();
    this.output.connect(allRound(context, field));
  }

  private roomFor(place: Exclude<Place, 'open'>, size: number, empty: number): Room {
    const key = `${place} ${String(size)} ${String(empty)}`;
    let room = this.rooms.get(key);
    if (!room) {
      const echo = sized(emptied(echoes[place], empty), size);
      room = build(this.context, { ...echo, wall: Math.max(0.001, echo.wall - this.late) });
      this.rooms.set(key, room);
    }
    return room;
  }

  /** Makes one of the usual places before it is wanted. False once there is nothing left to do. */
  makeAhead(): boolean {
    for (const place of ['water', 'stone', 'room', 'cabin', 'cavern'] as const)
      if (!this.rooms.has(`${place} 0 0`)) return !!this.roomFor(place, 0, 0);
    if (this.depths.length < RINGS.length) return !!this.deepen();
    for (let empty = EMPTIEST; empty > 0; empty--)
      if (!this.rooms.has(`room 0 ${String(empty)}`)) return !!this.roomFor('room', 0, empty);
    return false;
  }

  /** One step towards hearing what lies further in, for the same reason. */
  private deepen(): Depths {
    const { context, field, depths, send, late } = this;
    const next = new Depths(context, send, RINGS[depths.length === 0 ? 0 : 1]);
    depths.push(next);
    if (depths.length === RINGS.length)
      this.openings = [0, 1].map((side) => new Opening(context, field, depths, side, late));
    return next;
  }

  /** Cross over to another room. The old one is still dying away as the new one opens. */
  show(place: Place, size: number, empty: number): void {
    const { context, send, output, live } = this;
    const now = context.currentTime;
    const next = place === 'open' ? null : this.roomFor(place, size, empty);
    if (next === live) return;
    if (live) {
      live.gain.gain.setTargetAtTime(0, now, 0.16);
      live.leaves = now + LEAVES;
    }
    this.live = next;
    if (!next) return;
    if (next.leaves === Infinity) {
      send.connect(next.echo);
      next.gain.connect(output);
    }
    next.leaves = Infinity;
    next.gain.gain.setTargetAtTime(next.level, now, 0.1);
  }

  /** What has died away costs nothing any more. */
  leaveRooms(): void {
    const now = this.context.currentTime;
    for (const room of this.rooms.values()) {
      if (room === this.live || now < room.leaves) continue;
      room.leaves = Infinity;
      this.send.disconnect(room.echo);
      room.gain.disconnect();
    }
  }

  /** Where there is a shape to hear. What a mouth gives is taken from all the rest, so it gets no louder. */
  fit(shape: Shape, wet: boolean): void {
    this.walls.face(shape.sides, shape.even, wet);
    const { live } = this;
    const seconds = live?.echo.buffer?.duration ?? 0;
    const loud =
      (live?.level ?? 0) *
      MADE *
      Math.sqrt(seconds / this.context.sampleRate) *
      ROUND *
      (wet ? WET : 1);
    if (this.depths.length < RINGS.length) {
      this.deepen();
      return;
    }
    let share = 0;
    const wanted = [false, false];
    for (const [i, mouth] of shape.mouths.entries()) {
      const opening = this.openings[i];
      opening?.set(mouth, loud, wet);
      share += mouth.share;
      if (opening && mouth.share) wanted[opening.hall ? 1 : 0] = true;
    }
    for (const [i, one] of this.depths.entries()) one.want(!!wanted[i]);
    this.lean(share);
  }

  /** Where there is none: the rock on six sides, or none of it in a room. */
  around(reach: ((way: Vec3, most: number) => number | null) | null, wet: boolean): void {
    if (reach) this.walls.look(reach, wet);
    else this.walls.forget();
    for (const opening of this.openings) opening.set(NONE, 0, wet);
    for (const one of this.depths) one.want(false);
    this.lean(0);
  }

  private lean(share: number): void {
    if (Math.abs(share - this.leaning) < 0.01 && (share || !this.leaning)) return;
    this.leaning = share;
    this.output.gain.setTargetAtTime(Math.sqrt(1 - share), this.context.currentTime, OPENS);
  }

  dispose(): void {
    for (const { echo, gain } of this.rooms.values()) {
      echo.disconnect();
      gain.disconnect();
    }
    for (const opening of this.openings) opening.dispose();
    this.rooms.clear();
    this.send.disconnect();
    this.output.disconnect();
  }
}

const NONE: Mouth = { way: [0, 0, -1], far: 0, share: 0, large: 0, turn: -1 };
