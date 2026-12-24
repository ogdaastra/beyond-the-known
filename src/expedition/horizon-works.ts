import type { Vec3 } from '../contracts';
import { place, seams } from './horizon-plan';

export const CIRCUITS = ['drive', 'pumps', 'house', 'bay'] as const;
export type Circuit = (typeof CIRCUITS)[number];

/** What a vessel of hers remembers about herself. */
export interface Condition {
  /** Stages finished, from 1 to 4, and how far the next has come, from 0 to 1. */
  stage: number;
  rising: number;
  /** The breakers as somebody left them. */
  readonly circuits: Record<Circuit, boolean>;
  /** The emergency stop is pulled. */
  stopped: boolean;
  /** How open each of the seams is, from 0 to 1. */
  readonly leaks: number[];
  /** Metres of water on her floors. */
  bilge: number;
  /** 0 to 1. */
  hull: number;
}

/** What she is good for at each of her stages. */
export interface Fitness {
  /** Share of her rated speed, and how many metres she dives, or null for all she is rated for. */
  readonly speed: number;
  readonly depth: number | null;
  /** She has a skin, and rooms that keep the water out. */
  readonly closed: boolean;
  /** Breakers, engines on both sides, pumps, floodlights, screens and the bay. */
  readonly works: boolean;
  /** Beds, benches and everything else for living in her. */
  readonly rooms: boolean;
}
const stages: readonly Fitness[] = [
  { speed: 0.35, depth: 0, closed: false, works: false, rooms: false },
  { speed: 0.35, depth: 25, closed: true, works: false, rooms: false },
  { speed: 1, depth: null, closed: true, works: true, rooms: false },
  { speed: 1, depth: null, closed: true, works: true, rooms: true },
];
export const fitness = (stage: number): Fitness =>
  stages[Math.max(0, Math.min(stages.length, stage) - 1)] ?? {
    ...{ speed: 0, depth: 0, closed: false, works: false, rooms: false },
  };

/** Charge that each circuit draws in a second while somebody is aboard, over what the motors take. */
const DRAWS: Readonly<Record<Circuit, number>> = {
  drive: 0.01,
  pumps: 0.01,
  house: 0.05,
  bay: 0.02,
};
/** And the floodlights, and the pumps while there is water for them. */
export const FLOODS = 0.12;
const PUMPING = 0.12;

/** Seconds after the handle goes home at which each circuit comes back. */
const BACK: Readonly<Record<Circuit, number>> = { pumps: 0.6, drive: 1.5, house: 2.5, bay: 3.5 };
export const RESTART = 3.6;
/** Seconds that the handle itself takes. */
const HANDLE = 0.35;

/** Metres of water that the pumps take off her floors in a second, and what drains by itself. */
const PUMPED = 0.0085;
const DRAINED = 0.0012;
/** Metres a second that one wide open seam lets in with sixteen metres of sea over it. */
const INFLOW = 0.0075;
const WEIGHT = 16;
/** She never floods deeper than this, and at the second mark she comes up whatever anybody does. */
export const BRIM = 0.9;
export const SWAMPED = 0.75;

/** What one of each gives her back when it is worked in at the board. */
export const MENDS: Readonly<Record<string, number>> = {
  itm_seal_paste: 0.12,
  itm_hull_panel: 0.3,
};

/** Hull below which any knock at all opens a seam. */
const WEAK = 0.45;
/** Hull lost in one blow that opens a seam in a sound one. */
const HARD = 0.05;

const at = seams.map((seam) => place(seam.at));

/**
 * Everything aboard that can be switched, broken, flooded and put right. It knows nothing of the
 * sea or the scene: whoever minds her says how deep she lies and what her cell still holds.
 */
export class HorizonWorks {
  /** Which circuits carry current at this moment. */
  readonly on: Record<Circuit, boolean> = { drive: false, pumps: false, house: false, bay: false };
  /** How far the stop is pulled, from 0 to 1. */
  handle: number;
  /** The pumps are lifting water. */
  pumping = false;
  /** Seconds since the handle went home. */
  private back = Infinity;

  constructor(readonly ship: Condition) {
    this.handle = ship.stopped ? 1 : 0;
    while (ship.leaks.length < seams.length) ship.leaks.push(0);
  }

  get fit(): Fitness {
    return fitness(this.ship.stage);
  }
  /** Something still comes back after the stop. */
  get restarting(): boolean {
    return !this.ship.stopped && this.back < RESTART;
  }
  /** Water aboard as a share of what sinks her. */
  get weight(): number {
    return Math.min(1, this.ship.bilge / BRIM);
  }
  get leaking(): boolean {
    return this.ship.leaks.some((leak) => leak > 0);
  }

  /** Drop everything, or bring it back one circuit after another. */
  stop(pulled: boolean): void {
    if (pulled === this.ship.stopped) return;
    this.ship.stopped = pulled;
    this.back = pulled ? Infinity : 0;
  }
  flip(circuit: Circuit): boolean {
    return (this.ship.circuits[circuit] = !this.ship.circuits[circuit]);
  }

  /**
   * One step. `level` is how high the sea stands over the line that she floats to, in metres, and
   * `cell` is whether there is any charge. Returns the charge that was drawn.
   */
  step(dt: number, level: number, cell: boolean, lights: boolean): number {
    const { ship, on, fit } = this;
    this.back += dt;
    const goal = ship.stopped ? 1 : 0;
    const most = dt / HANDLE;
    this.handle += Math.max(-most, Math.min(most, goal - this.handle));
    let used = 0;
    for (const circuit of CIRCUITS) {
      on[circuit] =
        cell &&
        !ship.stopped &&
        ship.circuits[circuit] &&
        this.back >= BACK[circuit] &&
        (circuit === 'drive' || (circuit === 'house' ? fit.closed : fit.works));
      if (on[circuit]) used += DRAWS[circuit];
    }
    if (lights && on.bay) used += FLOODS;
    if (this.flood(dt, level)) used += PUMPING;
    return used * dt;
  }

  /** Water in through the seams, and out through the pumps. True while those work. */
  private flood(dt: number, level: number): boolean {
    const { ship } = this;
    let inflow = 0;
    for (const [i, leak] of ship.leaks.entries()) {
      const over = level - (at[i]?.[1] ?? 0);
      if (leak > 0 && over > 0) inflow += INFLOW * leak * Math.min(1.5, over / WEIGHT);
    }
    this.pumping = this.on.pumps && (ship.bilge > 0 || inflow > 0);
    const out = this.pumping ? PUMPED : inflow > 0 ? 0 : DRAINED;
    ship.bilge = Math.max(0, Math.min(BRIM, ship.bilge + (inflow - out) * dt));
    return this.pumping;
  }

  /** How hard the sea comes in through each seam at this level, for whoever draws and hears it. */
  spray(i: number, level: number): number {
    const over = level - (at[i]?.[1] ?? 0);
    return over > 0 ? (this.ship.leaks[i] ?? 0) * Math.min(1, 0.35 + over / 12) : 0;
  }

  /**
   * Her hull took a blow, or a weight of water, here in her own frame. Opens the nearest seam when
   * it was hard enough, and says which.
   */
  struck([x, y, z]: Vec3, harm: number): number | null {
    const { ship } = this;
    if (!this.fit.closed || harm <= 0 || (harm < HARD && ship.hull > WEAK)) return null;
    let best = 0;
    let nearest = Infinity;
    for (const [i, seam] of at.entries()) {
      // One that is open already gives way less readily than one that is not.
      const far = Math.hypot(seam[0] - x, seam[1] - y, seam[2] - z) + 6 * (ship.leaks[i] ?? 0);
      if (far >= nearest) continue;
      nearest = far;
      best = i;
    }
    return this.open(best, 0.3 + 3 * harm);
  }
  open(i: number, much: number): number {
    this.ship.leaks[i] = Math.min(1, (this.ship.leaks[i] ?? 0) + much);
    return i;
  }
  /** Shut a seam. False when there is nothing the matter with it. */
  seal(i: number): boolean {
    if (!this.ship.leaks[i]) return false;
    this.ship.leaks[i] = 0;
    return true;
  }

  /** The next stage goes up. True on the step that it is finished. */
  raise(dt: number, seconds: number): boolean {
    const { ship } = this;
    if (!ship.rising) return false;
    ship.rising = Math.min(1, ship.rising + dt / seconds);
    if (ship.rising < 1) return false;
    ship.rising = 0;
    ship.stage = Math.min(stages.length, ship.stage + 1);
    return true;
  }
}

/** Seconds that a key is down before the lever runs on by itself, and how far it goes in one. */
const HELD = 0.35;
const RUN = 0.7;
const NOTCH = 0.25;

/**
 * The lever of a ship's telegraph. It stays where it is left. A tap moves it by a notch, a key held
 * down runs it up, and either way it stops at nought until the key is let go.
 */
export class Telegraph {
  /** From -1, full astern, to 1. */
  lever = 0;
  private down = 0;
  private held = 0;
  private caught = false;

  /** `way` is 1, 0 or -1, for the key that is down. True whenever it falls into a notch. */
  step(dt: number, way: number): boolean {
    const before = Math.round(this.lever / NOTCH);
    if (way !== this.down) {
      const { down } = this;
      this.down = way;
      this.held = 0;
      this.caught = false;
      if (!way) {
        // Let go of between two notches it falls into the next that it was on the way to.
        const at = this.lever / NOTCH;
        this.lever = NOTCH * (down > 0 ? Math.ceil(at - 0.02) : Math.floor(at + 0.02)) + 0;
      } else this.to(NOTCH * (Math.round(this.lever / NOTCH) + way));
    } else if (way) {
      this.held += dt;
      if (this.held > HELD && !this.caught) this.to(this.lever + way * RUN * dt);
    }
    return Math.round(this.lever / NOTCH) !== before;
  }
  private to(lever: number): void {
    const was = this.lever;
    this.lever = Math.max(-1, Math.min(1, lever));
    if (was * this.lever >= 0 && (this.lever !== 0 || was === 0)) return;
    this.lever = 0;
    this.caught = true;
  }
}
