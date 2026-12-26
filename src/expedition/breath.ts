import { Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';
import { Bubbles } from './bubbles';

const CALM = 4.6;
const HARD = 2.5;
/** How long a breath out takes, as a share of the whole breath. */
const OUT = 0.34;
/** Where the next breath in begins. */
const IN = 0.52;

/** The air a diver lets go of, and the cloud of it that they take under with them. */
export class Breath implements GameSystem {
  readonly id = 'breath';
  readonly order = SYSTEM_ORDER.gameplay + 6;
  private services: GameServices | null = null;
  private air: Bubbles | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly spot = new Vector3();
  private readonly push = new Vector3();
  private readonly right = new Vector3();
  private readonly ahead = new Vector3();
  private readonly last = new Vector3();
  private readonly speed = new Vector3();
  private phase = 0.5;
  private due = 0;
  private wet = false;
  private known = false;
  private effort = 0;

  constructor(
    /** Someone inside a vehicle breathes its air. */
    private readonly aboard: () => boolean,
    private readonly still: () => boolean,
    /** Told as each breath in or out begins, and how hard it is, from 0 to 1. */
    private readonly heard: (out: boolean, effort: number) => void = () => undefined,
  ) {}

  /** How far through a breath they are, and how hard they are breathing. */
  get lungs(): { readonly phase: number; readonly effort: number } {
    return { phase: this.phase, effort: this.effort };
  }

  init(services: GameServices): void {
    this.services = services;
    this.air = new Bubbles(services.render, 260, 'breath');
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water' && around === undefined;
        if (wet && !this.wet) this.plunge();
        this.wet = wet;
      }),
      // Waking up under water is not the same as falling into it.
      services.bus.on('save:loaded', () => {
        this.known = false;
      }),
    );
  }

  /** Air carried under comes back up all round the diver. The harder the fall, the more. */
  private plunge(): void {
    const { services, air, spot, push, speed } = this;
    if (!services || !air || !this.known || this.aboard()) return;
    const fall = Math.min(1, Math.max(0, -speed.y - 0.6) / 6);
    const many = Math.round((this.still() ? 10 : 26) + fall * 110);
    const { position } = services.render.camera;
    for (let i = 0; i < many; i++) {
      const turn = Math.random() * Math.PI * 2;
      const out = 0.35 + Math.random() * 0.9;
      spot.set(
        position.x + Math.cos(turn) * out,
        position.y - 0.1 - Math.random() * (0.5 + fall * 1.4),
        position.z + Math.sin(turn) * out,
      );
      push.set(
        Math.cos(turn) * 0.5 + speed.x * 0.3,
        -0.3 - fall * (1 + Math.random() * 3.4),
        Math.sin(turn) * 0.5 + speed.z * 0.3,
      );
      air.add(spot, push, 0.004 + Math.random() ** 2.4 * 0.034, 1.6 + Math.random() * 1.6);
    }
  }

  /** All of it at once, out of both sides of the mask. */
  shout(): void {
    const { services, air, spot, push, right, ahead } = this;
    if (!services || !air || !this.wet || this.aboard()) return;
    const { camera } = services.render;
    camera.getWorldDirection(ahead);
    right.crossVectors(ahead, camera.up).normalize();
    for (let i = 0; i < (this.still() ? 14 : 64); i++) {
      const side = i % 2 ? 1 : -1;
      spot
        .copy(camera.position)
        .addScaledVector(right, side * (0.2 + Math.random() * 0.16))
        .addScaledVector(ahead, 0.2 + Math.random() * 0.16);
      spot.y -= 0.06 + Math.random() * 0.26;
      push
        .copy(right)
        .multiplyScalar(side * (0.35 + Math.random() * 0.9))
        .addScaledVector(ahead, Math.random() * 0.5);
      push.y += 0.2 + Math.random() * 0.9;
      air.add(spot, push, 0.004 + Math.random() ** 2.2 * 0.026, 1.4 + Math.random() * 1.8);
    }
    this.phase = OUT;
    this.effort = 1;
  }

  update(dt: number): void {
    const { services, air, spot, push, right, ahead, last, speed } = this;
    if (!services || !air || services.clock.paused || dt <= 0) return;
    const { camera } = services.render;
    if (this.known) {
      speed.subVectors(camera.position, last).divideScalar(dt);
      // Put down somewhere else is not a movement.
      if (speed.lengthSq() > 900) speed.set(0, 0, 0);
    }
    last.copy(camera.position);
    this.known = true;
    const { x, y, z } = camera.position;
    const surface = services.world.sampleWater([x, y, z]).surfaceY ?? Infinity;
    air.update(dt, surface);
    if (!this.wet || this.aboard()) return;
    const pace = speed.length();
    this.effort += (Math.min(1, pace / 4.2) - this.effort) * (1 - Math.exp(-dt / 6));
    const before = this.phase;
    this.phase = (before + dt / (CALM + (HARD - CALM) * this.effort)) % 1;
    if (this.phase < before) this.heard(true, this.effort);
    // The chest is still for a moment before it fills again.
    else if (before < IN && this.phase >= IN) this.heard(false, this.effort);
    camera.getWorldDirection(ahead);
    right.crossVectors(ahead, camera.up).normalize();
    const rate = this.still() ? 8 : 30;
    if (this.phase < OUT) {
      // Most of it leaves at the start.
      this.due += dt * rate * (1.5 - this.phase / OUT);
      while (this.due >= 1) {
        this.due--;
        const side = Math.random() < 0.5 ? -1 : 1;
        spot
          .copy(camera.position)
          .addScaledVector(right, side * (0.2 + Math.random() * 0.07))
          .addScaledVector(ahead, 0.24 + Math.random() * 0.1);
        spot.y -= 0.24;
        push
          .copy(right)
          .multiplyScalar(side * (0.35 + Math.random() * 0.3))
          .addScaledVector(ahead, 0.25)
          .addScaledVector(speed, 0.75);
        push.y += 0.25;
        air.add(spot, push, 0.004 + Math.random() ** 2.6 * 0.021, 2.2 + Math.random() * 1.8);
      }
    } else if (pace > 3.2 && !this.still()) {
      // Swimming flat out drags a little air off the suit.
      this.due += dt * 7;
      while (this.due >= 1) {
        this.due--;
        spot
          .copy(camera.position)
          .addScaledVector(right, (Math.random() - 0.5) * 0.9)
          .addScaledVector(ahead, 0.35);
        spot.y -= 0.3 + Math.random() * 0.25;
        push.copy(speed).multiplyScalar(0.4);
        air.add(spot, push, 0.003 + Math.random() * 0.006, 1.2);
      }
    }
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.air?.dispose();
    this.air = null;
    this.services = null;
  }
}
