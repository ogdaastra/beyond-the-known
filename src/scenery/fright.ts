import type { Vec2 } from '../contracts';
import { clamp, smooth } from './growth';

/** Metres from its round at which the last of a flock is out of sight. */
export const GONE = 620;
/** How near a storm has to be before they leave. Until then they only scream and wheel. */
const OFF = 0.42;
/** Metres a second on the way out, and on the way home. */
const FLEES = 19;
const RETURNS = 12;

/**
 * What a storm does to the small flocks. In the lull before it they go wild over their own ground,
 * then all of them leave downwind ahead of the first gust, and come home when the rain is over.
 */
export class Fright {
  /** From 0, when nothing is wrong, to 1. */
  panic = 0;
  /** Metres that they have gone from where they would have been. */
  away = 0;
  /** Which way they went. */
  way: Vec2 = [0, 1];
  /** They can be heard. */
  screams = false;
  /** Metres a second just now, out or home. */
  pace = 0;
  private omen = 0;

  update(dt: number, omen: number, rain: number, wind: Vec2): void {
    // The clock jumped over the lull, so nobody saw them go.
    if (omen - this.omen > 0.4) this.away = GONE;
    this.omen = omen;
    const leaves = omen > OFF && this.away < GONE;
    const home = omen === 0 && rain < 0.1 && this.away > 0;
    if (leaves && !this.away) this.way = [...wind];
    // They slow down over their own ground, and do not stop dead.
    const wanted = leaves ? FLEES : home ? -Math.min(RETURNS, 1 + this.away * 0.15) : 0;
    this.pace += (wanted - this.pace) * (1 - Math.exp(-0.9 * dt));
    this.away = this.pace ? clamp(this.away + this.pace * dt, 0, GONE) : this.away;
    if (!wanted && Math.abs(this.pace) < 0.05) this.pace = 0;
    if (home && this.away < 0.5) this.away = this.pace = 0;
    const wild = this.away < GONE ? smooth(omen, 0.02, 0.2) : 0;
    this.panic += (wild - this.panic) * (1 - Math.exp(-2.5 * dt));
    if (!wild && this.panic < 0.01) this.panic = 0;
    this.screams = this.panic > 0.15 && this.away < GONE;
  }
}
