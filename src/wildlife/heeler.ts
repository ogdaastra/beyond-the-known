import type { Vec3 } from '../contracts';
import type { Ball } from './bulk';
import { CURL, EYES, LONG, NOSE } from './heeler-body';
import { chance, flat, settle } from './land';
import type { Point } from './round';
import { apart, clamp, ease, Rover, veer, type Lamp, type Sea } from './sea';
import { LOST, Sightline } from './vigil';
import { uneven } from '../core/uneven';

const { abs, atan2, cos, exp, floor, hypot, max, min, sin } = Math;
const AXES = [0, 1, 2] as const;

/** Seconds from one night to the next. */
const DAY = 28 * 60;
/** How dark it is when it gets up, and when it goes home. */
const DUSK = 0.72;
const DAWN = 0.45;
/** Out of so many nights, those on which it takes any notice of a diver. */
const NIGHTS = 0.65;
/** Metres round its bed that it comes to a lamp from, and that it goes along with one. */
export const RANGE = 230;
const LEASH = 300;
/** Metres down that somebody has to be, and at which it turns back. */
export const DEEP = 20;
const SHALLOW = 13;
/** Seconds of one lamp in the dark until it has found it. */
const FINDS = [55, 165] as const;
/** Metres from which it comes, all of them out of sight. */
const COMES = 42;
/** The furthest it hangs back from somebody, and the least. */
const BACK = [10, 17] as const;
/** Radians from the way somebody looks: where it swims, and how far it comes round now and then. */
const HEELS = 2.2;
const RIM = 0.4;
/** Seconds that it stays there, and then it falls back again. */
const PEEKS = 3.4;
/** Closer to the middle of a look than this it has been seen. As a cosine, and in metres. */
const CAUGHT = 0.95;
const SHOWS = 27;
/** Seconds of that, because everybody's look passes over things. */
const GLIMPSE = 0.18;
/** Seconds that it looks back at them, and then it is on its way. */
const HOLDS = 0.5;
/** So many looks at it, or so many seconds of one lamp, and it has had enough for one night. */
const LOOKS = 3;
const STAYS = [130, 250] as const;
/** Metres of water that it leaves between itself and rock, and that it looks ahead for some. */
const CLEAR = 1.9;
const AHEAD = [0, 3, 6, 10, 14] as const;
/** Seconds without a lamp until it goes past to see where that went, and how close, in metres. */
const WONDERS = 3.6;
const PASSES = 3.3;
/** Metres from its bed at which it opens its eyes, and from which it won't be looked at any longer. */
const STIRS = 9;
const TOUCHED = 1.7;
/** How high it lies over the bed. */
const LIES = 0.27;

export type HeelerMood =
  /** On its bed, and out for the night with nobody about. */
  | 'asleep'
  | 'away'
  /** Getting up, because somebody would not leave it alone. */
  | 'rousing'
  /** Behind somebody, and round at the edge of what they can see. */
  | 'behind'
  | 'edge'
  /** It has been looked at. */
  | 'backing'
  | 'hidden'
  /** The light is out, and it comes to see why. */
  | 'passing'
  | 'leaving';

const follows: ReadonlySet<HeelerMood> = new Set([
  'behind',
  'edge',
  'backing',
  'hidden',
  'passing',
]);

/** Ways that it could lie. */
const WAYS = 16;
/** The ground that it takes up, from the middle of that, curled up to its left and to its right. */
const laid = ([-1, 1] as const).map((curls) => {
  const k = (CURL * curls) / LONG;
  const each: [side: number, on: number][] = [];
  for (let z = NOSE - 0.2; z > NOSE - LONG + 0.4; z -= 0.6)
    for (const u of [-0.95, 0, 0.95])
      each.push([(1 - cos(k * z)) / k + cos(k * z) * u, sin(k * z) / k - sin(k * z) * u]);
  const middle = [0, 1].map((i) => each.reduce((sum, one) => sum + (one[i] ?? 0), 0) / each.length);
  const [mu = 0, mv = 0] = middle;
  const at = each.map(([u, v]) => [u - mu, v - mv] as const);
  const sum = (of: (u: number, v: number) => number) =>
    at.reduce((all, [u, v]) => all + of(u, v), 0);
  return {
    ...{ at, middle: [mu, mv] as const },
    ...{ uu: sum((u) => u * u), vv: sum((_, v) => v * v), uv: sum((u, v) => u * v) },
  };
}) as unknown as readonly [Laid, Laid];
interface Laid {
  readonly at: readonly (readonly [side: number, on: number])[];
  readonly middle: readonly [side: number, on: number];
  readonly uu: number;
  readonly vv: number;
  readonly uv: number;
}
const heights: number[] = [];

/** What it goes by, besides the sea. */
export interface Watched {
  readonly eye: Vec3;
  readonly gaze: Vec3;
  /** The planet's hour, in seconds. */
  readonly hour: number;
}

/**
 * Alone, and it hunts by other animals' light. Whatever runs from a lamp in the dark runs out of the
 * beam, and that is where it waits. A diver's lamp does as well as any. It keeps out of the light and
 * behind whoever carries it, and gives way as soon as they turn round. By day it sleeps on the bed.
 * It never touches anybody.
 */
export class Heeler {
  readonly rover = new Rover(1.7, 3, { girth: 0.8, fore: 1.7, aft: 4 });
  mood: HeelerMood = 'away';
  /** Where the wave in its fins has got to. It runs the other way when the animal does. */
  beat = 0;
  /** 1 is lying down, curled up. */
  rest = 1;
  /** Metres from its nearest part to whoever looks. */
  far = Infinity;
  /** How often it has been looked at this night. */
  looks = 0;
  /** It is about to swim through a school. For whoever keeps those. */
  hungry = 0;
  readonly balls: readonly Ball[] = [0.68, 0.68, 0.6, 0.42, 0.25].map((girth) => ({
    at: [0, 0, 0] as Point,
    girth,
  }));
  /** Whether it curls up to its left or its right. */
  readonly curls: number;
  /** Which way it lies. */
  readonly turned: number;
  private clock = 0;
  private lasts = 0;
  private side = 1;
  private swaps = false;
  private turns = 0;
  private shut = 1;
  private shine = 0;
  private wink = 5;
  /** Seconds that the lamp has been in its waters tonight, that it has been out, and of rock overhead. */
  private lamplit = 0;
  private unlit = 0;
  private covered = 0;
  private calm = 0;
  private caught = 0;
  /** Seconds that it has gone along with somebody. */
  private kept = 0;
  /** Which way it goes past them. */
  private way: readonly [x: number, z: number] = [0, 1];
  private night = -1;
  /** It has been past already, and it has had enough. */
  private passed = false;
  private done = false;
  private placed = false;
  private readonly sight = new Sightline();
  private readonly goal: Point = [0, 0, 0];
  private readonly head: Point = [0, 0, 0];

  constructor(
    readonly home: Vec3,
    private readonly seed: number,
  ) {
    this.curls = chance(seed * 3.7) < 0.5 ? -1 : 1;
    this.turned = chance(seed * 1.9) * Math.PI * 2;
  }

  get following(): boolean {
    return follows.has(this.mood);
  }

  /** Whether there is anything of it to see. */
  get about(): boolean {
    return this.mood !== 'away' && this.placed;
  }

  /** Light that its eyes give back, or, below 0, how far they are shut. */
  get eyes(): number {
    const open = 1 - 2 * this.shut;
    return open > 0 ? this.shine * open : open;
  }

  /** How far round its body is bent, and how hard its fins work. */
  get bend(): number {
    return 0.55 * this.rover.bend * (1 - this.rest) + CURL * this.curls * this.rest;
  }
  get push(): number {
    return clamp(0.28 + 0.13 * this.rover.speed) * (1 - this.rest);
  }

  reset(): void {
    this.turn('away');
    this.placed = this.passed = this.done = false;
    this.looks = this.lamplit = this.unlit = this.covered = this.calm = 0;
    this.night = -1;
    this.far = Infinity;
  }

  private turn(mood: HeelerMood, lasts = 0): void {
    this.mood = mood;
    this.clock = 0;
    this.lasts = lasts;
  }

  /** A point of its back, `z` metres from its middle towards its nose. The same arc as in its shader. */
  along(z: number, out: Point): Point {
    const { position: p, nose, roll } = this.rover;
    const k = this.bend / LONG;
    const a = -k * z;
    const by = abs(k) < 1e-3 ? 0 : (1 - cos(a)) / k;
    const on = abs(k) < 1e-3 ? z : -sin(a) / k;
    const level = max(1e-3, hypot(nose[0], nose[2]));
    // Its left, with the lean of whatever it lies on.
    const flat = cos(roll) / level;
    const lean = (sin(roll) * nose[1]) / level;
    out[0] = p[0] + nose[0] * on + (nose[2] * flat - nose[0] * lean) * by;
    out[1] = p[1] + nose[1] * on + sin(roll) * level * by;
    out[2] = p[2] + nose[2] * on - (nose[0] * flat + nose[2] * lean) * by;
    return out;
  }

  /**
   * Put it down on its bed, asleep, turned whichever way the ground is flattest under all of it. False
   * where the bed is not there yet.
   */
  private lie(sea: Sea): boolean {
    const { home, rover, turned } = this;
    const [x, y, z] = home;
    const under = laid[this.curls < 0 ? 0 : 1];
    let least = Infinity;
    for (let i = 0; i < WAYS; i++) {
      const a = turned + (i / WAYS) * Math.PI * 2;
      const [s, c] = [sin(a), cos(a)];
      let [mean, side, on] = [0, 0, 0];
      for (const [n, [u, v]] of under.at.entries()) {
        const bed = sea.floor(x + c * u + s * v, z - s * u + c * v, y + 4);
        if (bed === null) return false;
        heights[n] = bed;
        mean += bed / under.at.length;
      }
      // The plane that comes closest to the ground.
      for (const [n, [u, v]] of under.at.entries()) {
        const high = (heights[n] ?? mean) - mean;
        side += high * (u * under.vv - v * under.uv);
        on += high * (v * under.uu - u * under.uv);
      }
      const whole = under.uu * under.vv - under.uv ** 2;
      [side, on] = [side / whole, on / whole];
      let out = 0;
      for (const [n, [u, v]] of under.at.entries())
        out = max(out, (heights[n] ?? mean) - mean - side * u - on * v);
      if (out >= least) continue;
      least = out;
      const [u, v] = under.middle;
      const long = hypot(1, on);
      const high = mean - side * u - on * v + out + LIES;
      rover.place([x - c * u - s * v, high, z + s * u - c * v]);
      [rover.nose[0], rover.nose[1], rover.nose[2]] = [s / long, on / long, c / long];
      rover.roll = Math.atan(side);
    }
    this.rest = this.shut = 1;
    this.shine = 0;
    this.placed = true;
    this.turn('asleep');
    return true;
  }

  /** How plainly somebody would see it, if there were light enough: by the nearest part to their look. */
  private look({ eye, gaze }: Watched): { on: number; front: number; far: number } {
    let on = -1;
    let front = -1;
    let least = Infinity;
    for (const [i, { at, girth }] of this.balls.entries()) {
      const far = max(0.1, apart(at, eye));
      least = min(least, far - girth);
      const [x, y, z] = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
      on = max(on, (x * gaze[0] + y * gaze[1] + z * gaze[2]) / far);
      if (i === 1) front = on;
    }
    return { on, front, far: max(0, least) };
  }

  update(sea: Sea, dt: number, watched: Watched): void {
    const { rover, home } = this;
    const { visitor } = sea;
    const { eye, hour } = watched;
    this.clock += dt;
    this.tonight(sea, hour);
    if (this.mood === 'away') {
      this.far = Infinity;
      if (!this.come(sea, dt, watched)) return;
    }
    if (this.mood === 'asleep') {
      this.sleep(sea, dt, watched);
      return;
    }
    const beam = sea.lamps.find(({ direction }) => direction) ?? null;
    this.unlit = beam ? 0 : this.unlit + dt;
    this.body();
    const { on, front, far } = this.look(watched);
    this.far = far;
    if (this.mood === 'rousing') this.rouse(sea, dt);
    else {
      if (this.following) {
        // Somebody else's place, or another save.
        if (apart(rover.position, visitor.position) > 95) {
          this.turn('away');
          return;
        }
        if (this.enough(sea, dt)) this.turn('leaving');
        else this.follow(sea, dt, watched, beam, front, far);
      }
      if (this.mood === 'leaving') {
        const v = visitor.position;
        this.flee(v, 16);
        const last = far > 58 || (far > 40 && on < 0.5);
        if (last) {
          this.done = true;
          this.turn('away');
          this.far = Infinity;
          return;
        }
        this.swim(sea, dt, 3.4 + 2.6 * ease(this.clock, 0, 4), 1.3);
      }
    }
    if (visitor.near && this.mood !== 'rousing') rover.keepOff(visitor.position, 2.5);
    this.rest = settle(this.rest, 0, 1.1, dt);
    this.fins(dt);
    this.see(watched, beam, dt);
    this.body();
    // It has a bed to go back to, but not through somebody.
    if (flat(home, eye) > LEASH + 120) this.turn('away');
  }

  /** A new night, with new luck. */
  private tonight(sea: Sea, hour: number): void {
    if (sea.night < DAWN) return;
    const night = floor(hour / DAY);
    if (night === this.night) return;
    this.night = night;
    this.passed = this.done = false;
    this.looks = this.lamplit = 0;
  }

  /** Whether it takes an interest in anybody on this night. */
  get keen(): boolean {
    return !this.done && chance(this.night * 2.31 + this.seed * 1.7) < NIGHTS;
  }

  /** From wherever it is. True once it is somewhere that it could be seen. */
  private come(sea: Sea, dt: number, watched: Watched): boolean {
    const { home, rover, seed } = this;
    const { visitor } = sea;
    const { eye, gaze } = watched;
    const v = visitor.position;
    const off = flat(home, eye);
    if (sea.night < DAWN) {
      // Nobody sees it lie down.
      const [dx, dy, dz] = [home[0] - eye[0], home[1] - eye[1], home[2] - eye[2]];
      const far = hypot(dx, dy, dz);
      const ahead = (dx * gaze[0] + dy * gaze[1] + dz * gaze[2]) / max(0.1, far);
      const back = !this.placed || (this.clock > 60 && (far > 42 || ahead < 0));
      return off < 90 && back && this.lie(sea);
    }
    this.placed = true;
    if (off > RANGE || !this.keen || !this.fair(sea, DEEP)) return false;
    this.lamplit += dt;
    const finds = FINDS[0] + (FINDS[1] - FINDS[0]) * chance(this.night * 1.3 + seed);
    if (this.lamplit < finds) return false;
    // Somewhere behind them, where no lamp reaches.
    const way = atan2(-gaze[0], -gaze[2]);
    for (let i = 0; i < 7; i++) {
      const a = way + (i % 2 ? -1 : 1) * 0.28 * i;
      const at: Point = [v[0] + sin(a) * COMES, v[1] + 2, v[2] + cos(a) * COMES];
      const bed = sea.floor(at[0], at[2]);
      if (bed === null) continue;
      at[1] = max(at[1], bed + 3);
      if (at[1] > v[1] + 16 || at[1] > -SHALLOW || sea.walls.holds(at, 4)) continue;
      rover.place(at);
      for (const k of AXES) rover.nose[k] = (v[k] - at[k]) / apart(v, at);
      this.rest = this.shut = this.shine = this.unlit = this.covered = this.calm = this.kept = 0;
      this.side = i % 2 ? -1 : 1;
      this.turn('behind', 14 + 12 * chance(seed + this.night));
      return true;
    }
    this.lamplit -= 6;
    return false;
  }

  /** Somebody down in the dark, out in the open, with a lamp and nothing louder than themselves. */
  private fair(sea: Sea, deep: number): boolean {
    const { visitor, lamps, night } = sea;
    const { position: v, near, craft, noise } = visitor;
    if (!near || craft || noise > 0.6 || night < DUSK || v[1] > -deep) return false;
    // Under a roof there is nowhere to be out of the way.
    return lamps.some(({ direction }) => direction) && (sea.floor(v[0], v[2]) ?? 0) < v[1];
  }

  private enough(sea: Sea, dt: number): boolean {
    const { visitor, night, around } = sea;
    const { position: v, near, craft, noise } = visitor;
    const over = (sea.floor(v[0], v[2]) ?? -Infinity) > v[1];
    this.covered = over ? this.covered + dt : 0;
    this.kept += dt;
    const stays = STAYS[0] + (STAYS[1] - STAYS[0]) * chance(this.night * 3.1 + this.seed);
    // Not in the middle of something.
    if (this.kept > stays && this.mood === 'behind') return true;
    if (!near || craft || noise > 0.75 || night < DAWN) return true;
    if (this.covered > 5 || this.unlit > 45 || v[1] > -SHALLOW) return true;
    return flat(this.home, v) > LEASH || around.giants.some((one) => apart(one.position, v) < 25);
  }

  /**
   * Swim for the goal, and over whatever stands in between. It lives in open water: nothing that has a
   * roof is any place for it, so the highest ground there is counts everywhere.
   */
  private swim(
    sea: Sea,
    dt: number,
    pace: number,
    grip: number,
    look?: Vec3,
    under?: number,
  ): void {
    const { rover, goal } = this;
    const { position: p, velocity: v } = rover;
    const [px, , pz] = p;
    const [dx, dz] = [goal[0] - px, goal[2] - pz];
    const far = max(0.1, hypot(dx, dz));
    let high = -Infinity;
    let wall = Infinity;
    for (const on of AHEAD) {
      const by = min(on, far) / far;
      const top = (sea.floor(px + dx * by, pz + dz * by) ?? -Infinity) + CLEAR;
      high = max(high, top);
      if (top > p[1] + 1 + on * 0.6) wall = min(wall, on);
      if (on >= far) break;
    }
    const { at: tail } = this.balls.at(-1) ?? { at: p };
    high = max(high, (sea.floor(tail[0], tail[2]) ?? -Infinity) + CLEAR);
    if (goal[1] < high) goal[1] = high;
    if (wall < 7) {
      // Too steep to swim over from here. Up first, along the face of it.
      const by = max(0, wall - 3) / far;
      goal[0] = px + dx * by;
      goal[2] = pz + dz * by;
    }
    rover.swim(sea, dt, goal, pace, grip, look, under);
    const top = sea.floor(p[0], p[2]) ?? -Infinity;
    // With its nose up its tail hangs lower than the rest of it.
    this.body();
    const sunk = (sea.floor(tail[0], tail[2]) ?? -Infinity) + 0.5 - tail[1];
    const short = max(top + 0.9 - p[1], sunk);
    if (short <= 0) return;
    if (short > 0.5) {
      [p[0], p[2]] = [px, pz];
      v[0] = v[2] = 0;
    }
    p[1] += min(short, 8 * dt);
    v[1] = max(v[1], 1.5);
  }

  /** Straight away from somebody, and not up. */
  private flee(from: Vec3, metres: number): void {
    const { goal } = this;
    const { position: p } = this.rover;
    const far = max(0.5, hypot(p[0] - from[0], p[2] - from[2]));
    goal[0] = p[0] + ((p[0] - from[0]) / far) * metres;
    goal[1] = p[1] + clamp((p[1] - from[1]) * 0.3, -3, 1);
    goal[2] = p[2] + ((p[2] - from[2]) / far) * metres;
  }

  private follow(
    sea: Sea,
    dt: number,
    { gaze }: Watched,
    beam: Lamp | null,
    on: number,
    far: number,
  ): void {
    const { rover, goal, clock } = this;
    const { visitor, time } = sea;
    const { position: v, velocity, speed, held = 0 } = visitor;
    const { position: p } = rover;
    this.calm = speed < 0.8 ? min(20, this.calm + dt) : max(0, this.calm - 3 * dt);
    this.hungry = max(0, this.hungry - dt);
    const waits = this.mood === 'behind' || this.mood === 'edge';
    const seen =
      !!beam &&
      on > CAUGHT &&
      far < min(SHOWS, beam.metres * 1.15) &&
      this.sight.look(dt, () => sea.around.sees(p));
    this.caught = seen ? this.caught + dt : 0;
    if (this.caught > GLIMPSE && (waits || this.mood === 'passing')) {
      this.looks++;
      this.turn('backing');
      return;
    }
    if (waits && (sea.around.veil?.(p) ?? 0) > LOST) {
      this.turn('hidden', 14 + 12 * chance(++this.turns + this.seed));
      return;
    }
    const dark = !beam && this.unlit > WONDERS && speed < 1.3 && !this.passed;
    if (dark && waits && far < 30 && sea.around.sees(p)) {
      this.passed = true;
      this.turn('passing');
      const off = max(1, flat(p, v));
      this.way = [(v[0] - p[0]) / off, (v[2] - p[2]) / off];
      return;
    }
    switch (this.mood) {
      case 'backing': {
        this.flee(v, 14);
        // It doesn't turn its back on them. There is no need to.
        const pace = clock < HOLDS ? 0.05 : min(8.5, 1.6 + 5 * (clock - HOLDS) + 0.5 * speed);
        this.swim(sea, dt, pace, clock < HOLDS ? 5 : 2.4, v, Infinity);
        if (far < 36 && clock < 9) return;
        if (this.looks >= LOOKS) this.turn('leaving');
        else this.turn('hidden', 16 + 26 * chance(this.looks + this.seed + this.night));
        return;
      }
      case 'passing': {
        // By way of whichever side it is on already, a little over their shoulder.
        const [dx, dz] = this.way;
        const on = (p[0] - v[0]) * dx + (p[2] - v[2]) * dz;
        const lead = on + 9;
        goal[0] = v[0] + velocity[0] + dz * PASSES * this.side + dx * lead;
        goal[1] = v[1] + 0.9;
        goal[2] = v[2] + velocity[2] - dx * PASSES * this.side + dz * lead;
        this.swim(sea, dt, 4.3, 2);
        if (on > 24 || clock > 16) this.turn('hidden', 20);
        return;
      }
      default:
    }
    const facing = atan2(gaze[0], gaze[2]);
    let [turn, out]: [number, number] = [HEELS, BACK[1]];
    if (this.mood === 'edge') {
      turn = RIM + 0.75 * (1 - ease(clock, 0, 4.5));
      out += 1.5;
    } else if (this.mood === 'hidden') out = 37;
    // Whoever keeps still for a while has it closer than they would like.
    else out += (BACK[0] - BACK[1]) * max(ease(this.calm, 6, 18), held);
    const a = facing + turn * this.side;
    goal[0] = v[0] + sin(a) * out + velocity[0] * 0.8;
    goal[1] = min(v[1] + 1.2 + 1.3 * uneven(time * 0.23 + this.seed), -SHALLOW * 0.7);
    goal[2] = v[2] + cos(a) * out + velocity[2] * 0.8;
    // Never straight through them to the other side.
    const bearing = atan2(p[0] - v[0], p[2] - v[2]);
    const round = veer(bearing, a);
    if (abs(round) > 0.9) {
      const next = bearing + 0.9 * Math.sign(round);
      const wide = max(out, min(flat(p, v), 30));
      goal[0] = v[0] + sin(next) * wide;
      goal[2] = v[2] + cos(next) * wide;
    }
    const peeks = this.mood === 'edge';
    // Over to their other side, but only from where that is behind their back.
    if (this.swaps && this.mood === 'behind' && abs(round) < 0.3) {
      this.side *= -1;
      this.swaps = false;
    }
    if (peeks && abs(round) < 0.14) this.lasts = min(this.lasts, clock + PEEKS);
    const pace = min(6.4, (peeks ? 3.7 : 1.6) + 1.15 * speed + 0.12 * max(0, far - out));
    // It keeps an eye on them, unless it has to swim to keep up.
    this.swim(sea, dt, pace, 1.5, v, speed < 1.2 ? 2.4 : 0.7);
    if (clock < this.lasts) return;
    if (this.mood === 'hidden') this.turn('behind', 16 + 20 * chance(++this.turns + this.seed));
    else if (this.mood === 'behind') this.turn('edge', 16);
    else {
      this.swaps = chance(++this.turns * 1.9 + this.seed) < 0.5;
      this.turn('behind', 22 + 26 * chance(this.turns * 2.7 + this.seed));
    }
  }

  private sleep(sea: Sea, dt: number, watched: Watched): void {
    const { rover, home } = this;
    const { visitor } = sea;
    const { eye } = watched;
    const { position: p } = rover;
    this.body();
    const { on, far } = this.look(watched);
    this.far = far;
    if (flat(home, eye) > 110) {
      this.placed = false;
      this.turn('away');
      return;
    }
    if (sea.night > DUSK && (far > 40 || on < 0.3)) {
      // It is up before anybody knows.
      this.turn('away');
      return;
    }
    const near = visitor.near && apart(p, visitor.position) < 25;
    const rude = visitor.speed > 3.4 || visitor.noise > 0.5 || visitor.craft;
    if (near && (far < TOUCHED - 0.9 || (far < 7 && rude) || sea.night > DUSK)) {
      this.turn('rousing');
      return;
    }
    // One look at whoever it is, and it goes back to sleep if they behave.
    const wakes = near && far < STIRS && (this.shut < 0.5 || on > 0.7);
    this.shut = settle(this.shut, wakes ? 0.12 : 1, wakes ? 1.6 : 0.7, dt);
    const beam = sea.lamps.find(({ direction }) => direction) ?? null;
    this.mirror(watched, beam, dt);
  }

  /** Up off the ground, and then away. */
  private rouse(sea: Sea, dt: number): void {
    const { rover, clock, goal } = this;
    const { position: p } = rover;
    this.shut = settle(this.shut, 0, 6, dt);
    if (clock < 1.4) {
      const bed = sea.floor(p[0], p[2], p[1] + 2) ?? p[1] - LIES;
      p[1] = min(p[1] + dt * 1.3 * ease(clock, 0, 0.8), bed + 2);
      for (let i = 0; i < 2; i++) {
        const a = sea.time * 9 + i * 2.4;
        const at: Vec3 = [p[0] + 1.6 * sin(a), bed + 0.15, p[2] + 1.6 * cos(a)];
        if (chance(sea.time + i) < 0.5)
          sea.stir('silt', at, [0.4 * sin(a), 0.35, 0.4 * cos(a)], 0.5, 5);
      }
      return;
    }
    this.flee(sea.visitor.position, 12);
    goal[1] += 2;
    this.swim(sea, dt, 1 + 3 * ease(clock, 1.4, 4), 1.4, sea.visitor.position, Infinity);
    if (clock > 5) this.turn('leaving');
  }

  /** The wave runs back along it to go forwards, and forwards to go back. */
  private fins(dt: number): void {
    const { velocity: v, nose } = this.rover;
    const on = v[0] * nose[0] + v[1] * nose[1] + v[2] * nose[2];
    const idle = 1.1 * exp(-abs(on) * 2);
    this.beat = (this.beat + dt * (3.3 * on + idle)) % 6283.2;
  }

  /** What its eyes give back of a lamp. It takes both: the beam near them, and them turned to it. */
  private mirror({ eye }: Watched, beam: Lamp | null, dt: number): void {
    const { head, rover } = this;
    let back = 0;
    if (beam?.direction) {
      this.along(EYES.on, head);
      const { direction: d, metres } = beam;
      const way = AXES.map((k) => head[k] - eye[k]);
      const [x = 0, y = 0, z = 0] = way;
      const far = max(0.1, hypot(x, y, z));
      const along = (x * d[0] + y * d[1] + z * d[2]) / far;
      const k = this.bend / LONG;
      // Its head is turned out of line with the rest of it when it is curled up.
      const yaw = atan2(rover.nose[0], rover.nose[2]) + k * EYES.on;
      const faces = -(x * sin(yaw) + z * cos(yaw)) / far;
      back =
        ease(along, 0.75, 0.95) * ease(faces, 0.3, 0.8) * (1 - ease(far, metres, metres * 1.7));
    }
    this.shine = settle(this.shine, 2.3 * back, 12, dt);
  }

  private see(watched: Watched, beam: Lamp | null, dt: number): void {
    const { mood, clock } = this;
    this.mirror(watched, beam, dt);
    this.wink -= dt;
    if (this.wink < -0.22) this.wink = 4 + 6 * chance(clock + this.seed);
    // It shuts them as it starts to go, and that is all there was to see.
    const hides = mood === 'backing' && clock > HOLDS;
    const shuts = hides || this.wink < 0;
    if (mood !== 'rousing') this.shut = settle(this.shut, shuts ? 1 : 0, shuts ? 17 : 9, dt);
  }

  private body(): void {
    this.balls.forEach(({ at }, i) => this.along(NOSE - 0.7 - i * 1.35, at as Point));
  }
}
