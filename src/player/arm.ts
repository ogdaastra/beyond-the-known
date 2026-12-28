import { Matrix4, Object3D, Quaternion, Vector3, type Bone, type Material } from 'three';
import {
  armBones,
  armModel,
  armShape,
  CUFF,
  ELBOW,
  FINGERS,
  FORE,
  FOREARM,
  FREE,
  HAND,
  MIDDLE,
  mirrored,
  openThumb,
  PALM,
  THUMB,
  UPPER,
  UPPER_ARM,
  type ArmModel,
} from './arm-model';
import type { SuitLook } from '../contracts';
import { clamp, mix, turnTo } from './springs';

/** Where the arms hang from, seen from between the eyes. Written for the left. */
export const SHOULDER = new Vector3(-0.19, -0.27, 0.1);
/** The furthest that a wrist gives, in radians, and where it starts to be stiff. */
const WRIST = 1.05;
const STIFF = 0.6;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

/** What a hand does, in the space of the camera, for whichever side it is on. */
export interface ArmStance {
  /** The middle of the palm. */
  readonly at: Vector3;
  /** Fingers along -Z and thumb up. The palm of the left faces +X, and of the right -X. */
  readonly turn: Quaternion;
  /** How far each finger is closed, index first, and then the thumb: 0 straight, 1 a fist. */
  readonly curl: ArrayLike<number>;
  readonly thumb: number;
  /** How far the fingers are apart. */
  readonly spread: number;
  /** How far the elbow is lifted out from the body, in radians. At 0 it hangs. */
  readonly elbow: number;
  /** How straight the wrist is kept, from 0 to 1. */
  readonly straight: number;
}

/**
 * The joints of one arm, posed from where its hand is. The elbow and the shoulder follow from that,
 * as they do for anybody.
 */
export class ArmJoints {
  /** The joints, and whatever else belongs to the arm, all in one piece to be put in a scene. */
  readonly root = new Object3D();
  private readonly shoulder: Vector3;
  private readonly wrist = new Vector3();
  private readonly elbow = new Vector3();
  private readonly along = new Vector3();
  private readonly out = new Vector3();
  private readonly down = new Vector3();
  private readonly hand = new Vector3();
  private readonly spin = new Quaternion();
  private readonly basis = new Matrix4();
  private readonly fingerTurn = new Quaternion();
  private readonly thumbs: Quaternion;
  private twist = 0;
  private readonly from = new Vector3();

  constructor(
    readonly side: -1 | 1,
    readonly bones: readonly Bone[] = armBones(side),
  ) {
    this.shoulder = SHOULDER.clone();
    this.shoulder.x *= -side;
    this.thumbs = mirrored(openThumb.clone(), side);
    for (const i of FREE) this.root.add(this.bone(i));
  }

  private bone(i: number) {
    const found = this.bones[i];
    if (!found) throw new Error('No such joint');
    return found;
  }

  /** Put the hand there, and everything behind it. `lean` moves the shoulder. */
  pose(stance: ArmStance, lean?: Vector3): void {
    const shoulder = this.from.copy(this.shoulder);
    if (lean) shoulder.add(lean);
    this.hang(stance, shoulder);
  }

  /**
   * The same from a shoulder that is anywhere. The elbow goes out towards `pole`, or else it hangs
   * as far out from the body as the stance says.
   */
  hang(stance: ArmStance, shoulder: Vector3, pole?: Vector3): void {
    const { wrist, elbow, along, out, down, hand, side } = this;
    const { at, turn } = stance;
    const { x: sx, y: sy, z: sz } = shoulder;
    hand.set(0, 0, 1).applyQuaternion(turn);
    wrist.copy(at).addScaledVector(hand, PALM);
    along.set(sx, sy, sz).sub(wrist);
    const most = (UPPER + FORE) * 0.985;
    const far = clamp(along.length(), 0.1, most);
    along.normalize();
    // The elbow is somewhere on a ring round the line from the wrist to the shoulder.
    const near = (far * far + FORE * FORE - UPPER * UPPER) / (2 * far);
    const ring = Math.sqrt(Math.max(0, FORE * FORE - near * near));
    if (pole) down.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
    else {
      down.set(0, -1, 0).addScaledVector(along, along.y);
      if (down.lengthSq() < 1e-4) down.set(0, 0, 1).addScaledVector(along, -along.z);
      down.normalize();
      out.crossVectors(along, down).normalize();
      if (out.x * side < 0) out.negate();
      const lift = 0.5 + stance.elbow;
      down.multiplyScalar(Math.cos(lift)).addScaledVector(out, Math.sin(lift));
    }
    elbow.copy(along).multiplyScalar(near).addScaledVector(down, ring).normalize();
    // The forearm follows the hand where the wrist would have to bend too far.
    const bend = elbow.angleTo(hand);
    if (bend > STIFF || stance.straight > 0) {
      const give = WRIST - STIFF;
      const natural = bend > STIFF ? STIFF + give * (1 - Math.exp((STIFF - bend) / give)) : bend;
      out.crossVectors(hand, elbow);
      if (out.lengthSq() > 1e-10)
        elbow.copy(hand).applyAxisAngle(out.normalize(), natural * (1 - stance.straight));
    }

    const cuff = this.bone(CUFF);
    const palm = this.bone(HAND);
    palm.position.copy(wrist);
    palm.quaternion.copy(turn);
    // The cuff rolls with the hand, and the wrist only bends.
    cuff.position.copy(wrist);
    cuff.quaternion.setFromUnitVectors(hand, elbow).multiply(turn);

    // The hand turns the forearm, and less so the closer to the elbow. That is a hinge, and has a
    // plane of its own.
    const fore = this.bone(FOREARM);
    fore.position.copy(wrist).addScaledVector(elbow, FORE);
    down.addScaledVector(elbow, -down.dot(elbow)).normalize().negate();
    out.crossVectors(down, elbow);
    fore.quaternion.setFromRotationMatrix(this.basis.makeBasis(out, down, elbow));
    this.spin.copy(fore.quaternion).invert().multiply(cuff.quaternion);
    const twist = 2 * Math.atan2(this.spin.z, this.spin.w);
    this.twist += turnTo(this.twist, twist);
    if (Math.abs(this.twist) > 4) this.twist = turnTo(0, twist);
    this.spin.set(0, 0, Math.sin(this.twist / 4), Math.cos(this.twist / 4));
    const middle = this.bone(MIDDLE);
    middle.position.copy(wrist).addScaledVector(elbow, FORE / 2);
    middle.quaternion.copy(fore.quaternion).multiply(this.spin);

    // The upper arm goes back towards the shoulder, wherever that has had to go.
    const upper = this.bone(UPPER_ARM);
    along.set(sx, sy, sz).sub(fore.position).normalize();
    upper.quaternion.setFromUnitVectors(elbow, along).multiply(fore.quaternion);
    upper.position.copy(fore.position).addScaledVector(along, UPPER);
    const joint = this.bone(ELBOW);
    joint.position.copy(fore.position);
    joint.quaternion.copy(fore.quaternion).slerp(upper.quaternion, 0.5);

    this.fingers(stance);
  }

  private fingers({ curl, thumb, spread }: ArmStance): void {
    const { side, fingerTurn: turn } = this;
    for (const i of [0, 1, 2, 3] as const) {
      const first = FINGERS[i];
      const c = curl[i] ?? 0;
      // The knuckle goes first, and the tip only closes with the rest of it. A fist is tighter than
      // any grip, with the tips in the palm.
      const tight = clamp((c - 0.84) / 0.16, 0, 1);
      // Bent back, it goes from the knuckle, and the other joints hardly give.
      const more = Math.max(0, c);
      const back = Math.min(0, c);
      const bends = [
        1.36 * c + 0.16 * tight,
        1.72 * more ** 0.94 + 0.27 * tight + 0.4 * back,
        more ** 1.25 + 0.2 * tight + 0.8 * back,
      ];
      for (const j of [0, 1, 2] as const) {
        turn.setFromAxisAngle(Y, side * (bends[j] ?? 0));
        const bone = this.bone(first + j);
        bone.quaternion.copy(turn);
        if (!j)
          bone.quaternion.premultiply(
            turn.setFromAxisAngle(X, (1.35 - i) * (0.045 + spread) * (1 - 0.8 * clamp(c, 0, 1))),
          );
      }
    }
    // Folded, the thumb comes down across the palm.
    const across = clamp(thumb, 0, 1.2);
    // From there on it goes over the fingers, and locks them into a fist that can hit something.
    const lock = clamp(thumb - 1.2, 0, 1);
    const root = this.bone(THUMB);
    root.quaternion.copy(this.thumbs).multiply(turn.setFromAxisAngle(X, -0.42 * lock));
    root.quaternion.multiply(turn.setFromAxisAngle(Y, side * mix(0.75 * across, 0.525, lock)));
    const bent = (part: number, more: number) =>
      turn.setFromAxisAngle(Y, side * mix(part + more * across, 0.31, lock));
    this.bone(THUMB + 1).quaternion.copy(bent(0.12, 0.6));
    this.bone(THUMB + 2).quaternion.copy(bent(0.1, 0.75));
  }
}

/** One arm of the suit, as whoever wears it sees it. */
export class Arm extends ArmJoints {
  readonly model: ArmModel;

  constructor(side: -1 | 1, material: Material) {
    const model = armModel(side, material);
    super(side, model.bones);
    this.model = model;
    this.root.add(model.mesh);
  }

  /** Put on another suit. */
  dress(look: SuitLook): void {
    const { mesh } = this.model;
    mesh.geometry.dispose();
    mesh.geometry = armShape(this.side, look);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.model.mesh.geometry.dispose();
    this.model.mesh.skeleton.dispose();
  }
}
