import type { Call, Vec3 } from '../contracts';
import { Ear, IN_AIR, IN_WATER } from './ear';
import { Familiar } from './familiar';
import type { Whistled } from './neighbours';
import { apart, type Visitor } from './sea';

/** Seconds for which somebody who has asked for it is let nearer, and for which it lights up. */
const TRUSTS = 14;
const LIGHTS = 3.2;

/**
 * What one animal makes of the explorer, from the outside of it: how well it knows them, and what it
 * has just heard them whistle. It leaves everything else to the animal. Nobody who is a stranger, and
 * keeps their mouth shut, is met in any other way than before there were manners.
 */
export class Manners {
  /** Shared by everybody of its kind who lives there. */
  familiar = new Familiar();
  /** From 1 down to 0 after a call that it answers. */
  answer = 0;
  /** Seconds left of coming when it is called, and of trusting whoever asked nicely. */
  comes = 0;
  trust = 0;
  private readonly ear: Ear;

  constructor(
    /** Seconds that it takes to think, and metres from which it hears anything. */
    slow: number,
    private readonly hears: number,
    wet = false,
  ) {
    this.ear = new Ear(slow, wet ? IN_WATER : IN_AIR);
  }

  /**
   * Once in every frame. It gives back the call that it has just made something of. One low whistle, or
   * the one that says to come, buys some trust.
   */
  hear(calls: readonly Whistled[], dt: number, at: Vec3): Call | null {
    this.answer = Math.max(0, this.answer - dt / LIGHTS);
    this.comes = Math.max(0, this.comes - dt);
    this.trust = Math.max(0, this.trust - dt);
    const call = this.ear.hear(calls, dt, at, this.hears);
    if (call === 'falling' || call === 'short-long') this.trust = TRUSTS;
    if (call === 'short-long') this.comes = TRUSTS;
    if (call === 'thrice' || call === 'long-short') this.comes = this.trust = 0;
    if (call === 'rising' || call === 'twice' || call === 'short-long') this.answer = 1;
    return call;
  }

  /** How near they may come, as a share of how near a stranger may. */
  get berth(): number {
    return (1 - 0.6 * this.familiar.known) * (this.trust > 0 ? 0.6 : 1);
  }

  /** How far off they are, for anybody who is out where it can see them. */
  meets(at: Vec3, { position, near }: Pick<Visitor, 'position' | 'near'>): number {
    if (!near) return Infinity;
    const far = apart(at, position);
    this.familiar.meets(far);
    return far;
  }
}
