import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../contracts';

/** How far each finger bends, index first, in radians from knuckle to tip. */
export type Curl = readonly [index: number, middle: number, ring: number, little: number];

/** Where one hand is, in the camera's space, written for the left. The right is its mirror. */
export interface HandPose {
  readonly at: Vec3;
  /** Which way the fingers point, and which way the palm faces. */
  readonly fingers: Vec3;
  readonly palm: Vec3;
  readonly curl: Curl;
  readonly thumb: number;
}

/** One moment of a gesture. A hand left out is back where the player's own movement has it. */
export interface Beat {
  readonly time: number;
  readonly left?: HandPose;
  readonly right?: HandPose;
  /** Arrive hard and stop dead, as a hand does against something solid. */
  readonly strike?: boolean;
}
export interface Gesture {
  readonly beats: readonly Beat[];
  /** Something small carried in the left hand from the first beat to the last. */
  readonly holds?: 'flask' | 'cell';
  /** The right hand puts its tool away for this. */
  readonly both?: boolean;
}

const flat: Curl = [0.12, 0.1, 0.14, 0.2];
const loose: Curl = [0.55, 0.7, 0.85, 1];
const fist: Curl = [1.7, 1.85, 1.9, 1.9];
const point: Curl = [0.12, 1.75, 1.85, 1.9];
const grasp: Curl = [1.15, 1.25, 1.3, 1.35];

const pose = (at: Vec3, fingers: Vec3, palm: Vec3, curl: Curl, thumb = 0.3): HandPose => ({
  at,
  fingers,
  palm,
  curl,
  thumb,
});

/** The wrist unit turned to the face, to be read. */
export const reading = pose(
  [0.075, -0.045, -0.245],
  [0.98, 0.11, -0.1],
  [0.05, -0.3, -0.95],
  loose,
  0.5,
);
/** The arm laid across the view, its glass leant back from the eye, under the picture over it. */
export const projecting = pose(
  [0.1, -0.176, -0.392],
  [1, 0.03, -0.035],
  [0, -0.3, -0.95],
  [0.02, 0, 0.02, 0.05],
  0.1,
);

export const gestures = {
  /** A finger on a control. */
  press: {
    beats: [
      { time: 0 },
      { time: 0.17, left: pose([-0.09, -0.15, -0.5], [0.16, 0.2, -1], [0.3, -0.95, 0], point, 1) },
      {
        time: 0.27,
        left: pose([-0.045, -0.105, -0.63], [0.12, 0.12, -1], [0.3, -0.95, 0], point, 1),
        strike: true,
      },
      {
        time: 0.36,
        left: pose([-0.055, -0.115, -0.6], [0.12, 0.14, -1], [0.3, -0.95, 0], point, 1),
      },
      { time: 0.7 },
    ],
  },
  /** An open palm laid on something, and left there for a moment. */
  touch: {
    beats: [
      { time: 0 },
      { time: 0.24, left: pose([-0.14, -0.19, -0.5], [0.12, 0.95, -0.3], [0.12, -0.2, -1], loose) },
      {
        time: 0.42,
        left: pose([-0.1, -0.15, -0.64], [0.1, 1, -0.05], [0.08, 0, -1], flat, 0),
        strike: true,
      },
      { time: 0.95, left: pose([-0.095, -0.145, -0.645], [0.1, 1, -0.04], [0.08, 0, -1], flat, 0) },
      { time: 1.35 },
    ],
  },
  /** A fingertip run along a line of marks. */
  trace: {
    beats: [
      { time: 0 },
      {
        time: 0.24,
        left: pose([-0.2, -0.13, -0.6], [0.2, 0.3, -1], [0.2, -0.95, -0.2], point, 0.8),
      },
      {
        time: 0.95,
        left: pose([-0.02, -0.115, -0.62], [0.3, 0.3, -1], [0.2, -0.95, -0.2], point, 0.8),
      },
      { time: 1.35 },
    ],
  },
  /** Reach out, close on it, and bring it in. */
  take: {
    beats: [
      { time: 0 },
      {
        time: 0.2,
        left: pose([-0.06, -0.12, -0.6], [0.2, -0.05, -1], [0.35, -0.9, -0.1], flat, 0),
      },
      {
        time: 0.36,
        left: pose([-0.04, -0.14, -0.62], [0.2, -0.1, -1], [0.35, -0.9, -0.1], grasp, 0.9),
      },
      {
        time: 0.7,
        left: pose([-0.12, -0.27, -0.36], [0.5, 0.1, -0.85], [0.3, -0.6, 0.6], fist, 1),
      },
      { time: 1 },
    ],
  },
  /** What has been gathered goes into the pack at the hip. */
  stow: {
    beats: [
      { time: 0 },
      {
        time: 0.16,
        left: pose([-0.14, -0.24, -0.46], [0.3, -0.2, -1], [0.5, -0.8, 0.2], grasp, 0.9),
      },
      {
        time: 0.42,
        left: pose([-0.24, -0.47, -0.26], [0.1, -0.9, -0.4], [0.9, 0, -0.3], loose, 0.3),
      },
      { time: 0.75 },
    ],
  },
  /** A supply raised to the port at the chin of the mask. */
  supply: {
    holds: 'flask',
    beats: [
      { time: 0 },
      {
        time: 0.32,
        left: pose([-0.12, -0.21, -0.38], [0.75, 0.35, -0.5], [0.3, 0.1, 0.95], grasp, 1),
      },
      {
        time: 0.55,
        left: pose([-0.05, -0.19, -0.27], [0.85, 0.4, -0.2], [0.1, 0.3, 0.95], grasp, 1),
      },
      {
        time: 1.1,
        left: pose([-0.045, -0.175, -0.255], [0.85, 0.5, -0.1], [0.1, 0.35, 0.93], grasp, 1),
      },
      { time: 1.5 },
    ],
  },
  /** A power cell pushed home. */
  slot: {
    holds: 'cell',
    beats: [
      { time: 0 },
      { time: 0.26, left: pose([-0.08, -0.17, -0.46], [0.6, 0, -0.8], [0.7, -0.5, 0.5], grasp, 1) },
      {
        time: 0.42,
        left: pose([0.05, -0.2, -0.52], [0.7, -0.1, -0.7], [0.7, -0.5, 0.5], grasp, 1),
        strike: true,
      },
      { time: 0.56, left: pose([0.04, -0.19, -0.5], [0.7, 0, -0.7], [0.7, -0.5, 0.5], flat, 0) },
      { time: 0.95 },
    ],
  },
  /** Two fingers to the switch at the temple. */
  temple: {
    beats: [
      { time: 0 },
      {
        time: 0.16,
        left: pose([-0.3, -0.06, -0.38], [-0.1, 0.95, 0.35], [0.95, 0.05, 0.2], point, 0.7),
      },
      {
        time: 0.25,
        left: pose([-0.29, -0.02, -0.33], [0, 0.93, 0.4], [0.95, 0.05, 0.2], point, 0.7),
        strike: true,
      },
      { time: 0.55 },
    ],
  },
  /** The back of a glove across the glass. */
  wipe: {
    beats: [
      { time: 0 },
      { time: 0.24, left: pose([0.2, -0.02, -0.27], [0.75, 0.6, 0.1], [-0.1, 0.1, 1], flat, 0) },
      { time: 0.62, left: pose([-0.2, -0.05, -0.26], [0.5, 0.85, 0.1], [0.1, 0.1, 1], flat, 0) },
      { time: 0.95 },
    ],
  },
  /** Both hands on the rim of a canopy, and in. */
  board: {
    both: true,
    beats: [
      { time: 0 },
      {
        time: 0.14,
        left: pose([-0.2, -0.13, -0.56], [0.1, 0.35, -0.95], [0.1, -0.95, -0.3], flat, 0),
        right: pose([-0.2, -0.13, -0.56], [0.1, 0.35, -0.95], [0.1, -0.95, -0.3], flat, 0),
      },
      {
        time: 0.22,
        left: pose([-0.19, -0.15, -0.58], [0.1, 0.1, -1], [0.1, -0.95, -0.1], grasp, 0.9),
        right: pose([-0.19, -0.15, -0.58], [0.1, 0.1, -1], [0.1, -0.95, -0.1], grasp, 0.9),
      },
      {
        time: 0.5,
        left: pose([-0.27, -0.42, -0.2], [0, -0.3, -1], [0.1, -0.95, 0.3], grasp, 0.9),
        right: pose([-0.27, -0.42, -0.2], [0, -0.3, -1], [0.1, -0.95, 0.3], grasp, 0.9),
      },
      { time: 0.7 },
    ],
  },
  /** Push off from the seat behind, and find a balance. */
  alight: {
    both: true,
    beats: [
      {
        time: 0,
        left: pose([-0.3, -0.34, -0.24], [-0.2, -0.1, -1], [0.1, -1, 0], grasp, 0.9),
        right: pose([-0.3, -0.34, -0.24], [-0.2, -0.1, -1], [0.1, -1, 0], grasp, 0.9),
      },
      {
        time: 0.4,
        left: pose([-0.33, -0.2, -0.46], [-0.35, 0.3, -0.9], [0, -0.95, -0.3], flat, 0),
        right: pose([-0.31, -0.22, -0.48], [-0.35, 0.25, -0.9], [0, -0.95, -0.3], flat, 0),
      },
      { time: 0.95 },
    ],
  },
  /** Arms out in front as the sea closes over, then drawn wide to stop. */
  plunge: {
    both: true,
    beats: [
      { time: 0 },
      {
        time: 0.14,
        left: pose([-0.09, 0.0, -0.6], [0.12, 0.55, -0.85], [0.25, -0.8, -0.5], flat, 0),
        right: pose([-0.09, 0.0, -0.6], [0.12, 0.55, -0.85], [0.25, -0.8, -0.5], flat, 0),
      },
      {
        time: 0.65,
        left: pose([-0.36, -0.14, -0.5], [-0.5, 0.15, -0.85], [-0.45, -0.6, -0.5], flat, 0),
        right: pose([-0.36, -0.14, -0.5], [-0.5, 0.15, -0.85], [-0.45, -0.6, -0.5], flat, 0),
      },
      { time: 1.15 },
    ],
  },
  /** Both palms on the bank, and up out of the water. */
  heave: {
    both: true,
    beats: [
      { time: 0 },
      {
        time: 0.2,
        left: pose([-0.17, -0.13, -0.54], [0.3, 0.2, -0.95], [0, -1, -0.1], flat, 0),
        right: pose([-0.17, -0.13, -0.54], [0.3, 0.2, -0.95], [0, -1, -0.1], flat, 0),
      },
      {
        time: 0.68,
        left: pose([-0.2, -0.31, -0.47], [0.35, 0.05, -0.95], [0, -1, 0.1], flat, 0),
        right: pose([-0.2, -0.31, -0.47], [0.35, 0.05, -0.95], [0, -1, 0.1], flat, 0),
      },
      { time: 1 },
    ],
  },
} as const satisfies Readonly<Record<string, Gesture>>;
export type GestureName = keyof typeof gestures;

export function lengthOf(gesture: Gesture): number {
  return gesture.beats.at(-1)?.time ?? 0;
}

/** The six moments of a breaststroke, spread over one turn. Written for the left. */
const stroke: readonly (readonly [turn: number, pose: HandPose])[] = [
  [0, pose([-0.07, -0.105, -0.68], [0.17, 0.25, -0.95], [-0.45, -0.85, -0.1], flat, 0.2)],
  [0.26, pose([-0.08, -0.095, -0.72], [0.12, 0.22, -0.97], [-0.55, -0.8, -0.1], flat, 0.2)],
  [0.46, pose([-0.31, -0.1, -0.6], [-0.36, 0.2, -0.91], [-0.6, -0.5, 0.5], flat, 0.1)],
  [0.64, pose([-0.37, -0.22, -0.43], [-0.28, 0, -0.96], [-0.05, -0.3, 0.95], flat, 0.1)],
  [0.82, pose([-0.15, -0.27, -0.42], [0.3, 0.35, -0.88], [0.4, -0.88, 0.1], loose, 0.4)],
  [1, pose([-0.07, -0.105, -0.68], [0.17, 0.25, -0.95], [-0.45, -0.85, -0.1], flat, 0.2)],
];

/** One hand on the rock. `reach` runs from -1, down by the chest, to 1, overhead. */
export function holdPose(reach: number): HandPose {
  const closed = 0.75 + 0.5 * reach * reach;
  return pose(
    [-0.19 + 0.02 * reach, -0.12 + 0.17 * reach, -0.53 + 0.035 * reach],
    [0.06, 1, -0.2 + 0.15 * reach],
    [0.12, -0.05, -1],
    [closed, closed, closed + 0.05, closed + 0.1],
    0.5,
  );
}

const basis = new Matrix4();
const [ex, ey, ez] = [new Vector3(), new Vector3(), new Vector3()];
/** Fingers run along the model's own -Z, and the palm of the left glove faces its +X. */
function orient(out: Quaternion, { fingers, palm }: HandPose, mirror: boolean): void {
  const side = mirror ? -1 : 1;
  ez.set(-fingers[0] * side, -fingers[1], -fingers[2]).normalize();
  // A mirrored glove has its palm on the other side of the bone.
  ex.set(palm[0] * side, palm[1], palm[2]).multiplyScalar(side);
  ex.addScaledVector(ez, -ex.dot(ez)).normalize();
  ey.crossVectors(ez, ex);
  out.setFromRotationMatrix(basis.makeBasis(ex, ey, ez));
}

/** A pose worked out for one hand at one instant, and how much of it to use. */
export class HandState {
  weight = 0;
  readonly at = new Vector3();
  readonly turn = new Quaternion();
  readonly curl: [number, number, number, number] = [0, 0, 0, 0];
  thumb = 0;
  private readonly other = new Quaternion();

  constructor(readonly mirror: boolean) {}

  set(from: HandPose, to: HandPose = from, t = 0): void {
    const side = this.mirror ? -1 : 1;
    const mix = (a: number, b: number) => a + (b - a) * t;
    this.at.set(
      side * mix(from.at[0], to.at[0]),
      mix(from.at[1], to.at[1]),
      mix(from.at[2], to.at[2]),
    );
    orient(this.turn, from, this.mirror);
    if (to !== from) {
      orient(this.other, to, this.mirror);
      this.turn.slerp(this.other, t);
    }
    for (const i of [0, 1, 2, 3] as const) this.curl[i] = mix(from.curl[i], to.curl[i]);
    this.thumb = mix(from.thumb, to.thumb);
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Work out one hand of a gesture. */
export function readGesture(gesture: Gesture, time: number, hand: HandState): void {
  const { beats } = gesture;
  const side = hand.mirror ? 'right' : 'left';
  let next = beats.findIndex((beat) => beat.time > time);
  if (next < 0) next = beats.length - 1;
  const a = beats[Math.max(0, next - 1)];
  const b = beats[next];
  hand.weight = 0;
  if (!a || !b) return;
  const t = Math.min(1, Math.max(0, (time - a.time) / Math.max(1e-3, b.time - a.time)));
  const k = b.strike ? t * t : smooth(t);
  const [from, to] = [a[side], b[side]];
  if (from && to) {
    hand.set(from, to, k);
    hand.weight = 1;
  } else if (to) {
    hand.set(to);
    hand.weight = k;
  } else if (from) {
    hand.set(from);
    hand.weight = 1 - k;
  }
}

/** Work out one hand of a swimming stroke. `turn` counts whole strokes. */
export function readStroke(turn: number, hand: HandState): void {
  const at = ((turn % 1) + 1) % 1;
  let next = stroke.findIndex(([when]) => when > at);
  if (next < 1) next = stroke.length - 1;
  const [from, a] = stroke[next - 1] ?? [];
  const [to, b] = stroke[next] ?? [];
  if (!a || !b || from === undefined || to === undefined) return;
  hand.set(a, b, smooth((at - from) / (to - from)));
}

/** How hard the water is being pushed back at this point of a stroke, from 0 to 1. */
export function strokePush(turn: number): number {
  const at = ((turn % 1) + 1) % 1;
  if (at < 0.34 || at > 0.78) return 0;
  return Math.sin(((at - 0.34) / 0.44) * Math.PI) ** 2;
}
