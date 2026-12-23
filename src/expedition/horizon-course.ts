import type { Vec3 } from '../contracts';
import type { Helm, Horizon, Sea } from './horizon';
import { DECK, KEEL, sail } from './horizon-plan';
import { away } from './strider';

/** Why she stopped. The last two are for whoever minds her cells and her hull. */
export type Landfall = 'land' | 'edge' | 'flat' | 'broken';

/** Headings that she may take, in radians off her course, from starboard round to port. */
const BEARINGS = [-1.3, -0.95, -0.62, -0.36, -0.16, 0, 0.16, 0.36, 0.62, 0.95, 1.3];
const STRAIGHT = BEARINGS.indexOf(0);
/** Metres from her middle: the nearest that anything may be ahead, and the furthest she looks. */
const NEED = 34;
const LOOK = 130;
/** The same for the way her bow points at this moment, which need not be one that she wants. */
const BOW = 25;
/** Metres kept free to each side of a way she might take, and of her own hull as she swings. */
const [BERTH, BEAM] = [10, 4.6];
/** Metres below her keel and over her tower. */
const SPARE = 1.6;
/** A way that leans off her course has to be open further, or she would only graze along a cliff. */
const needs = BEARINGS.map((lean) => NEED / Math.max(0.35, Math.cos(lean)));
/** How hard she counts on being able to stop, in metres per second squared. */
const STOP = 0.42;
const REST: Helm = { forward: 0, right: 0, rise: 0, fast: false, quiet: false };
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));

/**
 * Keeps the Horizon on one heading at one depth with nobody at the wheel. She steers round what
 * lies in the way and comes back to her heading, slows where she cannot see far, and lies still
 * when no way is open.
 */
export class Course {
  ending: Landfall | null = null;
  private readonly open = new Float64Array(BEARINGS.length).fill(LOOK);
  private readonly charted = BEARINGS.map(() => true);
  /** What stopped her looking further the last time was land, and not the end of the chart. */
  private known = true;
  private readonly from: [number, number, number] = [0, 0, 0];
  private readonly way: [number, number, number] = [0, 0, 0];
  private next = 0;
  private ahead = LOOK;
  private chosen = STRAIGHT;
  private lost = 0;
  private stuck = 0;
  private trimming = true;

  constructor(
    readonly heading: number,
    /** Metres of water over her deck, or 0 for the surface. */
    readonly depth: number,
    private readonly sea: Sea,
  ) {}

  /** What a helmsman would do now. `throttle` is from 0 to 1. She ought to stop once it has ended. */
  steer(ship: Horizon, throttle: number, speed: number, dt: number): Helm {
    if (this.ending) return REST;
    // One heading is looked along on each step, so it costs next to nothing. Every other time it
    // is her own.
    const i = this.next >> 1;
    if (this.next % 2) this.ahead = this.look(ship, ship.heading, BEAM);
    else {
      this.open[i] = this.look(ship, this.heading + (BEARINGS[i] ?? 0), BERTH);
      this.charted[i] = this.known;
    }
    this.next = (this.next + 1) % (2 * BEARINGS.length);
    this.choose();
    const rise = this.trim(ship);
    const clear = (this.open[this.chosen] ?? 0) - (needs[this.chosen] ?? 0);
    const error = away(ship.heading, this.heading + (BEARINGS[this.chosen] ?? 0));
    if (clear < 0) {
      this.lost += dt;
      if (this.lost > 2.5 && ship.pace < 0.7)
        this.ending = this.charted[this.chosen] ? 'land' : 'edge';
      return { ...REST, rise, forward: clamp(-ship.pace, -1, 0) };
    }
    this.lost = 0;
    const free = Math.max(0, Math.min(clear + 6, this.ahead - BOW));
    const safe = Math.sqrt(2 * STOP * free) / speed;
    const bend = 1 - 0.55 * Math.min(1, Math.abs(error));
    const forward = Math.min(throttle * bend, safe);
    this.stuck = ship.pace < 0.35 ? this.stuck + dt : 0;
    if (this.stuck > 14) this.ending = ship.halt ?? 'land';
    // With more way on than she can stop from, the screws go astern.
    const hurry = Math.max(0, ship.pace / speed - safe - 0.03);
    return {
      ...REST,
      forward: Math.max(-1, forward - 6 * hurry),
      right: clamp(-4.5 * error + 11 * ship.spin.y, -1, 1),
      rise,
    };
  }

  /** The planes and the tanks, until she is near enough to the depth to keep it by herself. */
  private trim(ship: Horizon): number {
    const goal = this.depth > 0.4 ? -DECK - this.depth : 0;
    const error = goal - ship.position.y;
    if (goal === 0) return error > 0.8 ? 1 : 0;
    if (Math.abs(error) > 1.6) this.trimming = true;
    else if (Math.abs(error) < 0.4) this.trimming = false;
    return this.trimming ? clamp(error / 9, -1, 1) : 0;
  }

  private choose(): void {
    let best = -Infinity;
    const now = this.chosen;
    for (const [i, lean] of BEARINGS.entries()) {
      const far = this.open[i] ?? 0;
      // A clear way is worth a bend, and she does not change her mind for a trifle. One with rock
      // close to either side of it is worth less, since she never steers quite true.
      const beside = Math.min(this.open[i - 1] ?? far, this.open[i + 1] ?? far);
      const score =
        far +
        0.35 * beside -
        Math.abs(lean) * 46 +
        (i === now ? 5 : 0) -
        (far < (needs[i] ?? 0) ? 1000 : 0);
      if (score <= best) continue;
      best = score;
      this.chosen = i;
    }
  }

  /** How far she could go along one of the headings, with her whole width and height. */
  private look(ship: Horizon, heading: number, wide: number): number {
    const { sea, from, way } = this;
    const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
    const { x, y, z } = ship.position;
    // On her way up or down she looks along the slope she takes.
    const slope = clamp(ship.velocity.y / Math.max(3, ship.pace), -0.5, 0.5);
    const long = Math.hypot(1, slope);
    way[0] = fx / long;
    way[1] = slope / long;
    way[2] = fz / long;
    let far = LOOK;
    const feel = (side: number, up: number) => {
      from[0] = x - fz * side;
      from[1] = y + up;
      from[2] = z + fx * side;
      const hit = sea.ray(from, way, far * long);
      if (hit) far = Math.min(far, hit.distance / long);
    };
    feel(0, KEEL - SPARE);
    feel(-wide, KEEL * 0.6);
    feel(wide, KEEL * 0.6);
    if (y < -1) feel(0, sail.top + SPARE);
    this.known = true;
    for (let reach = 40; reach < far; reach += 22)
      if (!sea.charted(x + fx * reach, z + fz * reach)) {
        far = reach - 22;
        this.known = false;
      }
    return far;
  }
}

/** The way from one place to another, as a heading. */
export const towards = ([x, , z]: Vec3, [tx, , tz]: Vec3): number => Math.atan2(x - tx, z - tz);
