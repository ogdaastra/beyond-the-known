import type { Vec3 } from '../contracts';
import { HOARD } from '../core/hoard';
import { chance, flat, settle, Walker, type Footing } from './land';
import { PACE, type Stray } from './lost';
import type { Point } from './round';
import { apart, clamp, veer, type Visitor } from './sea';

const { atan2, cos, max, min, sin } = Math;
/** Metres that it sets out from for something, and seconds that this takes it. */
const COMES = 17;
export const ARRIVES = COMES / PACE;
/** Metres ahead on the way that it looks. */
const AHEAD = 1.7;
/** How far it may fall behind before the way waits for it, and for how many seconds. */
const LAGS = 4.5;
const STUCK = 9;
/** Seconds that it takes to dig itself in, and to get out again. */
const DIGS = 3;
/** Metres over its feet that a load lies, and under the bed when it has gone down with it. */
const BACK = 0.112;
const DEEP = 0.5;

export type PorterMood = 'coming' | 'lifting' | 'carrying' | 'placing' | 'tucked' | 'under' | 'leaving'; // prettier-ignore

/** What it asks of the way of a thing. */
export interface Trail {
  /** The place `s` metres from where the thing lay. */
  at(s: number, out: Point): Point;
  smooth(s: number, out: Point): Point;
  readonly length: number;
}

/**
 * Takes home what somebody has lost. It comes along the way that it is going to go back, gets under
 * the thing, and carries it over its head the whole way. Several of them carry something large.
 */
export class Porter {
  readonly walkers: Walker[] = [];
  readonly size: number;
  mood: PorterMood = 'coming';
  arms = 0;
  tuck = 0;
  /** 1 is right down in the bed, and out of sight. */
  dug = 0;
  /** Set for one frame, as it begins to dig itself in or out. */
  digs = false;
  /** Set for one frame, when it has got hold of the thing. */
  lifts = false;
  /** It has done all that it came for, and nobody can see it any more. */
  done = false;
  /** The thing as it is drawn: where it lies, and which way its top points. */
  readonly load: Point = [0, 0, 0];
  readonly up: Point = [0, 1, 0];
  turn = 0;
  /** It takes the thing down into the bed with it, or up out of there. */
  private sinks = false;
  /** There is no way on from here, so it goes under and comes up again farther on. */
  gaveUp = false;
  private wait = 0;
  private stuck = 0;
  private before: PorterMood = 'coming';
  private readonly goal: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];

  constructor(
    readonly stray: Stray,
    private readonly trail: Trail,
    readonly index: number,
    crew: number,
  ) {
    this.size = 0.86 + 0.4 * chance(index * 1.9);
    for (let i = 0; i < crew; i++) this.walkers.push(new Walker(-Infinity));
    this.turn = stray.turn;
  }

  private get first(): Walker {
    const [first] = this.walkers;
    if (!first) throw new Error('Nobody came');
    return first;
  }

  /** Nobody else can say where the thing is, for as long as it is on somebody's back. */
  get carries(): boolean {
    const { mood, before } = this;
    const now = mood === 'tucked' || mood === 'under' ? before : mood;
    return now === 'carrying' || now === 'placing' || now === 'lifting';
  }

  /** `seen` is whether anybody would notice if it were suddenly there. */
  start(land: Footing, seen: boolean): boolean {
    const { stray, trail, spot, load } = this;
    const loaded = stray.gone > 0;
    const s = loaded ? stray.gone : min(trail.length, COMES, max(3, stray.wait * PACE));
    trail.at(s, spot);
    const y = land.floor(spot[0], spot[2], stray.at[1] + 40);
    if (y === null) return false;
    spot[1] = y;
    trail.smooth(s + (loaded ? 1 : -1), this.goal);
    const heading = atan2(this.goal[0] - spot[0], this.goal[2] - spot[2]);
    this.walkers.forEach((one, i) => {
      const [x, z] = this.beside(spot, heading, i);
      one.place([x, land.floor(x, z, y + 2) ?? y, z], heading);
      one.lie(land, 0.13);
    });
    this.dug = seen ? 1 : 0;
    this.digs = seen;
    this.mood = this.before = loaded ? 'carrying' : 'coming';
    this.arms = loaded ? 1 : 0;
    for (const k of [0, 1, 2] as const) load[k] = loaded ? spot[k] : stray.at[k];
    if (loaded) load[1] += seen ? -DEEP : BACK * this.size;
    this.sinks = loaded && seen;
    this.wait = 0;
    return true;
  }

  /** Where the others of them go, on both sides of the first and a little behind it. */
  private beside([x, , z]: Vec3, heading: number, i: number): readonly [x: number, z: number] {
    if (!i) return [x, z];
    const side = (i % 2 ? 1 : -1) * 0.3;
    const back = -0.24;
    return [
      x + cos(heading) * side + sin(heading) * back,
      z - sin(heading) * side + cos(heading) * back,
    ];
  }

  /** Somebody took it off its back. */
  robbed(): void {
    this.mood = this.before = 'leaving';
    this.wait = 0;
  }

  /** `wary` is how much it knows of a storm, from 0 to 1. True once the thing lies in its place. */
  update(land: Footing, visitor: Visitor, dt: number, wary: number): boolean {
    this.digs = this.lifts = false;
    const { stray, trail, goal, spot, first } = this;
    const p = first.position;
    this.wait -= dt;
    const haste = visitor.speed + 4 * visitor.noise;
    const busy = this.mood !== 'leaving' && this.mood !== 'under';
    if (busy && this.stuck > STUCK) this.quit();
    else if (busy && wary > 0.5) {
      this.before = this.mood === 'tucked' ? this.before : this.mood;
      this.mood = 'under';
      this.digs = true;
      this.wait = 6;
    } else if (
      busy &&
      visitor.near &&
      haste > 1.2 &&
      apart(p, visitor.position) < 1.8 + 0.8 * min(4, haste)
    ) {
      if (this.mood !== 'tucked') this.before = this.mood;
      this.mood = 'tucked';
      this.wait = 3 + 3 * chance(this.index + stray.gone);
    }
    let pace = PACE;
    let goes = true;
    switch (this.mood) {
      case 'coming':
        for (const k of [0, 2] as const) goal[k] = stray.at[k];
        if (flat(p, goal) > 0.14) break;
        goes = false;
        this.mood = 'lifting';
        this.wait = 1.1;
        break;
      case 'lifting':
        goes = false;
        if (this.wait > 0) break;
        this.mood = 'carrying';
        this.lifts = true;
        stray.wait = 0;
        stray.gone = 0.01;
        break;
      case 'carrying': {
        trail.at(stray.gone, spot);
        const lag = flat(p, spot);
        if (lag < LAGS) {
          stray.gone += PACE * dt;
          this.stuck = max(0, this.stuck - dt);
        } else this.stuck += dt;
        if (stray.gone >= trail.length) {
          stray.gone = trail.length;
          trail.at(trail.length, goal);
          pace = 0.34;
          if (flat(p, goal) > 0.14 && this.stuck < STUCK) break;
          goes = false;
          this.mood = 'placing';
          this.wait = 0.9;
          break;
        }
        // Round a corner that cannot be cut it keeps to the way that it knows.
        if (this.stuck > 1.5) trail.at(stray.gone + 0.4, goal);
        else trail.smooth(stray.gone + AHEAD, goal);
        break;
      }
      case 'placing':
        goes = false;
        if (this.wait > 0) break;
        this.mood = this.before = 'leaving';
        this.wait = 0;
        return true;
      case 'tucked':
        goes = false;
        if (this.wait <= 0) this.mood = this.before;
        break;
      case 'under':
        goes = false;
        if (this.gaveUp) this.done = this.dug >= 1;
        else if (wary > 0) this.wait = 4 + 12 * chance(this.index * 2.9);
        else if (this.wait <= 0) {
          this.mood = this.before;
          this.digs = true;
        }
        break;
      case 'leaving': {
        // Out from among what lies there first, and then down.
        const [x, z] = [p[0] - HOARD.at[0], p[2] - HOARD.at[1]];
        const out = Math.hypot(x, z);
        const clear = out > HOARD.radius + 1.2;
        goes = !clear && this.wait > -14;
        if (!goes) {
          if (!this.dug) this.digs = true;
          this.done = this.dug >= 1;
          break;
        }
        const turn = out > 0.2 ? atan2(x, z) : this.index;
        goal[0] = p[0] + sin(turn + 0.3) * 2;
        goal[2] = p[2] + cos(turn + 0.3) * 2;
        pace = 0.4;
        break;
      }
    }
    const under = this.mood === 'under' || (this.mood === 'leaving' && !goes);
    this.dug = clamp(this.dug + (under ? dt : -dt) / DIGS);
    // It has to be out before it can go anywhere.
    if (this.dug > 0.2) goes = false;
    else if (!this.gaveUp) this.sinks = false;
    if (!goes) first.halt(dt);
    else if (!first.walk(land, dt, goal, pace, 5)) this.stuck += dt;
    first.lie(land, 0.13);
    this.walkers.forEach((one, i) => {
      if (i) {
        const [x, z] = this.beside(p, first.heading, i);
        if (goes && Math.hypot(x - one.position[0], z - one.position[2]) > 0.05)
          one.walk(land, dt, [x, p[1], z], pace * 1.5, 7);
        else {
          one.halt(dt);
          one.heading += veer(one.heading, first.heading) * (1 - Math.exp(-3 * dt));
        }
        one.lie(land, 0.13);
      }
      one.step(dt, 0.055 * this.size, 0.62, 0.56);
    });
    const low = this.mood === 'tucked' || this.mood === 'under' || this.mood === 'placing';
    this.arms = settle(this.arms, this.carries && this.mood !== 'placing' ? 1 : 0, 6, dt);
    this.tuck = settle(this.tuck, low ? 1 : 0, 6, dt);
    if (this.carries) this.hold(dt);
    return false;
  }

  private quit(): void {
    this.before = this.mood;
    this.mood = 'under';
    this.digs = this.sinks = this.gaveUp = true;
  }

  /** On its back, or on the ground over it for as long as it lies flat. */
  private hold(dt: number): void {
    const { first, load, up, size, mood } = this;
    const { position: p, nose, beat, speed } = first;
    const down = this.dug > 0.05 || mood === 'placing';
    const high = down
      ? 0.01 - (this.sinks ? DEEP * this.dug : 0)
      : (BACK - 0.05 * this.tuck) * size;
    const sway = 0.012 * sin(beat * 2) * min(1, speed * 3);
    const rate = mood === 'lifting' ? 5 : 12;
    const along = mood === 'placing' ? 0 : 0.09;
    load[0] = settle(load[0], p[0] + nose[0] * along, rate, dt);
    load[1] = settle(load[1], p[1] + high + sway, mood === 'placing' ? 5 : rate, dt);
    load[2] = settle(load[2], p[2] + nose[2] * along, rate, dt);
    // It rocks a little with every step, and leans with the ground.
    up[0] = settle(up[0], -nose[0] * nose[1] + 0.05 * cos(beat), 6, dt);
    up[2] = settle(up[2], -nose[2] * nose[1] + 0.05 * sin(beat), 6, dt);
    up[1] = Math.sqrt(max(0.1, 1 - up[0] ** 2 - up[2] ** 2));
    this.turn += veer(this.turn, first.heading + this.stray.turn) * (1 - Math.exp(-1.2 * dt));
  }
}
