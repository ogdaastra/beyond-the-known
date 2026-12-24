import {
  Bone,
  Matrix4,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type Material,
} from 'three';
import { Skin, suit, type Hold, type Ring } from './skin';

/** Metres from the shoulder to the elbow, from there to the wrist, and on to the middle of the palm. */
export const UPPER = 0.29;
export const FORE = 0.231;
export const PALM = 0.052;

const { gasket, liner, weave, deep, enamel, lip, copper, orange } = suit;

export const UPPER_ARM = 0;
export const FOREARM = 1;
export const CUFF = 2;
export const HAND = 3;
/** The first of three joints of a finger, index first, and of the thumb. */
export const FINGERS = [4, 7, 10, 13] as const;
export const THUMB = 16;
const JOINTS = 19;

/** Where each finger starts from the middle of the palm, and the length of its three bones. */
const digits = [
  { at: [-6, 37, -44], long: [42, 27, 23], thick: 12.9 },
  { at: [-8, 12.5, -48], long: [46, 30, 24], thick: 13.3 },
  { at: [-7, -12, -45], long: [43, 28, 23], thick: 12.9 },
  { at: [-4, -35, -39], long: [34, 22, 20], thick: 11.6 },
] as const;
const thumb = { at: [9, 28, 12], long: [47, 35, 29], thick: 15.5 } as const;
/** The way an open thumb points, and the way that it bends. */
const thumbWay = new Vector3(0.36, 0.6, -0.71).normalize();
const thumbBend = new Vector3(0.75, -0.62, -0.15);

const here = new Matrix4();

function sleeve(skin: Skin): void {
  const cuff: Hold = [[CUFF, 1]];
  const hand: Hold = [[HAND, 1]];
  const wrist = (share: number): Hold => [
    [CUFF, 1 - share],
    [HAND, share],
  ];
  /** The forearm turns along its own length, and not at the wrist. */
  const along = (z: number): Hold => {
    const share = Math.max(0, Math.min(1, (z - 150) / 105));
    return [
      [CUFF, 1 - share],
      [FOREARM, share],
    ];
  };
  const rings: Ring[] = [];
  const ring = (z: number, rx: number, ry: number, tint: number, hold: Hold) => {
    rings.push({ z, rx, ry, tint, hold });
  };
  // From the elbow to the wrist.
  const folds = [
    [283, 60, 61, deep],
    [270, 61, 62, weave],
    [262, 58.5, 59.5, deep],
    [252, 59.5, 60.5, weave],
    [243, 57, 58, deep],
    [233, 58, 59, weave],
    [210, 57, 58, weave],
    [190, 55.5, 56.5, weave],
    [176, 54, 55, weave],
    [170, 52, 53, deep],
    [165, 53, 54, weave],
    [152, 49, 50, weave],
    [147, 46, 48, liner],
    [143, 46, 48, gasket],
  ] as const;
  for (const [z, rx, ry, tint] of folds) ring(z, rx, ry, tint, along(z));
  const bands = [
    [142.5, 49, 51, gasket],
    [140, 50, 52.5, orange],
    [131, 50, 52.5, orange],
    [130.6, 50.5, 53, lip],
    [127, 50, 52.5, lip],
    [126.6, 47.5, 50, enamel],
    [92, 46, 49, enamel],
    [91.6, 48, 50.5, lip],
    [87, 47.5, 50, lip],
    [86.6, 45.5, 48.5, orange],
    [80, 44.5, 48, orange],
    [79.6, 45, 48, enamel],
    [71, 43, 46.5, enamel],
    [67, 40, 44, lip],
    [66.6, 36, 41, gasket],
  ] as const;
  for (const [z, rx, ry, tint] of bands) ring(z, rx, ry, tint, cuff);
  // Bellows, which fold when the hand bends.
  const bellows = [
    [63, 33, 39, 0],
    [60, 36, 42, 0.1],
    [57, 32.5, 39, 0.22],
    [54, 35, 41.5, 0.4],
    [51, 31.5, 38.5, 0.58],
    [48, 34, 41, 0.76],
    [45, 30.5, 38, 0.9],
    [42, 31.5, 40, 1],
  ] as const;
  for (const [i, [z, rx, ry, share]] of bellows.entries())
    ring(z, rx, ry, i % 2 ? liner : gasket, wrist(share));
  ring(39, 31, 40, lip, hand);
  ring(35, 31, 40.5, lip, hand);
  ring(34.6, 29, 39, weave, hand);
  skin.loft(here, rings, 28, 2.15);

  // Slots all the way round the cuff.
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.5) / 22) * Math.PI * 2;
    const turn = new Matrix4().makeRotationZ(a + Math.PI);
    const r = 47 + 2.6 * Math.sin(a) ** 2;
    skin.plate(turn, [-r + 1.5, 0, 109], [2.6, 6, 25], i % 5 ? liner : orange, cuff, 0.8);
  }
  // A guard along the outside of the forearm.
  skin.plate(here, [-50, 0, 197], [9, 46, 74], enamel, along(190), 3);
  skin.plate(here, [-58, 0, 224], [3.4, 30, 8], orange, along(190), 1);
  for (const y of [-13, 13]) skin.plate(here, [-58, y, 190], [3, 6, 44], lip, along(190), 1);
}

function upperArm(skin: Skin): void {
  const place = new Matrix4().makeTranslation(0, 0, PALM + FORE);
  const fore: Hold = [[FOREARM, 1]];
  const upper: Hold = [[UPPER_ARM, 1]];
  // The joint itself is a ball, so nothing opens however far it bends.
  const ball: Ring[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    ball.push({ z: 61 * Math.cos(a), rx: Math.max(0.5, 61 * Math.sin(a)), tint: deep, hold: fore });
  }
  skin.loft(place, ball, 24);
  const long = UPPER * 1000;
  const rings: Ring[] = (
    [
      [long, 82, weave],
      [long - 60, 79, weave],
      [170, 75, weave],
      [166, 78, gasket],
      [156, 78, gasket],
      [152, 74, weave],
      [120, 71, weave],
      [108, 72.5, deep],
      [96, 69, weave],
      [70, 67, weave],
      [58, 68.5, deep],
      [46, 65, weave],
      [22, 63.5, weave],
      [18, 66.5, lip],
      [8, 66.5, lip],
      [5, 62, gasket],
      [-12, 57, gasket],
    ] as const
  ).map(([z, rx, tint]) => ({ z, rx, tint, hold: upper }));
  skin.loft(place, rings, 26);
  // A pad over the point of the elbow, on the side away from the way that it bends.
  const pad = new Matrix4().makeRotationZ(Math.PI / 2).premultiply(place);
  skin.plate(pad, [-50, 0, 0], [18, 50, 56], enamel, fore, 7);
  skin.plate(pad, [-66, 0, 0], [5, 20, 34], orange, fore, 2);
}

function palm(skin: Skin): void {
  const hold: Hold = [[HAND, 1]];
  const rings: Ring[] = (
    [
      [35, 29, 38, -1, 0, deep],
      [24, 28, 41, -1, 0.5, weave],
      [8, 26.5, 46.5, -1, 1, weave],
      [-14, 24.5, 49.5, -2, 1, weave],
      [-32, 22, 50, -4, 1, weave],
      [-43, 18.5, 48, -5.5, 1, deep],
      [-50, 11, 42, -6.5, 1, deep],
      [-53, 1, 29, -7, 1, gasket],
    ] as const
  ).map(([z, rx, ry, x, y, tint]) => ({ z, rx, ry, x, y, tint, hold }));
  skin.loft(here, rings, 22, 2.7);
  // The back of the hand, under one large plate with rails either side.
  skin.plate(here, [-22, 1, -5], [9.5, 72, 52], liner, hold, 3);
  skin.plate(here, [-30, 3, -6], [6.5, 50, 38], enamel, hold, 2.4);
  skin.plate(here, [-35.5, 13, -6], [2.6, 6, 27], copper, hold, 0.8);
  for (const y of [-29, 33]) skin.plate(here, [-28, y, -6], [5, 5, 50], gasket, hold, 1);
  // A soft pad in the palm.
  const over = new Matrix4().makeRotationZ(Math.PI);
  skin.plate(over, [-19.5, -1, -14], [7, 68, 46], gasket, hold, 3);
}

/** One finger or thumb, straight along its own -z, bending towards its +x. */
function digit(
  skin: Skin,
  place: Matrix4,
  root: number,
  first: number,
  long: readonly [number, number, number],
  thick: number,
  accent: number,
): void {
  const [a, b, c] = long;
  const ends = [0, a, a + b, a + b + c] as const;
  const at = (s: number): Hold => {
    // Each joint is shared over a few millimetres to either side of it.
    const soft = 6;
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
      [-9, 0.86, gasket],
      [-5, 0.98, gasket],
      [0, 1.04, liner],
      [5, 1.0, gasket],
      [8, 1.03, weave],
      [a - 10, 0.96, weave],
      [a - 7, 0.99, gasket],
      [a, 1.0, liner],
      [a + 5, 0.93, gasket],
      [a + 7, 0.95, weave],
      [a + b - 9, 0.89, weave],
      [a + b - 6, 0.91, gasket],
      [a + b, 0.92, liner],
      [a + b + 4, 0.86, gasket],
      [a + b + 5, 0.9, liner],
      [tip - 9, 0.84, liner],
      [tip - 4.5, 0.7, gasket],
      [tip - 1.6, 0.46, gasket],
      [tip, 0.05, gasket],
    ] as const
  ).map(([s, r, tint]) => ({ z: -s, rx: thick * r * 0.96, ry: thick * r, tint, hold: at(s) }));
  skin.loft(place, rows, 14);
  // Plates over the first two bones.
  const back = -thick * 0.72;
  skin.plate(place, [back, 0, -a * 0.5], [5.4, thick * 1.3, a * 0.5], accent, [[first, 1]], 1.6);
  skin.plate(
    place,
    [back * 0.92, 0, -a - b * 0.52],
    [4.8, thick * 1.16, b * 0.44],
    lip,
    [[first + 1, 1]],
    1.4,
  );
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

/**
 * An arm of the suit, from the shoulder to the fingertips. The shoulder, the elbow, the cuff and the
 * hand each stand free, and are put where they belong by whoever poses them. The fingers hang on the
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
  root.add(bone(UPPER_ARM), bone(FOREARM), bone(CUFF), bone(HAND));
  bone(UPPER_ARM).position.z = PALM + FORE + UPPER;
  bone(FOREARM).position.z = PALM + FORE;
  bone(CUFF).position.z = bone(HAND).position.z = PALM;
  const skin = new Skin(side);
  sleeve(skin);
  upperArm(skin);
  palm(skin);
  const chain = (
    first: number,
    [px, py, pz]: readonly [number, number, number],
    long: readonly [number, number, number],
    turn: Quaternion,
  ) => {
    const start = bone(first);
    start.position.set((px / 1000) * x, py / 1000, pz / 1000 - PALM);
    start.quaternion.copy(mirrored(turn.clone(), side));
    bone(HAND).add(start);
    for (const i of [1, 2] as const) {
      bone(first + i).position.z = -(long[i - 1] ?? 0) / 1000;
      bone(first + i - 1).add(bone(first + i));
    }
    return new Matrix4().compose(
      new Vector3(px / 1000, py / 1000, pz / 1000),
      turn,
      new Vector3(1, 1, 1),
    );
  };
  const straight = new Quaternion();
  for (const [i, { at, long, thick }] of digits.entries()) {
    const first = FINGERS[i] ?? 0;
    digit(skin, chain(first, at, long, straight), HAND, first, long, thick, i ? enamel : orange);
  }
  digit(
    skin,
    chain(THUMB, thumb.at, thumb.long, openThumb),
    HAND,
    THUMB,
    thumb.long,
    thumb.thick,
    enamel,
  );

  root.updateMatrixWorld(true);
  const mesh = new SkinnedMesh(skin.build(), material);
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
