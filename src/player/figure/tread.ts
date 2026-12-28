import { Vector3 } from 'three';
import { stepAt, type BodyMotion } from '../body';
import { chance, clamp, ease, mix, smooth, turnTo } from '../springs';
import type { FootAt } from './joints';

/** Metres that a foot can go along under them while it stays where it is. */
const TRAVEL = 0.86;
/** The share of a step for which a foot of somebody who strolls is on the ground. */
const STROLLS = 0.62;
/** Seconds that a foot takes when they do not go anywhere: to the side, or round. */
const SHUFFLE = 0.36;
/** Metres and radians that a foot may be out of its place before it is put right. */
const [OUT, ROUND] = [0.062, 0.3];

/** Seconds that somebody who lets go still goes on at the speed that they had. */
const STOPS = 1 / 16;

const UP = new Vector3(0, 1, 0);

/** What the feet have to know of the rest of them. */
export interface Going {
  readonly dt: number;
  readonly still: boolean;
  readonly body: BodyMotion;
  /** The spot on the ground under the middle of them. */
  readonly under: Vector3;
  /** Metres a second, over the ground. */
  readonly speed: Vector3;
  /** The way that their hips face as they go, and the way that they would stand. */
  readonly yaw: number;
  readonly stands: number;
  /** How much of them is in the air. */
  readonly air: number;
  /** Whether they are about to stand still. */
  readonly halts: boolean;
}

class Foot {
  /** Where its sole lies, or would if it was flat. */
  readonly at = new Vector3();
  yaw = 0;
  raise = 0;
  /** How far it is on its way to somewhere else, or 1 when it stands. */
  way = 1;
  /** Seconds that it takes there by itself, or 0 when the gait carries it. */
  lasts = 0;
  readonly from = new Vector3();
  fromYaw = 0;
  fromRaise = 0;
  /** It left the ground to go somewhere, and swings through even if they stop on the way. */
  swings = false;
  /** The part of a stride that was already over when it left the ground. */
  late = 0;
  readonly goal = new Vector3();
  goalYaw = 0;
  high = 0;

  lift(late: number, lasts: number, high: number): void {
    this.from.copy(this.at);
    this.fromYaw = this.yaw;
    this.fromRaise = this.raise;
    this.way = 0;
    this.late = late;
    this.lasts = lasts;
    this.swings = !lasts;
    this.high = high;
  }
  get down(): boolean {
    return this.way >= 1;
  }
}

/**
 * Where both feet are. One that stands stays on its spot in the world until it is lifted, so nobody
 * slides: they walk in the time of `BodyMotion.gait`, and shuffle round or put their feet straight
 * when they stand.
 */
export class Tread {
  private readonly feet = [new Foot(), new Foot()] as const;
  private known = false;
  private readonly spot = new Vector3();
  /** Where they stand, or will when they have stopped. */
  private readonly base = new Vector3();
  /** The way that they stood when they last put their feet down for it. */
  private faces = 0;
  private waits = 0;
  private turns = 0;

  forget(): void {
    this.known = false;
  }

  /** The way that both feet point, between them. */
  get yaw(): number {
    const [left, right] = this.feet;
    return left.yaw + turnTo(left.yaw, right.yaw) / 2;
  }
  /** How much of their weight is on the right foot, by whether the other one is up. */
  get bears(): number {
    const [left, right] = this.feet;
    const up = ({ way }: Foot) => Math.sin(Math.PI * clamp(way, 0, 1));
    return up(left) - up(right);
  }

  /** The share of a stride for which a foot is down, at that speed. */
  static down(speed: number): number {
    return Math.min(STROLLS, TRAVEL / (2 * stepAt(speed)));
  }

  /** Where a foot belongs under somebody who stands facing `yaw`. */
  private rest(i: 0 | 1, { body }: Going, yaw: number, out: Vector3): number {
    const side = i ? 1 : -1;
    // The leg that carries less is put a little out and ahead, and turned out.
    const free = clamp(-side * body.weight, 0, 1);
    out
      .set(side * (0.102 + 0.04 * free), 0, (i ? 0.014 : -0.012) - 0.06 * free)
      .applyAxisAngle(UP, yaw)
      .add(this.base);
    return yaw - side * (0.1 + 0.03 * chance(this.turns, 7 + i) + 0.16 * free);
  }

  update(going: Going, out: readonly [FootAt, FootAt]): void {
    const { dt, still, body, under, speed, air } = going;
    const { feet, spot } = this;
    this.base.copy(under);
    if (going.halts) this.base.addScaledVector(speed, STOPS);
    if (!this.known || still) {
      this.faces = going.stands;
      for (const i of [0, 1] as const) {
        const foot = feet[i];
        foot.yaw = this.rest(i, going, going.stands, foot.at);
        foot.raise = 0;
        foot.way = 1;
      }
      this.known = true;
    }
    const pace = Math.hypot(speed.x, speed.z);
    const goes = body.pace > 0.25 && pace > 0.15 && !going.halts;
    const stride = 2 * stepAt(pace);
    const down = Tread.down(pace);
    const jog = smooth((pace - 1.8) / 1.2);
    // Whoever goes backwards comes down on their toes and leaves with the heel.
    const back = -speed.x * Math.sin(going.yaw) - speed.z * Math.cos(going.yaw) < -0.1;
    const [lands, leaves] = back ? [0.4, -0.12] : [-mix(0.24, 0.08, jog), mix(0.95, 1.1, jog)];
    if (air < 0.5) {
      if (goes) this.waits = 0;
      else this.settle(going);
    }

    for (const i of [0, 1] as const) {
      const side = i ? 1 : -1;
      const foot = feet[i];
      const at = (((body.gait + (i ? 0 : 0.5)) % 1) + 1) % 1;
      if (goes && air < 0.5) {
        const swing = (at - down) / (1 - down);
        if (foot.down && swing > 0 && swing < 0.92)
          foot.lift(Math.min(0.75, swing), 0, 0.055 + 0.075 * jog + 0.09 * body.run);
        if (!foot.down) {
          // One that was only being put straight goes along with the others from here.
          if (foot.lasts) {
            foot.late = clamp((swing - foot.way) / (1 - Math.min(0.95, foot.way)), 0, 0.75);
            foot.lasts = 0;
          }
          if (swing <= 0) {
            foot.at.copy(foot.goal);
            foot.yaw = foot.goalYaw;
            foot.way = 1;
          } else foot.way = clamp((swing - foot.late) / (1 - foot.late), foot.way, 0.999);
        }
        if (!foot.down && foot.way < 0.86) {
          // Where they will be by then, and as far ahead of that as it is behind when it leaves.
          const left = ((1 - at) * stride) / pace;
          const ahead = (0.37 - 0.04 * jog) * down * stride;
          const across = side * mix(0.085, 0.05, Math.max(jog, body.run));
          spot.set(across, 0, 0).applyAxisAngle(UP, going.yaw);
          foot.goal
            .copy(under)
            .addScaledVector(speed, left + ahead / pace)
            .add(spot);
          foot.goal.y = under.y;
          foot.goalYaw = going.yaw - side * 0.07;
        }
      } else if (!foot.down) {
        if (!foot.lasts) foot.lasts = SHUFFLE;
        // Whoever stops with a foot in the air takes it back from where it was going to.
        const share = foot.swings ? ease(dt, 16) : 1;
        foot.goalYaw += turnTo(foot.goalYaw, this.rest(i, going, this.faces, spot)) * share;
        foot.goal.lerp(spot, share);
        foot.way = Math.min(1, foot.way + dt / foot.lasts);
        if (foot.way >= 1) {
          foot.at.copy(foot.goal);
          foot.yaw = foot.goalYaw;
        }
      }

      const one = out[i];
      one.stands = foot.down;
      one.toes = 1;
      if (foot.down) {
        // It comes down on the heel, and goes up on its toes again at the end.
        const gone = goes ? at / down : 0.4;
        const first = lands * (1 - smooth(gone / 0.2));
        const wish = goes ? first + leaves * smooth((gone - mix(0.36, 0.2, jog)) / 0.5) : 0;
        foot.raise += (wish - foot.raise) * ease(dt, goes ? 80 : 14);
      } else {
        const { way } = foot;
        const t = smooth(way);
        const carried = foot.swings;
        foot.at.lerpVectors(foot.from, foot.goal, carried ? mix(way, t, 0.72) : t);
        foot.at.y += foot.high * Math.sin(Math.PI * way ** 0.8);
        foot.yaw = foot.fromYaw + turnTo(foot.fromYaw, foot.goalYaw) * t;
        const land = carried ? lands : 0;
        const mid = !carried ? 0.16 : back ? 0.1 : 0.35 + 0.5 * jog;
        foot.raise =
          way < 0.3
            ? mix(foot.fromRaise, Math.max(foot.fromRaise * 0.6, mid), smooth(way / 0.3))
            : mix(Math.max(foot.fromRaise * 0.6, mid), land, smooth((way - 0.3) / 0.6));
        one.toes = 1 - smooth(way / 0.22);
      }
      if (air > 0.002) this.hang(i, going, foot);
      one.at.copy(foot.at);
      one.turn.setFromAxisAngle(UP, foot.yaw);
      one.raise = foot.raise;
    }
  }

  /** Remembers how far a heel really came up, for the way on from there. */
  raised(i: 0 | 1, raise: number): void {
    this.feet[i].raise = raise;
  }

  /** Off the ground both of them hang under the hips, one a little ahead of the other. */
  private hang(i: 0 | 1, going: Going, foot: Foot): void {
    const side = i ? 1 : -1;
    const { dt, under, yaw, air } = going;
    const { spot } = this;
    spot
      .set(side * 0.115, 0.02 + (i ? 0.1 : 0), i ? 0.17 : -0.07)
      .applyAxisAngle(UP, yaw)
      .add(under);
    foot.at.lerp(spot, ease(dt, 26) * air);
    foot.at.y = Math.max(foot.at.y, under.y);
    foot.raise += (0.55 - foot.raise) * ease(dt, 12) * air;
    foot.yaw += turnTo(foot.yaw, yaw - side * 0.08) * ease(dt, 10) * air;
    if (air < 0.5) return;
    // The moment that there is ground again, it stands on it.
    foot.way = 1;
    this.faces = yaw;
  }

  /** Standing, they look round first, and bring their feet after it one at a time. */
  private settle(going: Going): void {
    const { dt, stands, body } = going;
    const { feet, spot } = this;
    const [left, right] = feet;
    if (!left.down && !right.down) return;
    const off = turnTo(this.faces, stands);
    this.waits = Math.abs(off) > 0.24 ? this.waits + dt : 0;
    if (Math.abs(off) > 0.72 || this.waits > 0.9) {
      this.faces += off;
      this.waits = 0;
      this.turns++;
    }
    let worst: 0 | 1 | null = null;
    let most = 1;
    for (const i of [0, 1] as const) {
      const foot = feet[i];
      const other = feet[i ? 0 : 1];
      // The other one waits until this one is nearly there.
      if (!foot.down || (!other.down && other.way < 0.72)) continue;
      const yaw = this.rest(i, going, this.faces, spot);
      const away = Math.hypot(spot.x - foot.at.x, spot.z - foot.at.z) / OUT;
      const round = turnTo(foot.yaw, yaw);
      // They begin with the foot on the side that they turn to.
      const first = 1 + 0.5 * Math.sign(-round) * (i ? 1 : -1) * Number(Math.abs(round) > 0.2);
      // Whoever puts their weight on a leg does not step with that one.
      const free = 1 - 0.7 * clamp((i ? 1 : -1) * body.weight, 0, 1);
      const much = Math.max(away, Math.abs(round) / ROUND) * first * free;
      if (much > most) [worst, most] = [i, much];
    }
    if (worst === null) return;
    feet[worst].lift(0, SHUFFLE * (0.92 + 0.3 * chance(this.turns, 3)), 0.045);
  }
}
