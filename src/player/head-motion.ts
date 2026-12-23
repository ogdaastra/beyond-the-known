import { Euler, Quaternion, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import type { BodyMotion } from './hand-rig';

const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/**
 * Carries the eyes with the body: steps, breath, strokes and landings. It moves the camera after
 * everything has aimed along it and just before the picture is drawn, so nothing is ever harder to
 * point at. Off with reduced motion, and at the controls of a vehicle.
 */
export class HeadMotion implements GameSystem {
  readonly id = 'head-motion';
  readonly order = SYSTEM_ORDER.render - 1;
  private services: Pick<GameServices, 'render' | 'clock'> | null = null;
  private readonly base = new Vector3();
  private readonly baseTurn = new Quaternion();
  private readonly moved = new Vector3();
  private readonly movedTurn = new Quaternion();
  private applied = false;
  private readonly offset = new Vector3();
  private readonly tilt = new Euler();
  private readonly turn = new Quaternion();
  private amount = 0;
  private run = 0;
  private wade = 0;
  private float = 0;
  private dip = 0;
  private sink = 0;
  private jolt = 0;

  constructor(
    private readonly motion: () => BodyMotion | null,
    private readonly still: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  /** Put the camera back, unless somebody has already placed it for this frame. */
  private restore(): void {
    if (!this.applied || !this.services) return;
    this.applied = false;
    const { camera } = this.services.render;
    if (camera.position.equals(this.moved)) camera.position.copy(this.base);
    if (camera.quaternion.equals(this.movedTurn)) camera.quaternion.copy(this.baseTurn);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services) return;
    this.restore();
    const body = this.motion();
    if (!body) return;
    const { camera } = services.render;
    const now = services.clock.elapsed;
    const wet = body.mode === 'swimming' || body.mode === 'diving';
    if (this.still()) {
      this.amount = this.run = this.wade = this.float = this.dip = this.sink = this.jolt = 0;
      return;
    }
    if (!services.clock.paused) {
      const ease = (rate: number) => 1 - Math.exp(-rate * dt);
      this.amount += (Number(body.mode !== 'piloting') - this.amount) * ease(12);
      this.run += (Number(body.mode === 'running') - this.run) * ease(5);
      this.wade += (Number(wet) - this.wade) * ease(4);
      this.float += (Number(body.mode === 'swimming') - this.float) * ease(2.5);
      // The knees give on landing, and take a moment to straighten.
      if (body.landed > 2) this.sink -= Math.min(1.5, (body.landed - 1) * 0.13);
      if (body.struck) this.jolt = 1;
      this.jolt *= Math.exp(-13 * dt);
      const steps = Math.max(1, Math.ceil(dt * 120));
      const h = Math.min(dt, 0.1) / steps;
      for (let i = 0; i < steps; i++) {
        this.sink += (-this.dip * 110 - this.sink * 15) * h;
        this.dip += this.sink * h;
      }
    }
    if (this.amount < 0.01) return;

    const land = body.pace * (1 - this.wade) * (body.mode === 'climbing' ? 0.4 : 1);
    const { gait } = body;
    const { run, wade, float } = this;
    const chest = body.fill - 0.5;
    const pull = body.stroke;
    const at = ((body.turn % 1) + 1) % 1;
    // The head comes up for the pull and goes down into the glide.
    const lift = pull * Math.sin(smooth((at - 0.3) / 0.6) * Math.PI);
    this.offset.set(
      Math.sin(gait) * (0.011 + 0.01 * run) * land,
      Math.cos(gait * 2) * (0.013 + 0.017 * run) * land +
        chest * (0.007 + 0.013 * body.effort) +
        lift * 0.035 +
        float * 0.022 * (Math.sin(now * 1.15) + 0.5 * Math.sin(now * 1.93 + 1.2)) +
        Math.max(-0.17, this.dip),
      -0.05 * body.push,
    );
    this.tilt.set(
      0.0022 * Math.cos(gait * 2 + 0.6) * land * (1 + run) +
        chest * (0.0018 + 0.005 * body.effort) +
        lift * 0.014 +
        this.dip * 0.16 -
        0.011 * this.jolt,
      0.0016 * Math.sin(gait) * land,
      -0.0028 * Math.sin(gait) * land * (1 + run) +
        wade * (0.007 * Math.sin(now * 0.61) + 0.004 * Math.sin(now * 0.97 + 2)) +
        0.004 * this.jolt,
      'YXZ',
    );
    this.offset.multiplyScalar(this.amount);
    this.tilt.x *= this.amount;
    this.tilt.y *= this.amount;
    this.tilt.z *= this.amount;

    this.base.copy(camera.position);
    this.baseTurn.copy(camera.quaternion);
    // Sideways and ahead follow the view. Up is up.
    const up = this.offset.y;
    this.offset.y = 0;
    camera.position.add(this.offset.applyQuaternion(camera.quaternion));
    camera.position.y += up;
    camera.quaternion.multiply(this.turn.setFromEuler(this.tilt));
    this.moved.copy(camera.position);
    this.movedTurn.copy(camera.quaternion);
    this.applied = true;
  }

  dispose(): void {
    this.restore();
    this.services = null;
  }
}
