import type { Vec3 } from '../contracts';
import { Ear, IN_AIR } from './ear';
import { chance, flat, OVERHEAD, standable, Walker, type Ground, type Land } from './land';
import { within } from './neighbours';
import { clamp } from './sea';
import type { Point } from './round';

/** Metres a second that it goes at the most, and half of what it covers with one wave of its foot. */
const PACE = 0.34;
const REACH = 0.07;
/** It keeps to rock that no wave reaches. */
const DRY = 0.5;
/** Metres from which it minds somebody, or somebody in a hurry, and at which it is over again. */
const NEAR = 3.5;
const HURRIED = 6;
const OFF = 4.5;
/** Metres a second that count as a hurry, and as keeping still. */
const HASTY = 3.4;
const STILL = 0.25;
/** Seconds that somebody has to keep still until it takes no more notice of them. */
const PATIENCE = 5;
/** Seconds between two notes at the least, and that the light under it lasts. */
const RESTS = 8;
const GLOWS = 5.5;
/** Seconds that it takes to let its shells down, and to lift them. */
const DROPS = 0.35;
const LIFTS = 0.6;
/** Seconds until it rings with nobody about, at the least, and as many again at the most. */
const ALONE = 80;
const HEARS = 18;

/**
 * Grazes on bare rock, a few steps and a long while at a time. When somebody comes it lets its shells
 * down, and they ring as they meet the rock. For whoever keeps still, it gets up and goes on.
 */
export class Ringer {
  readonly walker = new Walker(DRY);
  /** 0 as it grazes, and 1 with its shells on the rock. */
  down = 0;
  /** Seconds that are left of its light. */
  private lit = 0;
  /** Set for the one frame in which its shells meet the rock and ring. */
  rings = false;
  readonly size: number;
  private readonly ear = new Ear(0.5, IN_AIR);
  private readonly goal: Point = [0, 0, 0];
  private shut = false;
  private calm = false;
  private owes = false;
  private quiet = 0;
  private cooldown = 0;
  /** Seconds for which it lifts its shells, only to let them down again. */
  private lifts = 0;
  /** Seconds left of taking somebody else's word for it. */
  private told = 0;
  private wait: number;
  private alone: number;
  private turns: number;
  private going = false;
  private known = false;

  constructor(
    private readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.size = 0.92 + 0.2 * chance(seed * 2.3);
    this.turns = seed * 7;
    this.wait = 2 + 4 * chance(seed);
    this.alone = ALONE * (0.4 + chance(seed * 1.9));
    this.walker.place(ground.at, seed * 2);
  }

  /** How bright the edge of its foot is, from 0 to 1. */
  get light(): number {
    return clamp(this.lit / 1.5);
  }

  /** Let it ring, if it has not only just done so. */
  ring(): void {
    if (this.cooldown) return;
    this.cooldown = RESTS;
    this.owes = true;
    // Its shells have to come down on something to make a sound.
    this.told = Math.max(this.told, 1.6);
    if (this.down > 0.5) this.lifts = 0.3 * this.down;
  }

  private startles(land: Land, dt: number): void {
    const { visitor, around } = land;
    const { position: p } = this.walker;
    const rise = Math.max(0, Math.abs(visitor.position[1] - p[1]) - 1.7);
    const far = visitor.near ? Math.hypot(flat(visitor.position, p), rise) : Infinity;
    const loud = visitor.speed > HASTY || visitor.noise > 0.35;
    const moving = visitor.speed > STILL;
    if (far > OFF || moving || loud) this.calm = false;
    const before = this.shut;
    if (!this.calm && (far < NEAR || (loud && far < HURRIED))) this.shut = true;
    const alarmed = within(p, around.alarms) !== null || around.clap > 0.5;
    const call = this.ear.hear(around.whistles, dt, p, HEARS);
    if (alarmed || call === 'thrice' || call === 'rising') {
      this.told = Math.max(this.told, 4);
      this.shut = true;
      this.calm = false;
      // Any other whistle is only somebody else who rings.
    } else if (call) this.ring();
    if (this.shut && !before) {
      this.quiet = 0;
      this.ring();
    }
    if (!this.shut || this.told) return;
    this.quiet = moving || loud ? 0 : this.quiet + dt;
    if ((far > OFF && !loud) || far >= HURRIED || this.quiet >= PATIENCE) {
      this.shut = false;
      this.calm = this.quiet >= PATIENCE;
    }
  }

  /** Somewhere else to eat, on its own ground. */
  private choose(land: Land): boolean {
    const { ground, goal, walker } = this;
    const [x, , z] = ground.at;
    this.turns++;
    const turn = 6.2832 * chance(this.turns * 1.37 + this.seed);
    const far = ground.radius * Math.sqrt(chance(this.turns * 2.71 + this.seed));
    goal[0] = x + Math.sin(turn) * far;
    goal[2] = z + Math.cos(turn) * far;
    goal[1] = walker.position[1];
    return standable(land, goal[0], goal[2], goal[1], flat(goal, walker.position), DRY);
  }

  /** False while there is no rock under it to stand on. */
  update(land: Land, dt: number): boolean {
    const { walker } = this;
    const { position: p } = walker;
    this.rings = false;
    const from = this.known ? p : this.ground.at;
    const y = land.floor(from[0], from[2], from[1] + OVERHEAD);
    if (y === null || y <= DRY) return false;
    this.known = true;
    p[1] = y;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.lit = Math.max(0, this.lit - dt);
    this.told = Math.max(0, this.told - dt);
    this.startles(land, dt);
    this.alone -= dt;
    if (this.alone <= 0) {
      this.alone = ALONE * (1 + chance(this.turns * 3.3 + this.seed));
      this.ring();
    }
    this.lifts = Math.max(0, this.lifts - dt);
    const low = (this.shut || this.told > 0) && !this.lifts;
    this.down = clamp(this.down + (low ? dt / DROPS : -dt / LIFTS));
    if (this.owes && this.down >= 1) {
      this.owes = false;
      this.rings = true;
      this.lit = GLOWS;
    }
    if (low || this.down > 0) walker.halt(dt);
    else if (!this.going) {
      walker.halt(dt);
      this.wait -= dt;
      if (this.wait <= 0) {
        this.going = this.choose(land);
        this.wait = this.going ? 3 + 3 * chance(this.turns) : 0.5;
      }
    } else {
      this.wait -= dt;
      const goes = walker.walk(land, dt, this.goal, PACE, 1.5);
      if (!goes || this.wait <= 0 || flat(p, this.goal) < 0.12) {
        this.going = false;
        this.wait = 3 + 5 * chance(this.turns * 4.1);
      }
    }
    walker.step(dt, REACH, PACE);
    walker.lie(land, 0.16);
    return true;
  }

  /** Where it lives, for whoever wants to know if it is worth a thought. */
  get home(): Vec3 {
    return this.ground.at;
  }
}
