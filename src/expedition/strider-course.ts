import { away, BODY, type Strider, type Terrain, TRACK, type Wheel } from './strider';
import type { Vec3 } from '../contracts';

/** Why it stopped, in the order they are looked for. */
export type Ending = 'water' | 'edge' | 'drop' | 'wall' | 'rolled' | 'flat' | 'broken';

/** How far ahead it feels its way, metre by metre from the middle of the axles. */
const STEPS = [2.2, 3.6, 5, 6.6, 8.4, 10.4];
const BEARINGS = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1, -1, 1.35, -1.35];
/** The nearest that anything may be to the way it takes. */
const NEED = 5;
const LOOK = 0.18;
/** Times it backs off from the same place before it gives up. */
const TRIES = 3;
const DOWN: Vec3 = [0, -1, 0];
const FLAT: Wheel = { forward: 0, right: 0, brake: true, fast: false, quiet: false };

interface Way {
  /** Metres that are open. */
  readonly far: number;
  readonly end: Ending | null;
  /** How rough and steep those are. */
  readonly rough: number;
}

/**
 * Keeps the Strider rolling along one heading with nobody at the wheel. It goes at a walking pace,
 * steers round what is in the way and comes back to its line, and stops when no way is open.
 */
export class Course {
  private since = Infinity;
  private bearing = 0;
  private clear = 0;
  private lost = 0;
  private speed = 0;
  private stuck = 0;
  private backing = 0;
  private tries = 0;
  /** Metres it keeps on either side beyond its own width, for a while after it was caught. */
  private berth = 0;
  private freed = 0;
  ending: Ending | null = null;

  constructor(
    readonly heading: number,
    private readonly land: Terrain,
  ) {}

  /** What a driver would do now. The rover ought to stop once `ending` says why. */
  drive(rover: Strider, wade: number, pace: number, dt: number): Wheel {
    if (this.ending || rover.righting) return FLAT;
    this.since += dt;
    if (this.since > LOOK) {
      this.since = 0;
      this.look(rover, wade);
    }
    const error = away(rover.heading, this.bearing);
    if (this.clear < NEED) {
      this.lost += dt;
      if (this.lost > 1.2 || !this.why) this.ending = this.why ?? 'wall';
      return FLAT;
    }
    this.lost = 0;
    // Caught on a corner that it had not felt. It backs off and gives the place more room.
    this.stuck = this.speed > 0.15 && Math.abs(rover.pace) < 0.35 ? this.stuck + dt : 0;
    if (this.stuck > 1.2) {
      this.stuck = 0;
      this.speed = 0;
      if (++this.tries > TRIES) this.ending = 'wall';
      this.backing = 1.8;
      this.berth = 0.5;
    }
    if (this.backing > 0) {
      this.backing -= dt;
      if (this.backing <= 0) this.since = LOOK;
      return { ...FLAT, forward: -0.35, brake: false };
    }
    if (this.berth > 0 && (this.freed += dt) > 6) this.berth = this.freed = this.tries = 0;
    // It slows for a bend and for whatever is close.
    const goal = pace * Math.min(1, this.clear / 9) * (1 - 0.45 * Math.min(1, Math.abs(error)));
    this.speed += Math.max(-2 * dt, Math.min(1.2 * dt, goal - this.speed));
    return {
      forward: Math.max(0.12, Math.min(1, this.speed)),
      right: Math.max(-1, Math.min(1, -error * 2.4)),
      brake: false,
      fast: false,
      quiet: false,
    };
  }

  private why: Ending | null = null;
  private look(rover: Strider, wade: number): void {
    const { position } = rover;
    let best = -Infinity;
    const [x, y, z] = [position.x, position.y, position.z];
    let ahead: Ending | null = null;
    for (const lean of BEARINGS) {
      const heading = this.heading + lean;
      // It cannot turn on the spot, so a way across its nose is no way at all.
      const swing = Math.abs(away(rover.heading, heading));
      if (swing > 1.5) continue;
      const way = this.feel(x, y, z, rover.heading, heading, wade);
      if (lean === 0) ahead = way.end;
      const score =
        Math.min(way.far, 10) -
        Math.abs(lean) * 2.6 -
        Math.abs(away(this.bearing, heading)) * 0.9 -
        way.rough * 3;
      if (score <= best || (way.far < NEED && this.clear >= NEED && best > -Infinity)) continue;
      best = score;
      this.bearing = heading;
      this.clear = way.far;
      this.why = way.end;
    }
    if (best === -Infinity) this.clear = 0;
    this.why ??= ahead;
  }

  /** Both treads feel along a bend from where the nose points to where it would go. */
  private feel(x: number, y: number, z: number, from: number, to: number, wade: number): Way {
    const { land } = this;
    const turn = away(from, to);
    let [px, pz, gone, level, rough] = [x, z, 0, y - 0.5, 0];
    for (const reach of STEPS) {
      const step = reach - gone;
      const heading = from + turn * Math.min(1, (gone + step / 2) / 4.5);
      const [fx, fz] = [-Math.sin(heading), -Math.cos(heading)];
      const [sx, sz] = [-fz, fx];
      const stop = (end: Ending): Way => ({ far: gone, end, rough });
      const [nx, nz] = [px + fx * step, pz + fz * step];
      const beds: number[] = [];
      for (const side of [-TRACK, 0, TRACK]) {
        const [qx, qz] = [nx + sx * side, nz + sz * side];
        if (!land.charted(qx + fx * 2, qz + fz * 2)) return stop('edge');
        const hit = land.ray([qx, level + 1.3, qz], DOWN, 5);
        if (!hit) return stop('drop');
        const bed = hit.point[1];
        const rise = (bed - level) / step;
        if (rise > 0.6) return stop('wall');
        if (rise < -0.62) return stop('drop');
        if (land.water(qx, bed + 0.02, qz) > wade * 0.86) return stop('water');
        if (hit.normal[1] < 0.7) return stop('wall');
        beds.push(bed);
      }
      const [left = 0, middle = 0, right = 0] = beds;
      if (Math.abs(left - right) > TRACK * 1.1) return stop('drop');
      if (middle - (left + right) / 2 > 0.42) return stop('wall');
      // Shoulders and roof need room as well.
      for (const [half, up] of [
        [TRACK + 0.32, 0.75],
        [BODY.wide, 2.3],
      ] as const)
        for (const way of [-1, 1]) {
          const side = way * (half + this.berth);
          const start: Vec3 = [px + sx * side, level + up, pz + sz * side];
          const climb = (middle - level) / step;
          const long = Math.hypot(1, climb);
          if (land.ray(start, [fx / long, climb / long, fz / long], step * long))
            return stop('wall');
        }
      rough = Math.max(rough, Math.abs(left - right) / 2.6, Math.abs(middle - level) / step);
      [px, pz, gone, level] = [nx, nz, reach, middle];
    }
    return { far: gone + 2, end: null, rough };
  }
}
