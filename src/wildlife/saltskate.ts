import type { Vec3 } from '../contracts';
import type { Walls } from '../core/walls';
import { stirring, type Deep } from './deep';
import { chance, settle } from './land';
import type { Point } from './round';
import { uneven } from '../core/uneven';

const { cos, exp, hypot, max, min, PI, sin, sqrt } = Math;
/** Metres of the edge of a lake that they keep off, because it wanders. */
const SHORE = 3.6;
/** They hear a chimney from this far off, and are over on the other side before it boils. */
const HEARS = 46;

/**
 * Stands on the skin of the brine, where nothing else can. On each beat all of them push off at once.
 * They slide away from anybody who comes down over the lake, and from a chimney that is about to boil.
 */
export class Saltskate {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  beat: number;
  /** 1 as it pushes off, and 0 once it only slides. */
  stroke = 0;
  /** Where its oars are: 0 is forward, and 1 is all the way back. */
  oars = 0;
  private readonly speed: [x: number, z: number] = [0, 0];
  /** What the oars have still to give it of the last push. */
  private readonly owed: [x: number, z: number] = [0, 0];
  private last = -1;

  constructor(
    readonly lake: Deep['lakes'][number],
    private readonly level: number,
    readonly index: number,
  ) {
    const [x, z, r] = lake;
    const turn = index * 2.39996;
    const out = (r - SHORE) * sqrt(chance(index * 1.9));
    this.position[0] = x + sin(turn) * out;
    this.position[1] = level;
    this.position[2] = z + cos(turn) * out;
    this.nose[0] = sin(turn);
    this.nose[2] = cos(turn);
    this.beat = index * 1.7;
  }

  private kick(x: number, z: number, by: number): void {
    const long = max(0.01, hypot(x, z));
    this.owed[0] += (x / long) * by;
    this.owed[1] += (z / long) * by;
    this.stroke = 1;
  }

  update(
    deep: Pick<Deep, 'vents' | 'beat'>,
    dt: number,
    seconds: number,
    eye: Vec3,
    walls?: Walls,
  ): void {
    const { position: p, speed, owed, lake, nose, index } = this;
    const [mx, mz, r] = lake;
    const from = hypot(p[0] - mx, p[2] - mz);
    const quick = hypot(...speed);
    // A step in each beat, each of them a moment after the one beside it, and small ones in between.
    const step = Math.floor((seconds - 0.05 * (index % 7)) / deep.beat);
    if (step !== this.last) {
      if (this.last >= 0) {
        const turn = PI * 2 * chance(step * 1.3 + index * 0.71);
        this.kick(sin(turn), cos(turn), 2.2 + chance(step + index));
      }
      this.last = step;
    }
    const over = p[1] - eye[1];
    const [dx, dz] = [p[0] - eye[0], p[2] - eye[2]];
    const near = hypot(dx, dz);
    if (near < 5 && over > -6 && over < 2.5 && quick < 2.4 && this.stroke < 0.4)
      this.kick(dx + 0.4 * dz, dz - 0.4 * dx, 2.8);
    const vent = stirring(deep, [mx, 0, mz], HEARS, seconds);
    if (vent && quick < 0.8 && this.stroke < 0.3) {
      // Over to whichever side of its lake is furthest from that.
      const out = max(0.01, hypot(mx - vent.at[0], mz - vent.at[2]));
      const gx = mx + ((mx - vent.at[0]) / out) * (r - SHORE) * 0.8 + 2 * sin(index * 2.4);
      const gz = mz + ((mz - vent.at[2]) / out) * (r - SHORE) * 0.8 + 2 * cos(index * 2.4);
      if (hypot(gx - p[0], gz - p[2]) > 2) this.kick(gx - p[0], gz - p[2], 2.4);
    }
    // The shore turns them back without their having to look for it.
    const edge = max(0, from - (r - SHORE));
    if (edge > 0) {
      speed[0] -= ((p[0] - mx) / from) * edge * 5 * dt;
      speed[1] -= ((p[2] - mz) / from) * edge * 5 * dt;
    }
    const given = 1 - exp(-15 * dt);
    for (const k of [0, 1] as const) {
      speed[k] += owed[k] * given;
      owed[k] -= owed[k] * given;
    }
    const slow = exp(-0.75 * dt);
    speed[0] *= slow;
    speed[1] *= slow;
    p[0] += speed[0] * dt;
    p[2] += speed[1] * dt;
    // However hard it was chased, it stays on what carries it.
    const now = hypot(p[0] - mx, p[2] - mz);
    if (now > r - 1.6) {
      p[0] = mx + ((p[0] - mx) / now) * (r - 1.6);
      p[2] = mz + ((p[2] - mz) / now) * (r - 1.6);
    }
    // A wall in the brine turns them back as the shore does.
    if (walls?.holds(p, 0.65)) {
      const [x, z] = [p[0], p[2]];
      walls.keep(p, null, 0.65, dt, { roof: -Infinity });
      const out = hypot(p[0] - x, p[2] - z);
      if (out > 1e-4) {
        const [ox, oz] = [(p[0] - x) / out, (p[2] - z) / out];
        const inward = min(0, speed[0] * ox + speed[1] * oz);
        speed[0] -= 1.5 * inward * ox;
        speed[1] -= 1.5 * inward * oz;
      }
    }
    p[1] = this.level + 0.012 * uneven(seconds * 1.7 + index);
    this.oars = settle(this.oars, this.stroke, 17, dt);
    this.stroke = settle(this.stroke, 0, 2.6, dt);
    this.beat = (this.beat + dt * (1.1 + 5 * this.stroke)) % (PI * 200);
    const going = hypot(...speed);
    if (going > 0.12) {
      nose[0] = settle(nose[0], speed[0] / going, 5, dt);
      nose[2] = settle(nose[2], speed[1] / going, 5, dt);
      const long = max(0.01, hypot(nose[0], nose[2]));
      nose[0] /= long;
      nose[2] /= long;
    }
  }
}
