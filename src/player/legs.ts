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
import { stepAt, type BodyMotion } from './body';
import { apart, bump, Skin, type Hold, type Panel, type Ring } from './skin';
import { clamp, drift, ease, mix, ramp, smooth, turnTo } from './springs';

/** Metres from the hip to the knee and from there to the ankle, and the height of that. */
export const THIGH = 0.39;
export const SHIN = 0.38;
export const ANKLE = 0.1;
/** The hips, from between the eyes. */
const HIP = new Vector3(0.105, -0.785, 0.15);
/** And of somebody in a seat. */
const SITS = new Vector3(0.11, -0.79, 0.13);
/** How far ahead of the hips a foot comes down. */
const REACH = 0.36;

const here = new Matrix4();
/** A limb is written along Z, and this one hangs along Y. Its front is at a quarter turn. */
const upright = new Matrix4().makeRotationX(-Math.PI / 2);
const FRONT = Math.PI / 2;
/** Millimetres, down from the hip. */
const KNEE = -THIGH * 1000;
const HEEL = -(THIGH + SHIN) * 1000;
const SOLE = HEEL - ANKLE * 1000;

const [HIPS, LOW, FOOT, FIN] = [0, 1, 2, 3] as const;

/** What a real leg has under the skin. */
function flesh(z: number, a: number): number {
  const front = bump(apart(a, FRONT), 0.9);
  const back = bump(apart(a, -FRONT), 0.85);
  let more = 5 * bump(z + 170, 110) * front;
  // The kneecap, the hollow behind it, the calf and the edge of the shin.
  more += 7 * bump(z - KNEE + 4, 30) * bump(apart(a, FRONT), 0.6);
  more -= 4 * bump(z - KNEE, 36) * back;
  more += 11 * bump(z - KNEE + 118, 72) * back;
  more += 2.5 * bump(z - KNEE + 180, 130) * bump(apart(a, FRONT), 0.35);
  more += 1.2 * Math.sin((z - KNEE) * 0.36) * bump(z - KNEE, 42) * back;
  // The two bones of the ankle, and the cord over the heel.
  for (const side of [0, Math.PI]) more += 5 * bump(z - HEEL - 4, 16) * bump(apart(a, side), 0.45);
  more += 4 * bump(z - HEEL - 50, 50) * bump(apart(a, -FRONT), 0.4);
  return more;
}

/**
 * Written for the left: the leg hangs along -Y from the hip at 0, and the toes point along -Z.
 * Somebody who is only seen from outside has no blades to slide out.
 */
export function legShape(side: -1 | 1, look: SuitLook, outside = false): BufferGeometry {
  const { rubber, neoprene, panel, print, pipe } = look;
  const skin = new Skin(side, outside ? 0.5 : 1);
  const share = (z: number): Hold => {
    const k = clamp(0.5 + (KNEE - z) / 100, 0, 1);
    const low = clamp(0.5 + (HEEL + 6 - z) / 40, 0, 1);
    if (low > 0)
      return [
        [LOW, 1 - low],
        [FOOT, low],
      ];
    return [
      [HIPS, 1 - k],
      [LOW, k],
    ];
  };
  const rings: Ring[] = [];
  const add = (z: number, rx: number, ry: number, tint: number = neoprene, y = 0) => {
    rings.push({ z, rx, ry, y, tint, hold: share(z) });
  };
  for (const [z, rx, ry, y] of [
    [66, 30, 34, 0],
    [54, 62, 66, 0],
    [28, 80, 84, 0],
    [-10, 84, 89, 0],
    [-60, 82, 87, 0],
    [-110, 78, 83, 0],
    [-160, 73, 78, 0],
    [-210, 67.5, 72.5, 0],
    [-255, 62.5, 67, 0],
    [-295, 58, 62, 0],
    [-325, 55, 59, 0],
    [-348, 53.5, 57, 0],
    [-366, 53, 56, 0],
    [-382, 52.5, 55.5, 0],
    [-398, 52, 55, 0],
    [-414, 51, 54, 0],
    [-432, 50, 53, -1],
    [-456, 49.5, 53, -3],
    [-490, 50, 54, -6],
    [-530, 49, 53, -7],
    [-575, 45, 49, -5],
    [-620, 40, 44, -2],
    [-660, 36, 40, 0],
  ] as const)
    add(z, rx, ry, neoprene, y);
  // A soft boot, with a rolled edge and a zip that nobody sees.
  add(-676, 35, 39);
  add(-677, 38, 42, rubber);
  add(-684, 39, 43, pipe);
  add(-688, 38, 42, rubber);
  add(-725, 34.5, 39.5, rubber);
  add(-756, 34, 40, rubber);
  add(-782, 36, 44, rubber);
  add(-806, 38, 50, rubber);
  add(-828, 38, 54, rubber);
  const panels: Panel[] = [
    // The same long panel that the arms have, which crosses over to the shin.
    {
      sides: 6,
      tint: panel,
      pipe,
      at: (z) => {
        const down = clamp((z - KNEE) / KNEE, -1, 1);
        const wide = 0.62 - 0.3 * clamp(-z / 660, 0, 1) - 0.1 * bump(z - KNEE, 70);
        return [-Math.PI + 0.05 - 0.28 * down, z < -677 ? 0 : wide];
      },
    },
    // Hard-wearing print over the knee.
    {
      sides: 6,
      tint: print,
      at: (z) => {
        const off = (z - KNEE + 26) / 82;
        return [FRONT, 0.78 * Math.sqrt(Math.max(0, 1 - off * off))];
      },
    },
  ];
  const limb = skin.loft(upright, rings, { sides: 24, panels, swell: flesh });

  // The boot, from the heel to the toes, on a sole of its own.
  const boot: Hold = [[FOOT, 1]];
  const loft = (
    rows: readonly (readonly [z: number, rx: number, ry: number, y: number, tint: number])[],
    square: number,
  ) => {
    return skin.loft(
      here,
      rows.map(([z, rx, ry, y, tint]) => ({ z, rx, ry, y: SOLE + y, tint, hold: boot })),
      { sides: 18, square },
    );
  };
  const instep = loft(
    [
      [82, 4, 8, 42, rubber],
      [79, 20, 24, 42, rubber],
      [68, 31, 36, 46, rubber],
      [44, 37, 44, 52, neoprene],
      [12, 40, 48, 56, neoprene],
      [-24, 42, 43, 51, neoprene],
      [-60, 45, 34, 42, neoprene],
      [-96, 48, 27, 34, neoprene],
      [-128, 48.5, 22, 29, print],
      [-156, 44, 18, 25, print],
      [-176, 33, 14, 21, print],
      [-188, 18, 9, 18, print],
      [-192, 2, 3, 16, print],
    ],
    2.2,
  );
  loft(
    [
      [86, 4, 6, 12, rubber],
      [82, 24, 11, 12, rubber],
      [62, 37, 12, 12, rubber],
      [0, 38, 12, 12, rubber],
      [-60, 46, 12, 12, rubber],
      [-115, 51, 12, 12, rubber],
      [-160, 46, 11, 13, rubber],
      [-186, 28, 9, 15, rubber],
      [-196, 6, 4, 16, rubber],
    ],
    3,
  );
  if (!outside) {
    // A blade for swimming, which slides out from under the toes.
    const blade: Hold = [[FIN, 1]];
    const [low, start] = [-(THIGH + SHIN + ANKLE) * 1000 + 22, -100];
    skin.loft(
      here,
      (
        [
          [60, 40, 6, rubber],
          [55, 54, 13, rubber],
          [-40, 58, 13, rubber],
          [-85, 62, 9, pipe],
          [-96, 64, 7, rubber],
          [-170, 79, 5, rubber],
          [-250, 91, 4, rubber],
          [-320, 98, 3, panel],
          [-372, 95, 2.4, panel],
          [-392, 72, 2, panel],
          [-398, 40, 1, panel],
        ] as const
      ).map(([z, rx, ry, tint]) => ({ z: start + z, rx, ry, y: low, tint, hold: blade })),
      {
        sides: 16,
        // Two stiff rails, one down each edge.
        swell: (z, a) => (z < start - 90 ? 5 * bump(apart(Math.abs(a), 0.45), 0.3) : 0),
      },
    );
  }
  if (look.armour) {
    const over = armour(skin, look);
    const aside = FRONT + 0.62;
    over.cover({ on: limb, from: -96, to: -318, at: () => [aside, 0.72] }, false);
    over.joint({ on: limb, z: KNEE - 2, angle: FRONT, long: 34, half: 0.62 });
    over.cover({ on: limb, from: -462, to: -652, at: () => [FRONT + 0.3, 0.78] }, false);
    over.cover({ on: instep, from: -34, to: -118, at: () => [FRONT, 0.85] }, true);
  }
  return skin.build();
}

function legModel(side: -1 | 1, material: Material) {
  const bones = [new Bone(), new Bone(), new Bone(), new Bone()] as const;
  const [thigh, shin, foot, fin] = bones;
  shin.position.y = -THIGH;
  foot.position.y = -THIGH - SHIN;
  fin.position.set(0, -ANKLE + 0.022, -0.1);
  foot.add(fin);
  foot.name = side < 0 ? 'left-foot' : 'right-foot';
  const root = new Object3D();
  root.add(thigh, shin, foot);
  root.updateMatrixWorld(true);
  const mesh = new SkinnedMesh(legShape(side, plainSuit), material);
  mesh.name = 'leg';
  mesh.bind(new Skeleton([...bones]), new Matrix4());
  mesh.frustumCulled = false;
  root.add(mesh);
  return { root, mesh, bones };
}

export interface LegScene {
  readonly dt: number;
  readonly now: number;
  readonly still: boolean;
  readonly body: BodyMotion;
  /** Metres from the ground to the eyes. */
  readonly height: number;
  readonly yaw: number;
  /** Whether there are fins to slide out for the water. */
  readonly fins: boolean;
  /**
   * Something that they do with a boot of their own accord. It is given where the ankle would be,
   * fills in where it is instead, and returns how much of it is that, from 0 to 1.
   */
  readonly boot?: ((i: 0 | 1, rests: Vector3, out: Vector3) => number) | null;
  /** Radians that they bend over from the hips, which the feet on the ground do not. */
  readonly bends?: number;
}

/** The middle of a sole, with the toes along -Z. */
export interface Sole {
  readonly at: Vector3;
  readonly turn: Quaternion;
}
export interface SeatScene {
  readonly dt: number;
  readonly now: number;
  readonly still: boolean;
  readonly soles: readonly [Sole, Sole];
  /** On their feet, at the wheel of a ship. */
  readonly stands: boolean;
  /** With crossed legs, and a knee out to either side. */
  readonly folded?: boolean;
}

const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);

/** Both legs, which stand, walk and kick. They are only seen by somebody who looks down. */
export class Legs {
  private readonly legs: readonly [ReturnType<typeof legModel>, ReturnType<typeof legModel>];
  /** The way that the body faces, which follows the eyes after a moment. */
  yaw = 0;
  private turning = 0;
  private stepping = 0;
  /** How far they are at something with their boots, and how much of each of these is that. */
  private stamps = 0;
  private readonly planted = [0, 0];
  private air = 0;
  private readonly heading = new Vector3(0, 0, -1);
  private readonly feet = [new Vector3(), new Vector3()] as const;
  private readonly tilt = [0, 0];
  private known = false;
  private readonly target = new Vector3();
  private readonly swum = new Vector3();
  private readonly hip = new Vector3();
  private readonly along = new Vector3();
  private readonly pole = new Vector3();
  private readonly knee = new Vector3();
  private readonly down = new Vector3();
  private readonly back = new Vector3();
  private readonly side = new Vector3();
  private readonly basis = new Matrix4();
  private readonly turn = new Quaternion();

  /** `root` is where the eyes are, and faces the way that the body does. */
  constructor(root: Object3D, [left, right]: readonly [Material, Material]) {
    this.legs = [legModel(-1, left), legModel(1, right)];
    for (const { root: leg } of this.legs) root.add(leg);
  }

  update({ dt, now, still, body, height, yaw, fins, boot, bends = 0 }: LegScene): void {
    const moving = body.pace > 0.15 || body.wet > 0.3 || !!boot;
    if (!this.known || still) this.yaw = yaw;
    this.known = true;
    this.rested = false;
    const off = turnTo(this.yaw, yaw);
    // Somebody who stands still looks round first, and then takes a step to follow.
    if (moving || Math.abs(off) > 0.7) this.turning = 1;
    else if (Math.abs(off) < 0.03) this.turning = 0;
    const move = this.turning * ease(dt, moving ? 12 : 6);
    this.yaw += off * move;
    this.stepping += (Number(this.turning > 0 && !moving) - this.stepping) * ease(dt, 10);
    this.air += (Number(body.mode === 'airborne' && !still) - this.air) * ease(dt, 9);

    const way = this.target.set(body.way[0], 0, -body.way[2]);
    if (body.wet < 0.5 && body.speed > 0.4 && this.course.lengthSq() > 0.01) {
      way.copy(this.course).applyAxisAngle(UP, -this.yaw);
      this.heading.lerp(way.normalize(), ease(dt, 10)).normalize();
    }
    // Nobody stamps with fins on.
    this.stamps += (Number(!!boot) - this.stamps) * ease(dt, 14);
    this.blade(Number(fins) * smooth(body.wet) * (1 - this.stamps));
    const ground = -height;
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const { target, feet, tilt } = this;
      const across = side * (HIP.x + 0.012 - 0.035 * body.run);
      // A foot stands on one spot for as long as it bears the weight.
      const stride = 2 * stepAt(body.speed);
      const bears = clamp((2 * REACH) / stride, 0.15, 0.6);
      const at = (((body.gait + (i ? 0 : 0.5)) % 1) + 1) % 1;
      const on = at < bears;
      const swing = on ? 0 : (at - bears) / (1 - bears);
      const ahead = on ? REACH - at * stride : mix(REACH - bears * stride, REACH, smooth(swing));
      const lift = on ? 0 : Math.sin(swing ** 0.8 * Math.PI) * (0.13 + 0.15 * body.run);
      const rest = i ? 0.03 : -0.02;
      const shuffle = this.stepping * Math.max(0, Math.sin(now * 13 + i * Math.PI)) * 0.05;
      target
        .set(across, ground + ANKLE + lift * body.pace + shuffle, HIP.z - 0.135 + rest)
        .addScaledVector(this.heading, ahead * body.pace);
      let toes = on ? 0 : body.pace * (swing < 0.5 ? -0.75 * Math.sin(swing * 2 * Math.PI) : 0.25);
      if (on) toes = body.pace * 0.3 * (1 - ramp(at / bears, 0, 0.3));
      // Knees up a little in the air, ready for the ground.
      if (this.air > 0.002) {
        this.swum.set(across * 1.15, HIP.y - 0.63 + 0.05 * side, HIP.z + 0.1 + 0.07 * side);
        target.lerp(this.swum, this.air);
        toes = mix(toes, -0.45, this.air);
      }
      if (body.wet > 0.002) {
        this.swim(body, now, side, still);
        target.lerp(this.swum, smooth(body.wet));
        toes = mix(toes, -1.1 + 1.0 * this.flex, smooth(body.wet));
      }
      const own = boot?.(i, target, this.swum) ?? 0;
      if (own > 0) {
        target.lerp(this.swum, own);
        // The heel comes down with the toes, however fast it is.
        toes = mix(toes, 0, own);
      }
      toes += bends;
      this.planted[i] = own;
      const foot = feet[i];
      if (foot.lengthSq() === 0 || still) foot.copy(target);
      else foot.lerp(target, ease(dt, 55 + 90 * own));
      tilt[i] = mix(tilt[i] ?? 0, toes, still ? 1 : ease(dt, 20));
      this.pose(i, side, body);
    }
  }

  /** With both feet where a vehicle has a place for them. */
  rest({ dt, now, still, soles, stands, folded = false }: SeatScene): void {
    const { hip, pole, target } = this;
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const { at, turn } = soles[i];
      target.set(0, ANKLE, 0.044).applyQuaternion(turn).add(at);
      const foot = this.feet[i];
      if (!this.rested || still) foot.copy(target);
      else foot.lerp(target, ease(dt, 18));
      hip.copy(stands ? HIP : SITS);
      hip.x *= side;
      const idle = still ? 0 : 0.05 * drift(now * 0.35, 51 + i);
      if (folded) pole.set(side, 0.1, -0.35);
      else pole.set(side * (0.16 + idle), stands ? 0.05 : 1, stands ? -1 : -0.4);
      this.bend(i);
      this.legs[i].bones[2].quaternion.copy(turn);
    }
    this.blade(0);
    this.rested = true;
    this.known = false;
  }
  /** How far the fins are out, from 0 to 1. */
  private blade(out: number): void {
    for (const { bones } of this.legs)
      bones[3].scale.set(0.45 + 0.55 * out, 0.4 + 0.6 * out, Math.max(0.02, out));
  }
  private rested = false;

  /** Which way they are going, in the world. */
  readonly course = new Vector3();
  /** How far the feet are turned out against the water in a kick. */
  private flex = 0;
  private readonly flutter = new Vector3();

  /** Where a foot is in the water: a frog's kick with each stroke, and a slow paddle without. */
  private swim(body: BodyMotion, now: number, side: number, still: boolean): void {
    const { swum } = this;
    const at = ((body.turn % 1) + 1) % 1;
    // Drawn up while the arms come in, out to the side, and together with a snap.
    const drawn = ramp(at, 0.46, 0.7) * (1 - ramp(at, 0.72, 0.9));
    const out = ramp(at, 0.6, 0.76) * (1 - ramp(at, 0.78, 0.96));
    const slow = still ? 0 : now * 2.6;
    const beat = Math.sin(slow + (side > 0 ? Math.PI : 0));
    const tread = Math.cos(slow + (side > 0 ? Math.PI : 0));
    const swims = smooth(body.stroke) * clamp(body.way[2] + 0.3, 0, 1);
    const flutter = body.speed > 1 ? 1 : 0.5;
    swum.set(
      side * (0.13 + 0.05 * (1 - swims) + swims * (0.06 * drawn + 0.24 * out)),
      HIP.y - 0.71 + swims * 0.33 * drawn + (1 - swims) * (0.07 + 0.05 * tread * flutter),
      HIP.z +
        0.04 +
        swims * (0.2 * drawn) +
        (1 - swims) * 0.13 * beat +
        0.012 * drift(now, side + 3),
    );
    this.flex = swims * Math.max(drawn, out) + (1 - swims) * 0.35;
    if (body.crawl < 0.002) return;
    // In a crawl they beat up and down from the hips, three times for each arm.
    const flick = Math.sin(6 * Math.PI * body.turn + (side > 0 ? Math.PI : 0));
    this.flutter.set(
      side * 0.1,
      HIP.y - 0.735 + 0.02 * Math.abs(flick),
      HIP.z + 0.05 - 0.12 * flick,
    );
    swum.lerp(this.flutter, smooth(body.crawl));
    this.flex *= 1 - 0.8 * body.crawl;
  }

  /** The knee goes where the foot leaves room for it, and that is to the front. */
  private pose(i: 0 | 1, side: number, body: BodyMotion): void {
    const { pole, hip, turn } = this;
    const [, shin, boot] = this.legs[i].bones;
    hip.set(side * HIP.x, HIP.y, HIP.z);
    pole.set(side * (0.12 + 0.75 * body.wet * this.flex), 0.05, -1);
    this.bend(i);
    const flat = Math.max(1 - smooth(Math.max(body.wet, this.air)), this.planted[i] ?? 0);
    boot.quaternion.copy(shin.quaternion).slerp(turn.identity(), flat);
    boot.quaternion.multiply(turn.setFromAxisAngle(RIGHT, this.tilt[i] ?? 0));
  }

  /** Lay the leg from the hip to its foot, with the knee towards the pole. */
  private bend(i: 0 | 1): void {
    const { along, pole, knee, hip } = this;
    const foot = this.feet[i];
    const [thigh, shin, boot] = this.legs[i].bones;
    along.subVectors(foot, hip);
    const far = clamp(along.length(), 0.2, (THIGH + SHIN) * 0.995);
    along.normalize();
    const near = (far * far + THIGH * THIGH - SHIN * SHIN) / (2 * far);
    const ring = Math.sqrt(Math.max(0, THIGH * THIGH - near * near));
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    knee.copy(hip).addScaledVector(along, near).addScaledVector(pole, ring);
    foot.copy(hip).addScaledVector(along, far);
    this.lay(thigh, hip, knee);
    this.lay(shin, knee, foot);
    boot.position.copy(foot);
  }

  /** Put a bone between two joints, with its front to where the knee points. */
  private lay(bone: Bone, from: Vector3, to: Vector3): void {
    const { basis, pole, down, back, side } = this;
    down.subVectors(from, to).normalize();
    back.copy(pole).addScaledVector(down, -pole.dot(down)).normalize().negate();
    side.crossVectors(down, back);
    bone.quaternion.setFromRotationMatrix(basis.makeBasis(side, down, back));
    bone.position.copy(from);
  }

  /** Put on another suit. */
  dress(look: SuitLook): void {
    for (const [i, { mesh }] of this.legs.entries()) {
      mesh.geometry.dispose();
      mesh.geometry = legShape(i ? 1 : -1, look);
    }
  }

  dispose(): void {
    for (const { root, mesh } of this.legs) {
      root.removeFromParent();
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
    }
  }
}
