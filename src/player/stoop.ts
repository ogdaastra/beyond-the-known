import { Vector3 } from 'three';
import {
  COMES,
  FIXED_TIMESTEP_SECONDS as STEP,
  GROUNDWORK,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Groundwork,
  type Vec3,
} from '../contracts';
import type { Held, Lean } from './first-person-controller';
import { clamp, ease, hump, ramp, turnTo } from './springs';
import { bentOver } from './toil';

/** Metres a second at which they come to it, and how early they slow down. */
const COMES_AT = 3.2;
const SLOWS = 7.5;
/** They are there. Metres. */
const THERE = 0.07;
/** Somebody who is that much higher or lower does not get down to it. */
const STEEP = 0.75;
/** Their eyes stay at least this far over their feet. */
const LOWEST = 0.5;
const STANDS = 1.62;
/** Steps in which they get no nearer before they make do with where they are. */
const STUCK = 16;
/** How fast their eyes turn to it, and how fast back up again. */
const [LOOKS, RISES] = [9, 5];
/** Seconds for which their eyes find their way back up. */
const RETURNS = 0.6;
/** How far a movement key has to be down to count, and how far a mouse has to go. */
const PUSH = 0.3;
const GLANCE = 0.012;
const ways = ['move_forward', 'move_back', 'move_left', 'move_right'] as const;

export interface StoopOptions {
  readonly work: () => Groundwork | null;
  readonly still: () => boolean;
  /** Something else has hold of them. */
  readonly held?: () => boolean;
  /** How much the view may move by itself, from 0 to 1. */
  readonly share: () => number;
}

/**
 * Gets somebody down to the ground that they work with their hands, or up to it with their boots:
 * down on a knee, or head down through the water, and back on their feet when they are done.
 */
export class Stoop implements GameSystem {
  readonly id = 'stoop';
  /** Before the player moves. */
  readonly order = SYSTEM_ORDER.player - 1;
  private services: Pick<GameServices, 'input' | 'bus'> | null = null;
  private work: Groundwork | null = null;
  private view: { readonly eye: Vec3; readonly at: Vec3 } | null = null;
  /** The pitch that they had when they began, and what it was made last. */
  private was = 0;
  private made: number | null = null;
  private after = Infinity;
  private stuck = 0;
  private nearest = Infinity;
  private idle = 0;
  private off: (() => void) | null = null;
  private readonly spot = new Vector3();

  constructor(private readonly options: StoopOptions) {}

  init(services: Pick<GameServices, 'input' | 'bus'>): void {
    this.services = services;
    this.off = services.bus.on('save:loaded', () => {
      this.work = this.view = null;
      this.after = Infinity;
    });
  }

  fixedUpdate(dt: number): void {
    const { options } = this;
    const work = options.still() || options.held?.() ? null : options.work();
    this.after += dt;
    if (work !== this.work) {
      if (this.work) this.after = 0;
      if (work) this.made = null;
      this.work = work;
      this.view = work && bentOver(work.by, work.site);
      this.stuck = this.idle = 0;
      this.nearest = Infinity;
      if (work && work.share < COMES) work.waits = true;
    }
    // Nobody asks where they should be next, so nobody gets them there.
    if (work?.waits && ++this.idle > STUCK) work.waits = false;
  }

  /** How near they are now, so that the work can go on. */
  private arrive(work: Groundwork, far: number): void {
    this.idle = 0;
    if (!work.waits) return;
    this.stuck = far > this.nearest - 0.004 ? this.stuck + 1 : 0;
    this.nearest = Math.min(this.nearest, far);
    if (far < THERE || this.stuck > STUCK) work.waits = false;
  }

  /** Down with each blow, and up before a boot comes down. In metres. */
  private bob({ by, share }: Groundwork): number {
    let sum = 0;
    for (const { at, hard } of GROUNDWORK[by].beats) {
      const down = hump(share, at - 0.05, at + 0.03, at + 0.2);
      if (by === 'stomp') sum += hard * (0.09 * hump(share, at - 0.2, at - 0.07, at) - 0.06 * down);
      else sum += hard * (0.025 * hump(share, at - 0.2, at - 0.1, at) - 0.05 * down);
    }
    return sum * this.options.share();
  }

  /** Eyes on the thing, however they get there. */
  private turned({ eye: [x, y, z], yaw, pitch }: Held, [ax, ay, az]: Vec3) {
    const [dx, dy, dz] = [ax - x, ay - y, az - z];
    const k = ease(STEP, LOOKS);
    this.made ??= this.was = pitch;
    this.made = pitch + (Math.atan2(dy, Math.hypot(dx, dz)) - pitch) * k;
    return { yaw: yaw + turnTo(yaw, Math.atan2(-dx, -dz)) * k, pitch: this.made };
  }

  /** Back up to where they looked before, unless they look round by themselves. */
  private returned(pitch: number): number | null {
    const { made, was, after } = this;
    if (made === null || after > RETURNS) return null;
    if (Math.abs(pitch - made) > GLANCE) {
      this.made = null;
      return null;
    }
    return (this.made = pitch + (was - pitch) * ease(STEP, RISES));
  }

  /** Where the water lets them go next, or null for somebody who goes where they like. */
  readonly drawn = (now: Held): Held | null => {
    const { work, view, services } = this;
    if (!work || !view) {
      if (ways.some((way) => Math.abs(services?.input.amount(way) ?? 0) > PUSH)) return null;
      const pitch = this.returned(now.pitch);
      return pitch === null ? null : { ...now, pitch };
    }
    const { x, y, z } = this.spot.fromArray(view.eye);
    const [ex, ey, ez] = now.eye;
    const goal = [x - ex, y + this.bob(work) - ey, z - ez] as const;
    const far = Math.hypot(...goal);
    this.arrive(work, far);
    const step = Math.min(COMES_AT, SLOWS * far) * STEP * (far > 1e-4 ? 1 / far : 0);
    return {
      eye: [ex + goal[0] * step, ey + goal[1] * step, ez + goal[2] * step],
      ...this.turned(now, view.at),
      roll: now.roll * (1 - ease(STEP, LOOKS)),
    };
  };

  /** The same for somebody on their feet, who goes there and gets down on a knee. */
  readonly leans = (now: Held, [fx, fy, fz]: Vec3): Lean | null => {
    const { work, view } = this;
    if (!work || !view) {
      const pitch = this.returned(now.pitch);
      return pitch === null ? null : { way: null, eye: null, yaw: now.yaw, pitch };
    }
    const [x, y, z] = view.eye;
    const kneels = GROUNDWORK[work.by].high < 1;
    const high = kneels ? y - fy : STANDS;
    if (Math.abs(y - GROUNDWORK[work.by].high - fy) > STEEP) {
      work.waits = false;
      return null;
    }
    const [dx, dz] = [x - fx, z - fz];
    const far = Math.hypot(dx, dz);
    // The last step and the knee are one movement.
    const low = clamp(high, LOWEST, STANDS);
    const eye = STANDS + (low - STANDS) * (1 - ramp(far, 0.15, 1.1)) + this.bob(work);
    this.arrive(work, Math.max(far, Math.abs(now.eye[1] - fy - eye) - 0.04));
    const speed = Math.min(COMES_AT, SLOWS * far) / (far || 1);
    return { way: [dx * speed, dz * speed], eye, ...this.turned(now, view.at) };
  };

  dispose(): void {
    this.off?.();
    this.off = null;
    this.services = this.work = this.view = null;
  }
}
