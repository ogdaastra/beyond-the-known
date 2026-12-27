import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Used, Vec3 } from '../contracts';
import type { Gesture } from './moves';
import { curls, lengthOf, pose, TURN, type Curl, type Key, type Pose } from './pose';
import { clamp, mix, ramp } from './springs';

const { loose, rest: easy } = curls;

const turned = ([x, y, z]: Vec3) => new Quaternion().setFromEuler(new Euler(x, y, z));
const HALF = Math.PI / 2;
const Y = new Vector3(0, 1, 0);

/** How a hand has hold of a supply. Written for the left hand, as every pose is. */
export interface Grip {
  /** Turns the drawing so that what goes to the mouth is on top, or to the front of the top. */
  readonly base: Quaternion;
  /** Where the lips go, or what touches the arm, once it is turned like that, in metres. */
  readonly mouth: Vector3;
  readonly middle: Vector3;
  /** Where the foot of it is from the middle of the palm, and how it is turned there. */
  readonly at: Vector3;
  readonly turn: Quaternion;
  readonly curl: Curl;
  readonly thumb: number;
  /** It is the other way round in the right hand, so that a handle stays clear of the palm. */
  readonly flips?: boolean;
  /** One side of it is not like the other, so the right hand has the mirror image of it. */
  readonly mirrors?: true;
  /** Where its mouth is instead, once it is shut under a lid. */
  readonly spout?: Vector3;
}

/** From where things are in the drawing, in metres. `middle` of it comes to be at `to` in the hand. */
function grip(
  { base = [0, 0, 0], yaw = 0, turn = [0, 0, 0] }: { base?: Vec3; yaw?: number; turn?: Vec3 },
  middle: Vec3,
  to: Vec3,
  mouth: Vec3,
  curl: Curl,
  thumb: number,
  flips = false,
): Grip {
  const all = turned(base).multiply(new Quaternion().setFromAxisAngle(Y, yaw));
  const hand = turned(turn);
  const centre = new Vector3(...middle).applyQuaternion(all).applyQuaternion(hand);
  return {
    base: all,
    mouth: new Vector3(...mouth).applyQuaternion(all),
    middle: new Vector3(...middle).applyQuaternion(all),
    at: new Vector3(...to).sub(centre),
    turn: hand,
    curl,
    thumb,
    flips,
  };
}

const wrapped = (r: number): Curl => {
  const open = 5 * (r - 0.02);
  return [0.6 - open, 0.62 - open, 0.6 - open, 0.56 - open];
};
/** Round something upright, as thick as `r` from its middle, and so far up from its foot. */
export const round = (r: number, up: number, mouth: Vec3, yaw = 0, flips = false): Grip =>
  grip(
    { yaw },
    [0, up, 0],
    [0.0135 + r, 0.004, -0.034 - 0.12 * (r - 0.02)],
    mouth,
    wrapped(r),
    flips ? 0.5 : 0.78,
    flips,
  );
/** A bowl on the fingers, with the thumb over its rim. */
const bowl = (r: number, high: number, spout: Vec3): Grip => ({
  ...grip(
    { turn: [0, 0, 0.25 - HALF] },
    [0, 0, 0],
    [0.02, 0.012, -0.05],
    [0, high, r],
    [0.22, 0.2, 0.22, 0.28],
    0.3,
  ),
  spout: new Vector3(...spout),
});

const grips = {
  itm_clean_water: round(0.0315, 0.074, [0, 0.115, 0]),
  itm_amber_tea: {
    ...round(0.0385, 0.02, [0, 0.071, 0.036], 0, true),
    curl: [0.42, 0.44, 0.42, 0.38],
    thumb: 0.62,
    spout: new Vector3(0, 0.096, 0.036),
  },
  itm_reef_broth: bowl(0.06, 0.043, [0, 0.068, 0.06]),
  itm_garden_stew: bowl(0.055, 0.058, [0, 0.086, 0.056]),
  // The end without a wrapper is up, and the label looks at whoever eats it.
  itm_field_ration: grip(
    { base: [HALF, -HALF, 0], yaw: -0.35 },
    [0.012, 0.0147, 0.004],
    [0.036, 0.004, -0.042],
    [-0.057, 0.0147, -0.021],
    [0.5, 0.56, 0.6, 0.62],
    0.62,
  ),
  itm_air_flask: round(0.0307, 0.045, [-0.0118, 0.13, 0.033], 0.35),
  itm_deep_flask: round(0.034, 0.045, [0.028, 0.1, 0.0106], -1.2),
  itm_breath_bulb: round(0.034, 0.036, [-0.008, 0.107, 0]),
  itm_still_flask: round(0.031, 0.04, [0, 0.1, 0]),
  itm_heat_pack: grip(
    { base: [0.3, 0, 0] },
    [0, 0.0515, 0],
    [0.052, 0.006, -0.05],
    [0, 0.0515, 0.015],
    [0.4, 0.42, 0.44, 0.5],
    0.5,
  ),
  itm_ember_flask: round(0.032, 0.045, [0, 0.09, 0]),
  // The roll upright in the fist, with the pad hanging from it and away from the palm.
  itm_field_dressing: {
    ...grip(
      { base: [-HALF, 0, HALF], yaw: -0.35 },
      [-0.021, 0.031, 0.0075],
      [0.044, 0.004, -0.036],
      [0.026, 0.001, 0.004],
      wrapped(0.03),
      0.6,
    ),
    mirrors: true,
  },
  itm_suit_patch: grip(
    { turn: [0, 0, -HALF] },
    [0, 0, 0],
    [0.016, 0, -0.06],
    [0, 0.004, 0],
    easy,
    0.2,
  ),
  itm_gold_salve: grip(
    { turn: [0, 0, -HALF] },
    [0, 0, 0],
    [0.018, 0, -0.045],
    [0, 0.016, 0],
    [0.34, 0.32, 0.34, 0.38],
    0.35,
  ),
} as const satisfies Readonly<Record<string, Grip>>;

export type DeedItem = keyof typeof grips;
export const deedItems = Object.keys(grips) as readonly DeedItem[];
export const isDeed = (item: string): item is DeedItem => item in grips;
export const gripOf = (item: DeedItem): Grip => grips[item];

const [ex, ey, ez] = [new Vector3(), new Vector3(), new Vector3()];
const ONE = new Vector3(1, 1, 1);

/** Where the hand is when the mouth of what it holds is there, with its top and front that way. */
export function lifted(
  grip: Grip,
  mouth: Vec3,
  top: Vec3,
  front: Vec3,
  { elbow = 0.5, spout = grip.mouth, straight = 0 } = {},
): Pose {
  ey.fromArray(top).normalize();
  ez.fromArray(front);
  ez.addScaledVector(ey, -ez.dot(ey)).normalize();
  ex.crossVectors(ey, ez);
  const thing = new Matrix4().makeBasis(ex, ey, ez);
  const foot = spout.clone().negate().applyMatrix4(thing);
  thing.setPosition(foot.x + mouth[0], foot.y + mouth[1], foot.z + mouth[2]);
  const inHand = new Matrix4().compose(grip.at, grip.turn, ONE);
  const palm = thing.multiply(inHand.invert());
  const out = pose([0, 0, 0], [0, 0, -1], [1, 0, 0], grip.curl, {
    thumb: grip.thumb,
    elbow,
    straight,
  });
  const turn = new Quaternion();
  const at = new Vector3();
  palm.decompose(at, turn, new Vector3());
  at.toArray(out);
  turn.toArray(out, TURN);
  return out;
}

/** Where the lips are, and what is put to their mask instead: it goes in under the chin of that. */
const LIPS: Vec3 = [0, -0.083, -0.068];
const CHIN: Vec3 = [0, -0.092, -0.104];
/** Behind them at the hip, where the pack is. */
const HIP: Vec3 = [-0.29, -0.45, -0.2];

/** Upright, and then with its top turned so far towards them, in radians, and a little aside. */
const tipped = (back: number, aside = 0): readonly [top: Vec3, front: Vec3] => [
  [aside, Math.cos(back), Math.sin(back)],
  [0, -Math.sin(back), Math.cos(back)],
];

/** What a small job of their own looks like from its first moment to its last. */
export interface Deed {
  readonly gesture: Gesture;
  /** The hand that has the thing in it, and from when to when it has. */
  readonly main: 0 | 1;
  readonly holds: readonly [from: number, to: number];
  /** It is out of the hand for a moment. */
  readonly gone?: (time: number) => boolean;
  readonly grip: Grip;
  /** When it does them good. */
  readonly lands: number;
  readonly long: number;
  readonly cues: readonly (readonly [time: number, cue: string])[];
  readonly used: (time: number) => Used;
  /** How far the head goes back for it, in radians. */
  readonly tilt: (time: number) => number;
  /** What it leaves on their left arm, and how much of that is there. */
  readonly leaves?: { readonly mark: Mark; readonly much: (time: number) => number };
}
export type Mark = 'bandage' | 'patch' | 'salve';

const plain: Used = { open: false, sealed: false, whole: true, bites: 0, left: 1, warm: 0 };
export const nothing = (time: number): Key => ({ time, pose: null });
export const at = (time: number, one: Pose, more: Partial<Key> = {}): Key => ({
  time,
  pose: one,
  ...more,
});
const hump = (n: number, from: number, top: number, last: number, to: number) =>
  ramp(n, from, top) * (1 - ramp(n, last, to));

/** Out of the pack, and back to it. */
const hip = (grip: Grip): Pose =>
  pose(HIP, [0.05, -0.8, -0.6], [0.9, -0.2, 0.2], grip.curl, { thumb: grip.thumb, elbow: 0.7 });

type Making = Omit<Deed, 'main' | 'gesture' | 'long' | 'grip'> & { readonly keys: readonly Key[] };

/** A few mouthfuls, with the head back a little further for each of them. */
function drink(grip: Grip, wet: boolean, deep: boolean): Making {
  const spout = wet ? grip.spout : undefined;
  const mouth = wet ? CHIN : LIPS;
  // A bottle is turned over further than anything open, and what is shut hardly has to be.
  const [low, high] = wet ? [0.7, 1.15] : deep ? [1.15, 1.85] : [0.45, 1.2];
  const to = (time: number, back: number): Key =>
    at(
      time,
      lifted(grip, mouth, ...tipped(low + (high - low) * back, -0.1), { elbow: 0.25, spout }),
    );
  const gulps = [1.02, 1.42, 1.82];
  return {
    holds: [0.2, 2.72],
    lands: 1.02,
    keys: [
      nothing(0),
      at(0.24, hip(grip)),
      // Up in front of them, for a look at what it is.
      at(0.58, lifted(grip, [-0.075, -0.075, -0.31], [0.12, 1, -0.05], [0.35, 0.3, 1])),
      to(0.9, 0),
      to(1.1, 0.45),
      to(1.5, 0.7),
      to(1.9, 1),
      at(2.24, lifted(grip, [-0.09, -0.115, -0.28], [0.1, 1, 0.12], [0.35, 0.3, 1])),
      at(2.72, hip(grip)),
      nothing(3.1),
    ],
    cues: [
      [0.24, 'hand_pack'],
      [0.52, deep && !wet ? 'hand_uncork' : 'hand_lid'],
      ...gulps.map((time) => [time, deep ? 'hand_gulp' : 'hand_sip'] as const),
      [2.02, 'hand_ahh'],
    ],
    used: (time) => ({
      ...plain,
      open: time > 0.52 && !wet,
      sealed: wet,
      left: gulps.reduce((left, from) => left - 0.29 * ramp(time, from, from + 0.34), 1),
    }),
    tilt: (time) => 0.13 * hump(time, 0.8, 1.7, 1.9, 2.4),
  };
}

/** Two bites, each of them missing from it afterwards. */
function eat(grip: Grip, wet: boolean): Making {
  // With a mask on it goes in under the chin of that.
  const mouth: Vec3 = wet ? [CHIN[0], CHIN[1] + 0.004, CHIN[2] + 0.02] : LIPS;
  const bite = (time: number): Key[] => [
    at(time - 0.02, lifted(grip, mouth, ...tipped(1.2, -0.05), { elbow: 0.25 }), {
      rest: true,
    }),
    at(
      time + 0.12,
      lifted(grip, [0, mouth[1] - 0.012, mouth[2] - 0.012], ...tipped(1.05, -0.05), {
        elbow: 0.25,
      }),
    ),
  ];
  // Held where they see what is left of it.
  const seen = (time: number, x: number): Key =>
    at(time, lifted(grip, [x, -0.062, -0.235], ...tipped(0.55, 0.2), { elbow: 0.3 }));
  return {
    holds: [0.2, 2.5],
    lands: 0.78,
    keys: [
      nothing(0),
      at(0.22, hip(grip)),
      seen(0.5, -0.03),
      ...bite(0.78),
      seen(1.2, -0.035),
      seen(1.42, -0.03),
      ...bite(1.72),
      seen(2.08, -0.05),
      at(2.5, hip(grip)),
      nothing(2.85),
    ],
    cues: [
      [0.24, 'hand_wrapper'],
      [0.78, 'hand_bite'],
      [1.06, 'hand_chew'],
      [1.72, 'hand_bite'],
      [2, 'hand_chew'],
    ],
    used: (time) => ({ ...plain, bites: time < 0.8 ? 0 : time < 1.74 ? 1 : 2 }),
    tilt: (time) =>
      0.05 * (hump(time, 0.6, 0.8, 0.9, 1.2) + hump(time, 1.55, 1.74, 1.84, 2.1)) +
      // The jaw goes on for a while, and the head with it, hardly to be seen.
      0.006 * Math.sin(time * 15) * (hump(time, 1, 1.1, 1.45, 1.6) + hump(time, 2, 2.1, 2.6, 2.85)),
  };
}

/** Its mouthpiece pushed home, and one long breath of it. */
function breathe(grip: Grip, wet: boolean): Making {
  const mouth = wet ? CHIN : LIPS;
  const to = (time: number, off: number, more: Partial<Key> = {}): Key =>
    at(
      time,
      lifted(grip, [0, mouth[1] - 0.4 * off, mouth[2] - off], ...tipped(0.75, -0.12), {
        elbow: 0.25,
      }),
      more,
    );
  return {
    holds: [0.2, 1.9],
    lands: 0.6,
    keys: [
      nothing(0),
      at(0.2, hip(grip)),
      at(0.42, lifted(grip, [-0.05, -0.09, -0.27], [0.06, 1, 0.2], [0.2, 0.1, 1])),
      to(0.56, 0, { hit: true }),
      to(1.38, 0.001),
      to(1.52, 0.05),
      at(1.9, hip(grip)),
      nothing(2.25),
    ],
    cues: [
      [0.56, 'hand_couple'],
      [0.62, 'hand_flask'],
    ],
    used: (time) => ({ ...plain, open: true, left: 1 - ramp(time, 0.6, 1.4) }),
    tilt: (time) => 0.06 * hump(time, 0.4, 0.9, 1.2, 1.7),
  };
}

/** Broken in the hand until it glows, and held against the chest. */
function warm(grip: Grip): Making {
  const seen = (time: number, x: number, more: Partial<Key> = {}): Key =>
    at(time, lifted(grip, [x, -0.075, -0.27], [0.1, 1, -0.16], [0.18, 0.12, 1]), more);
  const chest = (time: number, off: number): Key =>
    at(
      time,
      lifted(grip, [-0.02, -0.17 - off, -0.17], [0.12, 0.75, -0.6], [0, 0.6, 0.75], {
        elbow: 0.35,
      }),
    );
  return {
    holds: [0.2, 2.35],
    lands: 0.72,
    keys: [
      nothing(0),
      at(0.22, hip(grip)),
      seen(0.5, -0.045),
      seen(0.62, -0.04, { hit: true }),
      seen(1.02, -0.035),
      chest(1.36, 0),
      chest(1.7, 0.006),
      chest(1.98, 0),
      at(2.35, hip(grip)),
      nothing(2.7),
    ],
    cues: [
      [0.24, 'hand_pack'],
      [0.6, 'hand_crack'],
      [1.34, 'hand_rub'],
    ],
    used: (time) => ({ ...plain, warm: ramp(time, 0.62, 1.2) }),
    tilt: (time) => -0.07 * hump(time, 0.4, 0.7, 1.7, 2.2),
  };
}

/**
 * The left forearm held out across them, with the sleeve on top. Everything that is put on it goes
 * on a hand's breadth above the bracelet.
 */
const ALONG = new Vector3(0.85, 0.12, -0.5).normalize();
const WRISTED: Vec3 = [0.14, -0.1, -0.42];
/** From the middle of the palm to there, along the arm, and how thick the arm is there. */
export const SPOT = 0.172;
export const THICK = 0.044;
const spot = new Vector3(...WRISTED).addScaledVector(ALONG, -SPOT);
const top = new Vector3(0, 1, 0).addScaledVector(ALONG, -ALONG.y).normalize();
const far = new Vector3().crossVectors(top, ALONG).normalize();
if (far.z > 0) far.negate();
/** The left forearm there, with the palm that way. */
export const heave = (palm: Vec3, more: number, curl: Curl): Pose =>
  pose([WRISTED[0], WRISTED[1] + more, WRISTED[2]], ALONG.toArray(), palm, curl, {
    thumb: 0.5,
    elbow: 0.55,
    straight: 1,
  });

/** The right hand is written as a left one, so whatever it goes by is seen in the mirror. */
export const inMirror = ({ x, y, z }: Vector3): Vec3 => [-x, y, z];
/** The other hand round that arm, so far up it from the middle of the palm, and so far off it. */
export const hold = (along: number, off: number, curl: Curl): Pose => {
  const place = new Vector3(...WRISTED)
    .addScaledVector(ALONG, -along)
    .addScaledVector(top, off + 0.016)
    .addScaledVector(far, -0.012);
  const inward = top.clone().negate();
  const fingers = far.clone().addScaledVector(ALONG, 0.12);
  return pose(inMirror(place), inMirror(fingers), inMirror(inward), curl, {
    thumb: 0.75,
    elbow: 0.25,
  });
};

/** Where something round that arm is: so far round from the top of it, over the far side. */
function around(turn: number, off: number, aside = 0): { at: Vector3; out: Vector3 } {
  const out = top.clone().multiplyScalar(Math.cos(turn)).addScaledVector(far, Math.sin(turn));
  return { at: spot.clone().addScaledVector(out, off).addScaledVector(ALONG, -aside), out };
}
const TURNS = 0.45;
/** The palm over something that lies on the arm there, with the thumb towards the elbow. */
function over(grip: Grip, turn: number, off: number, spout: Vector3, aside = 0): Pose {
  // What lies flat in the hand has its own top away from the palm, and goes on like that.
  const flat = grip === grips.itm_suit_patch;
  const { at: place } = around(turn, off, aside);
  // The roll turns in the hand, so that the hand itself has only half of the way to go.
  const { out } = around(flat ? turn : turn * TURNS, off);
  const [up, inward] = [
    new Vector3(...inMirror(ALONG)).negate(),
    new Vector3(...inMirror(out)).negate(),
  ];
  const front = new Vector3().crossVectors(inward, up);
  return lifted(grip, inMirror(place), (flat ? inward : up).toArray(), front.toArray(), {
    elbow: 0.25,
    spout,
  });
}
const opened = (one: Pose): Pose => {
  const out = Float64Array.from(one);
  out.set([0.3, 0.34, 0.38, 0.42, 0.15], 7);
  return out;
};

const TURN_BACK = 0.21;
/** When the roll is at the end of each stroke over the top, and how far round it has got by then. */
const strokes = [1.2, 1.66, 2.12] as const;
const [NEAR, OVER] = [-1.6, 1.8];

/** The pad pressed on, and the roll wound round it: over the top, let go of below, and taken again. */
function wrap(grip: Grip): Making & { left: readonly Key[] } {
  const roll = (time: number, turn: number, aside: number, more: Partial<Key> = {}) =>
    at(time, over(grip, turn, THICK + 0.031, grip.middle, aside), more);
  const winds = strokes.flatMap((time, i): Key[] => {
    const aside = 0.012 * (i - 1);
    const on = [roll(time - 0.12, 0.35, aside), roll(time, OVER, aside)];
    if (i === strokes.length - 1) return on;
    return [
      ...on,
      at(time + TURN_BACK * 0.5, opened(over(grip, 0.1, THICK + 0.075, grip.middle, aside))),
      roll(time + TURN_BACK, NEAR, aside + 0.006),
    ];
  });
  return {
    holds: [0.2, 2.86],
    lands: 0.74,
    keys: [
      nothing(0),
      at(0.24, hip(grip)),
      at(0.56, over(grip, 0, THICK + 0.07, grip.mouth)),
      at(0.72, over(grip, 0, THICK - 0.002, grip.mouth), { hit: true }),
      at(0.92, over(grip, 0, THICK - 0.004, grip.mouth)),
      ...winds,
      // The end is pressed flat with the palm, and it holds.
      at(2.36, opened(over(grip, 0.3, THICK + 0.03, grip.middle, 0.01))),
      at(2.5, opened(over(grip, 0.15, THICK + 0.012, grip.middle, 0.01)), { hit: true }),
      at(2.62, opened(over(grip, 0.15, THICK + 0.014, grip.middle, 0.01))),
      nothing(3.1),
    ],
    left: [
      nothing(0),
      at(0.46, heave([0.1, -1, 0.1], 0, loose)),
      at(0.72, heave([0.1, -1, 0.1], -0.006, curls.fist), { hit: true }),
      at(1.2, heave([0.1, -1, 0.02], 0.004, curls.fist)),
      at(1.43, heave([0.1, -1, 0.2], -0.003, curls.fist)),
      at(1.66, heave([0.1, -1, 0.02], 0.004, curls.fist)),
      at(1.89, heave([0.1, -1, 0.2], -0.003, curls.fist)),
      at(2.12, heave([0.1, -1, 0.02], 0.004, curls.fist)),
      at(2.5, heave([0.1, -1, 0.1], -0.005, curls.fist), { hit: true }),
      // They try it: the hand opens and closes once.
      at(2.72, heave([0.1, -1, -0.15], 0.012, curls.flat)),
      at(2.92, heave([0.1, -1, -0.1], 0.008, loose)),
      nothing(3.4),
    ],
    cues: [
      [0.3, 'hand_tear'],
      [0.72, 'hand_pad'],
      ...strokes.map((time) => [time - 0.2, 'hand_wind'] as const),
      [2.48, 'hand_pad'],
    ],
    used: (time) => ({ ...plain, whole: time < 0.72 }),
    gone: (time) =>
      strokes.some((end, i) => i < 2 && time > end + 0.03 && time < end + TURN_BACK - 0.02),
    leaves: { mark: 'bandage', much: wound },
    tilt: (time) => -0.1 * hump(time, 0.3, 0.7, 2.4, 3),
  };
}
/** Rounds that the bandage has made by when. The roll goes on under the arm while it is let go of. */
const [behind, below] = [OVER / (2 * Math.PI), 1 + NEAR / (2 * Math.PI)];
const rounds: readonly (readonly [time: number, turns: number])[] = [
  [0.92, 0],
  ...strokes.flatMap((time, i) => [
    [time, i + behind] as const,
    ...(i < strokes.length - 1 ? [[time + TURN_BACK, i + below] as const] : []),
  ]),
  [2.4, strokes.length],
];
/** How much of it is on the arm by then, from 0 to 1. */
function wound(time: number): number {
  let turns = 0;
  for (const [i, [to, now]] of rounds.entries()) {
    const [from, before] = rounds[i - 1] ?? [to, now];
    if (time > from)
      turns = mix(before, now, clamp((time - from) / Math.max(1e-6, to - from), 0, 1));
  }
  return time < 0.72 ? 0 : 0.015 + (0.985 * turns) / strokes.length;
}

/** It is on the side of the arm that they look at. */
const TORN = -0.75;
/** Laid on a tear, pressed down, and rubbed round until it holds. */
function patch(grip: Grip): Making & { left: readonly Key[] } {
  const rubs = [0, 1, 2, 3, 4].map((i): Key => {
    const [turn, aside] = [TORN + 0.2 * Math.sin(i * 1.7), 0.013 * Math.cos(i * 1.7)];
    return at(
      0.98 + i * 0.15,
      opened(over(grip, turn, THICK + (i % 2 ? 0.004 : 0.001), grip.mouth, aside)),
    );
  });
  return {
    holds: [0.2, 0.8],
    lands: 0.78,
    keys: [
      nothing(0),
      at(0.22, hip(grip)),
      at(0.55, over(grip, TORN, THICK + 0.09, grip.mouth)),
      at(0.76, over(grip, TORN, THICK, grip.mouth), { hit: true }),
      at(0.88, over(grip, TORN, THICK - 0.002, grip.mouth)),
      ...rubs,
      nothing(2.1),
    ],
    left: [
      nothing(0),
      at(0.46, heave([0.1, -1, 0.1], 0, loose)),
      at(0.77, heave([0.1, -1, 0.1], -0.008, curls.fist), { hit: true }),
      at(1.1, heave([0.1, -1, 0.05], 0, curls.fist)),
      at(1.62, heave([0.1, -1, 0.15], -0.003, curls.fist)),
      at(1.8, heave([0.1, -1, -0.1], 0.008, loose)),
      nothing(2.3),
    ],
    cues: [
      [0.3, 'hand_peel'],
      [0.76, 'hand_pad'],
      [1.02, 'hand_rub'],
    ],
    used: (time) => ({ ...plain, whole: time < 0.78 }),
    leaves: { mark: 'patch', much: (time) => Number(time >= 0.78) },
    tilt: (time) => -0.1 * hump(time, 0.3, 0.7, 1.5, 2.1),
  };
}

/** From the middle of the palm to the tips of two fingers, and how far they are to the side. */
const TIPS = 0.13;
/** Two fingers through the tin in their left palm, and then along the arm behind it. */
function salve(grip: Grip): Making & { left: readonly Key[] } {
  const tin: Curl = grip.curl;
  const offer = (more: number) => heave([0.1, 1, 0.12], more, tin);
  const dip = (time: number, along: number, off: number, more: Partial<Key> = {}): Key => {
    const tip = new Vector3(...WRISTED)
      .addScaledVector(ALONG, along)
      .addScaledVector(top, off)
      .toArray();
    const fingers = new Vector3(-0.62, -0.5, -0.45).normalize();
    const palm = new Vector3(...tip).addScaledVector(fingers, -TIPS);
    return at(
      time,
      pose(inMirror(palm), inMirror(fingers), [0.35, -0.85, 0.3], [0.1, 0.12, 0.9, 0.95], {
        thumb: 0.8,
        elbow: 0.3,
      }),
      more,
    );
  };
  return {
    holds: [0.18, 2.35],
    lands: 1.05,
    keys: [
      nothing(0),
      dip(0.55, 0.03, 0.1),
      dip(0.74, 0.05, 0.034, { hit: true }),
      dip(0.88, 0.035, 0.034),
      dip(1.02, -0.05, 0.07),
      dip(1.14, -0.11, THICK + 0.004, { hit: true }),
      dip(1.36, -0.2, THICK + 0.002),
      dip(1.54, -0.13, THICK + 0.002),
      dip(1.76, -0.2, THICK + 0.002),
      nothing(2.3),
    ],
    left: [
      nothing(0),
      at(0.2, hip(grip)),
      at(0.52, offer(0)),
      at(0.76, offer(-0.006), { hit: true }),
      at(1.1, offer(0.002)),
      at(1.76, offer(-0.002)),
      at(2.35, hip(grip)),
      nothing(2.75),
    ],
    cues: [
      [0.3, 'hand_lid'],
      [0.72, 'hand_dab'],
      [1.14, 'hand_rub'],
    ],
    used: () => ({ ...plain, open: true }),
    leaves: { mark: 'salve', much: (time) => ramp(time, 1.1, 1.9) },
    tilt: (time) => -0.1 * hump(time, 0.3, 0.7, 1.6, 2.2),
  };
}

const making: Readonly<
  Record<DeedItem, (grip: Grip, wet: boolean) => Making & { left?: readonly Key[] }>
> = {
  itm_clean_water: (grip, wet) => drink(grip, wet, true),
  itm_amber_tea: (grip, wet) => drink(grip, wet, false),
  itm_reef_broth: (grip, wet) => drink(grip, wet, false),
  itm_garden_stew: (grip, wet) => drink(grip, wet, false),
  itm_field_ration: eat,
  itm_air_flask: breathe,
  itm_deep_flask: breathe,
  itm_breath_bulb: breathe,
  itm_still_flask: breathe,
  itm_heat_pack: warm,
  itm_ember_flask: warm,
  itm_field_dressing: wrap,
  itm_suit_patch: patch,
  itm_gold_salve: salve,
};
/** These take both hands, and an arm that nothing else is held up on. */
export const needsBoth = (item: DeedItem): boolean =>
  item === 'itm_field_dressing' || item === 'itm_suit_patch' || item === 'itm_gold_salve';

const made = new Map<string, Deed>();
/**
 * How an item is used by hand. `wet` is with a mask before their mouth, and `right` with the right
 * hand, because the left one has something else to hold.
 */
export function deedOf(item: DeedItem, wet: boolean, right: boolean): Deed {
  const name = `${item}${wet ? ' wet' : ''}${right ? ' right' : ''}`;
  let deed = made.get(name);
  if (!deed) {
    const grip = grips[item];
    const { keys, left, ...rest } = making[item](grip, wet);
    const main = { keys };
    const gesture: Gesture = left
      ? { left: { keys: left }, right: main }
      : right
        ? { right: main }
        : { left: main };
    // The tin of salve is in the left hand, and every other thing that takes both in the right.
    const holder = left ? item !== 'itm_gold_salve' : right;
    const long = Math.max(lengthOf(main), left ? lengthOf({ keys: left }) : 0);
    deed = { ...rest, grip, gesture, long, main: holder ? 1 : 0 };
    made.set(name, deed);
  }
  return deed;
}

/** Seconds from the first sleeve to the second one. */
export const HANDOVER = 0.92;
/** Where the hem of a sleeve is along the arm, in metres from the middle of the palm. */
const hems = [
  [0.36, -0.19],
  [0.5, -0.06],
  [0.86, 0.27],
  [1, 0.66],
] as const;
export function pulled(time: number): number {
  let far: number = hems[0][1];
  for (const [i, [to, z]] of hems.entries()) {
    const [from, before] = hems[i - 1] ?? [to, z];
    if (time > from) far = mix(before, z, clamp((time - from) / Math.max(1e-6, to - from), 0, 1));
  }
  return far;
}

/**
 * Another suit: a glove and its sleeve over one arm and then over the other, and the zip up to the
 * chin. Both arms do the same one after the other, so each is only written once.
 */
export const suiting = ((): {
  readonly gesture: Gesture;
  readonly cues: Deed['cues'];
  /** By now all of it is on. */
  readonly shuts: number;
} => {
  const held = (from: number): Key[] => [
    at(from + 0.26, heave([0.25, -1, 0.1], 0.005, curls.flat)),
    at(from + 0.46, heave([0.25, -1, 0.1], 0.01, curls.flat), { hit: true }),
    // It pulls the other way a little, and the fingers find their places.
    at(from + 0.68, heave([0.25, -1, 0.16], 0.003, easy)),
    at(from + 0.86, heave([0.25, -1, 0.06], 0.008, curls.flat)),
  ];
  const grips: Curl = [0.46, 0.5, 0.52, 0.55];
  const pulls = (from: number): Key[] => [
    at(from + 0.28, hold(-0.13, 0.04, loose)),
    at(from + 0.36, hold(-0.1, 0.022, grips), { rest: true }),
    at(from + 0.5, hold(-0.05, 0.026, grips)),
    at(from + 0.68, hold(0.1, 0.04, grips)),
    at(from + 0.86, hold(0.25, THICK, grips), { hit: true }),
    at(from + 0.94, hold(0.24, THICK + 0.03, loose)),
  ];
  // The zip, from the belt to the chin, with a finger and the thumb.
  const zip = (time: number, high: number, more: Partial<Key> = {}): Key =>
    at(
      time,
      pose([0.02, high, -0.19], [0.55, 0.3, 0.25], [0.2, 0.2, 1], [0.62, 0.8, 0.9, 0.95], {
        thumb: 0.95,
        elbow: 0.75,
      }),
      more,
    );
  return {
    gesture: {
      left: { keys: [nothing(0), ...held(0), ...pulls(HANDOVER), nothing(2.35)] },
      right: {
        keys: [
          nothing(0),
          ...pulls(0),
          ...held(HANDOVER),
          zip(2.12, -0.33, { rest: true }),
          zip(2.52, -0.115, { hit: true }),
          nothing(2.95),
        ],
      },
    },
    cues: [
      [0.4, 'suit_pull'],
      [HANDOVER + 0.4, 'suit_pull'],
      [2.14, 'suit_zip'],
      [2.6, 'suit_settle'],
    ],
    shuts: 2.1,
  };
})();
