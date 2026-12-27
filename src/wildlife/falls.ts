import type { Vec3 } from '../contracts';
import type { Drawn } from './herd';
import { settle, type Footing } from './land';
import type { Point } from './round';
import { apart, type Sea } from './sea';

const { cos, max, min, PI, sin } = Math;
/** Metres a second, once the water has stopped a scrap. */
const SINKS = 0.55;
/** Metres up or down within which something lies on the same roof. */
const STOREY = 1;
/** Seconds that one lies there before there is nothing left of it. */
const LASTS = 150;
/** There is never more to eat than this. Only a storm leaves as much. */
export const SCRAPS = 48;

/** Something that was alive, on its way down or lying on the bed. */
export interface Scrap extends Drawn {
  readonly position: Point;
  readonly nose: Point;
  readonly velocity: Point;
  roll: number;
  beat: number;
  /** How much the water moves it: 1 on its way down, and nothing on the bed. */
  push: number;
  age: number;
  /** On the bed. */
  lies: boolean;
  /** On a roof, where nobody who lives on the bed can get at it. */
  roofed: boolean;
  /** Somebody has it, and says where it is. */
  taken: boolean;
}

/** What hunters let fall, and what comes down by itself. Everything on the bed lives off it. */
export class Falls {
  readonly scraps: Scrap[] = [];
  private seed = 0;

  drop(at: Vec3, push: Vec3 = [0, 0, 0]): Scrap {
    const turn = (this.seed = (this.seed + 2.39996) % (PI * 200));
    if (this.scraps.length >= SCRAPS) this.scraps.shift();
    const one: Scrap = {
      position: [...at],
      nose: [sin(turn), 0, cos(turn)],
      velocity: [...push],
      ...{ roll: 0, beat: turn, push: 1, age: 0, lies: false, roofed: false, taken: false },
    };
    this.scraps.push(one);
    return one;
  }

  /**
   * The nearest that is on the bed, or almost, and that nobody has. For somebody who lives on a roof,
   * it is the nearest that has come to lie on that.
   */
  find(at: Vec3, reach: number, roof?: Footing): Scrap | null {
    let best: Scrap | null = null;
    let least = reach;
    for (const one of this.scraps) {
      if (one.taken || one.roofed !== (roof !== undefined)) continue;
      const far = apart(one.position, at);
      if (far >= least) continue;
      const [x, y, z] = one.position;
      if (roof && (Math.abs(y - at[1]) > STOREY || !roof.clear(x, z, y))) continue;
      least = far;
      best = one;
    }
    return best;
  }

  remove(one: Scrap): void {
    const at = this.scraps.indexOf(one);
    if (at >= 0) this.scraps.splice(at, 1);
  }

  /** How much of one is left, from 0 to 1. */
  left({ age }: Scrap): number {
    return min(1, age * 2, max(0, (LASTS - age) / 12));
  }

  update(sea: Sea, dt: number): void {
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const one = this.scraps[i];
      if (!one) continue;
      one.age += dt;
      if (one.age > LASTS) {
        this.scraps.splice(i, 1);
        continue;
      }
      const { walls } = sea;
      if (one.roofed ? !walls.holds(one.position, 0.3) : one.lies && walls.holds(one.position)) {
        // The roof under it has gone, or there is a floor where it lay.
        if (!one.roofed) one.age = LASTS;
        one.roofed = one.lies = false;
      }
      if (one.lies || one.taken) {
        // It comes to lie flat, and does not drop flat.
        one.push = settle(one.push, one.taken ? 0.3 : 0, 5, dt);
        one.roll = settle(one.roll, 0, 7, dt);
        if (!one.taken) one.nose[1] = settle(one.nose[1], 0, 7, dt);
        continue;
      }
      const { position: p, velocity: v, beat } = one;
      const drag = Math.exp(-1.2 * dt);
      const sway = one.age * 1.3 + beat;
      v[0] *= drag;
      v[2] *= drag;
      v[1] = v[1] * drag - SINKS * (1 - drag);
      // It comes down the way a leaf does.
      p[0] += (v[0] + 0.22 * sin(sway)) * dt;
      p[1] += v[1] * dt;
      p[2] += (v[2] + 0.22 * cos(sway * 0.8)) * dt;
      one.push = settle(one.push, 1, 5, dt);
      one.roll = settle(one.roll, 0.5 * sin(sway), 6, dt);
      one.nose[1] = settle(one.nose[1], 0.3 * cos(sway), 6, dt);
      if (walls.holds(p, 0.02)) {
        walls.keep(p, null, 0.02, dt);
        if (v[1] <= 0) one.lies = one.roofed = walls.holds([p[0], p[1] - 0.1, p[2]]);
        continue;
      }
      const bed = sea.floor(p[0], p[2], p[1] + 1);
      if (bed === null || p[1] > bed) continue;
      p[1] = bed;
      one.lies = true;
    }
  }
}
