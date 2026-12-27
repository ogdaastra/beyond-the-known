import { Quaternion, Vector3 } from 'three';
import { SHOULDER } from './arm';
import type { Spot } from './back';
import type { Rest } from './feeler';
import { blank, CURL, pose } from './pose';
import { clamp, drift, Glide, mix, smooth } from './springs';

/** Metres from the middle of a palm to what it is pressed on. */
const PALM = 0.04;
/** The furthest that a hand gets from its shoulder, in metres. */
const DRAWN = 0.72;
/** How far each finger is closed on its way there, and how far once it has dug in. */
const hanging = [0.3, 0.36, 0.42, 0.48] as const;
const dug = [0.3, 0.33, 0.35, 0.36] as const;

/** Who has hold of it, for one frame. */
export interface Grasper {
  readonly dt: number;
  readonly now: number;
  readonly turn: Quaternion;
  /** From a point in the world to where it shows beside the hands. */
  readonly toView: (point: Vector3, out: Vector3) => Vector3;
}

const [from, seen, fingers, palm] = Array.from({ length: 4 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
const back = new Quaternion();

/** One hand that has dug its fingers into something large that goes somewhere, and goes with it. */
export class Grasp implements Rest {
  readonly pose = blank();
  readonly firm = true;
  private readonly way = new Glide();
  private readonly shut = new Glide();
  held = false;
  /** It is there and has closed. */
  landed = false;

  constructor(readonly side: -1 | 1) {}

  get amount(): number {
    return this.way.value;
  }

  reach(seconds: number): void {
    if (this.held) return;
    this.held = true;
    this.landed = false;
    this.way.to(1, seconds);
  }
  leave(): void {
    if (!this.held) return;
    this.held = this.landed = false;
    this.shut.to(0, 0.18);
    this.way.to(0, 0.55);
  }
  forget(): void {
    this.held = this.landed = false;
    this.way.set(0);
    this.shut.set(0);
  }

  /**
   * `lifts` is how far it is off the skin on its way to another hold, from 0 to 1, and `bends` how
   * much further each finger has to close there. Returns whether it came down in this frame.
   */
  update(who: Grasper, on: Spot, lifts: number, bends: readonly number[]): boolean {
    const { way, shut, side } = this;
    way.step(who.dt);
    const landed = this.held && way.value > 0.92 && lifts < 0.25;
    const lands = landed && !this.landed;
    if (lands) shut.to(1, 0.2);
    else if (this.landed && !landed) shut.to(0, 0.14);
    this.landed = landed;
    shut.step(who.dt);
    if (way.value <= 0) return false;

    const closed = shut.value;
    const away = 1 - way.value;
    from
      .copy(on.at)
      .addScaledVector(on.off, PALM + 0.014 * (1 - closed) + 0.09 * lifts + 0.1 * away);
    who.toView(from, seen);
    from.set(SHOULDER.x * -side, SHOULDER.y, SHOULDER.z);
    const long = seen.distanceTo(from);
    if (long > DRAWN)
      seen
        .sub(from)
        .multiplyScalar(DRAWN / long)
        .add(from);
    back.copy(who.turn).invert();
    // Fingers ahead and a little in. The heel of the hand comes up as the fingertips dig in.
    fingers.crossVectors(on.off, on.fore).multiplyScalar(0.2 * side);
    fingers.add(on.fore).addScaledVector(on.off, 0.3 * (1 - closed) - 0.16 * closed);
    fingers.applyQuaternion(back);
    palm.copy(on.off).negate().applyQuaternion(back);
    this.pose.set(
      pose(
        [seen.x * -side, seen.y, seen.z],
        [fingers.x * -side, fingers.y, fingers.z],
        [palm.x * -side, palm.y, palm.z],
        hanging,
        { thumb: mix(0.24, 0.3, closed), spread: 0.03 + 0.05 * closed, elbow: 0.42 },
      ),
    );
    for (let f = 0; f < 4; f++) {
      // One finger after the other, and none of them is ever quite still.
      const share = smooth(clamp(closed * 1.4 - 0.13 * f, 0, 1));
      const grips = (dug[f] ?? 0) + (bends[f] ?? 0) + 0.02 * drift(who.now * 0.8, f * 3 + side);
      this.pose[CURL + f] = mix(hanging[f] ?? 0, grips, share);
    }
    return lands;
  }
}
