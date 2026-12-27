import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { chance, settle } from './land';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';
import { Temper, type Nature } from './temper';

const { cos, max, sin } = Math;
const nature: Nature = {
  notices: 15,
  ground: 8,
  warns: 5.5,
  signs: [2, 3.8],
  tries: 3.4,
  // It never touches anybody.
  reach: 0,
  rests: 45,
};

/** Metres from a mouth at which it lets the cloud go. */
const BURSTS = 9;

/**
 * Alone, in the black water off the slopes. It hangs under its own cloak and hardly moves. At somebody
 * who comes close it pulls the cloak up over its head, inside out, and the inside is all lights. If they
 * stay it lets go a cloud of the same light and is gone behind it.
 */
export class Turncoat {
  readonly temper = new Temper(nature);
  readonly rover = new Rover(3, 20, { girth: 0.6, fore: 0.6, aft: 1.3 });
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  /** 0 is a closed cloak, and 1 is all of it turned out. */
  turned = 0;
  light = 0.3;
  /** Set for the one frame in which it lets the cloud go. */
  bursts = false;
  /** Something far larger that is coming for it, or null. Whoever sees it says so in every frame. */
  foe: Vec3 | null = null;
  /** Seconds that it is still on the run from that. */
  private scared = 0;
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];
  private wait = 0;
  private leg = 0;

  constructor(
    readonly home: Vec3,
    readonly radius: number,
    private readonly seed: number,
  ) {
    this.reset();
  }

  reset(): void {
    this.temper.reset();
    this.rover.place(this.home);
    for (const k of [0, 1, 2] as const) this.goal[k] = this.home[k];
    this.turned = this.scared = 0;
  }

  /** Away from something, and down. */
  private bolt(from: Vec3): void {
    const { goal, rover } = this;
    const { position: p } = rover;
    this.bursts = true;
    const far = max(0.5, apart(p, from));
    for (const k of [0, 1, 2] as const) goal[k] = p[k] + ((p[k] - from[k]) / far) * 26;
    goal[1] = p[1] - 5;
  }

  update(sea: Sea, dt: number): void {
    const { temper, rover, goal, home, radius, look } = this;
    const { visitor } = sea;
    const { foe } = this;
    this.foe = null;
    this.bursts = false;
    this.scared = max(0, this.scared - dt);
    if (visitor.near) this.familiar.meets(apart(rover.position, visitor.position));
    // It never touches anybody, so it may as well get used to them.
    temper.known = this.familiar.known;
    temper.update(sea, dt, rover.position, rover.position);
    const { mood, act, rise, clock } = temper;
    const minds = mood === 'wary' || mood === 'warning';
    if (act === 'rush') this.bolt(visitor.position);
    // Everything it has goes into that mouth at the last moment.
    if (foe && this.scared <= 0 && apart(foe, rover.position) < BURSTS) {
      this.bolt(foe);
      this.scared = 12;
    }
    const fast = mood === 'striking' || this.scared > 9;
    const flees = fast || this.scared > 0 || (mood === 'spent' && clock < 16);
    const shows = !!foe && !flees;
    if (!flees && !minds && !shows) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = 11 + 9 * chance(this.seed + this.leg * 1.7);
        const a = this.seed * 2.1 + this.leg++ * 2.2;
        const out = radius * (0.35 + 0.6 * chance(this.leg * 3.3 + this.seed));
        goal[0] = home[0] + sin(a) * out;
        goal[1] = home[1] + 2.5 * sin(a * 1.7);
        goal[2] = home[2] + cos(a) * out;
      }
    }
    if (minds || shows) for (const k of [0, 1, 2] as const) goal[k] = rover.position[k];
    // It watches them first. Then it shows them its back, because that is where the lights are.
    const side = mood === 'warning' || shows ? -1 : 1;
    const whom = shows ? foe : visitor.position;
    for (const k of [0, 1, 2] as const)
      look[k] = rover.position[k] + side * (whom[k] - rover.position[k]);
    rover.swim(
      sea,
      dt,
      goal,
      fast ? 8.5 : flees ? 3 : 0.55,
      fast ? 5 : 0.9,
      minds || shows ? look : undefined,
    );
    rover.stroke(dt, 0.55, 0.5);
    const want = shows ? 1 : mood === 'warning' ? clamp(0.42 + 0.8 * rise) : 0;
    this.turned = settle(this.turned, want, fast ? 7 : shows ? 4.5 : 2.1, dt);
    const lit = shows ? 2 : mood === 'warning' ? 1.1 + 0.9 * rise : mood === 'wary' ? 0.6 : 0.24;
    this.light = settle(this.light, flees ? 0.02 : lit, 3, dt);
  }
}
