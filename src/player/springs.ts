import { Quaternion, Vector3 } from 'three';

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The part of the way that something gets in `dt` when it goes there at `rate`. */
export const ease = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);
export const smooth = (n: number) => {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
};
/** 0 up to `from`, 1 past `to`, and smooth between them. */
export const ramp = (n: number, from: number, to: number) => smooth((n - from) / (to - from));
/** One smooth hump: nothing before `from` and after `to`, and 1 at `top`. */
export const hump = (n: number, from: number, top: number, to: number) =>
  n < top ? ramp(n, from, top) : 1 - ramp(n, top, to);
/** The short way round from one angle to another. */
export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Slow wandering between -1 and 1 that never repeats in a way that anybody would notice. */
export const drift = (time: number, seed: number) =>
  0.5 * Math.sin(time + seed * 1.7) +
  0.32 * Math.sin(time * 1.618 + seed * 4.1) +
  0.18 * Math.sin(time * 2.71 + seed * 2.3);

/** The n-th of a row of numbers from 0 to 1 that looks like chance, and is the same every time. */
export const chance = (n: number, seed: number) => {
  const wild = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};

/**
 * Goes from one place to another in a set time as an arm does: it speeds up and slows down with no
 * jerk. Sent elsewhere on its way, it goes on from the speed that it has.
 */
export class Glide {
  value = 0;
  private speed = 0;
  private push = 0;
  private from = 0;
  private a = 0;
  private b = 0;
  private c = 0;
  private lasts = 0;
  private time = 0;
  private goal = 0;

  to(goal: number, seconds: number): void {
    const { value, speed } = this;
    this.goal = goal;
    this.from = value;
    this.lasts = Math.max(seconds, 1e-3);
    this.time = 0;
    this.push = speed * this.lasts;
    const far = goal - value;
    this.a = 10 * far - 6 * this.push;
    this.b = -15 * far + 8 * this.push;
    this.c = 6 * far - 3 * this.push;
  }
  step(dt: number): number {
    if (this.lasts <= 0) return this.value;
    this.time += dt;
    const t = this.time / this.lasts;
    if (t >= 1) {
      this.set(this.goal);
      return this.value;
    }
    const { a, b, c, push } = this;
    this.value = this.from + push * t + (a + (b + c * t) * t) * t ** 3;
    this.speed = (push + (3 * a + (4 * b + 5 * c * t) * t) * t * t) / this.lasts;
    return this.value;
  }
  set(value: number): void {
    this.value = this.goal = value;
    this.speed = this.lasts = 0;
  }
}

/**
 * A weight on a spring, worked out exactly, so it does the same at any frame rate. `rate` is how
 * stiff it is. `firm` is 1 when it goes straight to where it is pulled, and below that it swings.
 */
export class Spring {
  speed = 0;
  constructor(public value = 0) {}

  step(dt: number, goal: number, rate: number, firm = 1): number {
    if (dt <= 0) return this.value;
    const away = this.value - goal;
    if (firm >= 0.999) {
      const pull = this.speed + rate * away;
      const left = Math.exp(-rate * dt);
      this.value = goal + (away + pull * dt) * left;
      this.speed = (this.speed - rate * pull * dt) * left;
      return this.value;
    }
    const swing = rate * Math.sqrt(1 - firm * firm);
    const left = Math.exp(-firm * rate * dt);
    const [c, s] = [Math.cos(swing * dt), Math.sin(swing * dt)];
    const b = (this.speed + firm * rate * away) / swing;
    this.value = goal + left * (away * c + b * s);
    this.speed = left * (this.speed * c - (firm * rate * b + swing * away) * s);
    return this.value;
  }
  set(value: number): void {
    this.value = value;
    this.speed = 0;
  }
}

/** The same in space. */
export class Spring3 {
  readonly value = new Vector3();
  readonly speed = new Vector3();
  private readonly one = new Spring();

  step(dt: number, goal: Vector3, rate: number, firm = 1): Vector3 {
    const { value, speed, one } = this;
    for (const axis of ['x', 'y', 'z'] as const) {
      one.value = value[axis];
      one.speed = speed[axis];
      one.step(dt, goal[axis], rate, firm);
      value[axis] = one.value;
      speed[axis] = one.speed;
    }
    return value;
  }
  set(value: Vector3): void {
    this.value.copy(value);
    this.speed.set(0, 0, 0);
  }
}

/** The same for the way that something is turned. */
export class SpringTurn {
  readonly value = new Quaternion();
  /** Radians a second about each axis. */
  readonly speed = new Vector3();
  private readonly away = new Quaternion();
  private readonly far = new Vector3();
  private readonly pull = new Vector3();

  step(dt: number, goal: Quaternion, rate: number): Quaternion {
    if (dt <= 0) return this.value;
    const { away, far, pull, speed } = this;
    away.copy(goal).invert().premultiply(this.value);
    // Now it holds how far it is turned past the goal, seen from outside.
    if (away.w < 0) away.set(-away.x, -away.y, -away.z, -away.w);
    const half = Math.hypot(away.x, away.y, away.z);
    const angle = 2 * Math.atan2(half, away.w);
    far.set(away.x, away.y, away.z).multiplyScalar(half > 1e-9 ? angle / half : 2);
    pull.copy(far).multiplyScalar(rate).add(speed);
    const left = Math.exp(-rate * dt);
    far.addScaledVector(pull, dt).multiplyScalar(left);
    speed.addScaledVector(pull, -rate * dt).multiplyScalar(left);
    const now = far.length();
    if (now > 1e-9) {
      const s = Math.sin(now / 2) / now;
      away.set(far.x * s, far.y * s, far.z * s, Math.cos(now / 2));
      this.value.multiplyQuaternions(away, goal);
    } else this.value.copy(goal);
    return this.value;
  }
  set(value: Quaternion): void {
    this.value.copy(value);
    this.speed.set(0, 0, 0);
  }
}
