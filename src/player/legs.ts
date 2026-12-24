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
import { stepAt, type BodyMotion } from './body';
import { Skin, suit, type Hold, type Ring } from './skin';
import { clamp, drift, ease, mix, ramp, smooth, turnTo } from './springs';

/** Metres from the hip to the knee and from there to the ankle, and the height of that. */
const THIGH = 0.39;
const SHIN = 0.38;
const ANKLE = 0.1;
/** The hips, from between the eyes. */
const HIP = new Vector3(0.105, -0.785, 0.15);
/** And of somebody in a seat. */
const SITS = new Vector3(0.11, -0.79, 0.13);
/** How far ahead of the hips a foot comes down. */
const REACH = 0.36;

const { gasket, liner, weave, deep, enamel, lip, orange } = suit;
const here = new Matrix4();

/** Written for the left: the leg hangs along -Y from the hip at 0, and the toes point along -Z. */
function legModel(side: -1 | 1, material: Material) {
  const bones = [new Bone(), new Bone(), new Bone()] as const;
  const [thigh, shin, foot] = bones;
  shin.position.y = -THIGH;
  foot.position.y = -THIGH - SHIN;
  const skin = new Skin(side);
  // A sleeve runs along Z, and a leg along Y.
  const upright = new Matrix4().makeRotationX(-Math.PI / 2);
  const long = (THIGH + SHIN) * 1000;
  const knee = -THIGH * 1000;
  const share = (z: number): Hold => {
    const k = clamp(0.5 + (knee - z) / 90, 0, 1);
    return k <= 0
      ? [[0, 1]]
      : k >= 1
        ? [[1, 1]]
        : [
            [0, 1 - k],
            [1, k],
          ];
  };
  const rings: Ring[] = (
    [
      [62, 20, 24, deep],
      [52, 66, 72, deep],
      [30, 84, 92, weave],
      [-90, 88, 97, weave],
      [-100, 91, 100, gasket],
      [-118, 91, 100, gasket],
      [-122, 86, 95, weave],
      [-230, 80, 88, weave],
      [-300, 76, 82, weave],
      [-330, 77, 83, deep],
      [-345, 72, 78, weave],
      [-362, 74, 80, deep],
      [-376, 69, 76, weave],
      [-394, 72, 78, deep],
      [-410, 67, 75, weave],
      [-426, 71, 77, deep],
      [-444, 67, 75, weave],
      [-460, 71, 77, deep],
      [-480, 67, 75, weave],
      [-560, 66, 76, weave],
      [-660, 58, 66, weave],
      [-664, 63, 71, lip],
      [-682, 63, 71, lip],
      [-686, 66, 74, orange],
      [-704, 66, 74, orange],
      [-708, 62, 70, enamel],
      [-long - 10, 60, 72, enamel],
    ] as const
  ).map(([z, rx, ry, tint]) => ({ z, rx, ry, tint, hold: share(z) }));
  skin.loft(upright, rings, 20, 2.3);
  // A cap over the knee. A plate faces its own -X, so turn it to the front.
  const front = new Matrix4().makeRotationY(-Math.PI / 2);
  const low: Hold = [[1, 1]];
  skin.plate(front, [-58, knee - 34, 0], [30, 92, 92], enamel, low, 9);
  skin.plate(front, [-77, knee - 34, 0], [5, 34, 48], orange, low, 2);
  skin.plate(front, [-63, knee - 165, 0], [16, 130, 62], liner, low, 4);
  // The boot, from the heel to the toes.
  const boot: Hold = [[2, 1]];
  const sole = -long - ANKLE * 1000;
  const mid = sole + 44;
  skin.loft(
    here,
    (
      [
        [92, 30, 30, 4, enamel],
        [88, 42, 42, 2, enamel],
        [40, 54, 50, 6, enamel],
        [-20, 56, 50, 6, enamel],
        [-60, 56, 42, -2, enamel],
        [-64, 58, 42, -2, lip],
        [-110, 58, 36, -8, lip],
        [-150, 52, 30, -13, lip],
        [-172, 36, 20, -20, lip],
        [-176, 4, 6, -24, lip],
      ] as const
    ).map(([z, rx, ry, y, tint]) => ({ z, rx, ry, y: mid + y, tint, hold: boot })),
    18,
    2.8,
  );
  skin.loft(
    here,
    (
      [
        [98, 40, 12],
        [94, 52, 14],
        [-70, 62, 14],
        [-150, 58, 14],
        [-182, 34, 12],
        [-186, 6, 6],
      ] as const
    ).map(([z, rx, ry]) => ({ z, rx, ry, y: sole + 13, tint: gasket, hold: boot })),
    18,
    3.4,
  );
  foot.name = side < 0 ? 'left-foot' : 'right-foot';
  const root = new Object3D();
  root.add(...bones);
  root.updateMatrixWorld(true);
  const mesh = new SkinnedMesh(skin.build(), material);
  mesh.name = 'leg';
  mesh.bind(new Skeleton([thigh, shin, foot]), new Matrix4());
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
  constructor(root: Object3D, material: Material) {
    this.legs = [legModel(-1, material), legModel(1, material)];
    for (const { root: leg } of this.legs) root.add(leg);
  }

  update({ dt, now, still, body, height, yaw }: LegScene): void {
    const moving = body.pace > 0.15 || body.wet > 0.3;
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
      const foot = feet[i];
      if (foot.lengthSq() === 0 || still) foot.copy(target);
      else foot.lerp(target, ease(dt, 55));
      tilt[i] = mix(tilt[i] ?? 0, toes, still ? 1 : ease(dt, 20));
      this.pose(i, side, body);
    }
  }

  /** With both feet where a vehicle has a place for them. */
  rest({ dt, now, still, soles, stands }: SeatScene): void {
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
      pole.set(side * (0.16 + idle), stands ? 0.05 : 1, stands ? -1 : -0.4);
      this.bend(i);
      this.legs[i].bones[2].quaternion.copy(turn);
    }
    this.rested = true;
    this.known = false;
  }
  private rested = false;

  /** Which way they are going, in the world. */
  readonly course = new Vector3();
  /** How far the feet are turned out against the water in a kick. */
  private flex = 0;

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
  }

  /** The knee goes where the foot leaves room for it, and that is to the front. */
  private pose(i: 0 | 1, side: number, body: BodyMotion): void {
    const { pole, hip, turn } = this;
    const [, shin, boot] = this.legs[i].bones;
    hip.set(side * HIP.x, HIP.y, HIP.z);
    pole.set(side * (0.12 + 0.75 * body.wet * this.flex), 0.05, -1);
    this.bend(i);
    const flat = 1 - smooth(Math.max(body.wet, this.air));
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

  dispose(): void {
    for (const { root, mesh } of this.legs) {
      root.removeFromParent();
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
    }
  }
}
