import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Handles } from '../../contracts';
import { FORE, PALM, UPPER } from '../arm-model';
import { stepAt, type BodyMotion } from '../body';
import { laid, unpack, blank } from '../pose';
import { clamp, drift, ease, mix, smooth, Spring, turnTo } from '../springs';
import { makePosture, type HandAt, type Joints } from './joints';
import { Tread } from './tread';

/** What a hand is at, as whoever it belongs to sees it, put where it is in the world. */
export interface Given {
  readonly hand: HandAt;
  /** How much it is about that and nothing else, and how much it only carries something. */
  doing: number;
  carries: number;
}

export interface Moment {
  readonly dt: number;
  readonly now: number;
  readonly still: boolean;
  readonly body: BodyMotion;
  /** Between their eyes, and the way that they look, in the world. */
  readonly eyes: Vector3;
  readonly gaze: Quaternion;
  /** How high the ground under them is. */
  readonly ground: number;
  /** What they sit on, until they are on their feet again. */
  readonly chair: Handles | null;
  readonly given: readonly [Given, Given];
}

/** Metres from the ground to the eyes of somebody who stands. */
const TALL = 1.62;
/** Radians that a head turns on its neck, and that the chest turns on the hips. */
const [NECKS, TWISTS] = [1.15, 0.72];
/** Radians that the hips turn towards where they walk, when they look somewhere else. */
const TURNS_OUT = 0.95;
/** Metres that they shift over the leg that they stand on, and radians that the other hip drops. */
const [SHIFTS, DROPS] = [0.05, 0.1];
/** How stiff the arms hang from the shoulders, and how soon they stop swinging. */
const [HANGS, SWINGS] = [12.5, 0.5];

/** Metres that whoever sits is lower in the hips, and that their palms lie higher on their thighs. */
const [SLUMP, LIES] = [0.035, 0.03];
/** Metres that the hips go down at most for a foot that comes down ahead of them. */
const SINKS = 0.07;

const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, -1);
const { PI } = Math;
const relaxed = [0.3, 0.37, 0.44, 0.52] as const;

/** One arm that hangs: how far it is ahead, out to the side, bent, and turned in. */
class Hanging {
  readonly flex = new Spring(0.05);
  readonly out = new Spring(0.1);
  readonly bend = new Spring(0.24);
  readonly inward = new Spring(0.35);
}

/**
 * How somebody carries themselves. Their eyes and hands are where the player has put them, and the
 * rest follows as it does in a body: the feet hold the ground, the hips go over the feet, the back
 * bends between the hips and the neck, and the arms swing against the legs.
 */
export class Bearing {
  readonly posture = makePosture();
  readonly tread = new Tread();
  private known = false;
  private readonly last = new Vector3();
  private readonly speed = new Vector3();
  private readonly push = new Vector3();
  /** Which way the hips and the chest face. */
  private yaw = 0;
  private readonly round = new Spring();
  /** Radians that they lean ahead, and to their right. */
  private readonly lean = new Spring();
  private readonly tip = new Spring();
  private readonly list = new Spring();
  private readonly shift = new Spring();
  /** How far their arms are bent up and their fists closed, as in somebody who runs. */
  private readonly jogs = new Spring();
  private readonly arms = [new Hanging(), new Hanging()] as const;
  private halts = false;
  private air = 0;
  private climb = 0;
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly under = new Vector3();
  private readonly spot = new Vector3();
  private readonly way = new Vector3();
  private readonly upper = new Vector3();
  private readonly hinge = new Vector3();
  private readonly fore = new Vector3();
  private readonly thumb = new Vector3();
  private readonly frame = new Quaternion();
  private readonly turn = new Quaternion();
  private readonly basis = new Matrix4();
  private readonly aside = new Vector3();
  private readonly lap = makePosture().hands[0];
  private readonly pose = blank();

  constructor(private readonly joints: Joints) {}

  forget(): void {
    this.known = false;
  }

  update(moment: Moment): void {
    const { dt, now, still, body, eyes, gaze, ground, chair, given } = moment;
    const { posture, angles, last, speed, push, way, lean, tip, list, shift, round } = this;
    angles.setFromQuaternion(gaze, 'YXZ');
    const [looks, nods] = [angles.y, angles.x];
    way.subVectors(eyes, last);
    if (way.lengthSq() > 0.25) this.known = false;
    last.copy(eyes);
    if (!this.known) {
      speed.set(0, 0, 0);
      push.set(0, 0, 0);
      this.yaw = looks;
      round.set(looks);
      for (const one of [lean, tip, list, shift, this.jogs]) one.set(0);
      this.tread.forget();
    } else if (dt > 0) {
      way.divideScalar(dt).setY(0);
      const before = this.spot.copy(speed);
      speed.lerp(way, ease(dt, 16));
      push.lerp(before.subVectors(speed, before).divideScalar(dt).clampLength(0, 14), ease(dt, 9));
    }
    this.known = true;

    // They have let go when the way that they still have goes all at once.
    const brakes = -(push.x * speed.x + push.z * speed.z);
    this.halts = brakes > (this.halts ? 0.2 : 3) * Math.hypot(speed.x, speed.z);

    // Which way they go, and what that does to the hips. Whoever walks backwards turns them too.
    const pace = Math.hypot(speed.x, speed.z);
    const go = still ? 0 : body.pace;
    let aside = turnTo(looks, Math.atan2(-speed.x, -speed.z));
    const backwards = Math.abs(aside) > 1.75;
    if (backwards) aside = turnTo(PI, aside);
    const turned = pace > 0.3 ? clamp(aside, -1, 1) * TURNS_OUT : 0;
    const goal = mix(
      this.tread.yaw + 0.22 * clamp(turnTo(this.tread.yaw, looks), -1, 1),
      looks + turned,
      go,
    );
    if (still) this.yaw = looks;
    else this.yaw += turnTo(this.yaw, goal) * ease(dt, mix(7, 11, go));
    // A neck and a back only turn so far.
    const most = NECKS + TWISTS;
    this.yaw = looks - clamp(turnTo(this.yaw, looks), -most, most);

    const jog = smooth((pace - 1.8) / 1.2);
    this.jogs.step(dt, jog * go, 9);
    const { run } = body;
    const gait = body.gait * 2 * PI;
    // Ahead and to the side, as the hips see it.
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const ahead = -speed.x * sin - speed.z * cos;
    const pushed = -push.x * sin - push.z * cos;
    const across = push.x * cos - push.z * sin;
    const forth = clamp(ahead / Math.max(0.4, pace), -1, 1) * go;

    const height = Math.max(0.3, eyes.y - ground);
    const sits = chair && !still ? smooth((TALL - 0.03 - height) / 0.27) : chair ? 1 : 0;
    const low = clamp(TALL - height, 0, 0.8) * (1 - sits);
    this.air +=
      (Number(body.mode === 'airborne' && !still && !chair) - this.air) *
      (still ? 1 : ease(dt, 13));
    this.climb = body.climb;

    lean.step(
      dt,
      0.012 +
        go * (0.035 + 0.05 * jog + 0.075 * run) * (forth < 0 ? -0.4 : 1) +
        clamp(pushed * 0.018, -0.13, 0.15) +
        0.09 * body.load +
        0.05 * body.sodden,
      7,
      0.8,
    );
    tip.step(dt, clamp(across * 0.012, -0.08, 0.08), 7, 0.8);
    // Over the foot that is on the ground, and over the leg that they rest on.
    const rests = body.weight * (1 - go) * (1 - sits);
    const walks = go * (1 - 0.35 * jog);
    list.step(
      dt,
      DROPS * rests + 0.055 * walks * Math.cos(gait - 1.05) + (still ? 0 : 0.03 * this.tread.bears),
      16,
      0.9,
    );
    shift.step(
      dt,
      SHIFTS * rests +
        0.02 * walks * Math.cos(gait - 1.85) +
        (1 - go) * (0.024 * this.tread.bears + (still ? 0 : 0.005 * drift(now * 0.7, 4))),
      mix(4.5, 16, Math.max(go, Math.abs(this.tread.bears))),
      0.9,
    );

    // The chest lies between where they look and where the hips are.
    const twist = clamp(turnTo(this.yaw, looks), -1.6, 1.6);
    const swing = go * (0.07 + 0.045 * jog + 0.05 * run) * forth;
    const chestYaw = this.yaw + twist * 0.52 - swing * Math.cos(gait - 0.35);
    round.value = chestYaw + turnTo(chestYaw, round.value);
    const spun = round.speed;
    round.step(dt, chestYaw, 11, 0.85);
    if (still) round.set(chestYaw);
    const over = turnTo(round.value, looks);
    if (Math.abs(over) > NECKS) round.value = looks - Math.sign(over) * NECKS;
    const settles = 1 - go;
    const bow =
      lean.value +
      0.95 * low +
      0.1 * settles * clamp(-nods, -0.4, 1) +
      (still ? 0 : settles * 0.008 * drift(now * 0.55, 2)) -
      0.02 * (body.fill - 0.5) * (0.4 + body.effort);
    const sway = still ? 0 : settles * 0.008 * drift(now * 0.6, 6);
    posture.eyes.copy(eyes);
    posture.head.copy(gaze);
    posture.fill = still ? 0.5 : body.fill;
    if (chair) this.seated(chair, sits, round.value, bow, nods);
    else
      posture.chest.setFromEuler(
        angles.set(-bow, round.value, -0.45 * list.value - tip.value + sway, 'YXZ'),
      );

    const { middle, hips, feet, hands, shrugs } = posture;
    this.joints.upright(posture, middle);
    const upright = this.spot.set(shift.value * (1 - sits), -SLUMP * sits, -0.03 * go * jog);
    middle.add(upright.applyAxisAngle(UP, this.yaw));
    // The hip of the leg that goes ahead goes along with it.
    const reach = go * (0.1 + 0.05 * jog + 0.03 * run) * forth;
    if (!chair)
      hips.setFromEuler(
        angles.set(
          -(0.05 + 0.6 * lean.value + 0.62 * low),
          this.yaw + reach * Math.cos(gait - 0.1),
          list.value,
          'YXZ',
        ),
      );

    // The feet, under the root of the neck and not under the eyes, which look over them.
    const { under } = this;
    under.set(0, 0, 0.112 + 0.12 * low).applyAxisAngle(UP, mix(this.yaw, looks, 0.4 * settles));
    under.add(eyes).setY(ground);
    this.tread.update(
      {
        ...{ dt, still, body, under, speed, halts: this.halts && !still },
        ...{ yaw: this.yaw, stands: looks, air: chair ? 0 : this.air },
      },
      feet,
    );
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const { knee, turn } = feet[i];
      knee.set(side * (0.05 + 0.55 * low + 0.1 * this.air), 0, -1).applyQuaternion(turn);
      if (this.climb > 0.01 && !chair) this.rungs(i, body, ground);
      if (chair) this.foot(i, chair, sits);
    }

    const effort = 0.4 + body.effort;
    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const phase = gait + (i ? PI : 0);
      const { doing, carries, hand: at } = given[i];
      const free = 1 - doing;
      shrugs[i].set(
        free * swing * 0.09 * Math.cos(phase - 0.35) + 0.02 * doing,
        0.01 * (body.fill - 0.5) * effort + 0.012 * run * go,
        0,
      );
      const arm = this.arms[i];
      const { flex, out, bend, inward } = arm;
      // An arm on its spring comes late, and the more so the faster they go: so it is asked early.
      const pulse = (go * 2 * PI * pace) / (2 * stepAt(pace));
      const r = Math.min(0.95, pulse / HANGS);
      const early = Math.atan2(2 * SWINGS * r, 1 - r * r);
      const beat = Math.cos(phase - 0.3 + early) * forth;
      const holds = 1 - 0.72 * carries;
      const idle = still ? 0 : settles * 0.022;
      const slow = now * 0.5 + i * 7;
      flex.step(
        dt,
        mix(0.05, -0.1 * jog + beat * (0.36 + 0.1 * jog + 0.22 * run) * holds, go) +
          0.1 * carries -
          side * clamp(spun, -5, 5) * 0.045 -
          clamp(pushed, -8, 8) * 0.016 +
          0.35 * bow +
          0.25 * this.air +
          idle * drift(slow, 3),
        HANGS,
        SWINGS,
      );
      out.step(
        dt,
        0.105 +
          0.06 * go * jog +
          Math.min(0.12, Math.abs(spun) * 0.03) +
          0.4 * this.air +
          0.06 * body.sodden +
          side * clamp(-across, -8, 8) * 0.01 +
          idle * drift(slow, 5),
        10,
        0.55,
      );
      bend.step(
        dt,
        Math.max(
          mix(0.2, 0.3 + 0.95 * jog + 0.3 * run + beat * (0.17 + 0.1 * jog), go) +
            0.35 * this.air +
            idle * 1.4 * drift(slow, 8),
          1.2 * carries + 0.06 * beat * go,
        ),
        11,
        0.8,
      );
      inward.step(dt, 0.3 - 0.06 * go * jog - 0.12 * carries + idle * drift(slow, 11), 8);
      this.hang(i, hands[i], bow, this.jogs.value, still ? 0 : now, carries, at);
      if (chair) this.palm(i, chair, sits, hands[i]);
      if (chair) this.onLap(at, sits);
      if (doing > 0) {
        this.elbow(i, at);
        this.blend(hands[i], at, smooth(doing));
      }
    }
    posture.sinks = SINKS * (1 - sits);
    this.joints.pose(posture);
    for (const i of [0, 1] as const) if (feet[i].stands) this.tread.raised(i, feet[i].raise);
  }

  /** An arm that hangs from the shoulder, however the shoulder is. */
  private hang(
    i: 0 | 1,
    hand: HandAt,
    bow: number,
    jog: number,
    now: number,
    carries: number,
    at: HandAt,
  ): void {
    const { posture, angles, frame, turn, upper, hinge, fore, thumb, spot, aside, basis } = this;
    const side = i ? 1 : -1;
    const { flex, out, bend, inward } = this.arms[i];
    // The weight of an arm keeps it upright under a back that leans.
    frame.setFromEuler(angles.set(-0.25 * bow, this.round.value, 0, 'YXZ'));
    turn.setFromEuler(angles.set(flex.value, 0, side * out.value, 'ZXY'));
    upper.set(0, -1, 0).applyQuaternion(turn);
    hinge
      .copy(AHEAD)
      .applyAxisAngle(UP, side * inward.value)
      .applyQuaternion(turn);
    const [s, c] = [Math.sin(bend.value), Math.cos(bend.value)];
    fore.copy(upper).multiplyScalar(c).addScaledVector(hinge, s);
    thumb.copy(hinge).multiplyScalar(c).addScaledVector(upper, -s);
    for (const one of [upper, hinge, fore, thumb]) one.applyQuaternion(frame);
    this.joints.shoulder(posture, i, spot);
    hand.at.copy(spot).addScaledVector(upper, UPPER).addScaledVector(fore, FORE);
    // The elbow is behind the line from the shoulder to the hand.
    hand.pole.copy(upper).multiplyScalar(UPPER).add(spot);
    hand.pole.sub(spot.add(hand.at).multiplyScalar(0.5));
    if (hand.pole.lengthSq() < 1e-4) hand.pole.copy(hinge).negate();
    // Fingers hang a little straighter than the forearm, and the backs of the hands turn ahead.
    const drops = 0.16 * (1 - jog) * (1 - carries);
    aside.crossVectors(fore, thumb).normalize();
    fore.applyAxisAngle(aside, -drops);
    thumb.applyAxisAngle(aside, -drops);
    thumb.applyAxisAngle(fore, -side * mix(0.62, 0.2, Math.max(jog, carries)));
    hand.at.addScaledVector(fore, PALM);
    fore.negate();
    aside.crossVectors(thumb, fore);
    hand.turn.setFromRotationMatrix(basis.makeBasis(aside, thumb, fore));
    for (let f = 0; f < 4; f++) {
      const rest = (relaxed[f] ?? 0) + 0.2 * jog + 0.035 * drift(now * 0.45 + f * 0.5, 21 + i);
      hand.curl[f] = mix(rest, at.curl[f] ?? 0, carries);
    }
    hand.thumb = mix(0.32 + 0.3 * jog, at.thumb, carries);
    hand.spread = 0.01;
    hand.straight = 0;
  }

  /** Which way the elbow goes behind a hand that is at something: out and down, as they see it. */
  private elbow(i: 0 | 1, hand: HandAt): void {
    const { spot, fore, upper, aside, posture } = this;
    const side = i ? 1 : -1;
    fore.set(0, 0, PALM).applyQuaternion(hand.turn).add(hand.at);
    fore.subVectors(this.joints.shoulder(posture, i, spot), fore).normalize();
    upper.set(0, -1, 0).addScaledVector(fore, fore.y);
    if (upper.lengthSq() < 1e-4) upper.set(0, 0, 1).applyQuaternion(posture.chest);
    upper.normalize();
    aside.crossVectors(fore, upper).normalize();
    if (spot.set(side, 0, 0).applyQuaternion(posture.chest).dot(aside) < 0) aside.negate();
    const lift = 0.5 + hand.elbow;
    hand.pole.copy(upper).multiplyScalar(Math.cos(lift)).addScaledVector(aside, Math.sin(lift));
  }

  /** From how a hand hangs to what it does. */
  private blend(hand: HandAt, to: HandAt, share: number): void {
    if (share <= 0) return;
    hand.at.lerp(to.at, share);
    hand.turn.slerp(to.turn, share);
    hand.pole.normalize().lerp(this.way.copy(to.pole).normalize(), share);
    for (let f = 0; f < 4; f++) hand.curl[f] = mix(hand.curl[f] ?? 0, to.curl[f] ?? 0, share);
    hand.thumb = mix(hand.thumb, to.thumb, share);
    hand.spread = mix(hand.spread, to.spread, share);
    hand.straight = mix(hand.straight, to.straight, share);
  }

  /** On a ladder one foot after the other goes up a rung, while the other one stands. */
  private rungs(i: 0 | 1, body: BodyMotion, ground: number): void {
    const foot = this.posture.feet[i];
    const side = i ? 1 : -1;
    const at = (((body.grip + (i ? 0 : 0.5)) % 1) + 1) % 1;
    const high = at < 0.6 ? 0.34 * (1 - at / 0.6) : 0.34 * smooth((at - 0.6) / 0.4);
    const { spot } = this;
    spot
      .set(side * 0.1, 0, -0.2)
      .applyAxisAngle(UP, this.yaw)
      .add(this.under);
    spot.y = ground + 0.06 + high;
    foot.at.lerp(spot, this.climb);
    foot.raise = mix(foot.raise, 0.12, this.climb);
    foot.stands = false;
  }

  /** A back in a chair, which leans on it a little and follows the look. */
  private seated(chair: Handles, sits: number, yaw: number, bow: number, nods: number): void {
    const { angles, posture, turn, frame } = this;
    chair.seat.getWorldQuaternion(turn);
    angles.setFromQuaternion(turn, 'YXZ');
    const faces = angles.y;
    this.yaw = faces;
    const looks = clamp(turnTo(faces, yaw), -0.9, 0.9);
    const folded = chair.rests === 'folded';
    const back = (folded ? 0.02 : -0.13) + 0.12 * clamp(-nods, -0.4, 1);
    turn.setFromEuler(angles.set(-bow, yaw, 0, 'YXZ'));
    frame.setFromEuler(angles.set(-back, faces + 0.34 * looks, 0.02, 'YXZ'));
    posture.chest.slerpQuaternions(turn, frame, sits);
    turn.setFromEuler(angles.set(-0.05, faces, 0, 'YXZ'));
    frame.setFromEuler(angles.set(folded ? 0.12 : 0.3, faces + 0.05 * looks, 0, 'YXZ'));
    posture.hips.slerpQuaternions(turn, frame, sits);
  }
  private foot(i: 0 | 1, chair: Handles, sits: number): void {
    const foot = this.posture.feet[i];
    const { turn, way } = this;
    const side = i ? 1 : -1;
    const sole = chair.soles[i];
    sole.getWorldPosition(foot.at);
    sole.getWorldQuaternion(foot.turn);
    foot.raise = 0;
    foot.stands = sits < 0.5;
    chair.seat.getWorldQuaternion(turn);
    if (chair.rests === 'folded') way.set(side, 0.1, -0.35);
    else way.set(side * 0.2, 1, -0.4);
    foot.knee
      .set(side * 0.05, 0, -1)
      .lerp(way, sits)
      .applyQuaternion(turn);
  }
  /** A hand on a thigh. */
  private palm(i: 0 | 1, chair: Handles, sits: number, hand: HandAt): void {
    const { pose, lap, basis, turn } = this;
    const side = i ? 1 : -1;
    const grip = chair.grips[i];
    grip.updateWorldMatrix(true, false);
    laid(basis.copy(grip.matrixWorld), side, pose);
    unpack(pose, side, lap);
    chair.seat.getWorldQuaternion(turn);
    lap.pole.set(side * 0.8, -0.7, 0.4).applyQuaternion(turn);
    if (chair.rests === 'chair') lap.at.y += LIES * sits;
    this.blend(hand, lap, sits);
  }
  /** Their legs are fuller than those that they see themselves, so a hand on them lies higher. */
  private onLap(hand: HandAt, sits: number): void {
    const { lap } = this;
    const off = Math.hypot(hand.at.x - lap.at.x, hand.at.z - lap.at.z);
    const y = lap.at.y - sits * 0.004;
    if (hand.at.y < y) hand.at.y = mix(hand.at.y, y, smooth(1.6 - off / 0.12));
  }
}
