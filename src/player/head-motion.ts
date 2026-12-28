import { Euler, Quaternion, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import type { BodyMotion } from './body';
import { clamp, drift, ease, hump, Spring } from './springs';

/** Radians that the head leans at most while land sways for them, and metres that it goes with that. */
export const LEANS = 0.0095;
const [ASIDE, LIFTS] = [0.012, 0.007];
/** The same for somebody who puts their weight on one leg. */
const [HIP, HIP_DROPS, HIP_LEANS] = [0.016, 0.004, 0.004];
/** Radians that it rolls with every stroke of a crawl, and metres that it goes to that side and down. */
const [ROLLS, SLIDES, DIPS] = [0.085, 0.035, 0.022];
/** Metres that they are lower under something heavy, with a suit full of water, and while they lift. */
const [LOADED, SOAKED, STOOPS] = [0.02, 0.026, 0.075];

/**
 * Carries the eyes with the body: steps, breath, strokes, turns and landings. It moves the camera after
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
  private float = 0;
  /** Knees that give, and a neck that does a moment later. */
  private readonly knees = new Spring();
  private readonly neck = new Spring();
  /** Into a turn, and against a push to the side. */
  private readonly lean = new Spring();
  /** Knocked by the feet and by a tool that strikes. */
  private readonly jolt = new Spring();
  private readonly reach = new Spring();
  private steps = 0;
  private swam = false;
  /** How dizzy they are, from 0 to 1. Their head goes round in slow uneven rolls. */
  dizzy = 0;

  constructor(
    private readonly motion: () => BodyMotion | null,
    private readonly still: () => boolean,
    /** How much of it somebody wants, from 0 to 1. */
    private readonly share: () => number = () => 1,
    /** Radians that they turn their head by themselves, to the left and up. Never the body. */
    private readonly glance: () => readonly [yaw: number, pitch: number] = () => [0, 0],
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  /** Something goes through them, that hard from 0 to 1: they duck a little, and are up again at once. */
  startle(strength: number): void {
    if (this.still()) return;
    this.knees.speed -= 1.05 * strength;
    this.jolt.speed -= 0.35 * strength;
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
    const { knees, neck, lean, jolt, reach } = this;
    if (this.still()) {
      this.amount = this.float = 0;
      for (const one of [knees, neck, lean, jolt, reach]) one.set(0);
      return;
    }
    const { wet, run, load, sodden, dip } = body;
    const heavy = 0.9 * load + 0.75 * sodden;
    if (!services.clock.paused) {
      this.amount += (Number(body.mode !== 'piloting') - this.amount) * ease(dt, 12);
      this.float += (Number(body.mode === 'swimming') - this.float) * ease(dt, 2.5);
      // The knees give on landing, and take a moment to straighten.
      if (body.landed > 1.5) knees.speed -= Math.min(2, (body.landed - 1) * 0.19);
      if (body.steps !== this.steps && body.pace > 0.3)
        jolt.speed -= 0.02 + 0.1 * run + 0.05 * heavy * (1 - 0.5 * run);
      // Out of the water they weigh again what they weigh, and more.
      const swims = body.mode === 'swimming' || body.mode === 'diving';
      if (this.swam && (body.mode === 'walking' || body.mode === 'running')) knees.speed -= 0.75;
      if (body.mode !== 'airborne') this.swam = swims;
      this.steps = body.steps;
      if (body.struck) jolt.speed -= 0.55;
      knees.step(dt, 0, 11, 0.72);
      neck.step(dt, knees.value, 15, 0.8);
      jolt.step(dt, 0, 24, 0.55);
      reach.step(dt, body.reach, 9);
      const bank = 0.0035 + 0.0085 * wet + 0.004 * run;
      const side = 0.0024 + 0.004 * wet;
      lean.step(dt, clamp(body.spin * bank - body.aside * side, -0.05, 0.05), 5.5, 0.85);
    }
    const share = this.share();
    const amount = this.amount * share;
    const reels = this.dizzy * share;
    const [yaw, pitch] = this.glance();
    const { lunge } = body;
    if (amount < 0.01 && reels < 0.01 && !yaw && !pitch && !lunge) return;

    const { offset, tilt } = this;
    const turn = body.gait * 2 * Math.PI;
    const step = body.pace * (1 - wet);
    // A walker is highest over the foot, and a runner between one foot and the other.
    const walk = step * (1 - run) * (1 + heavy);
    const bounce = step * run * (1 + 0.3 * heavy);
    const rise =
      -0.0125 * Math.cos(2 * turn - 0.35) * walk + 0.03 * Math.cos(2 * turn - 3.5) * bounce;
    const across = Math.sin(turn - 0.2) * (0.0125 * walk + 0.02 * bounce);

    const chest = body.fill - 0.5;
    const { climb, sea, weight, crawl, lean: over } = body;
    const stroke = body.stroke - crawl;
    const at = ((body.turn % 1) + 1) % 1;
    // The head comes up with the pull of the arms, and goes down into the glide.
    const lift = stroke * (hump(at, 0.32, 0.56, 0.78) - 0.55 * hump(at, 0.74, 0.96, 1.3));
    const glide = stroke * hump(at + (at < 0.32 ? 1 : 0), 0.74, 0.96, 1.3);
    const ahead = Math.max(0, body.way[2]);
    const hand = 2 * Math.PI * body.grip;
    offset.set(
      across +
        0.03 * climb * Math.cos(hand) -
        0.012 * wet * lean.value * 20 +
        HIP * weight +
        ASIDE * sea.aside -
        SLIDES * over,
      rise +
        chest * (0.007 + 0.013 * body.effort) +
        0.045 * lift * (0.35 + 0.65 * ahead) +
        this.float * 0.026 * drift(now * 1.2, 3) +
        wet * (1 - this.float) * 0.012 * drift(now * 0.55, 8) +
        clamp(knees.value, -0.22, 0.06) +
        0.02 * jolt.value -
        HIP_DROPS * Math.abs(weight) -
        LOADED * load -
        SOAKED * sodden -
        STOOPS * dip -
        DIPS * crawl * (1 - over * over) +
        LIFTS * sea.up,
      -0.03 * body.pull - 0.045 * body.kick - 0.035 * reach.value,
    );
    tilt.set(
      0.0021 * Math.cos(2 * turn + 0.5) * step * (1 + 1.2 * run) +
        chest * (0.0018 + 0.005 * body.effort) +
        0.016 * lift * ahead -
        0.008 * glide * ahead +
        neck.value * 0.3 +
        0.5 * jolt.value -
        0.012 * reach.value -
        0.05 * body.bow -
        0.014 * dip +
        body.tip +
        wet * 0.005 * drift(now * 0.5, 14),
      0.0024 * Math.sin(turn - 0.4) * step * (1 + 0.6 * run) + 0.004 * climb * Math.cos(hand),
      -0.0028 * Math.sin(turn - 0.2) * step * (1 + run) * (1 + 1.1 * heavy) +
        lean.value +
        ROLLS * over -
        // Never up, down or round: what is in the middle of the view stays there.
        LEANS * sea.aside -
        HIP_LEANS * weight -
        0.009 * climb * Math.cos(hand) +
        wet * 0.0085 * drift(now * 0.42, 17) +
        0.25 * jolt.value * Number(body.pace < 0.1),
      'YXZ',
    );
    offset.multiplyScalar(amount);
    tilt.x *= amount;
    tilt.y *= amount;
    tilt.z *= amount;
    if (reels > 0.01) {
      tilt.x += reels * 0.045 * drift(now * 0.85, 21);
      tilt.y += reels * 0.05 * drift(now * 0.7, 23);
      tilt.z += reels * 0.15 * drift(now * 0.55, 26);
    }
    tilt.x += pitch;
    tilt.y += yaw;

    this.base.copy(camera.position);
    this.baseTurn.copy(camera.quaternion);
    // Sideways and ahead follow the view. Up is up.
    const up = this.offset.y;
    this.offset.y = 0;
    camera.position.add(this.offset.applyQuaternion(camera.quaternion));
    camera.position.y += up;
    // Straight along the look, as the hands have it already.
    if (lunge)
      camera.position.addScaledVector(
        this.offset.set(0, 0, -1).applyQuaternion(this.baseTurn),
        lunge,
      );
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
