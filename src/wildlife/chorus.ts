import type { Vec3 } from '../contracts';
import { IN_WATER } from './ear';
import type { Whistled } from './neighbours';
import { apart } from './sea';

/** One of the largest animals, wherever on its round it is now. */
export interface Great {
  /** The middle of it, or its nose. Known also while nobody is near it. */
  readonly whereabouts: Vec3;
  /** Its light comes up as it speaks, from 0 to 1. */
  flare: number;
}

/** Metres from which one of them can make out a whistle, and one of the others. */
const HEARS = 520;
const EACH_OTHER = 1100;
/** Seconds that it takes to think of an answer, and to draw breath for it. */
const THINKS = 1.7;
/** Seconds until the same one has anything more to say to somebody so small. */
const HOARSE = 150;
/** So many of them pass it on. */
const MOST = 3;
/** Seconds that the light in one of them takes to go down again. */
const FADES = 5;
/** Nothing is heard from further off than this. It comes from there, however far that is. */
const CARRIES = 140;
/** How near one of them has to be for a low whistle to go through it, as light and no more. */
const NEAR = 110;

const known = ([x, y, z]: Vec3) => Number.isFinite(x + y + z);

/**
 * The largest of them answer too. It takes as long as the way there and back does, so whoever counts
 * knows how far off it was. Then somebody else has heard that, and answers in turn, until it has gone
 * out of the sea on the other side.
 */
export class Chorus {
  private readonly until = new Map<Great, number>();
  /** Who speaks next, when, and how many have spoken before. */
  private next: { readonly who: Great; readonly at: number; readonly turn: number } | null = null;
  private readonly spot: [number, number, number] = [0, 0, 0];
  private time = 0;

  constructor(
    private readonly all: () => Iterable<Great>,
    /** One of them speaks. The place is on the way to it, as far off as anything can be heard. */
    private readonly speaks: (who: Great, at: Vec3, metres: number) => void,
  ) {}

  reset(): void {
    this.until.clear();
    this.next = null;
    for (const one of this.all()) one.flare = 0;
  }

  private nearest(from: Vec3, reach: number): Great | null {
    let best: Great | null = null;
    let least = reach;
    for (const one of this.all()) {
      if (!known(one.whereabouts) || (this.until.get(one) ?? 0) > this.time) continue;
      const off = apart(one.whereabouts, from);
      if (off >= least) continue;
      least = off;
      best = one;
    }
    return best;
  }

  /** `from` is whoever it hears, and `ear` where the explorer is, who hears it later still. */
  private call(from: Vec3, ear: Vec3, reach: number, turn: number): void {
    const who = this.nearest(from, reach);
    if (!who) return;
    const way = apart(from, who.whereabouts) + apart(who.whereabouts, ear);
    this.next = { who, turn, at: this.time + way / IN_WATER + THINKS + 1.1 * turn };
  }

  update(calls: readonly Whistled[], dt: number, ear: Vec3): void {
    this.time += dt;
    for (const one of this.all()) if (one.flare) one.flare = Math.max(0, one.flare - dt / FADES);
    for (const { call, position } of calls) {
      if (call === 'rising' || call === 'short-long') {
        if (!this.next) this.call(position, ear, HEARS, 0);
        continue;
      }
      // Asked who is there, one of them says so, and it goes no further than that.
      if (call === 'twice' && !this.next) this.call(position, ear, HEARS, MOST - 1);
      if (call !== 'falling' && call !== 'twice') continue;
      for (const one of this.all())
        if (known(one.whereabouts) && apart(one.whereabouts, position) < NEAR) one.flare = 1;
    }
    const { next, spot } = this;
    if (!next || this.time < next.at) return;
    this.next = null;
    const { who, turn } = next;
    const { whereabouts: at } = who;
    const off = Math.max(0.1, apart(at, ear));
    const share = Math.min(1, CARRIES / off);
    for (const k of [0, 1, 2] as const) spot[k] = ear[k] + (at[k] - ear[k]) * share;
    who.flare = 1;
    this.until.set(who, this.time + HOARSE);
    this.speaks(who, spot, off);
    if (turn + 1 < MOST) this.call(at, ear, EACH_OTHER, turn + 1);
  }
}
