import type { Vec3 } from '../contracts';
import { Bristle } from './ear';
import { diversion } from './neighbours';
import { apart, clamp, lit, rams, type Sea } from './sea';
import { LOST, showing, Sightline, withdrawing, type Stage } from './vigil';

/** How an animal that keeps its ground goes about it. Seconds and metres. */
export interface Nature {
  /** It minds nothing further off than this. */
  readonly notices: number;
  /** Round its own place, and not to be shared. */
  readonly ground: number;
  /** From the first sign to the blow, and when in between it gives another. */
  readonly warns: number;
  readonly signs: readonly number[];
  /** How far into that it roars, once. Without this it keeps its voice for the rush. */
  readonly roars?: number;
  /** How long it tries for, and how close it has to come. */
  readonly tries: number;
  readonly reach: number;
  /** How long it leaves everybody alone for afterwards, whether or not it struck. */
  readonly rests: number;
}

/** Seconds of a warning that somebody takes back who knows how to talk to it. */
const UNWINDS = 3;
/** Seconds before it has another roar in it. */
const HOARSE = 16;

export type Mood = 'calm' | 'wary' | 'warning' | 'striking' | 'spent';

/**
 * Warns first, so that it can be seen and heard. Only somebody who stays is struck, once, and then
 * let go. Backing away is always enough, and so is getting out of its sight. This is only the mind of
 * such an animal. What a sign looks like, and how it strikes, belongs to each kind.
 */
export class Temper {
  mood: Mood = 'calm';
  /** How sure it is that somebody is there. */
  notice = 0;
  /** Seconds since its mood changed. A warning stops counting while somebody is leaving. */
  clock = 0;
  /** It has seen somebody turn to go. */
  eased = false;
  /** There is a cold layer between them, and it has lost whoever it was after. */
  cold = false;
  /** Set for one frame. */
  act: 'sign' | 'rush' | 'strike' | null = null;
  /** Set for one frame, the only one in which it opens its mouth. */
  roars = false;
  /** Seconds since then. */
  roared = Infinity;
  /** How used it is to the explorer, from 0 to 1. Whatever hunts or guards something stays at 0. */
  known = 0;
  private readonly sight = new Sightline();
  private readonly bristle = new Bristle();

  constructor(readonly nature: Nature) {}

  get stage(): Stage {
    if (this.mood === 'warning') return 'warning';
    if (this.mood === 'striking') return 'charging';
    return this.mood === 'wary' ? 'wary' : 'none';
  }

  /** 0 at the first sign, and 1 as it strikes. */
  get rise(): number {
    return this.mood === 'warning' ? clamp(this.clock / this.nature.warns) : 0;
  }

  reset(): void {
    this.turn('calm');
    this.notice = 0;
    this.roared = Infinity;
    this.bristle.reset();
  }

  /** Somebody who comes and goes at the edge of its ground hears it only now and then. */
  private roar(): void {
    if (this.roared < HOARSE) return;
    this.roars = true;
    this.roared = 0;
  }

  private turn(mood: Mood): void {
    this.mood = mood;
    this.clock = 0;
  }

  /** `at` is where it is, and `post` the middle of its ground. */
  update(sea: Sea, dt: number, at: Vec3, post: Vec3): void {
    const { visitor, around } = sea;
    const { warns, signs, roars, tries, reach, rests } = this.nature;
    const notices = this.nature.notices * (1 - 0.45 * this.known);
    const ground = this.nature.ground * (1 - 0.6 * this.known);
    this.act = null;
    this.eased = this.roars = false;
    this.clock += dt;
    this.roared += dt;
    const far = visitor.near ? apart(at, visitor.position) : Infinity;
    const home = visitor.near ? apart(post, visitor.position) : Infinity;
    const veil = visitor.near ? (around.veil?.(at) ?? 0) : 0;
    this.cold = veil > LOST;
    const range = notices * showing(visitor, lit(sea.lamps, at) > 0.05, veil);
    // Whoever is right beside it is not hidden by anything.
    const seen = far < range && (far < 3 || this.sight.look(dt, () => around.sees(at)));
    const aware = seen
      ? (0.35 + 1.1 * (1 - far / range)) * (diversion(at, around.lures) ? 0.3 : 1)
      : -0.22;
    this.notice = clamp(this.notice + aware * dt);
    // Whoever has made up its mind, or has had enough, is past listening.
    const told = this.bristle.hear(this.cold ? [] : around.whistles, dt, at, notices);
    if (told && this.mood !== 'striking' && this.mood !== 'spent') {
      this.notice = clamp(this.notice + told);
      if (told < 0 && this.mood === 'warning') this.clock = Math.max(0, this.clock - UNWINDS);
    }

    switch (this.mood) {
      case 'calm':
      case 'wary': {
        const mood = this.notice > 0.3 ? 'wary' : 'calm';
        if (mood !== this.mood) this.turn(mood);
        if (this.notice < 1 || home >= ground) break;
        this.turn('warning');
        this.act = 'sign';
        break;
      }
      case 'warning': {
        this.eased = !seen || withdrawing(visitor, post);
        if (this.eased) this.clock = Math.max(0, this.clock - 2 * dt);
        else {
          for (const s of signs) if (s > this.clock - dt && s <= this.clock) this.act = 'sign';
          if (roars !== undefined && this.clock >= roars) this.roar();
        }
        if (home > ground + 1.5 || !visitor.near || this.notice < 0.3) {
          this.turn('wary');
          this.notice = Math.min(this.notice, 0.6);
        } else if (this.clock >= warns && visitor.guard) {
          // It was about to, and thinks better of it.
          visitor.guard(at);
          this.turn('spent');
          this.notice = 0;
        } else if (this.clock >= warns) {
          this.turn('striking');
          this.act = 'rush';
          this.roar();
        }
        break;
      }
      case 'striking': {
        const struck = far < reach + (visitor.craft ? 1.1 : 0) || rams(sea, at, far);
        if (struck) this.act = 'strike';
        if (struck || this.clock > tries) {
          this.turn('spent');
          this.notice = 0;
        }
        break;
      }
      case 'spent': {
        this.notice = 0;
        if (this.clock > rests) this.turn('calm');
        break;
      }
    }
  }
}
