import type { Vec3 } from '../contracts';

/** A handheld drive, as the swimmer's controls see it. */
export interface HandDrive {
  /** Metres per second at cruise. */
  readonly speed: number;
  /** 1 is ordinary. More turns and stops harder. */
  readonly handling: number;
  /** 0 to 1. A flat drive is only something to hold. */
  readonly charge: number;
  /** Called on every simulation step with the motor load, 0 when it idles. */
  run(load: number, dt: number): void;
  /**
   * Called after every step that it is held out for, in metres per second: how fast the water goes
   * past, and how much of that they swim themselves.
   */
  stream(flow: number, own: number, dt: number): void;
}

/** Rest this long and the next start comes with a kick. */
const REST = 1.4;
const SURGE = 0.75;
const SURGE_SPEED = 1.45;

/**
 * Momentum from a handheld drive: it surges, cruises, coasts when released and brakes against
 * its own motors. Holds no world or input state, so it can be tested by itself.
 */
export class Tow {
  readonly velocity: [number, number, number] = [0, 0, 0];
  /** 0 idle, about 0.7 at cruise, 1 in a surge. */
  load = 0;
  private rested = REST;
  private surge = 0;

  get speed(): number {
    return Math.hypot(...this.velocity);
  }

  /** `heading` is a unit vector while the throttle is held. */
  step(dt: number, heading: Vec3 | null, brake: boolean, speed: number, handling: number): void {
    const running = heading !== null && speed > 0;
    if (running) {
      if (this.rested >= REST) this.surge = SURGE;
      this.rested = 0;
      this.surge = Math.max(0, this.surge - dt);
    } else {
      this.rested += dt;
      this.surge = 0;
    }
    const boost = this.surge > 0 ? SURGE_SPEED : 1;
    const rate = running ? (boost > 1 ? 4.6 : 2.6) * handling : brake ? 5.2 * handling : 1.05;
    const blend = 1 - Math.exp(-rate * dt);
    for (const i of [0, 1, 2] as const) {
      const target = running ? heading[i] * speed * boost : 0;
      this.velocity[i] += (target - this.velocity[i]) * blend;
      if (!running && Math.abs(this.velocity[i]) < 0.015) this.velocity[i] = 0;
    }
    this.load = running ? (boost > 1 ? 1 : 0.7) : brake && this.speed > 0.2 ? 0.45 : 0;
  }

  /** Something solid was in the way: lose the part of the motion that it stopped. */
  meet(requested: Vec3, applied: Vec3): void {
    for (const i of [0, 1, 2] as const) {
      const asked = requested[i];
      if (Math.abs(asked) < 1e-4) continue;
      const share = Math.max(0, Math.min(1, applied[i] / asked));
      if (share < 0.98) this.velocity[i] *= share;
    }
  }

  stop(): void {
    this.velocity.fill(0);
    this.load = this.surge = 0;
    this.rested = REST;
  }
}
