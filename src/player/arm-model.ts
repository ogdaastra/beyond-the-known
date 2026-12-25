import {
  Bone,
  Matrix4,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { plainSuit, type SuitLook } from '../contracts';
import { armour } from './armour';
import { apart, bump, Skin, type Hold, type Panel, type Ring } from './skin';
import { clamp } from './springs';

/** Metres from the shoulder to the elbow, from there to the wrist, and on to the middle of the palm. */
export const UPPER = 0.295;
export const FORE = 0.25;
export const PALM = 0.055;

export const UPPER_ARM = 0;
/** The forearm where it leaves the elbow. */
export const FOREARM = 1;
export const CUFF = 2;
export const HAND = 3;
/** The first of three joints of a finger, index first, and of the thumb. */
export const FINGERS = [4, 7, 10, 13] as const;
export const THUMB = 16;
/** Halfway round the bend of the elbow, and halfway along the forearm, which has turned half as far. */
export const ELBOW = 19;
export const MIDDLE = 20;
const JOINTS = 21;

/** Where each finger starts from the middle of the palm, and the length of its three bones. */
const digits = [
  { at: [-4, 31, -42], long: [42, 26, 21], thick: 10.6 },
  { at: [-6, 10.5, -45], long: [46, 29, 22], thick: 10.9 },
  { at: [-5, -10, -42], long: [42, 27, 22], thick: 10.4 },
  { at: [-2, -29, -36], long: [33, 21, 20], thick: 9.4 },
] as const;
const thumb = { at: [8, 24, 14], long: [45, 33, 26], thick: 12.4 } as const;
/** The way an open thumb points, and the way that it bends. */
const thumbWay = new Vector3(0.36, 0.6, -0.71).normalize();
const thumbBend = new Vector3(0.75, -0.62, -0.15);

const here = new Matrix4();
const { PI } = Math;
/** Along the arm in millimetres from the middle of the palm. */
const WRIST = PALM * 1000;
const BEND = WRIST + FORE * 1000;
const TOP = BEND + UPPER * 1000;
/** Where the glove goes over the sleeve. */
const GLOVE = WRIST + 72;

/** The strap that holds the bracelet, on the left: where it lies, and half of its width and height. */
export const STRAP = { from: WRIST + 28, to: WRIST + 58, round: [29.6, 36] } as const;

const both = (a: number, b: number, share: number): Hold =>
  share <= 0
    ? [[a, 1]]
    : share >= 1
      ? [[b, 1]]
      : [
          [a, 1 - share],
          [b, share],
        ];

/** Which bones carry the skin at that point. */
function carried(z: number): Hold {
  if (z < WRIST + 26) return both(HAND, CUFF, (z - WRIST + 14) / 34);
  // The forearm turns along its own length, and not at the wrist.
  if (z < WRIST + 120) return both(CUFF, MIDDLE, (z - WRIST - 40) / 75);
  if (z < BEND - 56) return both(MIDDLE, FOREARM, (z - WRIST - 122) / 68);
  if (z < BEND) return both(FOREARM, ELBOW, (z - BEND + 44) / 40);
  return both(ELBOW, UPPER_ARM, (z - BEND - 4) / 40);
}

/** What a real arm has under the skin. */
function flesh(z: number, a: number): number {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  let more = 0;
  // The two bones of the wrist, and the one that points out of the elbow.
  more += 3.2 * bump(z - WRIST - 12, 13) * bump(apart(a, -2.45), 0.55);
  more += 1.6 * bump(z - WRIST - 6, 16) * bump(apart(a, 1.9), 0.6);
  more += 7 * bump(z - BEND - 4, 22) * bump(apart(a, -PI / 2), 0.6);
  // The muscle that lifts the hand, on the side of the thumb, and the one that closes it.
  more += 4.5 * bump(z - BEND + 58, 52) * bump(apart(a, 2.2), 0.8);
  more += 3.5 * bump(z - BEND + 72, 48) * bump(apart(a, -0.5), 0.9);
  // One in front of the upper arm, one behind it, and the round of the shoulder.
  more += 6 * bump(z - BEND - 132, 62) * bump(apart(a, PI / 2), 0.85);
  more += 4 * bump(z - BEND - 165, 70) * bump(apart(a, -PI / 2), 0.8);
  // It creases where it bends.
  more += 1.1 * Math.sin((z - BEND) * 0.42) * bump(z - BEND, 34) * Math.max(0, s + 0.35);
  // The ball of the thumb and the edge of the hand.
  more += 8 * bump(z - 14, 27) * bump(apart(a, 0.85), 0.62);
  more += 4.5 * bump(z - 6, 32) * bump(apart(a, -0.75), 0.6);
  // A hollow in the middle of the palm, and four knuckles.
  more -= 2.4 * bump(z + 14, 20) * bump(apart(a, 0), 0.4) * Math.max(0, c);
  return more;
}

function sleeve(skin: Skin, strapped: boolean, look: SuitLook): void {
  const { rubber, neoprene, panel, pipe } = look;
  const rings: Ring[] = [];
  const add = (z: number, rx: number, ry: number, tint: number = neoprene, x = 0, y = 0) => {
    rings.push({ z, rx, ry, tint, x, y, hold: carried(z) });
  };
  // From a round shoulder down over the elbow.
  for (const [up, r] of [
    [44, 1],
    [42, 19],
    [34, 36],
    [20, 47],
    [2, 52.5],
    [-22, 53],
    [-46, 50.5],
  ] as const)
    add(TOP + up, r * 0.97, r * 1.03);
  for (const [up, rx, ry] of [
    [222, 47.5, 49],
    [192, 46, 47.5],
    [162, 45, 46.5],
    [132, 44, 45.5],
    [104, 42.5, 44.5],
    [80, 41, 43.5],
    [58, 40, 43],
    [44, 39.5, 42.5],
    [33, 39.5, 42.5],
    [24, 40, 42.5],
    [16, 40.5, 42.5],
    [8, 41, 42.5],
    [0, 41.5, 42.5],
    [-8, 41.5, 42.5],
    [-16, 41.5, 42],
    [-25, 41.5, 41.5],
    [-36, 41, 41],
    [-50, 40.5, 40.5],
    [-68, 39.5, 40],
    [-88, 37.5, 39],
    [-108, 35, 37.5],
    [-128, 32.5, 36],
    [-150, 30, 34.5],
    [-172, 28, 33],
  ] as const)
    add(BEND + up, rx, ry);
  // The glove: a rolled edge, and then as close as a second skin.
  add(GLOVE + 3, 27.6, 32.8);
  add(GLOVE + 2.6, 30, 35.2, rubber);
  add(GLOVE - 1, 30.8, 36, rubber);
  add(GLOVE - 5, 30.4, 35.6, pipe);
  add(GLOVE - 8, 29.4, 34.7);
  if (strapped) {
    // The strap of the bracelet.
    const [wide, high] = STRAP.round;
    add(STRAP.to + 0.5, wide - 3, high - 3);
    add(STRAP.to, wide - 0.8, high - 0.8, rubber);
    add(STRAP.to - 1.5, wide, high, rubber);
    add(STRAP.from + 1.5, wide, high, rubber);
    add(STRAP.from, wide - 0.8, high - 0.8, rubber);
    add(STRAP.from - 0.5, wide - 4, high - 3.4);
  } else {
    add(WRIST + 52, 27.6, 33.4);
    add(WRIST + 36, 26, 32.4);
  }
  for (const [up, rx, ry, x, y] of [
    [20, 24.8, 31.8, 0, 0],
    [10, 24, 31.6, 0, 0],
    [0, 23.4, 32, 0, 0],
    [-10, 22.8, 33.2, -0.5, 0],
    [-22, 22, 36, -1, 0],
    [-36, 21, 39, -1.5, 0.5],
    [-52, 19.6, 41, -2, 1],
    [-68, 18.2, 42.2, -3, 1],
    [-82, 16.4, 42.2, -4, 1],
    [-93, 13.6, 40.6, -4.4, 1],
    [-101, 9.6, 37.5, -4.8, 1],
    [-106, 4.6, 33, -5, 1],
    [-107.5, 0.6, 28, -5, 1],
  ] as const)
    add(WRIST + up, rx, ry, neoprene, x, y);

  const inside = (z: number) =>
    (z > GLOVE - 8 && z < GLOVE + 2.8) || (strapped && z > STRAP.from - 0.2 && z < STRAP.to + 0.2);
  const panels: Panel[] = [
    // One long panel down the outside of the arm, that narrows towards the glove.
    {
      sides: 6,
      tint: panel,
      pipe,
      at: (z) =>
        z > GLOVE
          ? [
              // Under hard pieces it runs along the middle of those.
              -PI + 0.1 + 0.35 * bump(z - BEND, 70) - (look.armour ? 0.34 * bump(z - 205, 46) : 0),
              0.42 + 0.55 * clamp((z - BEND + 90) / 330, 0, 1),
            ]
          : [-PI + 0.1, 0.42 + 0.34 * clamp((WRIST + 8 - z) / 50, 0, 1)],
      under: inside,
    },
    // The inside of the hand is bare rubber, for its grip.
    {
      sides: 6,
      tint: rubber,
      at: (z) => [0.05, 1.12 * Math.sqrt(clamp((WRIST + 6 - z) / 45, 0, 1))],
      under: inside,
    },
  ];
  const on = skin.loft(here, rings, { sides: 26, square: 2.1, panels, swell: flesh });
  if (!look.armour) return;
  // Hard pieces lie where the arm does not bend: on its outside, and on the back of the hand.
  const over = armour(skin, look);
  const back = -PI + 0.12;
  over.cover(
    { on, from: TOP + 26, to: BEND + 212, at: (z) => [back, 1.12 - 0.3 * bump(z - TOP - 26, 40)] },
    false,
  );
  over.cover({ on, from: BEND + 200, to: BEND + 52, at: () => [back, 0.95] }, false);
  over.joint({ on, z: BEND + 2, angle: -PI / 2 - 0.25, long: 24, half: 0.62 });
  over.cover(
    {
      ...{ on, from: BEND - 44, to: GLOVE + 13 },
      // Round to the side of the thumb, which is the one that they see themselves.
      at: (z) => [back - 0.36, 0.9 + 0.24 * clamp((z - GLOVE) / 120, 0, 1)],
    },
    false,
  );
  // Whoever holds something up in front of them looks at the inside of that arm.
  over.cover({ on, from: BEND - 62, to: GLOVE + 15, at: () => [0.86, 0.68] }, false);
  over.cover({ on, from: WRIST - 6, to: -33, at: () => [-PI, 0.82] }, true);
}

/** One finger or thumb, straight along its own -z, bending towards its +x. */
function digit(
  skin: Skin,
  place: Matrix4,
  root: number,
  first: number,
  long: readonly [number, number, number],
  thick: number,
  /** How much wider it starts, in the flesh of the hand. */
  deep: number,
  look: SuitLook,
): void {
  const { rubber, neoprene, print } = look;
  const [a, b, c] = long;
  const ends = [0, a, a + b, a + b + c] as const;
  const at = (s: number): Hold => {
    // Each joint is shared over a few millimetres to either side of it.
    const soft = 8;
    for (const i of [0, 1, 2] as const) {
      const away = s - ends[i];
      if (Math.abs(away) >= soft) continue;
      const share = 0.5 + away / (2 * soft);
      return [
        [i ? first + i - 1 : root, 1 - share],
        [first + i, share],
      ];
    }
    return [[s < 0 ? root : s < a ? first : s < a + b ? first + 1 : first + 2, 1]];
  };
  const tip = ends[3];
  const rows = (
    [
      [-16, 0.5 + deep, neoprene],
      [-9, 0.92 + deep, neoprene],
      [-2, 1.05 + deep * 0.6, neoprene],
      [6, 1.05 + deep * 0.3, neoprene],
      [a * 0.5, 0.98, neoprene],
      [a - 7, 1.01, print],
      [a, 1.03, print],
      [a + 6, 0.98, neoprene],
      [a + b * 0.55, 0.92, neoprene],
      [a + b - 5, 0.94, print],
      [a + b, 0.95, print],
      [a + b + 5, 0.91, neoprene],
      [tip - 10, 0.87, rubber],
      [tip - 5, 0.76, rubber],
      [tip - 1.8, 0.5, rubber],
      [tip, 0, rubber],
    ] as const
  ).map(([s, r, tint]) => ({ z: -s, rx: thick * r * 0.94, ry: thick * r, tint, hold: at(s) }));
  const on = skin.loft(place, rows, {
    sides: 12,
    panels: [{ sides: 5, tint: rubber, at: () => [0, 1.15] }],
  });
  if (!look.armour) return;
  const over = armour(skin, look);
  over.knuckle({ on, z: 1 - deep * 14, angle: PI, long: 7.5, half: 0.95 });
  const back = () => [PI, 0.95] as const;
  over.bone({ on, from: -11, to: -a + 8, at: back });
  over.bone({ on, from: -a - 7, to: -a - b + 6, at: back });
}

function thumbFrame(): Quaternion {
  const back = thumbWay.clone().negate();
  const bend = thumbBend.clone().addScaledVector(back, -thumbBend.dot(back)).normalize();
  const up = new Vector3().crossVectors(back, bend);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(bend, up, back));
}
/** How the thumb lies when it is open, written for the left. */
export const openThumb = thumbFrame();

/** A frame written for the left, as it is on this side. */
export function mirrored(turn: Quaternion, side: -1 | 1): Quaternion {
  return side < 0 ? turn : turn.set(turn.x, -turn.y, -turn.z, turn.w);
}

export interface ArmModel {
  readonly mesh: SkinnedMesh;
  readonly bones: readonly Bone[];
  /** The middle of the palm: fingers along -Z, thumb up. */
  readonly palm: Object3D;
  /** The cuff, in the same space as the palm of a straight wrist. */
  readonly cuff: Object3D;
}

/** The joints that hang on no other. */
export const FREE = [UPPER_ARM, ELBOW, FOREARM, MIDDLE, CUFF, HAND] as const;

/** Each finger and then the thumb: its first joint, where it starts, and the way that it points. */
const straight = new Quaternion();
const rays = [
  ...digits.map((one, i) => ({ ...one, first: FINGERS[i] ?? 0, turn: straight, deep: 0 })),
  { ...thumb, first: THUMB, turn: openThumb, deep: 0.3 },
];

/** What an arm of that suit looks like, for the joints of an `armModel` on that side. */
export function armShape(side: -1 | 1, look: SuitLook): BufferGeometry {
  const skin = new Skin(side);
  sleeve(skin, side < 0, look);
  for (const { at, long, thick, first, turn, deep } of rays) {
    const start = new Vector3(...at).divideScalar(1000);
    const place = new Matrix4().compose(start, turn, new Vector3(1, 1, 1));
    digit(skin, place, HAND, first, long, thick, deep, look);
  }
  return skin.build();
}

/**
 * An arm of the suit, from the shoulder to the fingertips. The joints as far as the hand each stand
 * free, and are put where they belong by whoever poses them. The fingers hang on the
 * hand.
 */
export function armModel(side: -1 | 1, material: Material): ArmModel {
  const x = -side;
  const bones = Array.from({ length: JOINTS }, () => new Bone());
  const bone = (i: number) => {
    const found = bones[i];
    if (!found) throw new Error('No such joint');
    return found;
  };
  const root = new Object3D();
  for (const i of FREE) root.add(bone(i));
  bone(UPPER_ARM).position.z = PALM + FORE + UPPER;
  bone(FOREARM).position.z = bone(ELBOW).position.z = PALM + FORE;
  bone(MIDDLE).position.z = PALM + FORE / 2;
  bone(CUFF).position.z = bone(HAND).position.z = PALM;
  for (const { first, at, long, turn } of rays) {
    const [px, py, pz] = at;
    const start = bone(first);
    start.position.set((px / 1000) * x, py / 1000, pz / 1000 - PALM);
    start.quaternion.copy(mirrored(turn.clone(), side));
    bone(HAND).add(start);
    for (const i of [1, 2] as const) {
      bone(first + i).position.z = -(long[i - 1] ?? 0) / 1000;
      bone(first + i - 1).add(bone(first + i));
    }
  }

  root.updateMatrixWorld(true);
  const mesh = new SkinnedMesh(armShape(side, plainSuit), material);
  mesh.name = side < 0 ? 'left-arm' : 'right-arm';
  mesh.bind(new Skeleton(bones), new Matrix4());
  mesh.frustumCulled = false;
  const middle = new Object3D();
  middle.position.z = -PALM;
  bone(HAND).add(middle);
  const cuff = new Object3D();
  cuff.position.z = -PALM;
  bone(CUFF).add(cuff);
  return { mesh, bones, palm: middle, cuff };
}
