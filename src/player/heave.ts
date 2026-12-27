import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Heavy, Vec3 } from '../contracts';
import type { Hands } from './hands';
import type { Gesture } from './moves';
import { AHEAD, curls, pose, type Curl, type Key } from './pose';
import { ease, hump, ramp } from './springs';

/** Metres from the middle of a palm to its skin. */
const SKIN = 0.014;
/** Seconds: the hands close on it, it comes off the ground, it goes in, and they are done. */
const [GRIPS, RISES, SETS, DONE] = [0.42, 0.76, 2.3, 2.95];
/** One after the other goes faster, and it is no longer new to them after so many seconds. */
const [AGAIN, NEW] = [1.45, 25];
/** Seconds in which it is out of view when they need their hands for something else. */
const FALLS = 0.24;

/** Where the thing is, as they see it: its middle, and how it is turned round and tipped over. */
interface Place {
  readonly time: number;
  readonly at: Vec3;
  readonly yaw?: number;
  readonly roll?: number;
  /** How far the hands are off its sides, and how much this is about what is before them. */
  readonly gap?: number;
  readonly reach?: number;
  readonly rest?: boolean;
  readonly curl?: Curl;
}
const [open, firm]: readonly [Curl, Curl] = [
  [0.12, 0.14, 0.18, 0.24],
  [0.36, 0.42, 0.46, 0.52],
];
const places: readonly Place[] = [
  { time: 0.24, at: [0, -0.02, 0.1], gap: 0.05, reach: 1, curl: open },
  { time: GRIPS, at: [0, -0.035, 0.09], reach: 1, rest: true },
  // It does not come at once.
  { time: RISES, at: [0, -0.05, 0.11], reach: 0.9, rest: true, roll: 0.03 },
  { time: 1.2, at: [0.012, -0.185, -0.46], roll: -0.05, yaw: 0.05 },
  { time: 1.42, at: [0.004, -0.225, -0.45], roll: 0.02 },
  { time: 1.8, at: [0, -0.215, -0.455], roll: -0.015, rest: true },
  // A swing out to the right first, and then round to the pack on their back.
  { time: 2.04, at: [0.05, -0.19, -0.44], roll: 0.09, yaw: -0.14 },
  { time: SETS, at: [-0.27, -0.45, -0.2], roll: -0.1, yaw: 0.75 },
  { time: 2.46, at: [-0.33, -0.56, -0.1], gap: 0.05, yaw: 0.9, curl: curls.rest },
];

/** Both hands on the sides of something that is so wide, a little below its middle. */
function lifting(half: number, low: number): Gesture {
  const track = (side: -1 | 1) => {
    const keys: Key[] = [{ time: 0, pose: null }];
    for (const { time, at, yaw = 0, roll = 0, gap = 0, reach = 0, rest, curl = firm } of places) {
      const wide = half + SKIN + gap;
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      // Every pose is written for the left hand, so the right one has it in the mirror.
      const x = at[0] + side * wide * cos * Math.cos(roll);
      const y = at[1] + side * wide * Math.sin(roll) - low;
      const z = at[2] - side * wide * sin;
      const turned = (way: Vec3): Vec3 => {
        const s = -side * sin;
        return [way[0] * cos + way[2] * s, way[1], way[2] * cos - way[0] * s];
      };
      keys.push({
        time,
        ...(rest && { rest }),
        pose: pose(
          [-side * x, y, reach ? z + AHEAD.z : z],
          turned([0.42, -0.16, -0.89]),
          turned([0.86, 0.5, 0.1]),
          curl,
          { thumb: 0.32, elbow: 0.3, reach },
        ),
      });
    }
    keys.push({ time: DONE, pose: null });
    return { keys };
  };
  return { left: track(-1), right: track(1) };
}

/**
 * Something that is too heavy for one hand: both take it by its sides, it comes up once they have
 * put their back into it, hangs on their arms for a moment, and swings round into the pack. It
 * never keeps their hands from anything else. Whatever comes, the thing sinks out of view.
 */
export class Heave {
  /** What the thing hangs on. It belongs among the hands. */
  readonly among = new Object3D();
  private readonly gestures = new Map<Heavy, Gesture>();
  private doing: { readonly thing: Heavy; readonly gesture: Gesture; cues: number } | null = null;
  private sinks = 0;
  private ago = Infinity;
  private masked = false;
  private readonly left = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly out = new Vector3();
  private readonly front = new Vector3();
  private readonly back = new Matrix4();
  private readonly frame = new Matrix4();
  private readonly turn = new Quaternion();
  /** How much of it hangs on their arms, and how far their knees give under it, from 0 to 1. */
  load = 0;
  dip = 0;

  constructor(
    private readonly hands: Hands,
    private readonly sound: (cue: string) => void,
  ) {
    this.among.name = 'heavy';
    this.among.visible = false;
  }

  /** They have it in both hands, or are about to. */
  get on(): boolean {
    return !!this.doing;
  }

  take(thing: Heavy, masked: boolean): void {
    let gesture = this.gestures.get(thing);
    if (!gesture) this.gestures.set(thing, (gesture = lifting(thing.half, thing.low)));
    this.among.clear();
    this.among.add(thing.root);
    this.doing = { thing, gesture, cues: 0 };
    this.masked = masked;
    this.sinks = 0;
    this.hands.perform(gesture, this.ago < NEW ? AGAIN : 1);
    this.ago = 0;
  }

  /** With reduced motion there is only the sound of it. */
  hear(): void {
    this.sound('heft_set');
  }

  /** They need their hands. */
  let(): void {
    if (!this.doing) return;
    if (this.hands.does(this.doing.gesture)) this.hands.drop();
  }

  /** Once the hands are where they are in this frame. */
  update(dt: number): void {
    const { doing, hands, among } = this;
    this.ago += dt;
    const time = doing && hands.does(doing.gesture) ? (hands.job?.time ?? 0) : null;
    this.load =
      time === null
        ? this.load * (1 - ease(dt, 9))
        : ramp(time, GRIPS, RISES + 0.1) * (1 - ramp(time, SETS - 0.1, SETS + 0.3));
    this.dip =
      time === null ? this.dip * (1 - ease(dt, 9)) : hump(time, GRIPS - 0.12, RISES - 0.04, 1.3);
    if (!doing) return;
    if (time === null) {
      // Done with, or cut short. What they still had goes down out of view.
      this.sinks += dt;
      const falls = this.sinks / FALLS;
      among.position.y -= (0.5 * dt + 5 * this.sinks * dt) * Number(among.visible);
      if (falls >= 1) this.end();
      return;
    }
    const cues = [
      [GRIPS + 0.04, this.masked ? 'heft_lift_mask' : 'heft_lift'],
      [SETS - 0.2, 'heft_set'],
    ] as const;
    for (let next = cues[doing.cues]; next && next[0] <= time; next = cues[++doing.cues])
      this.sound(next[1]);
    among.visible = time > GRIPS - 0.12 && time < 2.44;
    if (among.visible) this.place(doing.thing, time);
  }

  /** Between the two palms, wherever they are. */
  private place({ low }: Heavy, time: number): void {
    const { among, hands, left, right, up, out, frame, back } = this;
    if (!among.parent) return;
    among.parent.updateWorldMatrix(true, false);
    back.copy(among.parent.matrixWorld).invert();
    for (const [i, at] of [left, right].entries()) {
      const { palm } = hands.arms[i as 0 | 1].model;
      palm.updateWorldMatrix(true, false);
      at.setFromMatrixPosition(palm.matrixWorld).applyMatrix4(back);
    }
    out.subVectors(right, left).normalize();
    // Its weight keeps it level from front to back, and it tips a little when it swings.
    up.set(0, 1, 0.12 + 0.3 * hump(time, 1.9, 2.2, 2.5));
    up.addScaledVector(out, -up.dot(out)).normalize();
    frame.makeBasis(out, up, this.front.crossVectors(out, up));
    among.quaternion.copy(this.turn.setFromRotationMatrix(frame));
    among.position.addVectors(left, right).multiplyScalar(0.5);
    among.position.addScaledVector(up, low);
    // It comes loose under their hands, and is all there once they have closed on it.
    among.scale.setScalar(0.72 + 0.28 * ramp(time, GRIPS - 0.12, GRIPS + 0.06));
  }

  private end(): void {
    this.doing = null;
    this.sinks = 0;
    this.among.visible = false;
    this.among.clear();
  }
  forget(): void {
    this.end();
    this.load = this.dip = 0;
    this.ago = Infinity;
  }
  dispose(): void {
    this.forget();
    this.among.removeFromParent();
  }
}
