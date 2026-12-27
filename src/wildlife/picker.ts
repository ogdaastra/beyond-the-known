import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import type { Falls, Scrap } from './falls';
import { chance, flat, settle, Walker, type Footing, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, type Visitor } from './sea';

const { cos, max, min, sin, sqrt } = Math;
/** Metres from which one of them can tell that something has come down. */
const SMELLS = 34;
const PACE = 0.34;
const HURRY = 0.85;
/** How well one has to know somebody to look for scraps round their feet, and from how far off. */
const KNOWS = 0.4;
const COMES = 8;

export type PickerMood = 'searching' | 'fetching' | 'carrying' | 'tucked' | 'buried';

/**
 * Lives on whatever sinks. All of them within reach go to it at once, and each carries a piece off
 * to where it lives. They lie flat while somebody hurries by, and take no notice of anybody slow.
 * A storm finds nobody at home: they have all dug themselves in. On a roof they can only lie flat.
 */
export class Picker {
  readonly walker = new Walker(-Infinity);
  readonly size: number;
  mood: PickerMood = 'searching';
  /** Its arms, from folded to held out. */
  arms = 0;
  /** 1 is flat on the bed with its feet under it. */
  tuck = 0;
  /** 1 is right down in the bed, and out of sight. */
  dug = 0;
  /** Set for one frame, as it begins to dig itself in or out. */
  digs = false;
  /** Set for one frame, when it has found something. */
  found = false;
  seated = false;
  load: Scrap | null = null;
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  private wait: number;
  private turn: number;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
    /** What it walks on, for one that does not live on the bed. */
    readonly land?: Footing,
  ) {
    this.size = 0.7 + 0.6 * chance(index * 1.9);
    this.turn = index * 2.39996;
    this.wait = 5 * chance(index);
  }

  reset(): void {
    this.mood = 'searching';
    this.load = null;
    this.dug = 0;
  }

  private aim(out: number): void {
    const { ground, goal, turn } = this;
    goal[0] = ground.at[0] + sin(turn) * out;
    goal[2] = ground.at[2] + cos(turn) * out;
  }

  private place(land: Footing): boolean {
    const { ground, goal } = this;
    const built = this.land !== undefined;
    this.aim(ground.radius * 0.8 * sqrt(chance(built ? this.turn : this.index * 3.3)));
    const y = land.floor(goal[0], goal[2], ground.at[1] + 6);
    if (y === null) return false;
    if (built && !land.clear(goal[0], goal[2], y)) {
      this.turn += 2.39996;
      return false;
    }
    this.walker.place([goal[0], y, goal[2]], this.turn);
    return true;
  }

  private drop(): void {
    if (!this.load) return;
    this.load.taken = this.load.lies = false;
    this.load = null;
  }

  /** `wary` is how much it knows of a storm, from 0 to 1. */
  update(land: Footing, falls: Falls, visitor: Visitor, dt: number, wary = 0): void {
    this.found = this.digs = false;
    if (!this.seated) {
      this.seated = this.place(land);
      if (wary > 0.5) {
        this.mood = 'buried';
        this.dug = this.land ? 0 : 1;
      }
      return;
    }
    const { walker, goal, ground, load } = this;
    const p = walker.position;
    this.wait -= dt;
    const haste = visitor.speed + 4 * visitor.noise;
    const { known } = this.familiar;
    const far = visitor.near ? apart(p, visitor.position) : Infinity;
    this.familiar.meets(far);
    if (wary > 0.5 && this.mood !== 'buried') {
      this.mood = 'buried';
      this.digs = !this.land;
      this.drop();
    } else if (
      this.mood !== 'buried' &&
      haste > 1.2 + 1.4 * known &&
      far < (1.8 + 0.8 * min(4, haste)) * (1 - 0.5 * known)
    ) {
      this.mood = 'tucked';
      this.wait = 3 + 3 * chance(this.turn);
      this.drop();
    }
    let pace = PACE;
    let goes = true;
    switch (this.mood) {
      case 'buried':
        goes = false;
        // Each looks out in its own time, once it is over.
        if (wary > 0) this.wait = 4 + 16 * chance(this.index * 2.9);
        else if (this.wait <= 0) {
          this.mood = 'searching';
          this.digs = !this.land;
        }
        break;
      case 'tucked':
        goes = false;
        if (this.wait <= 0) this.mood = 'searching';
        break;
      case 'searching': {
        const scrap = falls.find(p, SMELLS);
        if (scrap) {
          this.mood = 'fetching';
          this.found = true;
          break;
        }
        if (this.wait > 0) goes = flat(p, goal) > 0.3 && this.wait < 9;
        else {
          this.turn += 2.39996;
          this.aim(ground.radius * sqrt(chance(this.turn)));
          this.wait = 14 + 8 * chance(this.turn);
          // Where somebody sits still for long there is always something in the sand that has come up.
          if (known > KNOWS && !visitor.craft && (visitor.rest ?? 0) > 6 && far < COMES) {
            goal[0] = visitor.position[0] + 0.75 * sin(this.turn);
            goal[2] = visitor.position[2] + 0.75 * cos(this.turn);
          }
        }
        break;
      }
      case 'fetching': {
        const scrap = falls.find(p, SMELLS + 4);
        if (!scrap) {
          this.mood = 'searching';
          this.wait = 0;
          break;
        }
        pace = HURRY;
        goal[0] = scrap.position[0];
        goal[2] = scrap.position[2];
        // Under it already, and waiting with both arms up.
        goes = flat(p, goal) > 0.22;
        if (goes || !scrap.lies) break;
        scrap.taken = true;
        this.load = scrap;
        this.mood = 'carrying';
        this.turn = this.index * 2.39996;
        this.aim(ground.radius * (0.55 + 0.4 * chance(this.index * 5.1)));
        this.wait = 60;
        break;
      }
      case 'carrying':
        pace = 0.5;
        if (flat(p, goal) > 0.35 && this.wait > 0) break;
        if (load) falls.remove(load);
        this.load = null;
        this.mood = 'searching';
        this.wait = 6;
        break;
    }
    if (!goes) walker.halt(dt);
    else if (!walker.walk(land, dt, goal, pace * (0.85 + 0.3 * chance(this.index)), 6)) {
      this.turn += 1.3;
      if (this.mood === 'fetching' || this.mood === 'carrying') this.drop();
      this.mood = 'searching';
      this.wait = 0;
    }
    walker.lie(land, 0.13);
    const reaches = this.mood === 'carrying' || (this.mood === 'fetching' && !goes);
    const picks = max(0, sin(this.wait * 2.2 + this.index)) * 0.5;
    const arms = reaches ? 1 : this.mood === 'searching' && !goes ? picks : 0;
    this.arms = settle(this.arms, arms, 6, dt);
    const low = this.mood === 'tucked' || this.mood === 'buried';
    this.tuck = settle(this.tuck, low ? 1 : 0, 7, dt);
    this.dug = clamp(this.dug + (this.mood === 'buried' && !this.land ? dt / 3.5 : -dt / 2.5));
    walker.step(dt, 0.055 * this.size, 0.5, 0.56);
    if (this.load) this.hold(this.load, p, dt);
  }

  /** Lifted off the bed, and carried in front, over its head. */
  private hold({ position, nose }: Scrap, p: Vec3, dt: number): void {
    const { nose: ahead, beat } = this.walker;
    for (const k of [0, 1, 2] as const) {
      const up = k === 1 ? 0.1 + 0.012 * sin(beat * 2) : 0;
      position[k] = settle(position[k], p[k] + ahead[k] * 0.17 + up, 9, dt);
      nose[k] = settle(nose[k], ahead[k], 5, dt);
    }
  }
}
