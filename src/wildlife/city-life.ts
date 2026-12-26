import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  entityId,
  type CreatureDefinition,
  type DiscoveryId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec2,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { cityLooks, type CityHabit } from './city-bodies';
import { Herd } from './herd';
import { chance, flat, settle, veer, Walker, type Ground, type Land } from './land';
import type { Senses } from './living-sea';
import type { Point } from './round';
import { clamp, ease } from './sea';
import { Sighting } from '../core/sighting';

/** What the place itself tells the animals that live in it. */
export interface CityAir {
  /** The wind here at this moment, or null where it is still. */
  wind(at: Vec3, seconds: number): Vec2 | null;
  /** Columns of rising air. */
  readonly columns: readonly {
    readonly at: Vec2;
    readonly radius: number;
    readonly from: number;
    readonly to: number;
  }[];
  /** Where each tall stone stands, and half of its length. */
  readonly stones: readonly { readonly at: Vec2; readonly half: number }[];
  /** Plants that nothing treads on. */
  readonly cups: readonly Vec2[];
}

type Grown = CreatureDefinition & { readonly habit: CityHabit };

const far: Readonly<Record<CityHabit, number>> = {
  crosses_courts: 90,
  climbs_stone: 100,
  grazes_in_line: 170,
  rides_warm_air: 260,
  circles_at_night: 110,
};
/** The beat that everything alive here keeps. */
const CYCLE = 12;

/** One animal on three legs, in the open for as short a time as it can manage. */
export class Strider {
  readonly walker = new Walker();
  mood: 'picking' | 'crossing' | 'sheltering' | 'fleeing' = 'picking';
  /** 0 is head up, and 1 is beak on the ground. */
  bow = 0;
  /** Set for one frame, when a person comes too close. */
  startled = false;
  private wait: number;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    private readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.wait = 1 + 4 * chance(seed);
  }

  /** The middle of the court that it lives in. */
  get home(): Vec3 {
    return this.ground.at;
  }

  /** Somewhere to stand. False while nothing is loaded there. */
  settle(land: Land): boolean {
    const { at, radius } = this.ground;
    for (let i = 0; i < 12; i++) {
      const turn = (this.seed + i) * 2.39996;
      const out = radius * Math.sqrt(chance(this.seed * 3.1 + i));
      const x = at[0] + Math.sin(turn) * out;
      const z = at[2] + Math.cos(turn) * out;
      const y = land.floor(x, z);
      if (y === null || !land.clear(x, z)) continue;
      this.walker.place([x, y, z], turn);
      return true;
    }
    return false;
  }

  update(land: Land, dt: number, air: CityAir, seconds: number): void {
    const { walker, goal, ground, seed } = this;
    const p = walker.position;
    this.startled = false;
    this.wait -= dt;
    const { visitor } = land;
    const gap = visitor.near ? flat(p, visitor.position) : Infinity;
    const level = Math.abs(visitor.position[1] - p[1]) < 5;
    if (gap < 4.5 * (0.5 + 0.5 * visitor.quiet) && level && this.mood !== 'fleeing') {
      this.mood = 'fleeing';
      this.startled = true;
      this.wait = 1.6;
      const away = Math.atan2(p[0] - visitor.position[0], p[2] - visitor.position[2]);
      const turn = away + (chance(seconds + seed) - 0.5);
      goal[0] = p[0] + Math.sin(turn) * 9;
      goal[2] = p[2] + Math.cos(turn) * 9;
    }
    // It knows the wind well enough to be out of it before it comes.
    const next = air.wind(p, seconds + 1.7);
    const due = next !== null && Math.hypot(...next) > 0.5;
    if (due && (this.mood === 'picking' || this.mood === 'crossing')) {
      this.mood = 'sheltering';
      this.shelter(air, next);
    } else if (this.mood === 'sheltering' && !due && !air.wind(p, seconds)) {
      this.mood = 'picking';
      this.wait = 1 + 3 * chance(seconds + seed);
    }
    const there = flat(p, goal) < 0.25;
    let going = false;
    if (this.mood === 'fleeing') {
      going = walker.walk(land, dt, goal, 5.2, 12) && !there;
      if (this.wait <= 0 || !going) this.pick(seconds);
    } else if (this.mood === 'sheltering') {
      if (!there) going = walker.walk(land, dt, goal, 3.6, 12);
    } else if (this.mood === 'crossing') {
      going = !there && walker.walk(land, dt, goal, 2.7, 10);
      if (!going || this.wait <= 0) this.pick(seconds);
    } else if (this.wait <= 0) {
      this.mood = 'crossing';
      this.wait = 5;
      const back = flat(p, ground.at) > ground.radius;
      const home = Math.atan2(ground.at[0] - p[0], ground.at[2] - p[2]);
      const turn = back ? home : Math.PI * 2 * chance(seconds * 1.3 + seed);
      const long = 2.5 + 4 * chance(seconds + seed * 2);
      goal[0] = p[0] + Math.sin(turn) * long;
      goal[2] = p[2] + Math.cos(turn) * long;
    }
    if (!going) walker.halt(dt);
    walker.step(dt, 0.25, 2.4, 0.36);
    // Heads go down in turn, a few pecks at a time.
    const peck = Math.sin(seconds * 2.1 + seed * 2) > -0.2 && Math.sin(seconds * 7 + seed) > -0.6;
    const low = this.mood === 'picking' && walker.speed < 0.3 && peck && gap > 7;
    this.bow = settle(this.bow, low ? 1 : 0, low ? 9 : 13, dt);
    const { heading, nose } = walker;
    p[1] = land.floor(p[0], p[2]) ?? p[1];
    nose[0] = Math.sin(heading);
    nose[2] = Math.cos(heading);
  }

  private pick(seconds: number): void {
    this.mood = 'picking';
    this.wait = 1.5 + 4.5 * chance(seconds * 0.7 + this.seed);
  }

  /** Behind the nearest stone, on the side that the wind does not reach. */
  private shelter(air: CityAir, wind: Vec2): void {
    const { goal, seed } = this;
    const p = this.walker.position;
    const push = Math.max(0.01, Math.hypot(...wind));
    let least = 20;
    // With nothing to hide behind, it stops where it is.
    goal[0] = p[0];
    goal[2] = p[2];
    for (const { at, half } of air.stones) {
      const off = Math.hypot(at[0] - p[0], at[1] - p[2]);
      if (off >= least) continue;
      least = off;
      const out = half + 0.9 + 0.7 * chance(seed);
      const side = (chance(seed * 5.7) - 0.5) * 2.4;
      goal[0] = at[0] + (wind[0] / push) * out - (wind[1] / push) * side;
      goal[2] = at[1] + (wind[1] / push) * out + (wind[0] / push) * side;
    }
  }
}

/** Metres that a climber goes up on each beat, and comes down in the dark. */
const STEP = 0.24;
const TOP = 11;

/** One plated animal on a face of stone. Everybody on the same stone shares `Stone.rise`. */
interface Climber {
  readonly side: number;
  readonly along: number;
  readonly low: number;
  readonly lean: number;
  readonly from: Point;
  readonly to: Point;
  readonly out: Point;
  held: boolean;
}

/** The animals on one tall stone. */
export class Stone {
  readonly each: readonly Climber[];
  /** Metres above where they began this morning. */
  rise: number;
  /** 1 as a step begins, and 0 once it is over. */
  step = 0;
  down = false;
  private beat = -1;

  constructor(
    readonly ground: Ground,
    seed: number,
    seconds: number,
  ) {
    this.rise = STEP * Math.floor((chance(seed) * 0.5 * TOP) / STEP);
    this.beat = Math.floor(seconds / CYCLE);
    this.each = Array.from({ length: ground.count }, (_, i) => ({
      side: i % 2 ? 1 : -1,
      along: (((i * 0.618) % 1) - 0.5) * 1.25 * ground.radius,
      low: 0.7 + 2.6 * chance(seed * 7 + i * 1.3),
      lean: 0.5 * (chance(seed + i * 2.7) - 0.5),
      from: [0, 0, 0],
      to: [0, 0, 0],
      out: [0, 0, 1],
      held: false,
    }));
  }

  /** Find the face at the height each has come to. */
  hold({ raycast }: Pick<GameServices['physics'], 'raycast'>, first = false): void {
    const { at, radius } = this.ground;
    for (const one of this.each) {
      const away = radius + 2;
      const from: Vec3 = [at[0] + one.along, at[1] + one.low + this.rise, at[2] + one.side * away];
      const hit = raycast(from, [0, 0, -one.side], away, ['static']);
      for (const k of [0, 1, 2] as const) one.from[k] = one.to[k];
      if (!hit) {
        if (first) one.held = false;
        continue;
      }
      for (const k of [0, 1, 2] as const) {
        one.to[k] = hit.point[k];
        one.out[k] = hit.normal[k];
        if (first || !one.held) one.from[k] = one.to[k];
      }
      one.held = true;
    }
  }

  /** True on the frame that they all move. */
  update(land: Land, dt: number, seconds: number, physics: GameServices['physics']): boolean {
    this.step = Math.max(0, this.step - dt / 0.9);
    const beat = Math.floor(seconds / CYCLE);
    if (beat === this.beat) return false;
    const missed = beat - this.beat;
    this.beat = beat;
    // Up by day. They come down to the foot again while it is dark.
    this.down = land.dark > 0.6 && this.rise > 0;
    if (!this.down && (land.dark > 0.6 || this.rise >= TOP)) return false;
    const by = this.down ? -4 * STEP : STEP;
    this.rise = Math.max(0, Math.min(TOP, this.rise + by * Math.max(1, Math.min(missed, 40))));
    this.hold(physics, missed !== 1);
    this.step = 1;
    return true;
  }
}

/** Metres between the middles of two that graze side by side. */
const ABREAST = 1.5;

/** A slow line of heavy animals. The line has a place and a heading, and each keeps up with it. */
export class Row {
  readonly each: readonly Walker[];
  readonly middle: Point;
  course: number;
  /** 0 is head up, and 1 is cropping. */
  bow = 1;
  waiting = false;
  private placed = false;

  constructor(
    readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.middle = [ground.at[0], ground.at[1], ground.at[2]];
    this.course = chance(seed) * Math.PI * 2;
    this.each = Array.from({ length: ground.count }, () => new Walker());
  }

  private slot(i: number): Point {
    const across = (i - (this.each.length - 1) / 2) * ABREAST;
    // Never quite straight.
    const ahead = 0.5 * Math.sin(i * 2.3 + this.seed);
    const [sin, cos] = [Math.sin(this.course), Math.cos(this.course)];
    return [
      this.middle[0] + cos * across + sin * ahead,
      0,
      this.middle[2] - sin * across + cos * ahead,
    ];
  }

  settle(land: Land): boolean {
    if (this.placed) return true;
    const spots = this.each.map((_, i) => this.slot(i));
    if (spots.some(([x, , z]) => land.floor(x, z) === null)) return false;
    this.each.forEach((one, i) => {
      const [x, , z] = spots[i] ?? this.middle;
      one.place([x, land.floor(x, z) ?? 0, z], this.course);
    });
    this.placed = true;
    return true;
  }

  update(land: Land, dt: number): void {
    const { ground, middle } = this;
    this.waiting = land.gale > (this.waiting ? 0.3 : 0.45);
    if (!this.waiting) {
      // A few steps, and then a while with their heads down.
      const goes = Math.sin(land.time * 0.19 + this.seed) > -0.35;
      const [sin, cos] = [Math.sin(this.course), Math.cos(this.course)];
      const ahead: Point = [middle[0] + sin * 3, 0, middle[2] + cos * 3];
      const here = land.floor(middle[0], middle[2]);
      const next = land.floor(ahead[0], ahead[2]);
      const level = here !== null && next !== null && Math.abs(next - here) < 1.1;
      if (flat(ahead, ground.at) > ground.radius * 0.7 || !level) {
        const home = Math.atan2(ground.at[0] - middle[0], ground.at[2] - middle[2]);
        const by = veer(this.course, home + 0.5 * Math.sin(this.seed + land.time * 0.03));
        this.course += Math.sign(by) * Math.min(Math.abs(by), 0.09 * dt);
        // Nose to the edge, it can only turn.
        if (Math.abs(by) < 0.9 && goes) this.shift(sin, cos, 0.12 * dt);
      } else if (goes) this.shift(sin, cos, 0.24 * dt);
    }
    this.bow = settle(this.bow, this.waiting ? 0 : 1, 1.4, dt);
    const lee = Math.atan2(land.wind[0], land.wind[2]);
    this.each.forEach((one, i) => {
      const goal = this.slot(i);
      const off = flat(one.position, goal);
      if (this.waiting) {
        one.heading += veer(one.heading, lee) * (1 - Math.exp(-0.7 * dt));
        one.halt(dt);
      } else if (off > 0.35) one.walk(land, dt, goal, Math.min(0.75, 0.2 + off * 0.35), 1.3);
      else {
        one.heading += veer(one.heading, this.course) * (1 - Math.exp(-0.6 * dt));
        one.halt(dt);
      }
      one.step(dt, 0.15, 0.4, 0.68);
      one.lie(land, 0.6);
    });
  }

  private shift(sin: number, cos: number, by: number): void {
    this.middle[0] += sin * by;
    this.middle[2] += cos * by;
  }
}

/** One leaf in a column of warm air. It climbs as it circles, and slips down the outside again. */
export class Glider {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  /** How hard it is turning, and how hard the air is lifting it. */
  bend = 0;
  rise = 0;
  beat: number;
  private turn: number;
  private wide = 0;
  private readonly way: number;
  private readonly pace: number;
  private give = 0;

  constructor(
    readonly column: CityAir['columns'][number],
    readonly ground: Ground,
    readonly index: number,
    way: number,
  ) {
    this.turn = index * 2.39996;
    this.beat = index * 1.7;
    // All of one column go round the same way.
    this.way = way;
    this.pace = 4.4 + 1.6 * chance(index * 3.3);
  }

  update(land: Land, dt: number): void {
    const { column, ground, index, position: p, nose, way } = this;
    const { at, from, to } = column;
    const [x0, z0] = at;
    // Up the middle and down the outside, each in its own time.
    const phase = land.time * (0.035 + 0.012 * chance(index)) + index * 1.31;
    const lift = Math.sin(phase);
    const wide = ground.radius * (0.52 + 0.42 * (0.5 - 0.5 * Math.cos(phase))) + 0.5;
    const low = Math.max(from + 5, ground.at[1] - 14);
    const high = Math.min(to - 2, ground.at[1] + 13);
    // Somebody with a sail has the middle of the column to themselves.
    const { visitor } = land;
    const near = Math.hypot(
      visitor.position[0] - p[0],
      visitor.position[1] - p[1],
      visitor.position[2] - p[2],
    );
    this.give = settle(this.give, visitor.near && near < 7 ? 1 : 0, near < 7 ? 1.4 : 0.35, dt);
    this.wide = this.wide ? settle(this.wide, wide + 3.6 * this.give, 0.8, dt) : wide;
    this.turn += (way * this.pace * dt) / this.wide;
    this.beat = (this.beat + dt * 1.9) % (Math.PI * 200);
    const [sin, cos] = [Math.sin(this.turn), Math.cos(this.turn)];
    const x = x0 + sin * this.wide;
    const z = z0 + cos * this.wide;
    const floor = land.floor(x, z);
    let y = (low + high) / 2 + (lift * (high - low)) / 2;
    if (floor !== null) y = Math.max(y, floor + 2.6);
    const was = p[1] || y;
    p[0] = x;
    p[1] = settle(was, y, 1.2, dt);
    p[2] = z;
    const climb = Math.atan2((p[1] - was) / Math.max(0.001, dt), this.pace);
    nose[0] = way * cos * Math.cos(climb);
    nose[1] = Math.sin(climb);
    nose[2] = -way * sin * Math.cos(climb);
    // It leans in towards the middle of the column, and further in a tight turn.
    this.roll = -way * (0.34 + 1.1 / this.wide);
    this.bend = (0.35 * way * this.pace) / this.wide;
    this.rise = settle(this.rise, clamp(nose[1] * 1.6, -0.3, 0.6), 1.5, dt);
  }
}

/** One of a slow procession round a drowned stone. */
export class DrownedLamp {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly roll = 0;
  beat: number;
  /** 0 is down in the deep, and 1 is in its place in the ring. */
  up = 0;
  /** Wherever the hour puts it, with no journey there. */
  fresh = true;
  private readonly lag: number;

  constructor(
    readonly ground: Ground,
    readonly index: number,
    /** Where no day ever reaches, they never go down. */
    readonly always: boolean,
  ) {
    this.beat = index * 0.9;
    this.lag = 0.02 * index;
  }

  update(land: Land, dt: number): void {
    const { ground, index, position: p, nose, always } = this;
    const goal = always ? 1 : ease(land.dark - this.lag, 0.25, 0.8);
    if (this.fresh) this.up = goal;
    else this.up += Math.max(-0.05 * dt, Math.min(0.05 * dt, goal - this.up));
    this.fresh = false;
    const speed = 0.62;
    this.beat = (this.beat + dt * 1.55) % (Math.PI * 200);
    const wide = ground.radius * (always ? 0.62 : 0.8);
    const gap = Math.min(1.9 / wide, (Math.PI * 2) / Math.max(1, ground.count));
    // Each stroke of the bell shoots it on a little, and it loses that again while the bell fills.
    const since = this.beat - 1.05;
    const shot = -0.3 * (Math.cos(since) + 0.18 * Math.cos(2 * since));
    const turn = (land.time * speed + shot) / wide - index * gap;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const x = ground.at[0] + sin * wide;
    const z = ground.at[2] + cos * wide;
    const bed = land.floor(x, z);
    let y = ground.at[1] + 0.45 * Math.sin(land.time * 0.22 + index * 0.6) - 15 * (1 - this.up);
    if (bed !== null && !always) y = Math.max(y, bed + 0.8 - 3 * (1 - this.up));
    p[0] = x;
    p[1] = Math.min(y, -1.2);
    p[2] = z;
    nose[0] = cos;
    nose[1] = 0.12 * Math.cos(land.time * 0.22 + index * 0.6);
    nose[2] = -sin;
  }
}

type Air = Pick<Senses, 'watch'>;

/** The page for the midges that come to the cups once those open. */
export const MIDGES = 'small_midges';

/** Everything alive that belongs to one built place, and not to the country round it. */
export class CityLife implements GameSystem {
  readonly id = 'city-life';
  /** Just after the open country, whose weather and visitor it shares. */
  readonly order = SYSTEM_ORDER.gameplay - 3;
  readonly striders: Strider[] = [];
  readonly stones: Stone[] = [];
  readonly rows: Row[] = [];
  readonly gliders: Glider[] = [];
  readonly lamps: DrownedLamp[] = [];
  private readonly waiting: Strider[] = [];
  private services: GameServices | null = null;
  private readonly herds = new Map<CityHabit, Herd>();
  private readonly sightings = new Map<CityHabit, Sighting>();
  private readonly found = new Map<CityHabit, DiscoveryId>();
  private readonly midges: Sighting;
  private readonly off: Unsubscribe[] = [];
  private readonly time = { value: 0 };
  private readonly eye: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, 1];
  private readonly facing = new Vector3();
  private readonly spot: Point = [0, 0, 0];
  private readonly said = new Map<string, number>();
  private readonly paving: Land;
  private readonly fields: Land;
  private readonly floors = new Map<number, number>();
  private readonly push: [number, number] = [0, 0];
  /** Height of the court that is being asked about. */
  private level = 0;

  constructor(
    private readonly senses: Air,
    private readonly land: Land,
    private readonly air: CityAir,
  ) {
    this.midges = new Sighting({ eye: this.eye, gaze: this.gaze });
    // The courts are laid stone, well above the ground under them.
    const about = Object.create(land) as { -readonly [K in keyof Land]: Land[K] };
    about.floor = (x, z) => this.laid(x, z);
    about.clear = (x, z) => this.laid(x, z) !== null;
    this.paving = about;
    const open = Object.create(land) as { -readonly [K in keyof Land]: Land[K] };
    open.clear = (x, z) =>
      !air.cups.some(([u, v]) => Math.hypot(u - x, v - z) < 0.75) && land.clear(x, z);
    this.fields = open;
  }

  /** Whatever is leaning on the explorer just now. */
  get shove(): readonly [number, number] | null {
    return Math.hypot(...this.push) > 0.1 ? this.push : null;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The city is already alive');
    this.services = services;
    const { content, render } = services;
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in cityLooks && !one.deprecated) this.people(one as Grown, render);
    const { position, body } = this.midges;
    if (content.discovery(discoveryId(MIDGES)))
      this.off.push(
        this.senses.watch(entityId(MIDGES), discoveryId(MIDGES), {
          position,
          body,
          radius: SCAN_REACH,
          aim: 0,
          yields: true,
          unlit: true,
        }),
      );
    const afresh = () => {
      for (const one of this.lamps) one.fresh = true;
    };
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.floors.clear();
        afresh();
      }),
      services.bus.on('sky:phase-changed', ({ slept }) => {
        if (slept) afresh();
      }),
    );
  }

  private people(one: Grown, render: GameServices['render']): void {
    const { habit, grounds = [] } = one;
    const total = grounds.reduce((sum, { count }) => sum + count, 0);
    if (!total) return;
    this.herds.set(habit, new Herd(render, cityLooks[habit], total, this.time));
    const seconds = this.services?.clock.elapsed ?? 0;
    grounds.forEach((ground, n) => {
      if (habit === 'climbs_stone') this.stones.push(new Stone(ground, n * 1.9 + 0.3, seconds));
      if (habit === 'grazes_in_line') this.rows.push(new Row(ground, n * 2.7 + 0.6));
      for (let i = 0; i < ground.count; i++) {
        if (habit === 'crosses_courts')
          this.waiting.push(new Strider(ground, this.waiting.length * 1.37 + 0.2));
        if (habit === 'rides_warm_air') {
          const [column] = [...this.air.columns].sort(
            (a, b) =>
              Math.hypot(a.at[0] - ground.at[0], a.at[1] - ground.at[2]) -
              Math.hypot(b.at[0] - ground.at[0], b.at[1] - ground.at[2]),
          );
          if (column) this.gliders.push(new Glider(column, ground, i, n % 2 ? -1 : 1));
        }
        if (habit === 'circles_at_night')
          this.lamps.push(new DrownedLamp(ground, i, ground.at[1] < -15));
      }
    });
    if (!one.scanDiscovery) return;
    const sighting = new Sighting({ eye: this.eye, gaze: this.gaze });
    const discovery = discoveryId(one.scanDiscovery);
    this.sightings.set(habit, sighting);
    this.found.set(habit, discovery);
    this.off.push(
      this.senses.watch(entityId(one.id), discovery, {
        position: sighting.position,
        body: sighting.body,
        radius: SCAN_REACH,
        aim: 0,
        yields: true,
      }),
    );
  }

  /** Height of the paving here, or null where something stands on it or there is none. */
  private laid(x: number, z: number): number | null {
    const { services, floors } = this;
    if (!services) return null;
    const [cx, cz] = [Math.round(x * 2.5), Math.round(z * 2.5)];
    const key = cx * 100003 + cz;
    const known = floors.get(key);
    if (known !== undefined) return Number.isNaN(known) ? null : known;
    if (floors.size > 9000) floors.clear();
    const level = this.level;
    const hit = services.physics.raycast(
      [cx / 2.5, level + 2.2, cz / 2.5],
      ...[[0, -1, 0] as const, 2.7, ['static', 'terrain'] as const],
    );
    const open = hit && hit.point[1] < level + 0.4;
    // Nothing at all means that it is not there yet, or a hole. Ask again another time.
    if (hit) floors.set(key, open ? hit.point[1] : NaN);
    return open ? hit.point[1] : null;
  }
  private sing(name: string, [x, y, z]: Vec3, again = 60): void {
    const now = this.time.value;
    const last = this.said.get(name);
    const quiet = last !== undefined && now >= last && now - last < again;
    if (!quiet) this.said.set(name, now);
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(quiet ? `${name}_on` : name),
      position: [x, y, z],
    });
  }

  update(dt: number): void {
    const { services, eye } = this;
    if (!services || services.clock.paused) return;
    this.time.value = (this.time.value + dt) % 7200;
    const { camera } = services.render;
    camera.position.toArray(eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    for (const sighting of this.sightings.values()) sighting.reset();
    this.swarm(services);
    this.cross(dt);
    this.climb(dt);
    this.graze(dt);
    this.soar(dt);
    this.circle(dt);
    for (const [habit, discovery] of this.found)
      if (services.discovery.isRecorded(discovery)) this.sightings.get(habit)?.reset();
  }

  /** Over each cup that is open, which they are while the sun is down. */
  private swarm({ sky, world, discovery }: GameServices): void {
    this.midges.reset();
    if ((sky?.sun[1] ?? 1) > -0.02 || discovery.isRecorded(discoveryId(MIDGES))) return;
    for (const [x, z] of this.air.cups) {
      if (Math.hypot(x - this.eye[0], z - this.eye[2]) > SCAN_REACH + 1) continue;
      const y = world.heightAt(x, z);
      if (y !== null) this.midges.consider([x, y, z], 0.3, 0.6);
    }
  }

  private cross(dt: number): void {
    const { striders, waiting, services, eye, paving, air } = this;
    if (!services) return;
    const herd = this.herds.get('crosses_courts');
    const seconds = services.clock.elapsed;
    for (let i = waiting.length - 1; i >= 0; i--) {
      const one = waiting[i];
      if (!one || flat(one.home, eye) > far.crosses_courts) continue;
      this.level = one.home[1];
      if (one.settle(paving)) striders.push(...waiting.splice(i, 1));
    }
    let shown = 0;
    for (const one of striders) {
      const { walker } = one;
      const off = flat(walker.position, eye);
      if (off > far.crosses_courts) continue;
      this.level = one.home[1];
      one.update(paving, dt, air, seconds);
      if (one.startled && off < 25) this.sing('strider_start', walker.position, 40);
      const size = 0.9 + 0.2 * chance(shown * 1.7);
      herd?.put(shown++, walker.stood(), walker.gait, one.bow, size);
      this.sightings.get('crosses_courts')?.consider(walker.position, 0.4, 0.4);
    }
    herd?.show(shown);
  }

  private climb(dt: number): void {
    const { stones, services, eye, land, spot } = this;
    const herd = this.herds.get('climbs_stone');
    if (!services || !herd) return;
    const seconds = services.clock.elapsed;
    let shown = 0;
    for (const stone of stones) {
      if (flat(stone.ground.at, eye) > far.climbs_stone) continue;
      if (!stone.each.some(({ held }) => held)) {
        stone.hold(services.physics, true);
        continue;
      }
      if (stone.update(land, dt, seconds, services.physics) && flat(stone.ground.at, eye) < 24)
        this.sing('climber_step', stone.each[0]?.to ?? stone.ground.at, 90);
      const { step, down } = stone;
      const t = 1 - step;
      const gone = t * t * (3 - 2 * t);
      stone.each.forEach((one, i) => {
        if (!one.held) return;
        for (const k of [0, 1, 2] as const)
          spot[k] = one.from[k] + (one.to[k] - one.from[k]) * gone;
        this.cling(herd, shown, spot, one.out, one.lean + (down ? Math.PI : 0));
        const beat = Math.exp(-((((seconds + 6) % CYCLE) - 6) ** 2) / 0.9);
        herd.live.setXYZ(
          shown++,
          this.time.value + i,
          0.05 + 0.5 * land.dark + 0.7 * beat,
          Math.sin(Math.PI * Math.min(1, t)) * Number(step > 0),
        );
        // Seen on the back, and not through the stone that it lies against.
        for (const k of [0, 1, 2] as const) spot[k] += one.out[k] * 0.25;
        this.sightings.get('climbs_stone')?.consider(spot, 0.25);
      });
    }
    herd.show(shown);
  }

  /** Flat against a wall, nose up it, turned a little by `lean`. */
  private cling(herd: Herd, slot: number, p: Vec3, [nx, ny, nz]: Vec3, lean: number): void {
    // Up the face, and then across it.
    const drop = Math.max(1e-3, Math.sqrt(1 - ny * ny));
    const up: Vec3 = [(-nx * ny) / drop, (1 - ny * ny) / drop, (-nz * ny) / drop];
    const side: Vec3 = [ny * up[2] - nz * up[1], nz * up[0] - nx * up[2], nx * up[1] - ny * up[0]];
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    const size = 0.85 + 0.35 * chance(slot * 2.1);
    const m = herd.matrices;
    const o = slot * 16;
    for (const k of [0, 1, 2] as const) {
      m[o + k] = (side[k] * c - up[k] * s) * size;
      m[o + 4 + k] = ([nx, ny, nz][k] ?? 0) * size;
      m[o + 8 + k] = (up[k] * c + side[k] * s) * size;
      m[o + 12 + k] = p[k];
      m[o + 3] = m[o + 7] = m[o + 11] = 0;
    }
    m[o + 15] = 1;
  }

  private graze(dt: number): void {
    const { rows, eye, fields, push, land } = this;
    const herd = this.herds.get('grazes_in_line');
    const slow = Math.exp(-3.4 * dt);
    push[0] *= slow;
    push[1] *= slow;
    let shown = 0;
    for (const row of rows) {
      if (flat(row.middle, eye) > far.grazes_in_line) continue;
      if (!row.settle(fields)) continue;
      row.update(fields, dt);
      row.each.forEach((one, i) => {
        const p = one.position;
        const off = flat(p, eye);
        const { visitor } = land;
        // They do not give way, and nobody walks through one.
        if (visitor.near && !visitor.craft && off < 1.1 && Math.abs(eye[1] - p[1] - 1.6) < 1.2) {
          push[0] = Math.max(-3, Math.min(3, ((eye[0] - p[0]) / Math.max(0.2, off)) * 3));
          push[1] = Math.max(-3, Math.min(3, ((eye[2] - p[2]) / Math.max(0.2, off)) * 3));
        }
        const size = 0.88 + 0.2 * chance(i * 3.1 + row.ground.at[2]);
        herd?.put(shown++, one.stood(), one.gait, row.bow, size);
        this.sightings.get('grazes_in_line')?.consider(p, 0.95, 0.45);
      });
      const [first] = row.each;
      if (first && !row.waiting && flat(first.position, eye) < 14 && this.due('crop', 6.5))
        this.sing('grazer_crop', first.position, 60);
    }
    herd?.show(shown);
  }

  private readonly last = new Map<string, number>();
  /** True once in every so many seconds. */
  private due(what: string, every: number): boolean {
    const now = this.time.value;
    const last = this.last.get(what);
    if (last !== undefined && now >= last && now - last < every) return false;
    this.last.set(what, now);
    return true;
  }

  private soar(dt: number): void {
    const { gliders, eye, land, services } = this;
    const herd = this.herds.get('rides_warm_air');
    const day = services?.sky?.daylight ?? 1;
    let shown = 0;
    for (const one of gliders) {
      if (flat(one.ground.at, eye) > far.rides_warm_air) continue;
      one.update(land, dt);
      herd?.put(shown++, one, 0.16 + 0.5 * day, 0, 0.9 + 0.5 * chance(one.index * 1.9));
      this.sightings.get('rides_warm_air')?.consider(one.position, 0.7);
    }
    herd?.show(shown);
  }

  private circle(dt: number): void {
    const { lamps, eye, land } = this;
    const herd = this.herds.get('circles_at_night');
    let shown = 0;
    let near: DrownedLamp | null = null;
    for (const one of lamps) {
      if (flat(one.ground.at, eye) > far.circles_at_night) continue;
      one.update(land, dt);
      if (one.up < 0.02) continue;
      herd?.put(
        shown++,
        one,
        one.up * (0.75 + 0.7 * land.pulse),
        0,
        0.85 + 0.3 * chance(one.index),
      );
      if (one.up > 0.3) this.sightings.get('circles_at_night')?.consider(one.position, 0.4);
      if (
        Math.hypot(one.position[0] - eye[0], one.position[1] - eye[1], one.position[2] - eye[2]) < 9
      )
        near = one;
    }
    if (near && land.visitor.under && this.due('lamp', 11))
      this.sing('lamp_ring', near.position, 70);
    herd?.show(shown);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0).reverse()) off();
    for (const herd of this.herds.values()) herd.dispose(services.render);
    this.herds.clear();
    this.sightings.clear();
    this.found.clear();
    this.floors.clear();
    for (const list of [
      ...[this.striders, this.waiting, this.stones, this.rows, this.gliders, this.lamps],
    ])
      list.length = 0;
    this.services = null;
  }
}
