import { Matrix4, Vector3 } from 'three';
import type { BodyMotion } from './body';
import { clamp, drift, ease, Spring } from './springs';

/** How the picture over the wrist hangs this frame, seen by somebody who reads it. */
export interface Hang {
  /** Radians: its top over to the left, its top nearer, and its left side nearer. */
  readonly roll: number;
  readonly pitch: number;
  readonly yaw: number;
  /** Metres that it is off its place, away from the wrist. */
  readonly lift: number;
  /**
   * How far that is ahead of what has only just begun to follow, in the same order. Whatever hangs
   * behind the picture is drawn there.
   */
  readonly trail: readonly [roll: number, pitch: number, yaw: number, lift: number];
}

const NONE = [0, 0, 0, 0] as const;
export const HELD: Hang = { roll: 0, pitch: 0, yaw: 0, lift: 0, trail: NONE };

/** The furthest that it goes each way. It is there to be read. */
const MOST = [0.15, 0.2, 0.12, 0.022] as const;
/** Metres a second. Whoever goes faster than a walk does not drag it any harder: they still read it. */
const BRISK = 3.4;
/** What a landing does to it, for each metre a second, and at the most. */
const [DROP, WORST] = [0.055, 0.42];

/**
 * How much the steps rock the picture and the arm that holds it. A runner's come faster, so each
 * of them does less, and what is on it goes past an aiming hand no quicker than at a walk.
 */
export const rock = ({ pace, run }: BodyMotion) => pace * (1 - 0.35 * run);

/**
 * The picture is held by its light alone, and by one end. Whoever wears the bracelet moves the
 * foot of it, and the rest comes after: it trails when they set off, swings past when they stop,
 * rocks with their steps, and floats up in a fall. With nobody moving it comes to rest, because
 * people aim at what is on it.
 */
export class Tether {
  private readonly at = [new Spring(), new Spring(), new Spring(), new Spring()] as const;
  private readonly late = [new Spring(), new Spring(), new Spring(), new Spring()] as const;
  private readonly now: [number, number, number, number] = [0, 0, 0, 0];
  private readonly behind: [number, number, number, number] = [0, 0, 0, 0];
  /** Metres a second to the right, up and ahead, and what they have been lately. */
  private readonly going = new Vector3();
  private readonly lately = new Vector3();
  private readonly course = new Vector3();
  private time = 0;

  /** For somebody on their own feet, or swimming. `course` is their way over the ground. */
  walk(dt: number, body: BodyMotion, course: Vector3, yaw: number, share: number): Hang {
    if (dt <= 0) return this.hang;
    const { going } = this;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    going.set(body.aside, 0, -course.x * sin - course.z * cos).clampLength(0, BRISK);
    going.y = body.rise;
    this.time += dt;
    const { wet, gait, stroke, pull } = body;
    // A step to each side and two dips in every stride.
    const stride = gait * Math.PI * 2;
    const step = rock(body);
    // Water is slow to let go of it, and never quite leaves it alone.
    const slow = (n: number) => wet * (0.35 + 0.65 * stroke) * drift(this.time * 1.15, n);
    if (body.landed > 1.5) this.at[3].speed -= Math.min(WORST, body.landed * DROP);
    return this.pull(
      dt,
      body.spin,
      body.nod,
      [
        0.016 * step * Math.sin(stride) + 0.032 * slow(3),
        0.008 * step * Math.cos(stride * 2) + 0.05 * slow(8) + 0.05 * pull,
        0.014 * step * Math.sin(stride + 0.9) + 0.03 * slow(13),
        0.0015 * step * Math.cos(stride * 2 + 0.6) + 0.004 * slow(17),
      ],
      wet,
      share,
    );
  }

  /** Aboard something. `going` is how that moves, as they see it, and `spin` how it turns. */
  ride(dt: number, going: Vector3, spin: number, nod: number, share: number): Hang {
    if (dt <= 0) return this.hang;
    this.going.copy(going);
    return this.pull(dt, spin, nod, NONE, 0, share);
  }

  private pull(
    dt: number,
    spin: number,
    nod: number,
    beat: readonly [number, number, number, number],
    wet: number,
    share: number,
  ): Hang {
    const { going, lately, course, at, late, now, behind } = this;
    // What has changed about the way they go. A steady pace only leans on it a little.
    lately.lerp(going, ease(dt, 3.2));
    course.subVectors(going, lately);
    const goals = [
      0.025 * course.x + 0.009 * going.x - 0.034 * spin,
      0.024 * course.z + 0.011 * going.z - 0.03 * nod,
      0.018 * course.x - 0.04 * spin,
      -0.0045 * course.y - 0.0012 * going.y - 0.006 * nod,
    ] as const;
    const rate = 11.5 - 4.5 * wet;
    for (const [i, most] of MOST.entries()) {
      const [front, back] = [at[i], late[i]];
      if (!front || !back) continue;
      const goal = clamp((goals[i] ?? 0) + (beat[i] ?? 0), -most, most) * share;
      front.step(dt, goal, rate, i === 3 ? 0.42 : 0.34);
      back.step(dt, front.value, rate * 0.8, 0.8);
      now[i] = clamp(front.value, -1.4 * most, 1.4 * most);
      behind[i] = now[i] - back.value;
    }
    return this.hang;
  }

  private get hang(): Hang {
    const [roll, pitch, yaw, lift] = this.now;
    return { roll, pitch, yaw, lift, trail: this.behind };
  }

  /** At rest, whatever it did before. */
  forget(): void {
    for (const spring of [...this.at, ...this.late]) spring.set(0);
    this.now.fill(0);
    this.behind.fill(0);
    this.lately.copy(this.going);
  }
}

const [a, b] = [new Matrix4(), new Matrix4()];
const size = new Vector3();
/**
 * From where the picture would be to where it is. It turns about `foot`, where its light comes
 * from, and `open` is how far it has come out of there, from 0 to 1.
 */
export function swung({ roll, pitch, yaw, lift }: Hang, foot: Vector3, open: number): Matrix4 {
  a.makeRotationZ(roll).multiply(b.makeRotationX(pitch)).multiply(b.makeRotationY(yaw));
  a.scale(size.setScalar(open));
  return a
    .premultiply(b.makeTranslation(foot.x, foot.y + lift, foot.z))
    .multiply(b.makeTranslation(-foot.x, -foot.y, -foot.z));
}
