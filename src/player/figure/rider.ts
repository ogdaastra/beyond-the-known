import {
  BufferGeometry,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import { NECK_AT, type Cast, type Handles, type Rider } from '../../contracts';
import { FORE, UPPER } from '../arm-model';
import { blank, gripped, unpack } from '../pose';
import { clamp, drift, mix, smooth } from '../springs';
import { Joints, makePosture, type HandAt } from './joints';
import { HIP, SHOULDER, vec } from './shape';
import type { Wardrobe } from './wardrobe';

/** Radians that a head turns on its neck at most, round, and up and down. */
const [ROUND, NOD] = [1.15, 0.6];
/** The share of a look that the shoulders go along with. */
const ALONG = 0.2;
/** Metres that whoever sits is lower in the hips than somebody who holds themselves straight. */
const SLUMP = 0.045;
/** Metres from the shoulder to the palm that an arm does without leaning after it. */
const EASY = UPPER + FORE + 0.03;
/** Radians that they lean at most after something that is out of reach. */
const LEANS = 0.32;
/** Seconds that a hand takes from one control to another, and for one breath. */
const [OVER, BREATH] = [0.35, 4.2];

const hip = vec([0, HIP[1], HIP[2]]);
const neck = vec(NECK_AT);

/** Where a hand came from when it let go of something, and for how long it has been on its way. */
class Hold {
  on: Object3D | null = null;
  age = OVER;
  readonly at = new Vector3();
  readonly turn = new Quaternion();
}

/**
 * Somebody at the controls of a craft that is seen from outside. Their hands and feet are wherever
 * the controls are by now, and the rest of them follows from that. All of it is worked out in the
 * frame of somebody who sits upright, from between the eyes.
 */
export class SeatedRider implements Rider {
  readonly mesh: SkinnedMesh;
  private readonly joints = new Joints();
  private readonly posture = makePosture();
  private readonly holds = [new Hold(), new Hold()] as const;
  private readonly pose = blank();
  private readonly unseat = new Matrix4();
  private readonly there = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly look = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private now = 0;

  constructor(
    into: Object3D,
    material: Material,
    private readonly wardrobe: Wardrobe,
    private readonly plain: boolean,
  ) {
    this.mesh = this.joints.skin(new BufferGeometry(), material);
    this.mesh.name = 'pilot';
    this.mesh.visible = false;
    this.mesh.add(this.joints.root);
    into.add(this.mesh);
  }

  sit(
    dt: number,
    handles: Handles,
    left: number,
    forward: number,
    gaze: Quaternion | null = null,
    { afloat = false, still = false, open }: Parameters<Rider['sit']>[5] = {},
  ): void {
    const { mesh, unseat, there, angles, look, spot, posture } = this;
    const { eyes, head, chest, middle, hips, hands, feet, shrugs } = posture;
    const seated = mesh.visible;
    mesh.visible = true;
    mesh.geometry = this.wardrobe.shape(false, this.plain);
    const { seat, grips, soles, triggers } = handles;
    seat.updateWorldMatrix(true, false);
    unseat.copy(seat.matrixWorld).invert();
    if (mesh.parent) {
      mesh.parent.updateWorldMatrix(true, false);
      there.copy(mesh.parent.matrixWorld).invert().multiply(seat.matrixWorld);
      there.decompose(mesh.position, mesh.quaternion, mesh.scale);
    }
    if (!still) this.now += dt;
    const { now } = this;
    const breath = still ? 0.5 : 0.5 - 0.5 * Math.cos((now / BREATH) * 2 * Math.PI);
    posture.fill = 0.25 + 0.5 * breath;

    let [yaw, pitch] = [0, 0];
    if (gaze) {
      look.setFromRotationMatrix(seat.matrixWorld).invert().multiply(gaze);
      angles.setFromQuaternion(look, 'YXZ');
      // Somebody who looks behind them turns as far as they can, to the side that they were on.
      yaw = clamp(angles.y, -ROUND, ROUND);
      pitch = clamp(angles.x, -NOD, NOD);
    }
    // Controls that are pushed out of reach are leaned after.
    let far = 0;
    for (const i of [0, 1] as const) {
      this.grasp(dt, i, hands[i], grips[i], seated, triggers?.[i] ?? 1, !!open?.[i]);
      far = Math.max(far, hands[i].at.distanceTo(vec(SHOULDER, i ? 1 : -1)) - EASY);
    }
    const idle = still ? 0 : 0.012;
    const bow =
      forward + Math.min(LEANS, far / (SHOULDER[1] - HIP[1])) + idle * drift(now * 0.4, 3);
    const list = left + idle * drift(now * 0.33, 8);
    middle.copy(hip);
    if (!afloat) middle.y -= SLUMP;
    chest.setFromEuler(angles.set(-bow - 0.012 * (breath - 0.5), yaw * ALONG, list, 'YXZ'));
    // The hips tip back in a seat, and hang along with the rest of them in the water.
    hips.setFromEuler(angles.set(afloat ? -0.5 * bow : 0.22, 0.2 * yaw * ALONG, 0.3 * list, 'YXZ'));
    head
      .copy(chest)
      .multiply(
        look.setFromEuler(angles.set(pitch + 0.6 * bow, yaw * (1 - ALONG), -0.5 * list, 'YXZ')),
      );
    // The eyes go where the hips, the back and the neck take them.
    eyes.copy(neck).sub(hip).applyQuaternion(chest).add(hip);
    eyes.sub(spot.copy(neck).applyQuaternion(head));

    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      shrugs[i].set(0, 0, 0);
      hands[i].pole.set(side * 0.75, -1, 0.3);
      const foot = feet[i];
      soles[i].updateWorldMatrix(true, false);
      there.multiplyMatrices(unseat, soles[i].matrixWorld).decompose(foot.at, foot.turn, this.size);
      foot.raise = 0;
      foot.toes = 0;
      foot.stands = !!handles.stands;
      foot.knee.set(side * 0.22, afloat ? 0.35 : 1, -0.7);
    }
    posture.sinks = 0;
    this.joints.pose(posture);
  }

  /** A hand that has let go of one thing for another goes over there, and does not jump. */
  private grasp(
    dt: number,
    i: 0 | 1,
    hand: HandAt,
    grip: Object3D,
    seated: boolean,
    pulls: number,
    loose: boolean,
  ): void {
    const { pose, there, unseat, now } = this;
    const hold = this.holds[i];
    const side = i ? 1 : -1;
    if (hold.on !== grip) {
      hold.age = seated && hold.on ? 0 : OVER;
      hold.on = grip;
      hold.at.copy(hand.at);
      hold.turn.copy(hand.turn);
    }
    grip.updateWorldMatrix(true, false);
    there.multiplyMatrices(unseat, grip.matrixWorld);
    gripped(there, side, pose, 0.017);
    unpack(pose, side, hand);
    hand.curl[0] = (hand.curl[0] ?? 0) - 0.22 * (1 - pulls);
    if (loose) {
      // Nobody makes a fist in the water.
      for (let f = 0; f < 4; f++)
        hand.curl[f] = 0.2 + 0.05 * f + 0.05 * drift(now * 0.5 + f * 0.6, i);
      hand.thumb = 0.3;
      hand.spread = 0.04;
    }
    if (hold.age >= OVER) return;
    hold.age += dt;
    const share = smooth(hold.age / OVER);
    // It opens on the way, and closes round the next thing.
    const open = Math.sin(Math.PI * clamp(hold.age / OVER, 0, 1));
    hand.at.lerpVectors(hold.at, this.spot.copy(hand.at), share);
    hand.turn.slerpQuaternions(hold.turn, this.look.copy(hand.turn), share);
    for (let f = 0; f < 4; f++) hand.curl[f] = mix(hand.curl[f] ?? 0, 0.25, open);
  }

  leave(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.joints.dispose();
  }
}

/** Puts them wherever they are to be seen from outside. */
export const castFrom =
  (wardrobe: Wardrobe): Cast =>
  (into, material, plain = false) =>
    new SeatedRider(into, material, wardrobe, plain);
