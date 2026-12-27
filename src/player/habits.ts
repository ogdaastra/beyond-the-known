import type { Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { heave, hold, SPOT, THICK } from './deeds';
import type { Gesture } from './moves';
import { curls, lengthOf, pose, type Curl, type Key, type Pose } from './pose';
import { chance, clamp, ease, mix } from './springs';

const { flat, rest: easy, loose, grasp, fist } = curls;

/** What somebody may do with their hands while nothing is going on. */
export type HabitName =
  // They follow from something that has just happened, and come soon after it.
  | 'shake'
  | 'dust'
  | 'chest'
  | 'belly'
  | 'brow'
  // They fit where somebody is and how they are.
  | 'warm'
  | 'rain'
  | 'sundown'
  | 'bandage'
  | 'stream'
  | 'drum'
  // They always do.
  | 'keepsake'
  | 'toss'
  | 'knuckles'
  | 'strap'
  | 'scanner'
  | 'stretch'
  | 'glance';

export interface Habit {
  readonly gesture: Gesture;
  readonly cues: readonly (readonly [time: number, cue: string, volume?: number])[];
}

const at = (time: number, one: Pose, more: Partial<Key> = {}): Key => ({
  time,
  pose: one,
  ...more,
});
const nothing = (time: number): Key => ({ time, pose: null });

/** At the hip, where the pack is. */
const HIP = pose([-0.28, -0.45, -0.22], [0.1, -0.75, -0.65], [0.85, -0.3, 0.2], grasp, {
  thumb: 0.8,
  elbow: 0.7,
});

/** Water shaken off a glove, from the wrist. */
function shake(): Habit {
  const up = (x: number) =>
    pose([-0.19 + x, -0.075, -0.41], [0.3, 0.6, -0.74], [0.45, -0.86, -0.2], loose, {
      thumb: 0.4,
      elbow: 0.45,
    });
  const down = (x: number) =>
    pose([-0.195 + x, -0.165, -0.47], [0.24, -0.42, -0.87], [0.4, -0.88, 0.3], flat, {
      thumb: 0,
      spread: 0.12,
      elbow: 0.4,
    });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.42, up(0)),
          at(0.54, down(0), { hit: true }),
          at(0.72, up(0.012)),
          at(0.84, down(0.014), { hit: true }),
          at(1.02, up(0.004)),
          at(1.13, down(0.006), { hit: true }),
          nothing(1.75),
        ],
      },
    },
    cues: [
      [0.52, 'suit_drip', 0.7],
      [0.84, 'suit_drip', 0.9],
      [1.02, 'suit_drip', 0.5],
    ],
  };
}

/** Both hands before the mouth with a breath into them, and rubbed until they are warm. */
function warm(): Habit {
  const cupped = (off: number): Pose =>
    pose([-0.036, -0.118 - off, -0.235 - off], [0.42, 0.78, -0.42], [0.85, -0.1, 0.52], loose, {
      thumb: 0.3,
      elbow: 0.35,
    });
  const rub = (along: number): Pose =>
    pose([-0.023, -0.148 + 0.4 * along, -0.33 - along], [0.12, 0.55, -0.82], [1, 0, 0.02], flat, {
      thumb: 0.05,
      elbow: 0.35,
    });
  const keys = (first: 1 | -1): Key[] => [
    nothing(0),
    at(0.6, cupped(0.004)),
    at(0.95, cupped(0)),
    at(1.75, cupped(0.003)),
    ...Array.from({ length: 7 }, (_, i) =>
      at(2.1 + i * 0.17, rub(first * (i % 2 ? 0.026 : -0.026))),
    ),
    at(3.38, rub(0)),
    nothing(4),
  ];
  return {
    gesture: { left: { keys: keys(1) }, right: { keys: keys(-1) } },
    cues: [
      [0.9, 'pant_out', 0.7],
      [2.05, 'hand_rub', 0.8],
      [2.75, 'hand_rub', 0.6],
    ],
  };
}

/** The back of a wrist drawn over the brow. */
function brow(): Habit {
  const over = (x: number, y: number): Pose =>
    pose([x, y, -0.19], [0.88, 0.42, -0.12], [0.1, 0.12, -1], easy, { thumb: 0.3, elbow: 1.1 });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(
            0.4,
            pose([-0.2, -0.02, -0.33], [0.66, 0.72, -0.2], [0.3, -0.05, -0.95], easy, {
              thumb: 0.3,
              elbow: 0.95,
            }),
          ),
          at(0.62, over(0.03, 0.118)),
          at(1.08, over(-0.12, 0.112)),
          at(1.32, over(-0.23, 0.05)),
          nothing(2),
        ],
      },
    },
    cues: [[0.62, 'suit_rustle', 0.6]],
  };
}

/** An open hand held out into the rain, and closed over what it has caught. */
function rain(): Habit {
  const cup: Curl = [0.17, 0.2, 0.23, 0.3];
  const out = (y: number, curl: Curl, tilt = 0): Pose =>
    pose([-0.125, y, -0.47], [0.36, 0.16, -0.92], [0.08 + tilt, 0.96, 0.24], curl, {
      thumb: 0.25,
      spread: -0.02,
      elbow: 0.3,
    });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.9, out(-0.145, cup)),
          at(1.9, out(-0.15, cup, 0.05)),
          at(2.9, out(-0.143, [0.13, 0.16, 0.2, 0.27], 0.02)),
          at(3.5, out(-0.147, [0.5, 0.56, 0.6, 0.64], 0.08)),
          // And turned over, for it to run out again.
          at(
            4.1,
            pose([-0.16, -0.17, -0.46], [0.36, 0.1, -0.92], [0.92, -0.1, 0.2], loose, {
              elbow: 0.35,
            }),
          ),
          nothing(4.9),
        ],
      },
    },
    cues: [
      [1.2, 'suit_drip', 0.35],
      [2.1, 'suit_drip', 0.25],
      [4, 'suit_drip', 0.5],
    ],
  };
}

/** Out of the pack comes the last thing that they found, to be turned in the light once more. */
function keepsake(): Habit {
  const seen = (fingers: Vec3, palm: Vec3, up = 0): Pose =>
    pose([-0.095, -0.125 + up, -0.37], fingers, palm, grasp, { thumb: 0.75, elbow: 0.4 });
  return {
    gesture: {
      holds: ['find', 0.36, 4.62],
      left: {
        keys: [
          nothing(0),
          at(0.36, HIP),
          at(0.95, seen([0.5, 0.35, -0.79], [0.5, 0.35, 0.8])),
          at(1.75, seen([0.3, 0.62, -0.72], [0.62, 0.32, 0.72], 0.004)),
          at(2.5, seen([0.62, 0.2, -0.76], [0.3, 0.72, 0.62], 0.012)),
          // Up, against the light.
          at(3.2, seen([0.4, 0.72, -0.56], [0.6, 0.1, 0.8], 0.075)),
          at(3.75, seen([0.42, 0.68, -0.6], [0.68, 0.12, 0.72], 0.07)),
          at(4.55, HIP),
          nothing(5),
        ],
      },
    },
    cues: [
      [0.3, 'hand_pack', 0.6],
      [4.5, 'hand_pack', 0.5],
    ],
  };
}

/** When it leaves the palm and is caught again, and how it falls here: as everything else does. */
const THROWS = [
  [0.98, 1.3],
  [1.72, 2.08],
] as const;
const FALLS = 18;
/** Metres that something is over the hand which threw it up. */
export function tossed(time: number): number {
  for (const [from, to] of THROWS)
    if (time > from && time < to) return (FALLS / 2) * (time - from) * (to - time);
  return 0;
}
/** A pebble thrown up and caught, twice. */
function toss(): Habit {
  const palm = (y: number, curl: Curl, thumb = 0.1): Pose =>
    pose([-0.13, y, -0.44], [0.42, 0.12, -0.9], [0.06, 0.98, 0.2], curl, { thumb, elbow: 0.3 });
  const cup: Curl = [0.34, 0.38, 0.42, 0.5];
  const open: Curl = [0.16, 0.18, 0.22, 0.3];
  const shut: Curl = [0.62, 0.66, 0.7, 0.74];
  return {
    gesture: {
      holds: ['find', 0.34, 3.05],
      left: {
        keys: [
          nothing(0),
          at(0.34, HIP),
          at(0.72, palm(-0.17, cup)),
          at(0.88, palm(-0.2, cup)),
          ...THROWS.flatMap(([from, to], i): Key[] => [
            at(from, palm(-0.165, open)),
            at((from + to) / 2, palm(-0.17, open)),
            at(to, palm(-0.168, open)),
            at(to + 0.07, palm(-0.195, shut, 0.5)),
            ...(i ? [] : [at(to + 0.28, palm(-0.2, cup))]),
          ]),
          at(2.5, palm(-0.175, shut, 0.6)),
          at(3, HIP),
          nothing(3.4),
        ],
      },
    },
    cues: [
      [0.3, 'hand_pack', 0.5],
      [1.3, 'hand_pad', 0.6],
      [2.08, 'hand_pad', 0.7],
      [2.95, 'hand_pack', 0.4],
    ],
  };
}

/** A fist worked into the palm of the other hand, and then the other way round. */
function knuckles(): Habit {
  const bowl = (y: number): Pose =>
    pose([-0.052, y, -0.375], [0.62, 0.62, -0.48], [0.8, -0.42, 0.38], [0.52, 0.55, 0.58, 0.6], {
      thumb: 0.55,
      elbow: 0.6,
    });
  const press = (y: number, turn: number): Pose =>
    pose([-0.02, y + 0.012, -0.36], [0.72, 0.3 + turn, -0.62], [0.1, -0.86, 0.4], fist, {
      thumb: 0.9,
      elbow: 0.7,
    });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.62, bowl(-0.105)),
          at(0.95, bowl(-0.118)),
          at(1.35, bowl(-0.11)),
          at(1.75, bowl(-0.122)),
          at(2.05, bowl(-0.11)),
          nothing(2.8),
        ],
      },
      right: {
        keys: [
          nothing(0),
          at(0.62, press(-0.08, 0)),
          at(0.95, press(-0.108, 0.12)),
          at(1.35, press(-0.095, -0.1)),
          at(1.75, press(-0.112, 0.1)),
          at(2.05, press(-0.095, 0)),
          nothing(2.75),
        ],
      },
    },
    cues: [
      [0.9, 'suit_rustle', 0.5],
      [1.7, 'suit_rustle', 0.4],
    ],
  };
}

/** Grit brushed off, one palm past the other. */
function dust(): Habit {
  const past = (along: number, off = 0): Pose =>
    pose(
      [-0.019 - off, -0.155 + 0.75 * along, -0.37 - 0.6 * along],
      [0.2, 0.42, -0.88],
      [1, -0.05, 0.04],
      flat,
      {
        thumb: 0.05,
        elbow: 0.35,
      },
    );
  const strokes = [0.52, 0.8, 1.08];
  const keys = (first: 1 | -1): Key[] => [
    nothing(0),
    ...strokes.flatMap((time, i) => {
      const way = first * (i % 2 ? -1 : 1);
      return [
        at(time - 0.09, past(0.045 * way, 0.03)),
        at(time, past(0.012 * way)),
        at(time + 0.09, past(-0.045 * way, 0.012)),
      ];
    }),
    nothing(1.75),
  ];
  return {
    gesture: { left: { keys: keys(1) }, right: { keys: keys(-1) } },
    cues: strokes.map((time, i) => [time - 0.02, 'hand_pad', 0.8 - 0.1 * i] as const),
  };
}

/** From the middle of the palm up to the bracelet. */
const STRAP = 0.125;
/** The bracelet turned to where it sits well, with the other hand. */
function strap(): Habit {
  const round: Curl = [0.55, 0.58, 0.6, 0.62];
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.6, heave([0.1, -1, 0.1], 0, loose)),
          at(1.05, heave([0.1, -1, 0.02], 0.002, fist)),
          at(1.45, heave([0.22, -1, 0.2], 0, fist)),
          at(1.85, heave([0.1, -1, 0], 0.006, flat)),
          at(2.15, heave([0.1, -1, 0.08], 0.004, loose)),
          nothing(2.9),
        ],
      },
      right: {
        keys: [
          nothing(0),
          at(0.62, hold(STRAP, 0.06, loose)),
          at(0.86, hold(STRAP, 0.034, round), { hit: true }),
          at(1.2, hold(STRAP - 0.008, 0.036, round)),
          at(1.5, hold(STRAP + 0.01, 0.033, round)),
          at(1.72, hold(STRAP, 0.05, loose)),
          nothing(2.5),
        ],
      },
    },
    cues: [
      [0.86, 'hand_pad', 0.5],
      [1.2, 'suit_rustle', 0.4],
    ],
  };
}

/** Is it still tight? Two presses on the bandage, and the hand under it opened and closed. */
function bandage(): Habit {
  const round: Curl = [0.42, 0.45, 0.47, 0.5];
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.6, heave([0.1, -1, 0.1], 0, loose)),
          at(1.02, heave([0.1, -1, 0.1], -0.006, loose)),
          at(1.5, heave([0.1, -1, 0.05], -0.004, fist)),
          at(1.95, heave([0.1, -1, 0.02], 0.004, flat)),
          at(2.35, heave([0.1, -1, 0.06], 0, fist)),
          nothing(3.1),
        ],
      },
      right: {
        keys: [
          nothing(0),
          at(0.66, hold(SPOT, THICK + 0.05, loose)),
          at(0.95, hold(SPOT, THICK + 0.004, round), { hit: true }),
          at(1.2, hold(SPOT, THICK + 0.012, round)),
          at(1.45, hold(SPOT + 0.012, THICK + 0.003, round)),
          at(1.8, hold(SPOT + 0.004, THICK + 0.012, round)),
          nothing(2.6),
        ],
      },
    },
    cues: [
      [0.95, 'hand_pad', 0.5],
      [1.45, 'hand_wind', 0.25],
    ],
  };
}

/** A hand laid on the chest, where the heart is, and left there for some breaths. */
function chest(): Habit {
  const on = (y: number, curl: Curl): Pose =>
    pose([-0.06, y, -0.28], [0.88, 0.34, 0.02], [0.02, 0.2, 1], curl, { thumb: 0.15, elbow: 0.5 });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.7, on(-0.15, easy), { rest: true }),
          at(1.7, on(-0.146, [0.3, 0.36, 0.4, 0.46])),
          at(2.7, on(-0.151, easy)),
          at(3.8, on(-0.147, [0.32, 0.38, 0.42, 0.46])),
          nothing(4.9),
        ],
      },
    },
    cues: [[0.66, 'hand_pad', 0.4]],
  };
}

/** A hand on a stomach that has just spoken. */
function belly(): Habit {
  const on = (x: number, y: number): Pose =>
    pose([x, y, -0.33], [0.93, 0.12, 0.05], [0.04, 0.3, 0.95], easy, { thumb: 0.2, elbow: 0.45 });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.6, on(-0.03, -0.185)),
          at(1.05, on(0, -0.192)),
          at(1.5, on(-0.025, -0.2)),
          at(1.95, on(-0.045, -0.19)),
          at(2.4, on(-0.02, -0.186)),
          nothing(3.2),
        ],
      },
    },
    cues: [[0.7, 'hand_rub', 0.4]],
  };
}

/** The scanner brought up for a look at it, and two fingers across its glass. */
function scanner(): Habit {
  const grip: Curl = [0.42, 0.6, 0.6, 0.57];
  const shown = (z: number, tip: number): Pose =>
    pose([-0.13, -0.175, z], [0.34, 0.2 + tip, -0.92], [0.93, -0.06, 0.36], grip, {
      thumb: 0.35,
      elbow: 0.4,
    });
  // Two fingertips do it, and the rest of the hand stays clear of what they want to see.
  const wipe = (x: number, y: number, off = 0): Pose =>
    pose([x, y, -0.275 + off], [0.9, 0.3, -0.3], [0.27, 0.1, -0.95], [0.12, 0.16, 0.6, 0.72], {
      thumb: 0.5,
      elbow: 0.6,
    });
  return {
    gesture: {
      keeps: true,
      left: {
        keys: [
          nothing(0),
          at(0.95, wipe(-0.02, -0.071, 0.03)),
          at(1.12, wipe(0.012, -0.066)),
          at(1.4, wipe(0.05, -0.081)),
          at(1.66, wipe(0.016, -0.091)),
          at(1.92, wipe(0.05, -0.101)),
          nothing(2.7),
        ],
      },
      right: {
        keys: [
          nothing(0),
          at(0.7, shown(-0.44, 0.1)),
          at(1.2, shown(-0.435, 0.12)),
          at(2, shown(-0.44, 0.08)),
          at(2.6, shown(-0.43, 0.22)),
          nothing(3.4),
        ],
      },
    },
    cues: [
      [1.14, 'hand_dab', 0.5],
      [1.7, 'hand_dab', 0.4],
    ],
  };
}

/** An open hand turned over in the water, to feel it go through the fingers. */
function stream(): Habit {
  const hand = (palm: Vec3, curl: Curl, spread: number, y: number): Pose =>
    pose([-0.14, y, -0.43], [0.34, 0.36, -0.87], palm, curl, { thumb: 0.05, spread, elbow: 0.45 });
  return {
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(1, hand([0.5, -0.84, -0.2], flat, 0.05, -0.13)),
          at(1.9, hand([0.92, -0.2, 0.25], [0.12, 0.16, 0.22, 0.3], 0.13, -0.118)),
          at(2.9, hand([0.62, 0.62, 0.45], [0.18, 0.24, 0.32, 0.4], 0.12, -0.125)),
          at(3.6, hand([0.66, 0.55, 0.5], [0.4, 0.5, 0.6, 0.68], 0.03, -0.128)),
          at(4.3, hand([0.8, -0.4, 0.2], [0.1, 0.12, 0.16, 0.22], 0.12, -0.13)),
          nothing(5.6),
        ],
      },
    },
    cues: [],
  };
}

const fixed = {
  shake: shake(),
  dust: dust(),
  chest: chest(),
  belly: belly(),
  warm: warm(),
  brow: brow(),
  rain: rain(),
  bandage: bandage(),
  stream: stream(),
  keepsake: keepsake(),
  toss: toss(),
  knuckles: knuckles(),
  strap: strap(),
  scanner: scanner(),
} as const satisfies Partial<Record<HabitName, Habit>>;
export const habits: Readonly<Record<keyof typeof fixed, Habit>> = fixed;

/** Metres across the hand from its middle to each finger, and half of how thick those are. */
const ROWS = [0.031, 0.0105, -0.0095, -0.0275] as const;
const HALF = 0.0095;
/** From the middle of the palm to the tips, and how far off a hand can be held at arm's length. */
const TIPS = 0.115;
const HELD = [0.32, 0.5] as const;

/**
 * What a sailor does who wants to know how long the light will last: an arm held out to the sun, and
 * the fingers counted that fit between it and the sea. Each of them is about as much of the day as the
 * next one. `sun` and `sea` are the ways to it and to the horizon right under it, as they see them.
 * Null while it is too high for one hand, or down.
 */
export function sundown(sun: Vector3, sea: Vector3): (Habit & { readonly fingers: number }) | null {
  if (sun.z > -0.5 || sea.z > -0.5) return null;
  const [x, high, low] = [-sun.x / sun.z, -sun.y / sun.z, -sea.y / sea.z];
  const between = high - low;
  if (between <= 0 || Math.abs(x) > 0.42 || high > 0.34 || low < -0.4) return null;
  // The hand is brought nearer or further until a whole number of fingers fits.
  let best: { fingers: number; far: number } | null = null;
  for (const fingers of [4, 3, 2, 1]) {
    const tall = ROWS[0] - (ROWS[fingers - 1] ?? 0) + 2 * HALF;
    const far = tall / between;
    const off = (one: number) => Math.abs(one - 0.44);
    if (far >= HELD[0] && far <= HELD[1] && (!best || off(far) < off(best.far)))
      best = { fingers, far };
  }
  if (!best) return null;
  const { fingers, far } = best;
  const curl = (many: number): Curl => {
    const one = (i: number) => (i < many ? 0.03 : 0.96);
    return [one(0), one(1), one(2), one(3)];
  };
  const reach = clamp(x * far - TIPS + 0.045, -0.4, 0.1);
  const top = high * far - ROWS[0] - HALF;
  const held = (many: number, off = 0): Pose =>
    pose([reach, top + off, -far], [1, 0, 0], [0, 0, 1], curl(many), {
      thumb: 0.95,
      spread: -0.022,
      elbow: 0.45,
    });
  // One finger after the other goes out, from the sun down to the sea.
  const counts = Array.from({ length: fingers }, (_, i) =>
    at(1.15 + 0.34 * i, held(i + 1), { rest: true }),
  );
  const last = 1.15 + 0.34 * (fingers - 1);
  return {
    fingers,
    gesture: {
      left: {
        keys: [
          nothing(0),
          at(0.8, held(0, -0.004)),
          ...counts,
          at(last + 1.1, held(fingers), { rest: true }),
          nothing(last + 2),
        ],
      },
    },
    cues: [],
  };
}

/** How somebody is who has nothing to do, and where. */
export interface Mood {
  readonly dt: number;
  /** They stand about, or hang in the water, with both hands free, and look nowhere in particular. */
  readonly calm: boolean;
  readonly swims: boolean;
  /** Their hands are on something that they steer with. */
  readonly steers: boolean;
  readonly masked: boolean;
  /** 1 is warm. */
  readonly warmth: number;
  readonly fear: number;
  /** How hard their chest works, and how hard it rains on them. All from 0 to 1. */
  readonly effort: number;
  readonly rain: number;
  /** The last thing that they found is still in their pack, and whether it is a stone. */
  readonly found: 'stone' | 'thing' | null;
  readonly bandaged: boolean;
  /** The scanner is in their other hand, or something else that they do not put away for this. */
  readonly holds: 'scanner' | 'tool' | null;
  /** The sun is over the sea before them, and going down. Only asked for now and then. */
  readonly sinks: () => boolean;
}

/** Seconds of standing about before the first of them, and from one to the next, whatever happens. */
const FIRST = [16, 30] as const;
const NEXT = [38, 85] as const;
/** The same for something that follows from what has just happened. */
const SOON = [1.4, 3.2] as const;
const APART = 14;
/** Seconds of looking at a low sun before they wonder how long it has got, and from look to look. */
const WATCHES = 2.4;
const LOOKS = 0.4;
/** How much is remembered of what they did last, so that nobody sees the same thing twice in a row. */
const RECENT = 4;
/** Fear that stays in the bones, and how little of it has to be left before a hand is free. */
const [AFRAID, OVER] = [0.6, 0.35];
/** Seconds of hard work until they sweat by two thirds, how much of that is felt, and until it dries. */
const [WARMS, SWEATS, DRIES] = [22, 0.42, 70];

/** Seconds before each of them may come again, and how likely it is next to the others. */
const rarity: Readonly<Record<HabitName, readonly [again: number, weight: number]>> = {
  shake: [120, 0],
  dust: [240, 0],
  chest: [180, 0],
  belly: [120, 0],
  brow: [240, 0],
  sundown: [420, 0],
  warm: [75, 3],
  rain: [240, 2.5],
  bandage: [90, 2.5],
  stream: [100, 1],
  drum: [55, 1],
  keepsake: [280, 1.2],
  toss: [300, 1],
  knuckles: [260, 0.8],
  strap: [260, 0.8],
  scanner: [300, 1],
  stretch: [200, 0.7],
  glance: [120, 0.8],
};
const twoHands: ReadonlySet<HabitName> = new Set<HabitName>([
  'dust',
  'warm',
  'knuckles',
  'strap',
  'bandage',
  'stretch',
]);

/** Something that has just happened to them: for how many seconds it is a reason, and how often. */
const reasons = {
  shake: [45, 0.6],
  dust: [30, 0.45],
  brow: [50, 0.6],
  chest: [14, 0.7],
  belly: [7, 0.85],
} as const satisfies Partial<Record<HabitName, readonly [lasts: number, odds: number]>>;
export type Reason = keyof typeof reasons;

/** Whether it fits somebody who is like that. */
function fits(name: HabitName, mood: Mood): boolean {
  const { swims, steers, masked, warmth, fear, holds } = mood;
  if (twoHands.has(name) && holds === 'tool') return false;
  if (steers || name === 'drum') return steers && name === 'drum' && fear < 0.2;
  if (name === 'chest') return true;
  // Nobody plays with a stone while something is after them.
  if (fear > 0.3) return false;
  if (swims || name === 'stream') return swims && name === 'stream';
  switch (name) {
    case 'warm':
      return warmth < 0.5 && !masked;
    case 'brow':
      return !masked;
    case 'rain':
      return mood.rain > 0.25;
    case 'bandage':
      return mood.bandaged;
    case 'keepsake':
      return mood.found !== null;
    case 'toss':
      return mood.found === 'stone';
    case 'scanner':
      return holds === 'scanner';
    default:
      return true;
  }
}

/**
 * Decides when somebody who stands about does something with their hands, and what. It is seldom, it
 * is short, and most of it only happens to whoever has a reason for it.
 */
export class Habits {
  private stood = 0;
  private wait = 0;
  private since = APART;
  private count = 0;
  private readonly ago = new Map<HabitName, number>();
  private readonly recent: HabitName[] = [];
  private reason: { readonly name: Reason; left: number; readonly soon: number } | null = null;
  private frightened = false;
  /** How much they sweat, from 0 to 1, and whether they have done something about it. */
  private sweat = 0;
  private wiped = false;
  private watched = 0;
  private lookIn = 0;

  /** `seed` makes one journey different from the next. */
  constructor(private readonly seed = 0) {}

  private chance(): number {
    return chance(++this.count, 41 + this.seed);
  }
  private between([low, high]: readonly [number, number]): number {
    return mix(low, high, this.chance());
  }
  private rested(name: HabitName): boolean {
    return (this.ago.get(name) ?? Infinity) > rarity[name][0];
  }

  forget(): void {
    this.stood = this.sweat = this.watched = 0;
    this.reason = null;
    this.frightened = this.wiped = false;
  }

  /** Something has happened that they may do something about, once they stand still. */
  notice(name: Reason): void {
    const [lasts, odds] = reasons[name];
    if (!this.rested(name) || this.chance() > odds) return;
    this.reason = { name, left: lasts, soon: this.between(SOON) };
  }

  /** What they do now, or null for nothing at all, which is nearly always. */
  update(mood: Mood): HabitName | null {
    const { dt, calm } = mood;
    if (dt <= 0) return null;
    this.since += dt;
    for (const [name, seconds] of this.ago) this.ago.set(name, seconds + dt);
    this.feel(mood);
    if (this.reason && (this.reason.left -= dt) <= 0) this.reason = null;
    if (!calm) {
      this.stood = this.watched = 0;
      return null;
    }
    if (this.stood === 0) this.wait = this.between(FIRST);
    this.stood += dt;
    if (this.since < APART) return null;
    const { reason } = this;
    if (reason && this.stood > reason.soon && fits(reason.name, mood)) {
      this.reason = null;
      return this.take(reason.name);
    }
    if (this.watches(mood)) return this.take('sundown');
    if (this.stood < this.wait) return null;
    return this.take(this.pick(mood));
  }

  /** What their body goes through in the meantime. */
  private feel({ dt, fear, effort, swims }: Mood): void {
    if (fear > AFRAID) this.frightened = true;
    else if (this.frightened && fear < OVER) {
      this.frightened = false;
      this.notice('chest');
    }
    // Water takes it off them.
    const works = effort > 0.45 && !swims;
    this.sweat += (Number(works) - this.sweat) * ease(dt, 1 / (works ? WARMS : swims ? 6 : DRIES));
    if (this.sweat < 0.5 * SWEATS) this.wiped = false;
    else if (this.sweat > SWEATS && !this.wiped) {
      this.wiped = true;
      this.notice('brow');
    }
  }

  /** They have been looking at a low sun for a while. */
  private watches(mood: Mood): boolean {
    const { dt, swims, steers, fear } = mood;
    if (swims || steers || fear > 0.3 || !this.rested('sundown')) return false;
    this.lookIn -= dt;
    if (this.lookIn > 0) return false;
    this.lookIn = LOOKS;
    this.watched = mood.sinks() ? this.watched + LOOKS : 0;
    return this.watched > WATCHES;
  }

  private pick(mood: Mood): HabitName | null {
    const all = (Object.keys(rarity) as HabitName[]).filter(
      (name) => rarity[name][1] > 0 && this.rested(name) && fits(name, mood),
    );
    // Where there is only one thing to do, they do that again.
    const open = all.length > 1 ? all.filter((name) => !this.recent.includes(name)) : all;
    let left = this.chance() * open.reduce((sum, name) => sum + rarity[name][1], 0);
    for (const name of open) if ((left -= rarity[name][1]) <= 0) return name;
    return open.at(-1) ?? null;
  }

  private take(name: HabitName | null): HabitName | null {
    this.wait = this.stood + this.between(NEXT);
    if (!name) return null;
    this.since = this.watched = 0;
    this.ago.set(name, 0);
    this.recent.push(name);
    if (this.recent.length > RECENT) this.recent.shift();
    return name;
  }
}

/** Seconds that one of them takes. */
export const spanOfHabit = ({ gesture: { left, right } }: Habit): number =>
  Math.max(left ? lengthOf(left) : 0, right ? lengthOf(right) : 0);
