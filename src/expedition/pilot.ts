import {
  Bone,
  BufferGeometry,
  MathUtils,
  Matrix4,
  Quaternion,
  Euler,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { Handles, Vec3 } from '../contracts';
import {
  ANKLE,
  ARM,
  BONE_COUNT,
  boneOf,
  HIP,
  LEG,
  NECK,
  SHOULDER,
  WRIST,
  type PilotShape,
} from './pilot-figure';

/** Radians that a head turns on its neck at most, round, and up and down. */
const [ROUND, NOD] = [1.15, 0.6];
/** The share of that which the shoulders go along with. */
const ALONG = 0.12;

const sides = [-1, 1] as const;
const mirrored = ([x, y, z]: Vec3, side: number, into: Vector3) => into.set(x * side, y, z);

/** Metres from shoulder to wrist with the arm nearly straight, and that the shoulder comes along. */
const [LONG, GIVE] = [ARM[0] + ARM[1] - 0.012, 0.05];
/** Seconds that a hand takes from one control to another. */
const OVER = 0.35;
/** Where a hand came from when it let go of something, and for how long it has been on its way. */
class Hold {
  on: Object3D | null = null;
  age = OVER;
  readonly at = new Vector3();
  readonly turn = new Quaternion();
}

/**
 * Somebody at the controls of a craft that is seen from outside. Their hands and feet are wherever
 * the controls are by now, and the rest of them follows from that.
 */
export class Pilot {
  readonly mesh: SkinnedMesh<BufferGeometry, Material>;
  private readonly bones: readonly Bone[];
  /** Out of the world, and into the frame of somebody who sits upright: from between the eyes. */
  private readonly unseat = new Matrix4();
  private readonly held = new Matrix4();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly bend = new Vector3();
  private readonly along = new Vector3();
  private readonly aside = new Vector3();
  private readonly front = new Vector3();
  private readonly across = new Vector3();
  private readonly holds = sides.map(() => new Hold());
  private readonly look = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor(
    into: Object3D,
    material: Material,
    private readonly shape: Pick<PilotShape, 'geometry'>,
  ) {
    const bones = Array.from({ length: BONE_COUNT }, () => new Bone());
    this.bones = bones;
    this.mesh = new SkinnedMesh<BufferGeometry, Material>(new BufferGeometry(), material);
    this.mesh.name = 'pilot';
    this.mesh.add(...bones);
    this.mesh.bind(
      new Skeleton(
        bones,
        bones.map(() => new Matrix4()),
      ),
      new Matrix4(),
    );
    this.mesh.boundingSphere = new Sphere(new Vector3(0, -0.7, -0.2), 1.4);
    this.mesh.visible = false;
    into.add(this.mesh);
  }

  private bone(...which: Parameters<typeof boneOf>): Bone {
    const bone = this.bones[boneOf(...which)];
    if (!bone) throw new Error('No such bone');
    return bone;
  }

  /**
   * Puts them in the seat of `handles`, leaning from the hips to their left and forward, in
   * radians. They look the way of `gaze`, which is given in the world, or straight ahead.
   */
  sit(
    dt: number,
    handles: Handles,
    left: number,
    forward: number,
    gaze: Quaternion | null = null,
  ): void {
    const { mesh, unseat, held, angles, look, from, to } = this;
    const seated = mesh.visible;
    mesh.visible = true;
    mesh.geometry = this.shape.geometry;
    const { seat, grips, soles } = handles;
    seat.updateWorldMatrix(true, false);
    unseat.copy(seat.matrixWorld).invert();
    if (mesh.parent) {
      mesh.parent.updateWorldMatrix(true, false);
      held.copy(mesh.parent.matrixWorld).invert().multiply(seat.matrixWorld);
      held.decompose(mesh.position, mesh.quaternion, mesh.scale);
    }

    let [yaw, pitch] = [0, 0];
    if (gaze) {
      look.setFromRotationMatrix(seat.matrixWorld).invert().multiply(gaze);
      angles.setFromQuaternion(look, 'YXZ');
      // Somebody who looks behind them turns as far as they can, to the side that they were on.
      yaw = MathUtils.clamp(angles.y, -ROUND, ROUND);
      pitch = MathUtils.clamp(angles.x, -NOD, NOD);
    }
    // Controls that are pushed out of reach are leaned after.
    let far = 0;
    for (const [i, side] of sides.entries()) {
      const [hand, grip] = [this.bone('hand', side), grips[i]];
      if (!grip) continue;
      this.grasp(dt, i, hand, grip, seated);
      far = Math.max(far, this.wrist(hand, side).distanceTo(mirrored(SHOULDER, side, from)) - LONG);
    }
    const bow = forward + Math.min(0.3, far / (SHOULDER[1] - HIP[1]));
    const body = this.bone('body');
    body.quaternion.setFromEuler(angles.set(-bow, yaw * ALONG, left, 'YXZ'));
    from.set(0, HIP[1], HIP[2]);
    body.position.copy(from).applyQuaternion(body.quaternion).sub(from).negate();
    const head = this.bone('head');
    head.quaternion
      .copy(body.quaternion)
      .multiply(look.setFromEuler(angles.set(pitch, yaw * (1 - ALONG), 0, 'YXZ')));
    from.set(...NECK);
    head.position
      .copy(from)
      .applyQuaternion(body.quaternion)
      .add(body.position)
      .sub(from.applyQuaternion(head.quaternion));

    for (const [i, side] of sides.entries()) {
      const [hand, foot] = [this.bone('hand', side), this.bone('foot', side)];
      const sole = soles[i];
      if (!sole) continue;
      mirrored(SHOULDER, side, from).applyQuaternion(body.quaternion).add(body.position);
      this.wrist(hand, side);
      // The last of it comes out of the shoulder.
      const short = from.distanceTo(to) - LONG;
      if (short > 0)
        from.addScaledVector(this.along.subVectors(to, from).normalize(), Math.min(short, GIVE));
      this.limb(this.bone('upper', side), this.bone('fore', side), ARM, [side * 0.8, -1, 0.25]);

      this.place(foot, sole);
      mirrored(HIP, side, from);
      mirrored(ANKLE, side, to).applyQuaternion(foot.quaternion).add(foot.position);
      this.limb(this.bone('thigh', side), this.bone('shin', side), LEG, [side * 0.25, 1, -0.6]);
    }
  }

  /** Nobody is there, or nobody can see them. */
  leave(): void {
    this.mesh.visible = false;
  }

  private wrist(hand: Bone, side: number): Vector3 {
    return mirrored(WRIST, side, this.to).applyQuaternion(hand.quaternion).add(hand.position);
  }

  /** A hand that has let go of one thing for another goes over there, and does not jump. */
  private grasp(dt: number, i: number, hand: Bone, grip: Object3D, seated: boolean): void {
    const hold = this.holds[i];
    if (!hold) return;
    if (hold.on !== grip) {
      hold.age = seated && hold.on ? 0 : OVER;
      hold.on = grip;
      hold.at.copy(hand.position);
      hold.turn.copy(hand.quaternion);
    }
    this.place(hand, grip);
    if (hold.age >= OVER) return;
    hold.age += dt;
    const there = MathUtils.smootherstep(hold.age, 0, OVER);
    hand.position.lerpVectors(hold.at, this.front.copy(hand.position), there);
    hand.quaternion.slerpQuaternions(hold.turn, this.look.copy(hand.quaternion), there);
  }

  /** A hand or a foot goes exactly where the control is that it is on. */
  private place(bone: Bone, control: Object3D): void {
    control.updateWorldMatrix(true, false);
    this.held.multiplyMatrices(this.unseat, control.matrixWorld);
    this.held.decompose(bone.position, bone.quaternion, bone.scale);
  }

  /** Two bones between `from` and `to`, with the joint between them out to one side. */
  private limb(upper: Bone, lower: Bone, [a, b]: readonly [number, number], out: Vec3): void {
    const { from, to, bend, along, aside } = this;
    along.subVectors(to, from);
    const gap = along.length();
    along.divideScalar(gap);
    // What is out of reach is reached all the same, by a little.
    const stretch = Math.max(1, gap / (a + b - 0.002));
    const near = MathUtils.clamp(
      ((a * a - b * b) * stretch * stretch + gap * gap) / (2 * gap),
      -a * stretch,
      a * stretch,
    );
    aside.set(...out);
    aside.addScaledVector(along, -aside.dot(along)).normalize();
    bend
      .copy(from)
      .addScaledVector(along, near)
      .addScaledVector(aside, Math.sqrt(Math.max(0, (a * stretch) ** 2 - near * near)));
    this.reach(upper, from, bend, stretch);
    this.reach(lower, bend, to, stretch);
  }
  private reach(bone: Bone, from: Vector3, to: Vector3, stretch: number): void {
    const { held, along, front, aside } = this;
    bone.position.copy(from);
    bone.scale.set(1, stretch, 1);
    along.subVectors(to, from).normalize();
    front.crossVectors(aside, along).normalize();
    held.makeBasis(front, along, this.across.crossVectors(front, along));
    bone.quaternion.setFromRotationMatrix(held);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}
