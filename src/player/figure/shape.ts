import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import {
  CHEST,
  HEAD,
  HIPS,
  NECK,
  NECK_AT,
  neckHold,
  WAIST,
  type SuitLook,
  type Vec3,
} from '../../contracts';
import { armBones, armShape } from '../arm-model';
import { armour } from '../armour';
import { ANKLE, legShape, SHIN as LOW_LEG, THIGH as UP_LEG } from '../legs';
import { apart, bump, Skin, type Hold, type Panel, type Ring } from '../skin';
import { clamp, smooth } from '../springs';

/**
 * The explorer from outside: the arms and the legs that they see themselves, on a trunk and a neck
 * that bend. All of it is one skin on one set of joints, so that a mirror has one thing to draw.
 */

/** Their legs are drawn a little short for whoever looks down at them. */
const LONGER = 1.04;
/** Metres from the hip to the knee, on to the ankle, and from there to the ground. */
export const THIGH = UP_LEG * LONGER;
export const SHIN = LOW_LEG * LONGER;
export { ANKLE };
/** Where things are in somebody who stands upright, from between their eyes. Mirrored on the left. */
export const HIP: Vec3 = [0.1, -0.72, 0.125];
export const MIDDLE: Vec3 = [0, HIP[1], HIP[2]];
export const LOINS: Vec3 = [0, -0.575, 0.12];
/** The root of the neck, on which the chest and the shoulders hang. */
export const NAPE: Vec3 = [0, -0.21, 0.12];
export const COLLAR: Vec3 = [0.035, -0.255, 0.09];
export const SHOULDER: Vec3 = [0.182, -0.273, 0.12];
/** The ball of the foot, from its ankle, and the middle of its sole from there. */
export const BALL: Vec3 = [0, -ANKLE, -0.1];
export const SOLE: Vec3 = [0, -ANKLE, -0.044];

/** Joints of an arm, as in `ArmJoints`, and of a leg: thigh, shin, foot and toes. */
const [ARMS, LEGS] = [21, 4];
const TRUNK = HEAD + 1;
export const collarOf = (i: 0 | 1): number => TRUNK + i;
export const armOf = (i: 0 | 1): number => TRUNK + 2 + i * ARMS;
export const legOf = (i: 0 | 1): number => TRUNK + 2 + 2 * ARMS + i * LEGS;
export const JOINTS = TRUNK + 2 + 2 * ARMS + 2 * LEGS;

const sides = [-1, 1] as const;
const FRONT = Math.PI / 2;
/** Millimetres from between the eyes, back to the middle of the body. */
const BACK = 122;
/** How finely their hands are drawn, in millimetres. Nobody comes closer than twice their arm. */
const HAND = 7;

/** Where every joint is while the skin is drawn. */
export function restingBones(): { readonly bones: readonly Bone[]; readonly unbent: Matrix4[] } {
  const bones = Array.from({ length: JOINTS }, () => new Bone());
  const put = (i: number, [x, y, z]: Vec3, side = 1) => {
    bones[i]?.position.set(x * side, y, z);
  };
  put(HIPS, MIDDLE);
  put(WAIST, LOINS);
  put(CHEST, NAPE);
  put(NECK, NECK_AT);
  put(HEAD, [0, 0, 0]);
  for (const i of [0, 1] as const) {
    const side = sides[i];
    put(collarOf(i), COLLAR, side);
    for (const [n, bone] of armBones(side).entries()) bones[armOf(i) + n] = bone;
    const [x, y, z] = HIP;
    const leg = legOf(i);
    put(leg, HIP, side);
    put(leg + 1, [x, y - THIGH, z], side);
    put(leg + 2, [x, y - THIGH - SHIN, z], side);
    put(leg + 3, [x + BALL[0], y - THIGH - SHIN + BALL[1], z + BALL[2]], side);
  }
  for (const bone of bones) bone.updateMatrixWorld(true);
  return { bones, unbent: bones.map(({ matrixWorld }) => matrixWorld.clone().invert()) };
}

/** What carries the trunk at a point of it. */
function carries(x: number, y: number): Hold {
  const chest = smooth((y + 0.6) / 0.13);
  const hips = smooth((-0.56 - y) / 0.12);
  const side = Math.abs(x);
  const i = x > 0 ? 1 : 0;
  const collar = 0.92 * smooth((side - 0.05) / 0.1) * smooth((y + 0.38) / 0.09);
  // The skin over the hips goes along with the legs, or they would come out of it.
  const thigh = 0.62 * smooth((-0.735 - y) / 0.09) * smooth((side - 0.012) / 0.06);
  const all: [number, number][] = [
    [CHEST, chest * (1 - collar)],
    [collarOf(i), chest * collar],
    [WAIST, Math.max(0, 1 - chest - hips)],
    [HIPS, hips * (1 - thigh)],
    [legOf(i), hips * thigh],
  ];
  return all.filter(([, share]) => share > 0.001).slice(0, 4);
}
/** And their neck, up to the head. */
function bears(y: number): Hold {
  const low = smooth((-0.155 - y) / 0.05);
  return low <= 0
    ? neckHold(y)
    : [
        ...neckHold(y).map(([bone, share]): [number, number] => [bone, share * (1 - low)]),
        [CHEST, low],
      ];
}

/** What the trunk of a diver has under the suit. */
function flesh(z: number, a: number): number {
  let more = 0;
  for (const side of [-1, 1]) {
    // The chest, the blades of the shoulders, the muscles down the back, the hips and the seat.
    more += 12 * bump(z + 372, 58) * bump(apart(a, FRONT + side * 0.6), 0.5);
    more += 9 * bump(z + 350, 72) * bump(apart(a, -FRONT + side * 0.66), 0.46);
    more += 5 * bump(z + 560, 110) * bump(apart(a, -FRONT + side * 0.36), 0.26);
    more += 6 * bump(z + 715, 60) * bump(apart(a, side > 0 ? 0 : Math.PI), 0.7);
    more += 14 * bump(z + 752, 60) * bump(apart(a, -FRONT + side * 0.52), 0.5);
  }
  // Down the middle of the chest and of the back.
  more -= 4 * bump(z + 470, 130) * bump(apart(a, FRONT), 0.16);
  more -= 8 * bump(z + 480, 190) * bump(apart(a, -FRONT), 0.18);
  return more;
}

const none: Hold = [[CHEST, 1]];
/** The trunk from the root of the neck down. */
function trunk(skin: Skin, look: SuitLook, bare: boolean): void {
  const { rubber, neoprene, panel, pipe, metal } = look;
  const upright = new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0, BACK / 1000);
  type Row = readonly [z: number, rx: number, ry: number, ahead?: number, tint?: number];
  const rows = (list: readonly Row[]) =>
    list.map(([z, rx, ry, y = 0, tint = neoprene]): Ring => ({ z, rx, ry, y, tint, hold: none }));
  const wide = (z: number) => 0.2 + 0.4 * clamp((-300 - z) / 200, 0, 1);
  const sided = (middle: number): Panel => ({
    ...{ sides: 5, tint: panel, pipe },
    at: (z) => [middle, wide(z)],
    under: (z) => z > -318 || z < -772,
  });
  const strap = (middle: number, side: number): Panel => ({
    ...{ sides: 2, tint: rubber, lift: 4 },
    at: (z) => [middle - side * (0.44 + 0.14 * clamp((z + 700) / 400, 0, 1)), 0.12],
    under: (z) => z > -262 || z < -668,
  });
  const zip: Panel = {
    ...{ sides: 2, tint: rubber, lift: 1.6 },
    at: () => [FRONT, 0.045],
    under: (z) => z > -240 || z < -662,
  };
  const panels = [
    sided(-Math.PI),
    strap(-FRONT, 1),
    strap(-FRONT, -1),
    sided(0),
    strap(FRONT, 1),
    zip,
    strap(FRONT, -1),
  ].sort((a, b) => a.at(-500)[0] - b.at(-500)[0]);

  const collar: readonly Row[] = bare
    ? [
        // It stands open round their neck, and goes down inside of itself.
        [-215, 63, 63, 21],
        [-146, 72, 72, 21, rubber],
        [-140, 75, 75, 21, rubber],
        [-146, 78, 78, 20, rubber],
        [-172, 80, 79, 16],
        [-196, 84, 80, 12],
        [-214, 92, 80, 8],
      ]
    : [
        [-84, 40, 44, 30],
        [-104, 50, 54, 27],
        [-128, 55, 58, 24],
        [-150, 58, 60, 22],
        [-178, 63, 65, 18],
        [-195, 70, 72, 13],
      ];
  const on = skin.loft(
    upright,
    rows([
      ...(bare ? [] : collar),
      [-209, 88, 77, 8],
      [-219, 116, 80, 3],
      [-230, 147, 83, -2],
      [-244, 173, 86, -5],
      [-262, 188, 91, -7],
      [-288, 192, 98, -6],
      [-318, 189, 105, -4],
      [-346, 181, 110, 0],
      [-380, 173, 112, 2],
      [-420, 167, 110, 3],
      [-462, 160, 106, 4],
      [-505, 152, 101, 6],
      [-545, 147, 97, 8],
      [-585, 146, 96, 8],
      [-625, 150, 98, 7],
      [-662, 157, 101, 5],
      // A webbing belt, with nothing on it that could catch.
      [-668, 158, 102, 4],
      [-669, 163, 107, 4, rubber],
      [-705, 169, 110, 3, rubber],
      [-706, 166, 103, 3],
      [-735, 172, 100, 1],
      [-765, 166, 88, 0],
      [-790, 144, 72, 0],
      [-812, 108, 58, 0],
      [-830, 62, 42, 0],
      [-846, 8, 8, 0],
    ]),
    { sides: 36, square: 2.2, panels, swell: flesh },
  );
  if (bare) {
    // The ring of the collar goes round on its own, with its back higher than its front.
    const rings = rows(collar);
    skin.loft(upright, rings, { sides: 28 });
  }

  const over = armour(skin, look);
  for (const side of sides) {
    over.cover({ on, from: -302, to: -424, at: () => [FRONT + side * 1.02, 0.3] }, false);
    over.cover({ on, from: -440, to: -644, at: () => [FRONT + side * 0.98, 0.3] }, false);
  }
  const place = (x: number, y: number, z: number) =>
    new Matrix4().makeTranslation(x / 1000, y / 1000, z / 1000);
  // The pull of the zip, and the buckle.
  for (const [y, z, w, h, tint] of [
    [-318, 12, 6, 13, pipe],
    [-687, 9, 27, 17, metal],
  ] as const)
    skin.loft(
      place(0, y, z),
      [
        [8, w, h],
        [-3, w, h],
        [-6, w * 0.86, h * 0.8],
        [-6.2, 0.2, 0.2],
      ].map(([at = 0, rx = 0, ry = 0]) => ({ z: at, rx, ry, tint, hold: none })),
      { sides: 12, square: 4 },
    );
  // Two slim cylinders to breathe from, side by side on a plate, with a valve on top of each.
  const [low, high] = [-655, -268];
  const down = new Matrix4().makeRotationX(-Math.PI / 2 + 0.035);
  for (const side of sides)
    skin.loft(
      place(side * 56, 0, BACK + 158).multiply(down),
      (
        [
          [high + 34, 11, rubber],
          [high + 33, 17, rubber],
          [high + 16, 17, rubber],
          [high + 15, 13, metal],
          [high + 4, 15, metal],
          [high - 6, 34, panel],
          [high - 24, 48, panel],
          [high - 46, 53, panel],
          [high - 110, 53, rubber],
          [high - 111, 56, rubber],
          [high - 138, 56, rubber],
          [high - 139, 53, panel],
          [low + 110, 53, rubber],
          [low + 109, 56, rubber],
          [low + 82, 56, rubber],
          [low + 81, 53, panel],
          [low + 28, 52, panel],
          [low + 8, 42, panel],
          [low, 22, panel],
          [low - 1, 2, panel],
        ] as const
      ).map(([z, rx, tint]) => ({ z, rx, tint, hold: none })),
      { sides: 14 },
    );
  skin.loft(
    place(0, 0, BACK + 112).multiply(down),
    [
      [high - 20, 40, 8],
      [high - 30, 62, 14],
      [low + 40, 62, 14],
      [low + 30, 40, 8],
      [low + 29, 2, 2],
    ].map(([z = 0, rx = 0, ry = 0]) => ({ z, rx, ry, tint: rubber, hold: none })),
    { sides: 14, square: 5 },
  );
}

/** One part of them, with the number of its first joint in the whole. */
interface Part {
  readonly shape: BufferGeometry;
  readonly hold: (bone: number) => number;
}

function legs(i: 0 | 1, look: SuitLook): Part {
  const shape = legShape(sides[i], look, true);
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  const [index, weight] = [shape.getAttribute('skinIndex'), shape.getAttribute('skinWeight')];
  const heel = -(UP_LEG + LOW_LEG);
  for (let n = 0; n < position.count; n++) {
    const [x, y, z] = [position.getX(n), position.getY(n), position.getZ(n)];
    // The toes bend at the ball of the foot.
    const toes = y < heel - 0.02 ? smooth((-0.078 - z) / 0.045) : 0;
    if (toes > 0) {
      index.setXYZW(n, 2, 3, 0, 0);
      weight.setXYZW(n, 1 - toes, toes, 0, 0);
    }
    const down = y > heel ? y * LONGER : y + heel * (LONGER - 1);
    // Its top is a little slimmer than the hips that it comes out of.
    const slim = 1 - 0.2 * smooth((y + 0.1) / 0.1);
    position.setXYZ(n, x * slim + HIP[0] * sides[i], down + HIP[1], z + HIP[2]);
    normal.setXYZ(n, normal.getX(n), normal.getY(n), normal.getZ(n));
  }
  return { shape, hold: (bone) => legOf(i) + bone };
}

/** All of them in one skin. `head` is whatever they have there, drawn from between the eyes. */
export function figureShape(look: SuitLook, head: BufferGeometry | null, bare: boolean) {
  const skin = new Skin(-1, 0.5);
  trunk(skin, look, bare);
  const body = skin.build();
  const [at, bones, shares] = (['position', 'skinIndex', 'skinWeight'] as const).map((name) =>
    body.getAttribute(name),
  );
  if (!at || !bones || !shares) throw new Error('No skin');
  for (let n = 0; n < at.count; n++) {
    const [x, y, z] = [at.getX(n), at.getY(n), at.getZ(n)];
    // What is on their back does not bend with it.
    const hold: Hold = z > BACK / 1000 + 0.128 ? none : y > -0.212 ? bears(y) : carries(x, y);
    for (let k = 0; k < 4; k++) {
      bones.setComponent(n, k, hold[k]?.[0] ?? 0);
      shares.setComponent(n, k, hold[k]?.[1] ?? 0);
    }
    if (bare && y > -0.21 && Math.hypot(x, z - 0.1) < 0.09) {
      const back = clamp((z - 0.1) / 0.075, -1, 1);
      at.setY(n, y - 0.004 + 0.01 * back * smooth((y + 0.2) / 0.05));
    }
  }
  const parts: Part[] = [{ shape: body, hold: (bone) => bone }];
  if (head) parts.push({ shape: head, hold: () => HEAD });
  for (const i of [0, 1] as const) {
    parts.push({ shape: armShape(sides[i], look, HAND), hold: (bone) => armOf(i) + bone });
    parts.push(legs(i, look));
  }
  const whole = joined(parts);
  for (const { shape } of parts) if (shape !== head) shape.dispose();
  return whole;
}

function joined(parts: readonly Part[]): BufferGeometry {
  const many = parts.reduce((sum, { shape }) => sum + shape.getAttribute('position').count, 0);
  const [at, out, tint] = [0, 0, 0].map(() => new Float32Array(many * 3));
  const bones = new Uint16Array(many * 4);
  const shares = new Float32Array(many * 4);
  const index: number[] = [];
  let from = 0;
  for (const { shape, hold } of parts) {
    const { count } = shape.getAttribute('position');
    at?.set(shape.getAttribute('position').array, from * 3);
    out?.set(shape.getAttribute('normal').array, from * 3);
    tint?.set(shape.getAttribute('color').array, from * 3);
    const [on, share] = [shape.attributes['skinIndex'], shape.attributes['skinWeight']];
    for (let n = 0; n < count; n++)
      for (let k = 0; k < 4; k++) {
        const much = share ? share.getComponent(n, k) : Number(!k);
        shares[(from + n) * 4 + k] = much;
        bones[(from + n) * 4 + k] = much ? hold(on?.getComponent(n, k) ?? 0) : 0;
      }
    const { index: faces } = shape;
    const corners = faces?.count ?? count;
    for (let n = 0; n < corners; n++) index.push(from + (faces ? faces.getX(n) : n));
    from += count;
  }
  const whole = new BufferGeometry();
  whole.setAttribute('position', new Float32BufferAttribute(at ?? [], 3));
  whole.setAttribute('normal', new Float32BufferAttribute(out ?? [], 3));
  whole.setAttribute('color', new Float32BufferAttribute(tint ?? [], 3));
  whole.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  whole.setAttribute('skinWeight', new Float32BufferAttribute(shares, 4));
  whole.setIndex(index);
  return whole;
}

export const vec = ([x, y, z]: Vec3 | readonly [number, number, number], side = 1): Vector3 =>
  new Vector3(x * side, y, z);
