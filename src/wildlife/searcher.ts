import type { Vec3 } from '../contracts';
import type { Ball } from './bulk';
import type { Lessons } from './lessons';
import type { Point } from './round';
import { apart, clamp, ease, veer, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;
const TAU = 2 * PI;

/** Metres from one joint of it to the next, and how many it has. */
export const SPACING = 3.4;
export const SPINE = 20;
/** Lamps along each flank, metres from its nose to the first, and from each to the next. */
export const LAMPS = 24;
export const FIRST = 7.6;
export const GAP = 2.34;
/** How far out of its middle a lamp sits, to the side and up. */
export const LAMP_OUT = 2.02;
export const LAMP_UP = 0.2;
/** Metres in front of its neck at which somebody is in the middle of its mouth. */
export const MIDDLE = 1.9;

/** Metres from which it calls. */
const CALLS = [58, 78] as const;
/** Nobody is worth more trouble than this, in metres and in seconds. */
const LOST = 118;
const PATIENCE = 200;
/** It turns round to somebody this close, and does not wait for more than the second. */
const TURNS = 13.5;
const TAKES = 8.4;
/** The same for a craft, which it has no use for. */
const HULL = 19;
/** Metres from the middle of the ring to the body that it is made of. */
const RING = 12.4;
/** Whoever is this far from the middle has got away. */
const OUT = RING + 3;
/** Seconds of nothing, seconds in which the lamps come on, and seconds of nothing again. */
const NOTHING = 2.7;
const COMES = 5.4;
const HOLDS = 2.1;
/** Seconds that its mouth takes to open, to arrive, and that it stays shut. */
const OPENS = 1.05;
const LUNGES = 0.5;
const KEEPS = 3.6;
const SPITS = 0.7;
/** Metres a second at which it leaves. */
const LEAVES = 9.5;
/** Seconds after which there is nothing left to see of it. */
const GONE = 17;
/** Nowhere shallower than this, and nowhere with rock nearer than that below. */
const DEEP = 54;
const ROOM = 15;

export type Mood =
  'away' | 'calling' | 'dark' | 'ringing' | 'silent' | 'opening' | 'holding' | 'spitting' | 'going';

/** Something to be heard. `who` is one of the people whose voices it has. */
export interface Heard {
  readonly what:
    'call' | 'sag' | 'ring' | 'round' | 'pass' | 'roar' | 'shut' | 'inside' | 'open' | 'far';
  readonly who: number;
  readonly at: Point;
  /** It goes on coming from wherever `at` is by then. */
  readonly live?: true;
}

/** Whoever it is after. */
export interface Watched {
  readonly eye: Vec3;
  readonly gaze: Vec3;
  /** They are letting out a breath just now. */
  readonly breathing: boolean;
  /** The hour, in seconds by the sun. */
  readonly hour: number;
  /** Something else that is large, or a home, is too near for this. */
  busy(): boolean;
  /** They need what air they have left to get home. */
  readonly short: boolean;
}

const zero = (): Point => [0, 0, 0];
const copy = (from: Vec3, into: Point): Point => {
  [into[0], into[1], into[2]] = from;
  return into;
};
/** Something that wanders between -1 and 1 and never the same way twice. */
const wander = (t: number, own: number) =>
  0.55 * sin(t * 0.83 + own * 7.1) + 0.3 * sin(t * 1.93 + own * 3.3) + 0.15 * sin(t * 4.1 + own);

/** The open sea round `at`: no rock under it within reach, and nothing built. */
export function open(sea: Sea, [x, y, z]: Vec3, wide: number, room = ROOM): boolean {
  for (const share of [0, 0.5, 1])
    for (let i = 0; i < (share ? 7 : 1); i++) {
      const turn = (i / 7) * TAU + share;
      const bed = sea.floor(x + cos(turn) * wide * share, z + sin(turn) * wide * share);
      if (bed === null || bed > y - room) return false;
    }
  return sea.walls.gap([x, y, z], wide) >= wide;
}

/**
 * Sixty-five metres of it, and at the far end of the stalk on its brow somebody with a torch. It has
 * the voices of people, it has lamps that look like theirs, and it learns from each time that it is
 * found out. See `Lessons` for what it knows, and `Standing` for what it does with that.
 */
export class Searcher {
  mood: Mood = 'away';
  /** Seconds in this mood. */
  since = 0;
  /** Joints from its neck back. */
  readonly spine: Point[] = Array.from({ length: SPINE }, zero);
  /** The way that its head looks. */
  readonly nose: Point = [0, 0, 1];
  gape = 0;
  /** How far its mouth is blown out round somebody. */
  full = 0;
  /** How far its eyes are open. */
  eyes = 0;
  /** Its breath and its fins, in radians. */
  beat = 0;
  /** 1 is one with the water, so that all it does is hide what is behind it. */
  veil = 1;
  /** The same for its head, which comes last. */
  hood = 1;
  /** Each pair of lamps, from the neck back, and how far all of them have turned to somebody. */
  readonly lit: number[] = new Array<number>(LAMPS).fill(0);
  aimed = 0;
  /** The last lamp of all, on its tail, looks back. */
  last = 0;

  /** Where between the eyes of the diver is, the way that they face, and their torch. */
  readonly at: Point = zero();
  face = 0;
  readonly torch: Point = [0, 0, 1];
  shine = 0;
  /** Radians of a stroke of their legs, and how hard they kick. */
  kick = 0;
  kicking = 0;
  /** They have gone limp on their stalk. */
  limp = 0;
  /** Bubbles to let out of their mouth in this frame. */
  bubbles = 0;
  /** Whose voice it has this time. */
  who = 0;
  /** What it knew when it began this time. */
  level = 0;

  far = Infinity;
  /** Whoever is in the ring, or in its mouth. */
  readonly middle: Point = zero();
  readonly heard: Heard[] = [];
  /** It has just shut its mouth on somebody. */
  bit = false;
  /** Water that it pushes at whoever is near. */
  readonly pull: Point = zero();

  private time = 0;
  private looks = 0;
  private callsIn = 0;
  private flashIn = 6;
  private flash = 0;
  private bubbleIn = 2;
  private breathing = false;
  private turned = 0;
  private begun = 0;
  private lamps = 0;
  private start = 0;
  private sung = 0;
  private readonly from: Point = zero();
  private readonly way: Point = zero();
  private readonly drift: Point = zero();
  private readonly voice: Point = zero();
  private said = false;
  private wasLit: boolean | null = null;
  private readonly copied: { on: boolean; at: number }[] = [];

  constructor(
    readonly lessons: Lessons,
    private readonly random: () => number = Math.random,
  ) {}

  /** It is there at all. */
  get about(): boolean {
    return this.mood !== 'away';
  }
  /** Somebody is inside it. */
  get holding(): boolean {
    return this.mood === 'holding';
  }
  get head(): Point {
    return this.spine[0] ?? this.at;
  }

  /** What it is solid with, while it can be seen at all. */
  readonly balls: readonly Ball[] = Array.from({ length: 9 }, (_, i) => ({
    at: this.spine[1 + 2 * i] ?? zero(),
    girth: 2.1 - 0.16 * i,
  }));

  reset(): void {
    this.turn('away');
    this.veil = this.hood = 1;
    this.gape = this.full = this.eyes = this.shine = this.aimed = this.last = 0;
    this.lit.fill(0);
    this.pull.fill(0);
    this.heard.length = 0;
    this.far = Infinity;
    this.bit = false;
  }

  private turn(mood: Mood): void {
    this.mood = mood;
    this.since = 0;
  }

  private say(what: Heard['what'], at: Vec3, who = this.who, live = false): void {
    this.heard.push({ what, who, at: live ? (at as Point) : [...at], ...(live && { live }) });
  }

  /** Somebody has had a good look through the scanner, and knows. */
  found(hour: number): void {
    if (this.mood !== 'calling') return;
    this.lessons.met(this.at, hour);
    this.shine = 0;
    this.say('sag', this.at);
    this.depart(this.at, true);
  }

  update(sea: Sea, dt: number, who: Watched): void {
    this.time += dt;
    this.since += dt;
    this.bit = false;
    this.bubbles = 0;
    this.pull.fill(0);
    const { visitor } = sea;
    this.far = this.about ? apart(this.at, who.eye) : Infinity;
    if (this.mood === 'away') {
      this.lurk(sea, dt, who);
      return;
    }
    if (!visitor.near && this.mood !== 'going' && this.mood !== 'calling') {
      // They are out of the water, or somewhere else altogether.
      if (this.mood !== 'dark') this.lessons.met(this.middle, who.hour);
      this.depart(who.eye);
    }
    this.beat = (this.beat + dt * (this.mood === 'going' ? 2.6 : 0.9)) % (TAU * 50);
    if (this.mood === 'calling') this.call(sea, dt, who);
    else if (this.mood === 'going') this.go(sea, dt, who);
    else this.close(sea, dt, who);
    this.lamp(dt);
  }

  // Before anybody has seen anything.

  private lurk(sea: Sea, dt: number, who: Watched): void {
    const { visitor } = sea;
    const [, y] = visitor.position;
    const deep = visitor.near && y < -DEEP && (sea.dark > 0.5 || y < -96) && !visitor.guard;
    if (!deep || !this.lessons.wait(dt, who.hour) || who.short) return;
    this.looks -= dt;
    if (this.looks > 0) return;
    this.looks = 0.5;
    if (who.busy()) return;
    const p = visitor.position;
    if (!open(sea, p, 6, 5)) return;
    // Rather ahead of them than behind.
    const [vx, , vz] = visitor.velocity;
    const ahead = visitor.speed > 0.4 ? atan2(vx, vz) : atan2(who.gaze[0], who.gaze[2]);
    const turn = ahead + (this.random() - 0.5) * 2.6;
    const out = CALLS[0] + (CALLS[1] - CALLS[0]) * this.random();
    const site: Point = [
      p[0] + sin(turn) * out,
      min(-DEEP, p[1] - 6 + 9 * this.random()),
      p[2] + cos(turn) * out,
    ];
    if (!this.lessons.fresh(site) || !open(sea, site, 24)) return;
    this.begin(site, who.eye);
  }

  /** It hangs there from now on, and what it holds out is at `site`. */
  begin(site: Vec3, eye: Vec3): void {
    this.reset();
    this.turn('calling');
    copy(site, this.at);
    this.level = this.lessons.level;
    this.who = this.lessons.somebody();
    this.face = atan2(site[0] - eye[0], site[2] - eye[2]);
    this.callsIn = 0.6;
    this.flashIn = 7;
    this.turned = this.begun = this.limp = 0;
    this.shine = 1;
    this.kick = this.kicking = 0;
    this.wasLit = null;
    this.copied.length = 0;
    this.hang(eye, Infinity);
  }

  /** All of it lies behind what it holds out, as somebody at `eye` sees it. */
  private hang(eye: Vec3, dt: number): void {
    const { at, spine, nose, way } = this;
    const [dx, dz] = [at[0] - eye[0], at[2] - eye[2]];
    const off = max(0.01, hypot(dx, dz));
    const turn = dt === Infinity ? 1 : 1 - exp(-0.5 * dt);
    way[0] += (dx / off - way[0]) * turn;
    way[2] += (dz / off - way[2]) * turn;
    const long = max(0.01, hypot(way[0], way[2]));
    const [x, z] = [way[0] / long, way[2] / long];
    copy([-x, -0.12, -z], nose);
    spine.forEach((joint, i) => {
      const s = 10 + i * SPACING;
      const bow = 7 * sin(i * 0.33) + 0.8 * sin(this.beat - i * 0.5);
      joint[0] = at[0] + x * s * 0.94 - z * bow;
      joint[1] = at[1] - 1.5 - 0.0032 * s * s + 0.6 * sin(this.beat * 0.7 - i * 0.4);
      joint[2] = at[2] + z * s * 0.94 + x * bow;
    });
  }

  /** It holds somebody out who looks for something, and waits. */
  private call(sea: Sea, dt: number, who: Watched): void {
    const { visitor } = sea;
    const { at, torch, level, far, time } = this;
    if (far > LOST || this.since > PATIENCE || !visitor.near) {
      this.lessons.ignored();
      this.shine = 0;
      this.reset();
      return;
    }
    this.hang(who.eye, dt);
    at[1] += 0.05 * dt * uneven(time * 0.7);

    // At first it only has a voice, and thinks that nobody notices when it falls silent.
    const listens = level >= 2 || (visitor.rest ?? 0) < 1.6;
    this.callsIn -= dt * (listens ? 1 : 0);
    if (this.callsIn <= 0 && far > TURNS) {
      this.callsIn = 8 + 9 * this.random() + 0.05 * far;
      this.say('call', at);
    }

    // Their back is to whoever comes, until that is close.
    const [dx, dy, dz] = [who.eye[0] - at[0], who.eye[1] - at[1], who.eye[2] - at[2]];
    const to = atan2(dx, dz);
    const near = far < (visitor.craft ? HULL + 5 : TURNS);
    this.turned = clamp(this.turned + (near ? dt / 2.3 : -dt / 5));
    const facing = ease(this.turned, 0, 1);
    const search = to + PI + 0.9 * wander(time * 0.55, 1.7);
    const want = search + veer(search, to) * facing;
    this.face += veer(this.face, want) * (1 - exp(-(1.1 + 2 * facing) * dt));

    // The torch goes to and fro, and now and then across whoever is looking.
    this.flashIn -= dt;
    if (this.flashIn < 0 && far < 48) {
      this.flash = 1;
      this.flashIn = 6 + 8 * this.random();
    }
    this.flash = max(0, this.flash - dt / 1.5);
    const over = max(facing, 0.94 * sin(PI * clamp(this.flash)) ** 2);
    const yaw = this.face + 0.75 * wander(time * 1.15, 4.2) * (1 - facing);
    const pitch = -0.16 + 0.34 * wander(time * 0.9, 8.8) * (1 - facing);
    const long = max(0.01, hypot(dx, dy, dz));
    const beam: Vec3 = [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)];
    const seen: Vec3 = [dx / long, dy / long, dz / long];
    const pull = 1 - exp(-7 * dt);
    for (const k of [0, 1, 2] as const)
      torch[k] += (beam[k] + (seen[k] - beam[k]) * over - torch[k]) * pull;
    const size = max(0.01, hypot(...torch));
    for (const k of [0, 1, 2] as const) torch[k] /= size;
    this.answer(sea);
    this.live(dt, sea, who);

    if (visitor.craft ? far < HULL : far < TAKES) {
      this.shine = 0;
      this.say('sag', at);
      if (visitor.craft || who.short || !open(sea, who.eye, RING + 2, 7)) {
        // There is no room for the rest of it, or nobody that it could keep for a while.
        this.lessons.met(at, who.hour);
        this.depart(who.eye, true);
        return;
      }
      copy(who.eye, this.middle);
      this.start = atan2(at[0] - who.eye[0], at[2] - who.eye[2]);
      this.turn('dark');
      this.lamps = this.sung = this.begun = 0;
      this.said = false;
    }
  }

  /** From the second time on it has learnt that people signal back. */
  private answer({ lamps, visitor }: Sea): void {
    const { copied, time } = this;
    const on = lamps.some(
      ({ position, direction }) => direction && apart(position, visitor.position) < 4,
    );
    this.wasLit ??= on;
    if (on !== this.wasLit) {
      this.wasLit = on;
      if (this.level >= 2 && copied.length < 12) copied.push({ on, at: time + 1.3 });
    }
    const [next] = copied;
    if (next && time >= next.at) {
      copied.shift();
      this.shine = next.on ? 1 : 0;
      // Nobody stands in the dark for long.
      if (!next.on && !copied.length) copied.push({ on: true, at: time + 1.1 });
    }
  }

  /** What it has learnt so far about how people move, and breathe. */
  private live(dt: number, { visitor }: Sea, who: Watched): void {
    const { level } = this;
    if (level === 0) return;
    if (level === 1) {
      // Like clockwork.
      this.bubbleIn -= dt;
      if (this.bubbleIn <= 0) {
        this.bubbleIn = 4;
        this.bubbles = 6;
      }
      this.kicking = 0.5;
      this.kick = (this.kick + 2.4 * dt) % TAU;
      return;
    }
    // It only knows of one person how they breathe.
    if (who.breathing && !(visitor.held ?? 0)) {
      this.bubbleIn -= dt;
      if (!this.breathing || this.bubbleIn <= 0) {
        this.bubbleIn = 0.16 + 0.1 * this.random();
        this.bubbles = 2 + floor(3 * this.random());
      }
    }
    this.breathing = who.breathing;
    const want = level === 2 ? 0.55 : clamp(visitor.speed / 1.6);
    this.kicking += (want - this.kicking) * (1 - exp(-6 * dt));
    this.kick = (this.kick + dt * (1.4 + 2.6 * this.kicking)) % TAU;
  }

  // From the moment that the torch goes out.

  /**
   * Lies in a ring round `middle`, with its tail where the torch was. The last of its neck leaves the
   * ring, and comes round to whoever is in there.
   */
  private coil(sea: Sea): void {
    const { spine, middle, nose, start, time } = this;
    const bed = sea.floor(middle[0], middle[2]);
    const low = bed === null ? -Infinity : bed + 4;
    // The way round is the same all the time, and it creeps along it.
    const tail = start + 0.12 + 0.1 * (time - this.begun);
    const long = (SPINE - 1) * SPACING;
    const neck = 9.4;
    const last = tail + (long - neck) / RING;
    for (const [i, joint] of spine.entries()) {
      const s = i * SPACING;
      const round = tail + (long - s) / RING;
      let [x, z] = [sin(round) * RING, cos(round) * RING];
      if (s < neck) {
        // A tighter bend inwards, that begins where the ring ends.
        const bend = 6.2;
        const by = (neck - s) / bend;
        const [cx, cz] = [sin(last) * (RING - bend), cos(last) * (RING - bend)];
        [x, z] = [cx + sin(last + by) * bend, cz + cos(last + by) * bend];
      }
      const rise = 1.5 * sin(round * 1.0 + 0.6) + 0.5 * sin(this.beat - i * 0.55);
      const up = s < neck ? 1.6 * ease(neck - s, 0, neck) : 0;
      copy([middle[0] + x, max(low, middle[1] + rise + up - 0.4), middle[2] + z], joint);
    }
    this.look(nose, this.head, middle, 1);
  }

  private look(nose: Point, from: Vec3, to: Vec3, share: number): void {
    const long = max(0.01, apart(from, to));
    for (const k of [0, 1, 2] as const) nose[k] += ((to[k] - from[k]) / long - nose[k]) * share;
    const size = max(0.01, hypot(...nose));
    for (const k of [0, 1, 2] as const) nose[k] /= size;
  }

  private close(sea: Sea, dt: number, who: Watched): void {
    const { eye } = who;
    const { middle, since, lit, mood, pull } = this;
    if (mood === 'dark' || mood === 'ringing' || mood === 'silent') {
      this.begun ||= this.time;
      // It goes along with them, only not as fast as somebody who means it.
      const off = apart(eye, middle);
      if (off > OUT) {
        this.lessons.met(middle, who.hour);
        this.depart(eye);
        return;
      }
      const drag = min(1, (0.5 * dt) / max(0.01, off));
      for (const k of [0, 1, 2] as const) middle[k] += (eye[k] - middle[k]) * drag;
      this.coil(sea);
      this.dangle(dt);
      // So much body going round takes the water with it.
      const [x, z] = [eye[0] - middle[0], eye[2] - middle[2]];
      const swirl = sea.still ? 0 : 0.5 * ease(off, 0.5, 6);
      const inward = 0.4 * ease(off, 6, RING);
      pull[0] = (z * swirl - x * inward) / max(1, off);
      pull[2] = (-x * swirl - z * inward) / max(1, off);
      // Whoever swims against it slides over it, or under.
      const joint = this.beside(eye);
      const near = apart(joint, eye);
      pull[1] = 3.2 * (1 - ease(near, 2.2, 3.6)) * (eye[1] < joint[1] ? -1 : 1);
    }
    if (mood === 'dark') {
      // All that there is to know of it is where it has got to by now.
      const round = this.start + (since / NOTHING) * TAU;
      copy([middle[0] + sin(round) * 9, middle[1], middle[2] + cos(round) * 9], this.voice);
      if (!this.said) {
        this.said = true;
        this.say('round', this.voice, 0, true);
      }
      this.veil = this.hood = 1;
      if (since > NOTHING) {
        this.turn('ringing');
        this.lamps = 0;
      }
      return;
    }
    this.veil = max(0, this.veil - dt / 2.2);
    if (mood !== 'ringing') this.hood = max(0, this.hood - dt / 0.9);
    if (mood === 'ringing') {
      // The first is where the torch was. For a moment it is only one torch again.
      const share = clamp((since - 0.9) / (COMES - 0.9));
      const many = 1 + floor((LAMPS - 1) * share ** 0.75 + 0.001);
      while (this.lamps < many) {
        const i = LAMPS - 1 - this.lamps++;
        lit[i] = 0.001;
        if (this.lamps > 1 && this.lamps % 2 === 0 && since < COMES - 2.6) {
          this.place(i, 1, this.voice);
          this.say('ring', this.voice, this.sung++ ? this.stranger() : this.who);
        }
      }
      if (since > COMES) this.turn('silent');
      return;
    }
    if (mood === 'silent') {
      // The last of the voices breaks off, and then nothing at all.
      this.aimed = ease(since, 0.55, 1.15);
      this.eyes = ease(since, 0.95, 1.4);
      if (since > HOLDS) {
        copy(this.head, this.from);
        this.say('roar', this.head, 0, true);
        this.turn('opening');
      }
      return;
    }
    if (mood === 'opening') {
      this.gape = ease(since, 0.05, OPENS * 0.8);
      const go = clamp((since - OPENS) / LUNGES) ** 2;
      if (since < OPENS) {
        // It rears back first.
        this.look(this.nose, this.head, eye, 1 - exp(-8 * dt));
        const back = 1.6 * ease(since, 0.1, OPENS);
        for (const k of [0, 1, 2] as const)
          this.head[k] = this.from[k] - this.nose[k] * back + (k === 1 ? 0.4 * back : 0);
      } else {
        const { head, nose } = this;
        const room = apart(head, eye) - MIDDLE;
        if (room > 0.8) this.look(nose, head, eye, 1 - exp(-10 * dt));
        for (const k of [0, 1, 2] as const) {
          const from = this.from[k] - nose[k] * 1.6 + (k === 1 ? 0.64 : 0);
          head[k] = from + (eye[k] - nose[k] * MIDDLE - from) * go;
        }
      }
      this.follow();
      this.dangle(dt);
      if (since > OPENS + LUNGES) {
        // Somebody on a scooter may not be there any more.
        if (apart(this.head, eye) > MIDDLE + 5) {
          this.lessons.met(middle, who.hour);
          this.depart(eye);
          return;
        }
        this.bit = true;
        this.say('shut', this.head);
        this.say('inside', this.voice, 0, true);
        copy([this.nose[0] * 2.2, 0.5, this.nose[2] * 2.2], this.drift);
        this.lessons.met(middle, who.hour);
        this.turn('holding');
      }
      return;
    }
    this.held(sea, dt, who);
  }

  /** The joint that is nearest to somebody. */
  private beside(eye: Vec3): Point {
    let [best, least] = [this.head, Infinity];
    for (const joint of this.spine) {
      const off = apart(joint, eye);
      if (off < least) [best, least] = [joint, off];
    }
    return best;
  }

  private stranger(): number {
    // Not all of them are new, but none of them is the one that called.
    return (this.who + 1 + ((this.sung * 5) % 23)) % 24;
  }

  /** What it was all for hangs from its brow, beside its mouth. */
  private dangle(dt: number): void {
    const { at, head, nose, time } = this;
    const [nx, , nz] = nose;
    const flat = max(0.01, hypot(nx, nz));
    const [fx, fz] = [nx / flat, nz / flat];
    const goal: Point = [
      head[0] + fx * 3.4 + fz * (4.6 + 0.3 * sin(time)),
      head[1] + 3.1 + 0.25 * uneven(time * 1.3),
      head[2] + fz * 3.4 - fx * (4.6 + 0.3 * sin(time)),
    ];
    const share = this.veil > 0.98 ? 1 : 1 - exp(-3 * dt);
    for (const k of [0, 1, 2] as const) at[k] += (goal[k] - at[k]) * share;
    this.limp = 1;
    this.face += 0.25 * dt;
    this.kicking = 0;
  }

  /** Each joint is as far as ever from the one before it, wherever that has gone. */
  private follow(): void {
    const { spine } = this;
    for (let i = 1; i < SPINE; i++) {
      const [a, b] = [spine[i - 1], spine[i]];
      if (!a || !b) continue;
      const off = max(0.01, apart(a, b));
      for (const k of [0, 1, 2] as const) b[k] = a[k] + ((b[k] - a[k]) * SPACING) / off;
    }
  }

  private held(sea: Sea, dt: number, { eye }: Watched): void {
    const { head, nose, since, pull, drift, middle, lit } = this;
    copy(eye, this.voice);
    if (this.mood === 'holding') {
      this.gape = 1 - ease(since, 0, 0.42);
      this.full = ease(since, 0.05, 0.5);
      this.aimed = 0;
      for (let i = 0; i < LAMPS; i++) lit[i] = max(0, (lit[i] ?? 0) - dt * 3);
      const bed = sea.floor(head[0], head[2]);
      const climb = bed !== null && head[1] < bed + 9 ? 2.5 : drift[1];
      const go = ease(since, 0.2, 1);
      head[0] += drift[0] * go * dt;
      head[1] += climb * go * dt;
      head[2] += drift[2] * go * dt;
      for (const k of [0, 1, 2] as const) middle[k] = head[k] + nose[k] * MIDDLE;
      // Between its tongue and the roof of its mouth there is only one way to go.
      for (const k of [0, 1, 2] as const)
        pull[k] = clamp(drift[k] * go + (middle[k] - eye[k]) * 3.4, -7, 7);
      if (since > KEEPS) {
        this.turn('spitting');
        this.say('open', head);
      }
    } else {
      this.gape = ease(since, 0, 0.3);
      this.full = 1 - ease(since, 0.05, 0.45);
      // Whoever wants no jolts is let go more gently.
      const blow = (sea.still ? 5 : 12) * ease(since, 0.12, 0.3) * (1 - ease(since, 0.45, SPITS));
      if (apart(eye, head) < 14) for (const k of [0, 1, 2] as const) pull[k] = nose[k] * blow;
      if (since > SPITS) this.depart(eye);
    }
    this.follow();
    this.dangle(dt);
  }

  // Afterwards.

  /** It goes, past `eye`, and `lit` shows all of what it is. */
  private depart(eye: Vec3, shows = false): void {
    const { head, way, lit } = this;
    if (this.mood !== 'going') copy(head, this.from);
    this.turn('going');
    this.said = false;
    this.lamps = LAMPS;
    this.eyes = max(this.eyes, 0.7);
    if (shows) this.start = 0.6;
    else this.start = 0;
    // By one side of them, and on down.
    const [dx, dz] = [eye[0] - head[0], eye[2] - head[2]];
    const off = max(0.01, hypot(dx, dz));
    const side = min(1, 8.5 / off);
    const lean = sqrt(max(0, 1 - side * side));
    copy([(dx * lean + dz * side) / off, 0, (dz * lean - dx * side) / off], way);
    for (let i = 0; i < LAMPS; i++) if ((lit[i] ?? 0) <= 0) lit[i] = 0;
  }

  private go(sea: Sea, dt: number, { eye }: Watched): void {
    const { head, nose, way, since, lit, pull } = this;
    this.gape = max(0, this.gape - dt * 1.3);
    this.full = max(0, this.full - dt * 2);
    this.veil = max(0, this.veil - dt / 1.2);
    this.hood = max(0, this.hood - dt / 1.2);
    this.aimed = max(0, this.aimed - dt * 2);
    this.last = ease(since, GONE - 6.5, GONE - 4.5);
    // Down, wherever there is any further down.
    const bed = sea.floor(head[0] + way[0] * 14, head[2] + way[2] * 14);
    const room = head[1] - (bed ?? head[1] - 30);
    const dive = room < 13 ? 0.5 : -0.34 * ease(since, 2.5, 6);
    const turn = 1 - exp(-1.7 * dt);
    const goal: Vec3 = [way[0], dive, way[2]];
    for (const k of [0, 1, 2] as const) nose[k] += (goal[k] - nose[k]) * turn;
    const size = max(0.01, hypot(...nose));
    const pace = LEAVES * ease(since, 0, 1.6);
    for (const k of [0, 1, 2] as const) {
      nose[k] /= size;
      head[k] += nose[k] * pace * dt;
    }
    // Its neck swings from side to side, and the rest of it goes where that has been.
    const swing = 1.5 * cos(this.time * 1.5) * dt;
    head[0] += nose[2] * swing;
    head[2] -= nose[0] * swing;
    this.follow();
    this.trailLure(dt);
    // They light up from its head to its tail, and go out the same way.
    for (let i = 0; i < LAMPS; i++) {
      const on = since > this.start + i * 0.05;
      const out = i < LAMPS - 1 ? since > 5 + i * 0.3 : since > GONE - 1.2;
      const want = on && !out ? 1 : 0;
      lit[i] = clamp((lit[i] ?? 0) + dt * (want ? 5 : -4));
    }
    if (!this.said && since > 0.5) {
      this.said = true;
      this.say('pass', head, 0, true);
    }
    // The water that it moves, for whoever is beside it.
    let least = Infinity;
    let beside = 0;
    for (const [i, joint] of this.spine.entries()) {
      const off = apart(joint, eye);
      if (off < least) [least, beside] = [off, i];
    }
    const [a, b] = [this.spine[max(0, beside - 1)], this.spine[min(SPINE - 1, beside + 1)]];
    if (a && b && least < 12) {
      const long = max(0.01, apart(a, b));
      const push = 1.5 * (1 - ease(least, 3, 12)) * (pace / LEAVES);
      // Nobody is run over by it, but it can be close.
      const joint = this.spine[beside] ?? head;
      const aside = 5 * (1 - ease(least, 2.4, 4.6));
      for (const k of [0, 1, 2] as const)
        pull[k] = ((a[k] - b[k]) / long) * push + ((eye[k] - joint[k]) / max(0.5, least)) * aside;
    }
    if (since > GONE || apart(this.spine[SPINE - 1] ?? head, eye) > 95) {
      // Somebody else, from a long way off.
      const last = this.spine[SPINE - 1] ?? head;
      this.reset();
      this.say('far', last, this.stranger());
    }
  }

  private trailLure(dt: number): void {
    const { at, head, nose } = this;
    const share = 1 - exp(-2.4 * dt);
    for (const k of [0, 1, 2] as const)
      at[k] += (head[k] - nose[k] * 6 + (k === 1 ? 4.6 : 0) - at[k]) * share;
    this.limp = 1;
    this.kicking = 0;
  }

  /** Lamps take a moment to come on, and flicker as they do. */
  private lamp(dt: number): void {
    if (this.mood === 'going' || this.mood === 'holding') return;
    const { lit } = this;
    for (let i = LAMPS - this.lamps; i < LAMPS; i++) lit[i] = min(1, (lit[i] ?? 0) + dt * 3.2);
  }

  /** Where one of its lamps is, `side` being -1 or 1. The same curve as on the graphics card. */
  place(i: number, side: number, out: Point, way?: Point): Point {
    const s = (FIRST + i * GAP) / SPACING;
    const n = floor(s);
    const t = s - n;
    const joint = (k: number) => this.spine[clamp(k, 0, SPINE - 1)] ?? this.head;
    const [a, b, c, d] = [joint(n - 1), joint(n), joint(n + 1), joint(n + 2)];
    const fore = zero();
    for (const k of [0, 1, 2] as const) {
      const [p, q, r] = [
        c[k] - a[k],
        2 * a[k] - 5 * b[k] + 4 * c[k] - d[k],
        3 * b[k] - a[k] - 3 * c[k] + d[k],
      ];
      out[k] = 0.5 * (2 * b[k] + p * t + q * t * t + r * t * t * t);
      fore[k] = -(p + 2 * q * t + 3 * r * t * t);
    }
    const flat = max(0.001, hypot(fore[0], fore[2]));
    const [sx, sz] = [fore[2] / flat, -fore[0] / flat];
    const thin = girth(FIRST + i * GAP);
    out[0] += sx * side * LAMP_OUT * thin;
    out[1] += LAMP_UP;
    out[2] += sz * side * LAMP_OUT * thin;
    if (way) copy([sx * side, 0, sz * side], way);
    return out;
  }
}

/** How thick it is so many metres back, where 1 is the most. */
export const girth = (back: number): number =>
  max(0.06, (0.77 + 0.23 * ease(back, 1, 11)) * (1 - ease(back, 20, 66) * 0.93));
