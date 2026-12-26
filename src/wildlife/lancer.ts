import type { Vec3 } from '../contracts';
import { apart, clamp, lit, Rover, type Sea } from './sea';
import { away, felt, within } from './neighbours';
import type { Point } from './round';

export type LancerMood = 'away' | 'circling' | 'stalking' | 'dashing' | 'veering';

const UNSEEN = 30;

/**
 * Hunts shoals from dusk until dawn: long circles, a slow drop below them, then one rush straight
 * through. It has no interest in people, and turns away from their lamps and motors. It gives way
 * to anything larger than itself, and goes round ground that somebody is keeping. In the murk of a
 * storm it hunts by day as well, darker and faster, and is hard to put off.
 */
export class Lancer {
  readonly rover = new Rover(0.9, 0.9, { girth: 0.5, fore: 1.4, aft: 1.5 });
  mood: LancerMood = 'away';
  glow = 0;
  /** Set for one frame at the start of a rush. */
  struck = false;
  /** Its rush has caught it something. */
  fed = false;
  /** What it was after has got in among others that will not let it through. Said again in every frame. */
  barred = false;
  private wait = 6;
  private angle = 0;
  /** How far it is bent round for a rush, and to which side. */
  private coil = 0;
  private side = 1;
  private readonly goal: Point = [0, 0, 0];
  /** What it last turned away from. */
  private readonly from: Point = [0, 0, 0];

  update(sea: Sea, dt: number, prey: { readonly middle: Vec3 } | null): void {
    const { rover, goal } = this;
    const { visitor } = sea;
    const { position: p } = rover;
    this.struck = false;
    const { barred } = this;
    this.barred = false;
    const up = sea.dark > 0.3 && prey !== null;
    if (this.mood === 'away') {
      if (!up || apart(prey.middle, visitor.position) > 45) return;
      // Start on the far side of its prey, and out of sight.
      const dx = prey.middle[0] - visitor.position[0];
      const dz = prey.middle[2] - visitor.position[2];
      const far = Math.max(1, Math.hypot(dx, dz));
      goal[0] = prey.middle[0] + (dx / far) * UNSEEN;
      goal[2] = prey.middle[2] + (dz / far) * UNSEEN;
      const bed = sea.floor(goal[0], goal[2]);
      if (bed === null || bed > -4) {
        goal[0] = visitor.position[0] - (dz / far) * UNSEEN;
        goal[2] = visitor.position[2] + (dx / far) * UNSEEN;
        const other = sea.floor(goal[0], goal[2]);
        if (other === null || other > -4) return;
      }
      goal[1] = prey.middle[1] - 1;
      rover.place(goal);
      this.angle = Math.atan2(goal[0] - prey.middle[0], goal[2] - prey.middle[2]);
      this.mood = 'circling';
      this.wait = 9;
    }
    const seen = apart(p, visitor.position);
    if (seen > 60 || (!up && seen > UNSEEN * 0.8)) {
      this.mood = 'away';
      return;
    }
    this.wait -= dt;
    const glare = lit(sea.lamps, p);
    const { storm, omen } = sea.around;
    const murk = storm * omen * felt(p[1]);
    if (this.mood !== 'veering' && visitor.near)
      if (
        glare > 0.3 + 0.35 * murk ||
        (visitor.noise > 0.5 && seen < 12 - 7 * murk) ||
        seen < 2.6 - murk
      ) {
        this.mood = 'veering';
        this.wait = 6;
        for (const k of [0, 1, 2] as const) this.from[k] = visitor.position[k];
      }
    const { giants, guards, clap } = sea.around;
    const large = within(p, giants, 4) ?? within(p, guards, 1.5);
    if (large && this.mood !== 'dashing') {
      this.mood = 'veering';
      this.wait = Math.max(this.wait, 3);
      for (const k of [0, 1, 2] as const) this.from[k] = large.position[k];
    }
    // Thunder spoils a stalk. It has to begin again.
    if ((barred || clap * felt(p[1]) * (1 - murk) > 0.7) && this.mood === 'stalking') {
      this.mood = 'circling';
      this.wait = 14;
    }
    if (this.mood === 'veering' || !prey || !up) {
      away(goal, p, this.mood === 'veering' ? this.from : visitor.position, 22);
      goal[1] = p[1] - 1.5;
      rover.swim(sea, dt, goal, 4.2, 2.2);
      if (this.wait <= 0) {
        this.mood = 'circling';
        this.wait = 8;
      }
    } else if (this.mood === 'dashing') {
      rover.swim(sea, dt, goal, 9.5, 5);
      if (this.wait <= 0) {
        this.mood = 'circling';
        this.wait = 20;
      }
    } else {
      const { middle } = prey;
      const low = this.mood === 'stalking';
      this.angle += dt * (low ? 0.12 : 0.24);
      const reach = low ? 7.5 : 11;
      goal[0] = middle[0] + Math.sin(this.angle) * reach;
      goal[1] = middle[1] - (low ? 3.4 : 0.6);
      goal[2] = middle[2] + Math.cos(this.angle) * reach;
      rover.swim(sea, dt, goal, low ? 1.6 : 2.9, 1.4);
      if (this.wait <= 0) {
        if (low) {
          this.mood = 'dashing';
          this.wait = 1.9;
          this.struck = true;
          this.fed = false;
          // Aim beyond them, so that it goes all the way through.
          for (const k of [0, 1, 2] as const) goal[k] = middle[k] + (middle[k] - p[k]) * 1.1;
        } else {
          this.mood = 'stalking';
          this.wait = 6 - 2 * murk;
          this.side = -this.side;
        }
      }
    }
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.4 : 2);
    const lurks = 0.5 - 0.42 * murk;
    const want = this.mood === 'stalking' ? 0.12 : this.mood === 'dashing' ? 1 : lurks;
    this.glow += (want - this.glow) * (1 - Math.exp(-3 * dt));
    // It gathers itself like a spring before it goes, and lets go all at once.
    const drawn = this.mood === 'stalking' ? 1 - clamp(this.wait / 1.1) : 0;
    this.coil += (drawn - this.coil) * (1 - Math.exp(-(drawn > this.coil ? 5 : 16) * dt));
    rover.bend += 1.25 * this.coil * this.side;
    rover.stroke(dt, 2.2, 2.3);
  }
}
