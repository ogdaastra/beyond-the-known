import {
  Matrix4,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Bone,
  type BufferGeometry,
  type Material,
} from 'three';
import { CHEST, HEAD, HIPS, NECK, NECK_AT, WAIST } from '../../contracts';
import { ArmJoints, type ArmStance } from '../arm';
import { FORE, HAND, UPPER } from '../arm-model';
import { clamp, smooth } from '../springs';
import {
  armOf,
  BALL,
  COLLAR,
  collarOf,
  HIP,
  legOf,
  LOINS,
  MIDDLE,
  NAPE,
  restingBones,
  SHIN,
  SHOULDER,
  SOLE,
  THIGH,
  vec,
} from './shape';

/** A hand: where its palm is and what its fingers do, and which way the elbow goes out. */
export interface HandAt extends ArmStance {
  readonly at: Vector3;
  readonly turn: Quaternion;
  readonly curl: Float64Array;
  thumb: number;
  spread: number;
  elbow: number;
  straight: number;
  readonly pole: Vector3;
}
/** A foot: the middle of its sole as long as that lies flat, and what it does from there. */
export interface FootAt {
  readonly at: Vector3;
  readonly turn: Quaternion;
  /** Radians that it is up on its toes, or with a minus on its heel. It is never less than it has to be. */
  raise: number;
  /** How far the toes stay on the ground while the rest of it is raised, from 0 to 1. */
  toes: number;
  /** The way that the knee goes. */
  readonly knee: Vector3;
  /** It stands on the ground, so the heel comes up before the leg is too short. */
  stands: boolean;
}

/** Everything that somebody does with their body at one moment, in one space with +Y up. */
export interface Posture {
  readonly eyes: Vector3;
  readonly head: Quaternion;
  readonly chest: Quaternion;
  /** The middle between both hips. */
  readonly middle: Vector3;
  readonly hips: Quaternion;
  /** How full the chest is, from 0 to 1. */
  fill: number;
  /** Metres that each shoulder is up and ahead, in the frame of the chest. */
  readonly shrugs: readonly [Vector3, Vector3];
  readonly hands: readonly [HandAt, HandAt];
  readonly feet: readonly [FootAt, FootAt];
  /** Metres that the hips come down at most to reach a foot ahead of them. */
  sinks: number;
}

export const makePosture = (): Posture => {
  const hand = (): HandAt => ({
    ...{ at: new Vector3(), turn: new Quaternion(), curl: new Float64Array(4) },
    ...{ thumb: 0.2, spread: 0, elbow: 0.3, straight: 0, pole: new Vector3() },
  });
  const foot = (): FootAt => ({
    ...{ at: new Vector3(), turn: new Quaternion(), raise: 0, toes: 1 },
    ...{ knee: new Vector3(0, 0, -1), stands: true },
  });
  return {
    ...{ eyes: new Vector3(), head: new Quaternion(), chest: new Quaternion() },
    ...{ middle: new Vector3(), hips: new Quaternion(), fill: 0.5 },
    ...{ shrugs: [new Vector3(), new Vector3()], hands: [hand(), hand()], feet: [foot(), foot()] },
    sinks: 0,
  };
};

const X = new Vector3(1, 0, 0);
const NOTHING = new Matrix4();
const [neckAt, nape, loins, waist] = [vec(NECK_AT), vec(NAPE), vec(LOINS), vec(MIDDLE)];
const [fromNeck, upLoins, downLoins] = [
  nape.clone().sub(neckAt),
  loins.clone().sub(waist),
  loins.clone().sub(nape),
];
const both = <T>(make: (side: -1 | 1) => T) => [make(-1), make(1)] as const;
const hipsOut = both((side) => vec(HIP, side).sub(waist));
const collars = both((side) => vec(COLLAR, side).sub(nape));
const shoulders = both((side) => vec(SHOULDER, side).sub(vec(COLLAR, side)));
const sockets = both((side) => vec(SHOULDER, side).sub(nape));
const [ball, sole] = [vec(BALL), vec(SOLE)];
/** From the middle of the sole: the ball of the foot, the end of the heel, and the ankle. */
const fromSole = {
  ball: ball.clone().sub(sole),
  heel: new Vector3(0, 0, 0.115),
  ankle: sole.clone().negate(),
};
/** A leg is never quite straight. */
const LONGEST = (THIGH + SHIN) * 0.9985;
/** The furthest that a foot goes up on its toes. */
const RAISED = 1.15;
const REACH = (UPPER + FORE) * 0.985;
/** Metres that a shoulder comes after a hand that is out of reach. */
const GIVES = 0.075;

/** The joints of somebody, and how they follow from a posture. */
export class Joints {
  readonly root = new Object3D();
  readonly skeleton: Skeleton;
  private readonly bones: readonly Bone[];
  private readonly arms: readonly [ArmJoints, ArmJoints];
  private readonly spot = new Vector3();
  private readonly nape = new Vector3();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly along = new Vector3();
  private readonly pole = new Vector3();
  private readonly knee = new Vector3();
  private readonly aside = new Vector3();
  private readonly back = new Vector3();
  private readonly turn = new Quaternion();
  private readonly tilt = new Quaternion();
  private readonly basis = new Matrix4();
  /** Where the hips of each leg are, for whoever puts the feet somewhere. */
  readonly hips = [new Vector3(), new Vector3()] as const;

  constructor() {
    const { bones, unbent } = restingBones();
    this.bones = bones;
    this.arms = both((side) => {
      const i = side < 0 ? 0 : 1;
      return new ArmJoints(side, bones.slice(armOf(i), armOf(i) + 21));
    });
    for (const { root } of this.arms) this.root.add(root);
    for (const bone of bones) if (!bone.parent) this.root.add(bone);
    this.root.name = 'figure-joints';
    this.skeleton = new Skeleton([...bones], unbent);
  }

  bone(i: number): Bone {
    const bone = this.bones[i];
    if (!bone) throw new Error('No such joint');
    return bone;
  }

  /** What a hand holds hangs on this. */
  palm(i: 0 | 1): Bone {
    return this.bone(armOf(i) + HAND);
  }

  private put(i: number, at: Vector3, turn: Quaternion): Bone {
    const bone = this.bone(i);
    bone.position.copy(at);
    bone.quaternion.copy(turn);
    return bone;
  }

  /** The middle between the hips of somebody who holds their back straight. */
  upright(posture: Posture, out: Vector3): Vector3 {
    this.napeOf(posture, out);
    return out.add(this.spot.copy(waist).sub(nape).applyQuaternion(posture.chest));
  }
  /** Where an arm hangs from, before that shoulder is moved. */
  shoulder(posture: Posture, i: 0 | 1, out: Vector3): Vector3 {
    this.napeOf(posture, out);
    return out.add(this.spot.copy(sockets[i]).applyQuaternion(posture.chest));
  }
  /** Where their neck starts, which hangs on their eyes. */
  private napeOf({ eyes, head, chest }: Posture, out: Vector3): Vector3 {
    const { spot, turn } = this;
    turn.slerpQuaternions(chest, head, 0.5);
    out.copy(neckAt).applyQuaternion(head).add(eyes);
    return out.add(spot.copy(fromNeck).applyQuaternion(turn));
  }

  pose(posture: Posture): void {
    const { eyes, head, chest, middle, hips, fill, shrugs, hands, feet } = posture;
    const { spot, turn, tilt } = this;
    this.put(HEAD, eyes, head);
    // The neck shares what lies between the head and the chest.
    const root = this.napeOf(posture, this.nape);
    turn.slerpQuaternions(chest, head, 0.5);
    this.put(NECK, spot.copy(neckAt).applyQuaternion(head).add(eyes), turn);
    const breast = this.put(CHEST, root, chest);
    const air = fill - 0.5;
    breast.scale.set(1 + 0.016 * air, 1, 1 + 0.05 * air);
    middle.y -= this.sinks(posture);
    this.put(HIPS, middle, hips);
    // And the small of the back what lies between the chest and the hips.
    const loin = this.bone(WAIST);
    loin.quaternion.slerpQuaternions(hips, chest, 0.5);
    loin.position
      .copy(upLoins)
      .applyQuaternion(hips)
      .add(middle)
      .add(spot.copy(downLoins).applyQuaternion(chest).add(root))
      .multiplyScalar(0.5);

    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const hand = hands[i];
      const collar = this.put(
        collarOf(i),
        spot.copy(collars[i]).applyQuaternion(chest).add(root),
        chest,
      );
      // It turns on the breastbone, up and ahead.
      const { x: ahead, y: up } = shrugs[i];
      const long = shoulders[i].length();
      collar.quaternion.multiply(
        turn
          .setFromAxisAngle(Z, (side * (up + 0.008 * air)) / long)
          .multiply(tilt.setFromAxisAngle(Y, (side * ahead) / long)),
      );
      const shoulder = this.from
        .copy(shoulders[i])
        .applyQuaternion(collar.quaternion)
        .add(collar.position);
      // What is out of reach is gone after with the shoulder.
      const wrist = this.along
        .set(0, 0, 0.055)
        .applyQuaternion(hand.turn)
        .add(hand.at)
        .sub(shoulder);
      const far = wrist.length() - REACH;
      if (far > 0) {
        wrist.normalize();
        const give = Math.min(GIVES, far);
        shoulder.addScaledVector(wrist, give);
        collar.position.addScaledVector(wrist, give * 0.8);
      }
      this.arms[i].hang(hand, shoulder, hand.pole);
      this.leg(i, feet[i], hips, middle);
    }
  }

  /** Where the ankle of a foot is that goes up on its toes that far, or on its heel. */
  private ankle(foot: FootAt, tip: number, out: Vector3): Vector3 {
    const over = tip > 0 ? fromSole.ball : fromSole.heel;
    this.turn.setFromAxisAngle(X, -tip);
    out.copy(fromSole.ankle).sub(over).applyQuaternion(this.turn).add(over);
    return out.applyQuaternion(foot.turn).add(foot.at);
  }

  /** Metres that the hips have to come down for the feet that are ahead of them to be in reach. */
  private sinks({ feet, hips, middle, sinks }: Posture): number {
    const { from, to, along } = this;
    let most = 0;
    if (!sinks) return most;
    for (const i of [0, 1] as const) {
      from.copy(hipsOut[i]).applyQuaternion(hips).add(middle);
      to.subVectors(this.ankle(feet[i], feet[i].raise, to), from);
      const flat = Math.hypot(to.x, to.z);
      const ahead = smooth(along.set(0, 0, -1).applyQuaternion(feet[i].turn).dot(to) / 0.12);
      const down = Math.sqrt(Math.max(0, LONGEST * LONGEST - flat * flat));
      most = Math.max(most, ahead * clamp(-to.y - down, 0, sinks));
    }
    return most;
  }

  /** Two bones from the hip to a foot that stands, or hangs, where it is told to. */
  private leg(i: 0 | 1, foot: FootAt, hips: Quaternion, middle: Vector3): void {
    const { from, to, along, pole, knee, spot, turn } = this;
    const [thigh, shin, boot, toes] = [0, 1, 2, 3].map((n) => this.bone(legOf(i) + n));
    if (!thigh || !shin || !boot || !toes) return;
    from.copy(hipsOut[i]).applyQuaternion(hips).add(middle);
    this.hips[i].copy(from);
    let { raise } = foot;
    const ankle = (tip: number) => this.ankle(foot, tip, to);
    // What is ahead of them comes down on its heel, and only what is behind goes up on its toes.
    const behind = along.set(0, 0, -1).applyQuaternion(foot.turn).dot(ankle(raise).sub(from)) < 0;
    if (foot.stands && behind && ankle(raise).distanceTo(from) > LONGEST) {
      let [low, high] = [Math.max(0, raise), RAISED];
      for (let n = 0; n < 9; n++) {
        const half = (low + high) / 2;
        if (ankle(half).distanceTo(from) > LONGEST) low = half;
        else high = half;
      }
      raise = high;
    }
    ankle(raise);
    turn.setFromAxisAngle(X, -raise);
    boot.quaternion.copy(foot.turn).multiply(turn);

    along.subVectors(to, from);
    const far = clamp(along.length(), 0.16, LONGEST);
    along.normalize();
    const near = (far * far + THIGH * THIGH - SHIN * SHIN) / (2 * far);
    const ring = Math.sqrt(Math.max(0, THIGH * THIGH - near * near));
    pole.copy(foot.knee);
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    knee.copy(from).addScaledVector(along, near).addScaledVector(pole, ring);
    to.copy(from).addScaledVector(along, far);
    this.lay(thigh, from, knee);
    this.lay(shin, knee, to);
    foot.raise = raise;
    boot.position.copy(to);
    toes.quaternion
      .copy(boot.quaternion)
      .multiply(turn.setFromAxisAngle(X, Math.max(0, raise) * foot.toes));
    toes.position.copy(spot.copy(ball).applyQuaternion(boot.quaternion)).add(to);
  }

  /** Put a bone between two joints, with its front to where the knee points. */
  private lay(bone: Bone, from: Vector3, to: Vector3): void {
    const { basis, pole, back, aside, spot } = this;
    spot.subVectors(from, to).normalize();
    back.copy(pole).addScaledVector(spot, -pole.dot(spot)).normalize().negate();
    aside.crossVectors(spot, back);
    bone.quaternion.setFromRotationMatrix(basis.makeBasis(aside, spot, back));
    bone.position.copy(from);
  }

  /** A skin that follows these joints wherever they are. */
  skin(shape: BufferGeometry, material: Material): SkinnedMesh<BufferGeometry, Material> {
    const mesh = new SkinnedMesh(shape, material);
    mesh.bind(this.skeleton, NOTHING);
    mesh.boundingSphere = new Sphere(new Vector3(0, -0.7, -0.2), 1.5);
    return mesh;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
  }
}
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
