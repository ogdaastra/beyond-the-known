import { WHISTLES, type AudioHandle, type Vec3 } from '../contracts';
import { Ear } from './ear';
import { chance, settle } from './land';
import { ROOT, SPAN } from './mimic-body';
import type { Turn } from './repertoire';
import type { Point } from './round';
import { apart, clamp, ease, lit, veer, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { abs, atan2, cos, exp, hypot, max, min, PI, sin } = Math;

/** Seconds that it takes to fill its throat before it makes a sound. */
const FILLS = 0.95;
/** Seconds that each lasts, and between two of them, at the least and at the most. */
const LONG: Readonly<Record<Turn, readonly [long: number, soonest: number, latest: number]>> = {
  rising: [1.3, 9, 17],
  falling: [2.6, 9, 17],
  manta: [12, 5, 9],
  skimmer: [5.5, 8, 14],
  shutter: [2.4, 7, 13],
  cutter: [4.2, 8, 14],
};
/** After so many it needs a longer rest. */
const ROUND = 3;
const RESTS = 14;
/** Metres in which it minds a motor, somebody in a hurry, and anybody at all. */
const NOISE = 26;
const HASTE = 9;
const TOUCHED = 1.3;
/** Metres a second that are a hurry. */
const HURRY = 1.9;
/** Seconds of calm until it has another go, and frights after which it is done for the night. */
const CALM = 14;
const ENOUGH = 4;
/** Seconds that a lamp in its face puts it off, and until one can do so again. */
const DAZZLED = 3.6;
const USED = 40;
/** Metres in which it does right away what somebody does in front of it, and from which it has a flash back. */
const APES = 11;
const POSES = 12;
/** How often it does that before it has had enough, and seconds until it is in the mood again. */
const BORED = 3;
const AGAIN = 200;

export type MimicMood = 'flat' | 'resting' | 'filling' | 'calling' | 'hushed';

/** How it holds itself. All of it from 0 to 1. */
interface Pose {
  up: number;
  open: number;
  tips: number;
  lure: number;
  sac: number;
  shake: number;
  /** How hard its fins beat, and radians a second of that. */
  push: number;
  stroke: number;
}
const still: Pose = { up: 0, open: 0, tips: 0, lure: 0, sac: 0, shake: 0, push: 0, stroke: 1 };

/** What each looks like while it makes the sound. `t` is in seconds, `s` from 0 to 1. */
const acts: Readonly<Record<Turn, (t: number, s: number) => Partial<Pose>>> = {
  // It stretches with a sound that goes up, and sinks with one that goes down.
  rising: (_, s) => ({ up: 0.7 + 0.35 * s, sac: 1 - 0.65 * s, shake: 0.45 }),
  falling: (_, s) => ({ up: 1 - 0.4 * s, sac: 1 - 0.7 * s, shake: 0.45 }),
  // Wings, a light on each of them, and a hum.
  manta: (_, s) => ({
    ...{ up: 0.95, open: 1, tips: 1, push: 1, stroke: 1.15 },
    ...{ sac: 0.75 - 0.35 * s, shake: 0.6 * sin(PI * s) },
  }),
  skimmer: () => ({ up: 0.45, open: 0.42, lure: 0.4, push: 0.45, stroke: 26, sac: 0.6, shake: 1 }),
  // One flash, and then it winds on.
  shutter: (t) => ({
    ...{ up: 0.9, open: 0.08, sac: t < 0.9 ? 0.5 : 0.3 },
    ...{ lure: exp(-t / 0.09), shake: t > 0.9 && t < 2.2 ? 0.9 : 0 },
  }),
  cutter: (t) => ({
    ...{ up: 0.35, open: 0.12, sac: 0.5, shake: 0.7 },
    lure: 0.45 + 0.55 * sin(t * 47 + 5 * sin(t * 31)) ** 2,
  }),
};

/** Lets one be heard. `close` is for whatever only somebody beside it could hear. */
export type Voice = (sound: Turn | 'gulp', at: Vec3, volume: number) => AudioHandle | null;

/**
 * As long as a forearm, flat on the bed, and the colour of it. It copies whatever it hears, and how that
 * looked as well, because from far away in the dark nobody can tell how large a thing is.
 */
export class Mimic {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  mood: MimicMood = 'flat';
  readonly pose: Pose = { ...still };
  /** How far its eyes are shut. */
  shut = 0.6;
  beat = 0;
  /** What it is doing, whoever it is for. */
  turn: Turn | null = null;
  /** Metres to whoever could see it, or Infinity while there is no bed there. */
  far = Infinity;
  /** How often it was put off this time. */
  frights = 0;
  calls = 0;
  private yaw: number;
  private slope: readonly [x: number, z: number] = [0, 0];
  private placed = false;
  private clock = 0;
  private lasts = 0;
  /** Seconds that are left of a performance, and what of. */
  private left = 0;
  private shows: Turn | null = null;
  /** It does not have this one yet. */
  private rough = false;
  private breaks = false;
  private dazzle = 0;
  private used = 0;
  private aped = 0;
  private since = 0;
  private soon: { readonly turn: Turn; in: number } | null = null;
  private sound: AudioHandle | null = null;
  private readonly ear = new Ear(1.1);
  private wink = 3;

  constructor(
    readonly home: Vec3,
    private readonly seed: number,
  ) {
    this.yaw = chance(seed * 1.9) * PI * 2;
  }

  /** It is there, on ground that has been loaded. */
  get about(): boolean {
    return this.placed;
  }

  get performing(): boolean {
    return this.left > 0;
  }

  /** Seconds that are left of it, and some more of them. */
  get lasting(): number {
    return this.left;
  }
  extend(seconds: number): void {
    this.left += seconds;
  }

  /** What it is performing, also between two calls. */
  get piece(): Turn | null {
    return this.performing ? this.shows : null;
  }

  /** Where its light is, and its mouth near enough. */
  crown(out: Point): Point {
    const { position: p, nose, pose } = this;
    out[0] = p[0] + nose[0] * 0.25;
    out[1] = p[1] + 0.2 + 0.32 * pose.up;
    out[2] = p[2] + nose[2] * 0.25;
    return out;
  }

  /** Where the end of a fin is, near enough: -1 for its right one, and 1 for its left. */
  tip(side: -1 | 1): Point {
    const { position: p, nose, pose, beat, roll } = this;
    const lift = pose.open * (0.26 + 0.34 * pose.push * sin(beat - 1.5));
    const x = side * (ROOT.x + SPAN * cos(lift) * pose.open);
    const y = ROOT.y + 0.04 * pose.up + SPAN * sin(lift);
    const z = ROOT.z - 0.1 - 0.11 * pose.up;
    // From there into the sea, along the slope that it sits on.
    const level = hypot(nose[0], nose[2]);
    const [c, s] = [cos(roll), sin(roll)];
    const [out, up] = [x * c - y * s, x * s + y * c];
    return [
      p[0] + nose[0] * z + (nose[2] * out - nose[0] * nose[1] * up) / level,
      p[1] + nose[1] * z + level * up,
      p[2] + nose[2] * z - (nose[0] * out + nose[2] * nose[1] * up) / level,
    ];
  }

  reset(): void {
    this.stop(0);
    Object.assign(this.pose, still);
    this.mood = 'flat';
    this.turn = this.shows = this.soon = null;
    this.left = this.frights = this.calls = this.aped = this.dazzle = this.used = this.since = 0;
    this.placed = this.rough = false;
    this.far = Infinity;
  }

  /** Go through with this for so many seconds, as often as there is breath for it. */
  perform(turn: Turn, seconds: number, listener: Vec3, rough = false): void {
    this.shows = turn;
    this.left = seconds;
    this.rough = rough;
    this.frights = this.calls = 0;
    const { position: p } = this;
    // Whoever it is for should have the best of it.
    this.yaw = atan2(listener[0] - p[0], listener[2] - p[2]);
    this.settleOn();
    this.go('resting', 3.5);
  }

  /** Somebody has taken a picture of it. */
  flashed(at: Vec3): void {
    if (apart(at, this.position) < POSES) this.ape('shutter', 1.7);
  }

  finish(): void {
    this.left = 0;
    this.shows = null;
  }

  private ape(turn: Turn, after: number): void {
    if (this.aped >= BORED || this.soon || this.mood === 'hushed') return;
    this.aped++;
    this.since = 0;
    this.soon = { turn, in: after };
  }

  private go(mood: MimicMood, lasts: number): void {
    this.mood = mood;
    this.clock = 0;
    this.lasts = lasts;
  }

  private stop(fade: number): void {
    this.sound?.stop(fade);
    this.sound = null;
  }

  /** Lie on the ground as it is there. False where there is none yet. */
  private lie(sea: Sea): boolean {
    const [x, y, z] = this.home;
    const at = (dx: number, dz: number) => sea.floor(x + dx, z + dz, y + 3);
    const [e, w, n, s] = [at(0.4, 0), at(-0.4, 0), at(0, -0.4), at(0, 0.4)];
    if (e === null || w === null || n === null || s === null) return false;
    this.slope = [(e - w) / 0.8, (s - n) / 0.8];
    this.position[0] = x;
    this.position[1] = (e + w + n + s) / 4;
    this.position[2] = z;
    this.settleOn();
    return (this.placed = true);
  }

  /** Turned as it is, along the slope that it lies on. */
  private settleOn(): void {
    const { nose, slope } = this;
    const [s, c] = [sin(this.yaw), cos(this.yaw)];
    const on = slope[0] * s + slope[1] * c;
    const long = hypot(1, on);
    [nose[0], nose[1], nose[2]] = [s / long, on / long, c / long];
    this.roll = Math.atan(slope[0] * c - slope[1] * s);
  }

  /** `eye` is whoever might see it. */
  update(sea: Sea, dt: number, eye: Vec3, voice: Voice): void {
    if (!this.placed && !this.lie(sea)) {
      this.far = Infinity;
      return;
    }
    const { position: p } = this;
    this.far = apart(p, eye);
    this.clock += dt;
    this.left = max(0, this.left - dt);
    this.used = max(0, this.used - dt);
    this.dazzle = max(0, this.dazzle - dt);
    if ((this.since += dt) > AGAIN) this.aped = 0;
    if (this.far < 60) this.heed(sea, dt);
    this.act(dt, voice);
    this.hold(sea, dt);
  }

  /** What there is to be afraid of, and to laugh at. */
  private heed(sea: Sea, dt: number): void {
    const { position: p, mood } = this;
    const { visitor, around, lamps } = sea;
    const off = apart(p, visitor.position);
    const call = visitor.near ? this.ear.hear(around.whistles, dt, p, APES) : null;
    // The end of it is what it remembers.
    if (call) this.ape(WHISTLES[call].at(-1) ?? 'rising', 0.05);
    const loud = off < NOISE && visitor.noise > 0.25;
    const rushed = off < HASTE && visitor.speed > HURRY;
    const hunted = around.hunters.some(({ position }) => apart(position, p) < 14);
    const scared = visitor.near && (loud || rushed || off < TOUCHED);
    if (scared || hunted) {
      this.soon = null;
      if (mood === 'hushed') this.clock = 0;
      else if (mood !== 'flat') {
        // In the middle of a note.
        this.stop(0.12);
        this.turn = null;
        if (++this.frights >= ENOUGH) this.finish();
        this.go('hushed', CALM);
      }
      return;
    }
    if (mood === 'flat' || this.used || off > 30) return;
    if (lit(lamps, [p[0], p[1] + 0.4, p[2]]) < 0.3) return;
    this.dazzle = DAZZLED;
    this.used = USED;
  }

  private act(dt: number, voice: Voice): void {
    const { clock, lasts, mood, soon } = this;
    if (soon && (mood === 'flat' || mood === 'resting') && (soon.in -= dt) <= 0) {
      this.soon = null;
      this.breaks = false;
      this.begin(soon.turn, voice);
      return;
    }
    if (mood === 'hushed') {
      if (clock > lasts) this.go(this.left > 0 ? 'resting' : 'flat', 5);
    } else if (mood === 'flat') return;
    else if (mood === 'resting') {
      if (soon || this.dazzle) return;
      if (!this.shows || !this.left) this.go('flat', 0);
      else if (clock > lasts) {
        this.breaks = this.rough;
        this.begin(this.shows, voice);
      }
    } else if (mood === 'filling') {
      if (clock < lasts || !this.turn) return;
      const at = this.crown([0, 0, 0]);
      this.sound = voice(this.turn, at, this.breaks ? 0.4 : 1);
      this.calls++;
      this.go('calling', LONG[this.turn][0] * (this.breaks ? 0.42 : 1));
    } else if (clock > lasts) {
      if (this.breaks) this.stop(0.09);
      this.sound = null;
      const [, soonest, latest] = LONG[this.turn ?? 'rising'];
      const luck = chance(this.seed + this.calls * 1.7);
      const rests = this.calls % ROUND ? 0 : RESTS;
      this.turn = null;
      this.go('resting', soonest + (latest - soonest) * luck + rests);
    }
  }

  private begin(turn: Turn, voice: Voice): void {
    this.turn = turn;
    voice('gulp', this.crown([0, 0, 0]), 1);
    this.go('filling', FILLS);
  }

  /** What it should look like now, and getting there. */
  private hold(sea: Sea, dt: number): void {
    const { pose, mood, clock, lasts, turn } = this;
    const want: Pose = { ...still };
    // It keeps its fins out and its lights on, as long as it is supposed to be something that has some.
    const poses = this.shows === 'manta' && this.left > 0 && !this.rough;
    if (mood === 'resting' && !this.dazzle) {
      Object.assign(want, { up: 0.75, sac: 0.16 + 0.06 * uneven(sea.time * 1.3), open: 0.05 });
      if (poses) Object.assign(want, { up: 0.9, open: 0.9, tips: 0.75, push: 0.35 });
    } else if (mood === 'resting') Object.assign(want, { up: 0.5, sac: 0.1 });
    else if (mood === 'filling' && turn)
      Object.assign(want, acts[turn](9, 0), {
        ...{ lure: 0, shake: 0, sac: ease(clock, 0, FILLS * 0.9) },
        tips: poses ? 0.75 : 0,
      });
    else if (mood === 'calling' && turn)
      Object.assign(want, acts[turn](clock, clamp(clock / lasts)));
    // A light goes on and off at once, and everything else takes its time.
    const quick = mood === 'hushed';
    pose.up = settle(pose.up, want.up, quick ? 9 : 2.6, dt);
    pose.open = settle(pose.open, want.open, quick ? 7 : 1.7, dt);
    pose.sac = settle(pose.sac, want.sac, quick ? 8 : 6, dt);
    pose.shake = settle(pose.shake, want.shake, 14, dt);
    pose.push = settle(pose.push, want.push, 2, dt);
    pose.stroke = settle(pose.stroke, want.stroke, 5, dt);
    pose.tips = settle(pose.tips, want.tips, quick ? 20 : 4, dt);
    pose.lure = want.lure;
    this.beat = (this.beat + dt * pose.stroke) % (PI * 2);
    this.blink(dt, sea);
  }

  private blink(dt: number, sea: Sea): void {
    this.wink -= dt;
    if (this.wink < -0.16) this.wink = 2.5 + 5 * chance(sea.time * 0.7 + this.seed);
    const { mood } = this;
    const asleep = mood === 'flat' && !this.soon && sea.night < 0.5;
    // Through a crack it still sees whoever comes.
    const watching = asleep ? 0.8 - 0.5 * ease(-this.far, -9, -3) : mood === 'hushed' ? 0.55 : 0;
    const strains = mood === 'calling' && abs(this.pose.shake) > 0.3 ? 0.55 : 0;
    const want = this.wink < 0 || this.dazzle ? 1 : max(watching, strains);
    this.shut = settle(this.shut, want, 16, min(dt, 0.1));
  }

  /** Round towards whoever it is for, a little at a time, and never while it is at it. */
  face(at: Vec3, dt: number): void {
    if (this.mood !== 'resting' || this.clock < 2) return;
    const { position: p } = this;
    const off = veer(this.yaw, atan2(at[0] - p[0], at[2] - p[2]));
    if (abs(off) < 0.12) return;
    this.yaw += clamp(off, -0.35 * dt, 0.35 * dt);
    this.settleOn();
  }
}
