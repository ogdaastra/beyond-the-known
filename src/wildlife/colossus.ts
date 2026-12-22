import type { Vec3 } from '../contracts';
import { apart, clamp, ease, type Sea } from './sea';
import type { Round } from './round';
import { type Point } from './round';
import { LENGTH } from './bodies';
import { JOINTS } from './skin';

export const SPACING = LENGTH / (JOINTS - 1);
/** Metres a second. About seven minutes for the whole round. */
export const PACE = 1.3;
/** Out of sight and earshot. */
const FAR = 170;

/**
 * One animal, on one slow round between two regions. Where it is depends only on the hour, so it
 * goes on whether or not anybody is there, and a save needs no word of it. It means no harm, and
 * takes no notice of anybody. Its size does the rest.
 */
export class Colossus {
  /** Joints from the nose back. */
  readonly spine: Point[] = Array.from({ length: JOINTS }, (): Point => [0, 0, 0]);
  beat = 0;
  /** Metres to the nearest part of it. */
  far = Infinity;
  /** The part nearest the explorer. */
  readonly nearest: Point = [Infinity, 0, 0];
  /** Which way it is going. */
  readonly heading: Point = [0, 0, 1];
  /** Set for one frame. */
  call: 'far' | 'near' | null = null;
  /** Set for one frame, when its back breaks the surface or goes under. */
  blow = false;
  private quiet = 9;
  private silt = 0;
  private up = false;

  constructor(
    private readonly round: Round,
    private readonly start: number,
  ) {}

  /** `hour` is the planet's own count of seconds. */
  update(sea: Sea, dt: number, hour: number): void {
    const { spine, round, nearest, heading } = this;
    const { visitor } = sea;
    this.call = null;
    this.blow = false;
    const s = this.start + hour * PACE;
    const nose = spine[0] ?? [0, 0, 0];
    round.sample(s, nose);
    if (apart(nose, visitor.position) > FAR) {
      this.far = Infinity;
      nearest[0] = Infinity;
      return;
    }
    let least = Infinity;
    spine.forEach((joint, i) => {
      if (i) round.sample(s - i * SPACING, joint);
      const far = apart(joint, visitor.position);
      if (far >= least) return;
      least = far;
      for (const k of [0, 1, 2] as const) nearest[k] = joint[k];
    });
    this.far = least;
    const neck = spine[1] ?? nose;
    const length = Math.max(0.01, apart(nose, neck));
    for (const k of [0, 1, 2] as const) heading[k] = (nose[k] - neck[k]) / length;
    if (!sea.still) this.beat += dt * 1.05;

    // Heard long before it is seen: a long call every minute or so, answered by nothing.
    this.quiet -= dt;
    if (this.quiet <= 0) {
      this.quiet = 38 + ((hour * 7.3) % 24);
      this.call = least > 34 ? 'far' : 'near';
    }

    // Broad flippers lift the silt wherever the water is shallow under it.
    this.silt -= dt;
    if (this.silt <= 0 && least < 40) {
      this.silt = 0.14;
      const at = spine[2 + (Math.floor(hour * 7) % 6)] ?? nose;
      const bed = sea.floor(at[0], at[2]);
      const room = bed === null ? Infinity : at[1] - bed;
      if (bed !== null && room < 5.5) {
        const side = Math.floor(hour * 11) % 2 ? 1 : -1;
        const wide = 2.5 + 3.5 * ((hour * 3.7) % 1);
        sea.stir(
          'silt',
          [at[0] + heading[2] * side * wide, bed + 0.35, at[2] - heading[0] * side * wide],
          [heading[2] * side * 0.7, 0.35, -heading[0] * side * 0.7],
          1.1 + 1.5 * clamp((5.5 - room) / 3),
          7,
        );
      }
      if (sea.dark > 0.4)
        for (let i = 0; i < 3; i++) {
          const joint = spine[(Math.floor(hour * 5) + i * 4) % JOINTS] ?? nose;
          const turn = hour * 9 + i * 2.1;
          sea.stir(
            'spark',
            [joint[0] + Math.sin(turn) * 3.4, joint[1] + Math.cos(turn) * 2.6, joint[2]],
            [heading[0] * 0.5, 0, heading[2] * 0.5],
            0.05,
            2.4,
          );
        }
    }
    let top = -Infinity;
    for (let i = 2; i < 7; i++) top = Math.max(top, (spine[i]?.[1] ?? -Infinity) + 2);
    const up = top > 0.1;
    if (up !== this.up) {
      this.up = up;
      this.blow = least < 90;
    }
  }

  /**
   * The water it moves. Close to its side this is a firm push outwards, so that nobody can swim
   * into it, and further off it is only a pull along the way it is going.
   */
  wash([x, y, z]: Vec3, out: Point): boolean {
    if (this.far === Infinity) return false;
    const { spine, heading } = this;
    let least = Infinity;
    let best = 0;
    for (let i = 0; i < JOINTS; i++) {
      const joint = spine[i];
      if (!joint) continue;
      const far = Math.hypot(joint[0] - x, joint[2] - z);
      if (far < least) {
        least = far;
        best = i;
      }
    }
    const joint = spine[best];
    if (!joint || least > 11) return false;
    const girth = 2.9 * clamp(1.15 - best / JOINTS, 0.12);
    const dy = y - joint[1];
    if (Math.abs(dy) > 9) return false;
    const dx = x - joint[0];
    const dz = z - joint[2];
    const far = Math.max(0.2, Math.hypot(dx, dy * 1.1, dz));
    const gap = far - girth;
    const push = 5.5 * (1 - ease(gap, 0.2, 2.6));
    const pull = 0.75 * (1 - ease(gap, 1, 8));
    out[0] = (dx / far) * push + heading[0] * pull;
    out[1] = (dy / far) * push * 0.7;
    out[2] = (dz / far) * push + heading[2] * pull;
    return true;
  }
}
