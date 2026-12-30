import type { Vec3 } from '../contracts';
import { Ear, IN_AIR } from './ear';
import { chance, flat, settle, type Ground, type Land } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { clamp, lit } from './sea';
import { uneven } from '../core/uneven';

/**
 * `soaring` rides one column of rising air, or crosses to the next. `stooping` drops from there to
 * skim the water or the ground. `plunging` goes through the surface after a fish. `beside` keeps a
 * boat company. `homing` is on its way to a roost. Before a storm it is `panicking` over its own
 * column, then `leaving` with the wind, and `gone` until the storm is over.
 */
export type KiteMood =
  | 'soaring'
  | 'stooping'
  | 'plunging'
  | 'beside'
  | 'homing'
  | 'roosting'
  | 'panicking'
  | 'leaving'
  | 'gone';

/** Metres from which a fast craft on the surface is worth following. */
const FOLLOW = 90;
const COMPANY = 3;
/** Metres of open air that one will cross from its own column to another. */
const CROSSING = 340;
/** Cruising speed in metres a second. */
const CRUISE = 8;
/** Metres a second into the water, and seconds that one can stay under. */
const PLUNGE = 18;
const BREATH = 1.3;
/** Metres from anybody at which one can come and go unseen. It is drawn a little less far than this. */
export const UNSEEN = 440;
/** Metres from which one of them answers a whistle. */
const HEARS = 85;
/** Metres a second out of the way of a storm. */
const FLEES = 18;

/** One wide-winged glider. */
export class Kite {
  readonly position: Point = [0, 0, 0];
  readonly velocity: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  /** How hard it is turning, and how much more than its own weight its wings carry. */
  bend = 0;
  rise = 0;
  beat: number;
  /** How hard its wings are working, from 0 to 1. */
  flap = 0;
  /** 0 is wings out, and 1 is wrapped up. */
  fold = 0;
  mood: KiteMood = 'soaring';
  /** Set for one frame, as it tips over into a dive. */
  cry = false;
  /** Set for one frame, when something puts it up off its roost. */
  fled = false;
  /** Set for one frame, each time that it screams at a storm. */
  shrieks = false;
  /** Over water, and low enough to touch it. */
  skims = false;
  /** Set for one frame, as it goes through the surface, and as it reaches what it went in for. */
  breaks: 'in' | 'out' | null = null;
  grabs = false;
  /** Counts through the columns that it can cross to. */
  private column = 0;
  private stay: number;
  private rest = 0;
  /** Seconds until it screams again. */
  private breath = 0;
  private turn: number;
  private readonly goal: Point = [0, 0, 0];
  private readonly want: Point = [0, 0, 0];

  constructor(
    readonly index: number,
    /** Its own column first, then those near enough to cross to. */
    private readonly columns: readonly Ground[],
  ) {
    this.beat = index * 1.9;
    this.turn = index * 2.39996;
    this.stay = 20 + 80 * chance(index + 0.5);
  }

  get low(): boolean {
    return this.mood === 'stooping';
  }

  /** Where it belongs at this hour, with no journey there. */
  settle(flock: Flock, land: Land): void {
    if (land.omen > 0.5) {
      this.mood = 'gone';
      const { at, high } = this.orbit(flock);
      this.hide(land, [at[0], high, at[2]]);
      return;
    }
    const seat = flock.fit ? null : flock.seat(this.index, land);
    if (seat) {
      this.mood = 'roosting';
      this.fold = 1;
      for (const k of [0, 1, 2] as const) this.position[k] = seat[k];
      this.velocity.fill(0);
      this.perch(land);
      return;
    }
    this.mood = 'soaring';
    this.fold = 0;
    const { at, wide, high } = this.orbit(flock);
    this.position[0] = at[0] + Math.sin(this.turn) * wide;
    this.position[1] = high;
    this.position[2] = at[2] + Math.cos(this.turn) * wide;
    this.velocity[0] = Math.cos(this.turn) * CRUISE;
    this.velocity[1] = 0;
    this.velocity[2] = -Math.sin(this.turn) * CRUISE;
  }

  private orbit(flock: Flock): { at: Vec3; wide: number; high: number } {
    const { at, radius } = this.columns[this.column % this.columns.length] ?? {
      at: [0, 30, 0] as const,
      radius: 14,
    };
    const { index } = this;
    // They go up slowly on the turn, and slide down again.
    const drift = Math.sin(flock.time * 0.05 + index * 1.7);
    return {
      at,
      wide: radius * (0.55 + 0.45 * chance(index + 2.2)),
      high: at[1] + 7 * drift + 6 * (chance(index + 9.1) - 0.5),
    };
  }

  /** Out of sight, on the side of whoever is there that it was on already. */
  private hide({ visitor }: Land, [x, y, z]: Vec3): void {
    const [vx, , vz] = visitor.position;
    const off = Math.hypot(x - vx, z - vz);
    const turn = Math.atan2(x - vx, z - vz);
    const out = Math.max(off, UNSEEN);
    this.position[0] = vx + Math.sin(turn) * out;
    this.position[1] = y;
    this.position[2] = vz + Math.cos(turn) * out;
    this.velocity.fill(0);
    this.fold = 0;
  }

  /** Each has nerves of its own, so they go up one after another, and leave one after another. */
  private dread({ omen }: Land): void {
    const { mood, index } = this;
    if (omen <= 0) {
      if (mood === 'panicking' || mood === 'leaving') this.mood = 'soaring';
    } else if (mood === 'panicking') {
      if (omen > 0.4 + 0.18 * chance(index + 4.4)) this.mood = 'leaving';
    } else if (
      mood !== 'leaving' &&
      mood !== 'plunging' &&
      omen > 0.02 + 0.16 * chance(index + 6.2)
    ) {
      this.fled = mood === 'roosting';
      if (this.fled) this.velocity[1] = 4;
      this.mood = 'panicking';
      this.breath = 0.5 * chance(index + 3.1);
    }
  }

  update(flock: Flock, land: Land, dt: number): void {
    const { position: p, velocity: v, goal, want } = this;
    this.shrieks = false;
    this.cry = false;
    this.fled = false;
    this.skims = this.grabs = false;
    this.breaks = null;
    this.rest = Math.max(0, this.rest - dt);
    const { visitor } = land;
    if (this.mood === 'gone') {
      if (land.omen > 0 || !flock.fit) return;
      // It has a long way home, and nobody sees it start.
      this.hide(land, p);
      this.mood = 'soaring';
      this.stay = 60;
    }
    this.dread(land);
    const far = visitor.near
      ? Math.hypot(
          visitor.position[0] - p[0],
          visitor.position[1] - p[1],
          visitor.position[2] - p[2],
        )
      : Infinity;

    if (this.mood === 'roosting') {
      const nerve = flock.fit ? 11 : 4;
      // A beam that finds it wakes it. So does one of the others going up.
      const woken = lit(land.lamps, p) > 0.3 || within(p, land.around.alarms) !== null;
      const scared = (far < nerve + 10 * visitor.noise || woken) && this.rest <= 0;
      if (!scared && (!flock.fit || this.rest > 0)) {
        this.perch(land);
        this.fold = settle(this.fold, 1, 3, dt);
        this.flap = settle(this.flap, 0, 4, dt);
        return;
      }
      // Up and away, off the edge.
      this.mood = 'soaring';
      this.stay = 40;
      this.rest = scared ? 14 : 0;
      this.flap = 1;
      v[1] = 3;
      this.cry = this.fled = scared;
    }

    let pace = CRUISE;
    let grip = 1.1;
    let fold = 0;
    let flap = 0;
    let target: Vec3 | null = null;
    if (this.mood === 'soaring' && !flock.fit && this.rest <= 0) this.mood = 'homing';
    if (this.mood === 'homing' && flock.fit) this.mood = 'soaring';
    if (this.mood === 'soaring' && flock.escorts(this, land)) this.mood = 'beside';
    if (this.mood === 'beside' && !flock.escorts(this, land)) this.mood = 'soaring';

    const wild = this.mood === 'panicking' || this.mood === 'leaving';
    if (wild) {
      this.breath -= dt;
      if (this.breath <= 0) {
        this.shrieks = true;
        const pause = this.mood === 'leaving' ? 1.6 : 0.9;
        this.breath = pause * (1 + chance(flock.time * 1.3 + this.index));
      }
    }

    if (this.mood === 'panicking') {
      // Tight, fast and ragged, every other one the wrong way round.
      const { at, wide, high } = this.orbit(flock);
      const dx = p[0] - at[0];
      const dz = p[2] - at[2];
      const out = Math.max(0.1, Math.hypot(dx, dz));
      const round = this.index % 2 ? 1 : -1;
      const ragged = 0.7 * Math.sin(flock.time * (2.1 + chance(this.index)) + this.index * 2.3);
      const inward = clamp((wide * 0.75 - out) * 0.16 + ragged, -1.1, 1.1);
      const speed = CRUISE * 1.7;
      want[0] = ((round * dz) / out + (dx / out) * inward) * speed;
      want[2] = ((-round * dx) / out + (dz / out) * inward) * speed;
      want[1] =
        clamp((high + 6 - p[1]) * 0.5, -2, 5) +
        3 * Math.sin(flock.time * (1.7 + chance(this.index + 1.5)) + this.index);
      grip = 2.4;
      flap = 1;
    } else if (this.mood === 'leaving') {
      const [wx, , wz] = land.wind;
      // Not in step, but all of them the way that the storm is going.
      const turn =
        Math.atan2(wx, wz) +
        0.5 * (chance(this.index + 8.3) - 0.5) +
        0.12 * uneven(flock.time * 1.1 + this.index * 2);
      want[0] = Math.sin(turn) * FLEES;
      want[1] = 1.2 + 1.2 * uneven(flock.time * 0.9 + this.index);
      want[2] = Math.cos(turn) * FLEES;
      grip = 1.3;
      flap = 1;
      if (flat(p, visitor.position) > UNSEEN) {
        this.mood = 'gone';
        v.fill(0);
        return;
      }
    } else if (this.mood === 'soaring') {
      this.stay -= dt;
      if (this.stay <= 0) {
        this.stay = 45 + 70 * chance(flock.time + this.index);
        this.column++;
      }
      const { at, wide, high } = this.orbit(flock);
      const dx = p[0] - at[0];
      const dz = p[2] - at[2];
      const out = Math.max(0.1, Math.hypot(dx, dz));
      if (out > wide * 2.2) {
        // On the way across, in a long shallow slide.
        goal[0] = at[0];
        goal[1] = Math.max(high, p[1] - 2);
        goal[2] = at[2];
        target = goal;
        pace = 11;
      } else {
        const inward = clamp((wide - out) * 0.13, -0.8, 0.8);
        want[0] = (dz / out + (dx / out) * inward) * CRUISE;
        want[2] = (-dx / out + (dz / out) * inward) * CRUISE;
        want[1] = clamp((high - p[1]) * 0.35, -1.6, 1.3);
      }
      flap = clamp((high - p[1] - 1.5) * 0.35);
      // A lazy stroke now and then.
      if (uneven(flock.time * 0.7 + 6 * chance(this.index)) > 0.8) flap = Math.max(flap, 0.5);
    } else if (this.mood === 'stooping') {
      this.stay -= dt;
      const { dive } = this;
      const under = land.floor(p[0], p[2]);
      const deck = Math.max(0, under ?? 0) + dive[1];
      const away = Math.hypot(dive[0] - p[0], dive[2] - p[2]);
      const over = (dive[0] - p[0]) * v[0] + (dive[2] - p[2]) * v[2] < 0 || away < 3;
      if (over) this.past = true;
      if (this.past) {
        // Along the bottom of the dive, then up on hard strokes.
        const flatOut = Math.max(0.1, Math.hypot(v[0], v[2]));
        goal[0] = p[0] + (v[0] / flatOut) * 20;
        goal[2] = p[2] + (v[2] / flatOut) * 20;
        goal[1] = this.stay > 0 ? deck : p[1] + 9;
        flap = this.stay > 0 ? 0.15 : 1;
        pace = this.stay > 0 ? 12 : 10;
        grip = 2.4;
        this.skims = this.stay > 0 && (under ?? 0) < -0.3 && p[1] < 1.4;
        if (this.stay < -2.6) {
          this.mood = 'soaring';
          this.stay = 50 + 40 * chance(flock.time);
          this.rest = 1;
        }
      } else {
        this.stay = 2.2;
        for (const k of [0, 2] as const) goal[k] = dive[k];
        goal[1] = deck + Math.max(0, away - 7) * 0.55;
        pace = 17;
        grip = 2;
        fold = 0.5;
      }
      target = goal;
    } else if (this.mood === 'plunging') {
      const { dive } = this;
      const wet = p[1] < 0;
      this.stay -= dt;
      if (!this.past) {
        if (this.fish) for (const [k, at] of this.fish().entries()) dive[k as 0 | 1 | 2] = at;
        dive[1] = clamp(dive[1], -4.4, -1.6);
        for (const k of [0, 1, 2] as const) goal[k] = dive[k];
        pace = wet ? 9 : PLUNGE;
        grip = wet ? 2.2 : 2.6;
        // Wings out until it is sure of the place, and then flat against its sides.
        fold = p[1] < 24 ? 0.92 : 0.3;
        if (p[1] < dive[1] + 0.5 || (wet && this.stay < 0)) {
          this.grabs = this.past = true;
          this.stay = 0;
        } else if (!wet) this.stay = BREATH;
      } else {
        const level = Math.max(0.1, Math.hypot(v[0], v[2]));
        goal[0] = p[0] + (v[0] / level) * (wet ? 3 : 20);
        goal[1] = p[1] + 9;
        goal[2] = p[2] + (v[2] / level) * (wet ? 3 : 20);
        [pace, grip] = wet ? [6, 3] : [10, 2.4];
        fold = wet ? 0.7 : 0;
        flap = 1;
        if (wet) this.stay = 0;
        if (this.stay < -3) {
          this.mood = 'soaring';
          this.stay = 50 + 40 * chance(flock.time);
          this.rest = 1;
        }
      }
      target = goal;
    } else if (this.mood === 'beside') {
      const { position: c, velocity: w, speed } = visitor;
      const flatOut = Math.max(0.1, Math.hypot(w[0], w[2]));
      const side = this.index % 2 ? 1 : -1;
      const wide = 4.5 + 1.6 * (this.index % 3);
      const fx = w[0] / flatOut;
      const fz = w[2] / flatOut;
      goal[0] = c[0] + fz * side * wide + fx * (3 + speed * 0.7);
      goal[2] = c[2] - fx * side * wide + fz * (3 + speed * 0.7);
      goal[1] = Math.max(0, c[1]) + 2.4 + 0.7 * uneven(flock.time * 0.7 + this.index);
      target = goal;
      const lag = Math.hypot(goal[0] - p[0], goal[2] - p[2]);
      pace = clamp(speed + lag * 0.5, 5, 22);
      grip = 2.2;
      flap = clamp(0.25 + lag * 0.05);
    } else {
      const seat = flock.seat(this.index, land);
      if (!seat) {
        this.mood = 'soaring';
        this.rest = 10;
        return;
      }
      const away = Math.hypot(seat[0] - p[0], seat[1] - p[1], seat[2] - p[2]);
      goal[0] = seat[0];
      goal[1] = seat[1] + clamp(away * 0.25, 0, 7);
      goal[2] = seat[2];
      target = goal;
      pace = clamp(away * 0.9, 1.2, 10);
      grip = away < 8 ? 4 : 1.4;
      flap = away < 14 ? 1 : 0.3;
      if (away < 0.5) {
        this.mood = 'roosting';
        for (const k of [0, 1, 2] as const) p[k] = seat[k];
        v.fill(0);
        return;
      }
    }

    if (target) {
      const dx = target[0] - p[0];
      const dy = target[1] - p[1];
      const dz = target[2] - p[2];
      const long = Math.max(0.01, Math.hypot(dx, dy, dz));
      want[0] = (dx / long) * pace;
      want[1] = (dy / long) * pace;
      want[2] = (dz / long) * pace;
    }
    // Nothing flies into a hillside.
    const under = land.floor(p[0] + v[0] * 1.2, p[2] + v[2] * 1.2);
    const clear =
      this.mood === 'homing' || this.mood === 'plunging' ? 0 : this.mood === 'stooping' ? 1 : 6;
    if (under !== null && clear && p[1] < under + clear) {
      want[1] = Math.max(want[1], (under + clear - p[1]) * 1.6);
      grip = Math.max(grip, 3);
      flap = 1;
    }
    const pull = 1 - Math.exp(-grip * dt);
    const before = Math.atan2(v[0], v[2]);
    const climbed = v[1];
    const above = p[1] > 0;
    for (const k of [0, 1, 2] as const) {
      v[k] += (want[k] - v[k]) * pull;
      p[k] += v[k] * dt;
    }
    if (this.mood !== 'homing') {
      p[0] += land.wind[0] * 0.15 * dt;
      p[2] += land.wind[2] * 0.15 * dt;
    }
    if (this.mood === 'plunging') {
      if (above !== p[1] > 0) this.breaks = above ? 'in' : 'out';
    } else {
      const ground = Math.max(0, land.floor(p[0], p[2]) ?? 0);
      p[1] = Math.max(p[1], ground + 0.35);
    }

    const speed = Math.max(0.3, Math.hypot(v[0], v[1], v[2]));
    const swing = Math.atan2(v[0], v[2]) - before;
    const rate = Math.atan2(Math.sin(swing), Math.cos(swing)) / Math.max(1e-3, dt);
    // It leans into a turn as a thing held up by its wings must.
    this.roll = settle(this.roll, clamp(-rate * speed * 0.13, -1.05, 1.05), 3, dt);
    this.bend = settle(this.bend, clamp(rate * 0.35, -0.6, 0.6), 4, dt);
    const load = (v[1] - climbed) / Math.max(1e-3, dt);
    this.rise = settle(
      this.rise,
      clamp(load * 0.055 + Math.abs(this.roll) * 0.25, -0.5, 0.9),
      5,
      dt,
    );
    const flare = this.mood === 'homing' && speed < 4 ? 0.7 : 0;
    for (const k of [0, 1, 2] as const)
      this.nose[k] = settle(this.nose[k], v[k] / speed + (k === 1 ? flare : 0), 6, dt);
    const unit = Math.max(1e-3, Math.hypot(...this.nose));
    for (const k of [0, 1, 2] as const) this.nose[k] /= unit;
    this.flap = settle(this.flap, flap, 2.5, dt);
    this.fold = settle(this.fold, fold, 4, dt);
    this.beat += dt * (3.2 + 4.6 * this.flap);
  }

  /** Where a dive bottoms out: x, height over the surface there, and z. */
  private readonly dive: Point = [0, 0, 0];
  private past = false;

  stoop(x: number, high: number, z: number): void {
    this.dive[0] = x;
    this.dive[1] = high;
    this.dive[2] = z;
    this.mood = 'stooping';
    this.past = false;
    this.stay = 2.2;
    this.cry = true;
  }

  /** What it is after, for as long as it can see it. */
  private fish: (() => Vec3) | null = null;

  /** Straight in after something that swims close under the surface. */
  plunge(fish: () => Vec3): void {
    const [x, y, z] = fish();
    this.stoop(x, y, z);
    this.fish = fish;
    this.mood = 'plunging';
  }

  /** Upright against the rock, with its back to the wind. */
  private perch(land: Land): void {
    const [wx, , wz] = land.wind;
    const flatOut = Math.max(0.05, Math.hypot(wx, wz));
    const turn = 0.5 * Math.sin(this.index * 5.1);
    const fx = -wx / flatOut;
    const fz = -wz / flatOut;
    const tall = 0.93;
    const level = Math.sqrt(1 - tall * tall);
    this.nose[0] = (fx * Math.cos(turn) + fz * Math.sin(turn)) * level;
    this.nose[1] = tall;
    this.nose[2] = (fz * Math.cos(turn) - fx * Math.sin(turn)) * level;
    this.roll = land.still ? 0 : 0.03 * uneven(land.time * 0.8 + this.index);
  }
}

/** All the gliders of one stretch of coast. */
export class Flock {
  readonly each: readonly Kite[];
  /** The weather and the light are good enough to fly in. */
  fit = true;
  time = 0;
  private wait = 12;
  private readonly ear = new Ear(0.5, IN_AIR);
  /** Where each of them belongs. */
  private readonly homes: readonly Ground[];
  private placed = false;
  private readonly seats = new Map<number, Vec3>();
  /** Those keeping a boat company, nearest first. */
  private readonly beside = new Set<Kite>();

  constructor(
    grounds: readonly Ground[],
    private readonly roosts: readonly Vec3[],
  ) {
    const each: Kite[] = [];
    grounds.forEach((own, n) => {
      const next = [...grounds.slice(n + 1), ...grounds.slice(0, n)];
      const columns = [own, ...next.filter(({ at }) => flat(at, own.at) < CROSSING)];
      for (let i = 0; i < own.count; i++) each.push(new Kite(each.length, columns));
    });
    this.each = each;
    this.homes = grounds.flatMap((ground) => Array<Ground>(ground.count).fill(ground));
  }

  /** Put them where the hour says they are, as if they had been there all along. */
  reset(): void {
    this.placed = false;
    this.beside.clear();
  }

  /** The roost closest to where it hunts. */
  private nearest({ at }: Ground): Vec3 | undefined {
    let best = this.roosts[0];
    for (const roost of this.roosts) if (best && flat(roost, at) < flat(best, at)) best = roost;
    return best;
  }

  /** Its own place to sit out the night and the weather. */
  seat(index: number, land: Land): Vec3 | null {
    const known = this.seats.get(index);
    if (known) return known;
    const home = this.homes[index];
    const roost = home && this.nearest(home);
    if (!roost) return null;
    // Side by side on one rock, and never in each other's wings.
    const row = this.homes.slice(0, index).filter((one) => this.nearest(one) === roost).length;
    const turn = row * 2.39996;
    const out = 1.25 * Math.sqrt(row);
    const x = roost[0] + Math.sin(turn) * out;
    const z = roost[2] + Math.cos(turn) * out;
    const y = land.floor(x, z);
    // The land there has not come in yet, so nobody can see how they sit on it.
    if (y === null) return [x, roost[1], z];
    const seat: Vec3 = [x, y + 0.42, z];
    this.seats.set(index, seat);
    return seat;
  }

  escorts(one: Kite, { visitor }: Land): boolean {
    const { craft, speed, position: c } = visitor;
    const { position: p } = one;
    const keep = this.beside.has(one);
    const worth =
      this.fit &&
      craft &&
      c[1] > -1.2 &&
      speed > (keep ? 3 : 5) &&
      Math.hypot(c[0] - p[0], c[2] - p[2]) < FOLLOW * (keep ? 1.5 : 1);
    if (!worth) this.beside.delete(one);
    else if (!keep && this.beside.size < COMPANY) this.beside.add(one);
    return this.beside.has(one);
  }

  update(land: Land, dt: number, prey: readonly Vec3[]): void {
    this.time += dt;
    // They leave before the weather arrives, and wait for it to finish.
    this.fit = land.gale < (this.fit ? 0.5 : 0.35) && land.dark < (this.fit ? 0.5 : 0.35);
    if (!this.placed) {
      this.placed = true;
      for (const one of this.each) one.settle(this, land);
    }
    for (const one of this.each) one.update(this, land, dt);
    this.heed(land, dt);
    this.wait -= dt;
    if (this.wait <= 0 && this.fit) this.send(land, prey);
  }

  /** Whoever is nearest to somebody who whistles cries back. */
  private heed({ visitor, around }: Land, dt: number): void {
    if (!around.whistles.length && !this.ear.busy) return;
    let best: Kite | null = null;
    let least = HEARS;
    for (const one of this.each) {
      if (one.mood !== 'soaring') continue;
      const [x, y, z] = one.position;
      const [vx, vy, vz] = visitor.position;
      const off = Math.hypot(x - vx, y - vy, z - vz);
      if (off >= least) continue;
      least = off;
      best = one;
    }
    if (!best) return;
    const call = this.ear.hear(around.whistles, dt, best.position, HEARS);
    if (call === 'rising') best.cry = true;
    // Asked who is there, all of them say so. Asked to come, the nearest goes by over their head.
    if (call === 'twice') for (const one of this.each) if (one.mood === 'soaring') one.cry = true;
    if (call === 'short-long') best.stoop(visitor.position[0] + 3, 3.6, visitor.position[2] + 1);
  }

  /** One of them drops out of the sky, over the water or over somebody smaller. */
  private send(land: Land, prey: readonly Vec3[]): void {
    this.wait = 14 + 16 * chance(this.time);
    const pick = this.each[Math.floor(chance(this.time * 1.7) * this.each.length)];
    if (pick?.mood !== 'soaring') return;
    const { position: p } = pick;
    const near = prey.find((at) => flat(at, p) < 75);
    if (near && chance(this.time * 2.9) < 0.6) {
      pick.stoop(near[0], 3.2, near[2]);
      return;
    }
    for (let i = 0; i < 8; i++) {
      const turn = i * 2.4 + this.time;
      const x = p[0] + Math.sin(turn) * 34;
      const z = p[2] + Math.cos(turn) * 34;
      const bed = land.floor(x, z);
      if (bed === null || bed > -1) continue;
      pick.stoop(x, 0.55, z);
      return;
    }
  }
}
