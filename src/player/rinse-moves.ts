import { Vector3 } from 'three';
import type { ShowerHead, Vec3 } from '../contracts';
import { at, lifted, nothing, round, type Grip } from './deeds';
import { near, type Gesture } from './moves';
import { curls, pose, type Curl, type Key, type Pose } from './pose';

const { loose, flat } = curls;

/** The arm that is rinsed, held out across them: from the elbow on, and where the palm of it is. */
const ALONG = new Vector3(0.8, 0.14, -0.58).normalize();
const PALM: Vec3 = [0.1, -0.115, -0.49];
/** Metres from the nozzle to what it is held at. */
const OFF = 0.15;
/** Which way the top of it is, over an arm, and held out to rinse what is below. */
const [UPRIGHT, AHEAD]: readonly [Vec3, Vec3] = [
  [0.12, 1, 0.2],
  [1, 0.3, -0.35],
];

/** Which part they are at, and from when to when. The water runs for all of it. */
export interface Spell {
  readonly part: 'left-arm' | 'right-arm' | 'body';
  readonly from: number;
  readonly to: number;
}

export interface Rinsing {
  readonly gesture: Gesture;
  readonly grip: Grip;
  /** From when the right hand has it, when the left one takes it over, and when it hangs again. */
  readonly has: readonly [right: number, left: number, gone: number];
  /** From when to when there is water. */
  readonly runs: readonly [from: number, to: number];
  readonly spells: readonly Spell[];
  readonly long: number;
  readonly cues: readonly (readonly [time: number, cue: string])[];
}

/** One arm and then the other under a hand shower, and what they can reach of the rest of them. */
export function rinsing({ nozzle, jet }: ShowerHead): Rinsing {
  const grip = round(0.0145, 0.06, nozzle);
  // How far the jet looks down from straight ahead, seen along the handle.
  const [drop, ahead] = [jet[1], -jet[2]];
  const [way, high, out] = [new Vector3(), new Vector3(), new Vector3()];
  /** As the left hand has it, while the water goes that way and meets something there. The top of
   * the handle is as close to `head` as that leaves it. */
  const aimed = (to: Vec3, along: Vec3, off = OFF, head = UPRIGHT, elbow = 0.2): Pose => {
    way.fromArray(along).normalize();
    high.fromArray(head).addScaledVector(way, -high.dot(way)).normalize();
    const top = high.clone().multiplyScalar(ahead).addScaledVector(way, drop);
    out
      .copy(way)
      .addScaledVector(top, -drop)
      .multiplyScalar(-1 / ahead);
    const from = new Vector3(...to).addScaledVector(way, -off);
    return lifted(grip, from.toArray(), top.toArray(), out.toArray(), { elbow });
  };
  /** On the other arm, that far from its palm towards the elbow. */
  const over = (time: number, back: number): Key => {
    const place = new Vector3(...PALM).addScaledVector(ALONG, -back);
    // It is the mirror image of this arm that the other hand is written for.
    const side = Math.max(0, Math.min(1, (back + 0.12) / 0.34));
    return at(
      time,
      aimed([-place.x, place.y, place.z], [0.2 + 0.5 * side, -0.32, -0.9 + 0.2 * side]),
    );
  };
  const held = (time: number, palm: Vec3, up: number, curl: Curl): Key =>
    at(
      time,
      pose([PALM[0], PALM[1] + up, PALM[2]], ALONG.toArray(), palm, curl, {
        thumb: 0.3,
        elbow: 0.5,
        straight: 1,
      }),
    );
  const [away, open]: readonly [Vec3, Vec3] = [
    [0.1, -0.55, -0.83],
    [0.1, 0.72, 0.68],
  ];
  /** An arm that is turned over under the water, and the fingers that are worked in it. */
  const under = (from: number, pace: number): Key[] => [
    held(from, away, 0, loose),
    held(from + 0.55 * pace, away, 0.006, flat),
    held(from + 1.1 * pace, away, -0.004, loose),
    held(from + 1.5 * pace, open, 0.004, loose),
    held(from + 1.85 * pace, open, 0, flat),
    held(from + 2.3 * pace, open, 0.008, loose),
  ];
  /** The other hand goes along it from the elbow to the fingertips, and back up to the wrist. */
  const washes = (from: number, pace: number): Key[] => [
    over(from, 0.25),
    over(from + 0.6 * pace, 0.1),
    over(from + 1.1 * pace, -0.1),
    over(from + 1.45 * pace, -0.13),
    over(from + 1.9 * pace, -0.02),
    over(from + 2.3 * pace, 0.16),
  ];
  const hook = (time: number, short: number, curl: Curl, hit = false): Key =>
    at(
      time,
      near([-0.02, -0.03, 0.05 + short], [0.12, 0.35, -0.93], [0.95, 0, 0.2], curl, {
        thumb: 0.6,
        elbow: 0.25,
      }),
      { hit },
    );
  // Between the hands, the head goes over with the water running away from them.
  const hands = (time: number, aside: number): Key =>
    at(time, aimed([aside, -0.14, -0.55], [0.1, -0.45, -0.88], 0.17));
  const body = (time: number, aside: number, low: number): Key =>
    at(time, aimed([aside, -0.38 - low, -0.33], [0.05, -0.9, 0.12], 0.24, AHEAD, -0.6));
  const [first, second, last] = [1.05, 4.05, 6.15];
  const [quick, slow] = [0.82, 1];
  const taken = first + 2.3 * slow + 0.33;
  return {
    grip,
    has: [0.42, taken, 7.62],
    runs: [0.98, 7.05],
    spells: [
      { part: 'left-arm', from: first, to: first + 2.35 * slow },
      { part: 'right-arm', from: second, to: second + 2.35 * quick },
      { part: 'body', from: last, to: 7.05 },
    ],
    long: 8.1,
    gesture: {
      right: {
        keys: [
          nothing(0),
          hook(0.3, 0.06, loose),
          hook(0.42, 0, grip.curl, true),
          ...washes(first, slow),
          hands(taken, -0.035),
          at(taken + 0.16, aimed([0.05, -0.2, -0.45], [0.1, -0.45, -0.88], 0.17)),
          ...under(second - 0.05, quick),
          nothing(second + 2.3 * quick + 0.5),
        ],
      },
      left: {
        keys: [
          nothing(0.35),
          ...under(first - 0.05, slow),
          hands(taken, 0.035),
          ...washes(second, quick),
          body(last, 0.02, 0),
          body(last + 0.45, 0.07, 0.03),
          body(last + 0.85, -0.02, 0.06),
          hook(7.45, 0.05, grip.curl),
          hook(7.62, 0, loose, true),
          nothing(8.1),
        ],
      },
    },
    cues: [
      [0.42, 'rinse_take'],
      [0.62, 'rinse_on'],
      ...[1.45, 2.85, 4.25, 5.65].map((time) => [time, 'rinse_spray'] as const),
      [6.72, 'rinse_off'],
      [7.62, 'rinse_take'],
    ],
  };
}
