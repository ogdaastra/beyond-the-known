import type { Vec3 } from '../contracts';
import { stirring, type Deep } from './deep';
import { chance, flat, settle, Walker, type Footing, type Ground } from './land';
import type { Point } from './round';
import type { Sea } from './sea';
import { Temper } from './temper';

const { cos, PI, sin, sqrt } = Math;
/** It hears a chimney working up to it from this far off. */
const HEARS = 34;

/**
 * Armoured, and lies wherever the ground is warm. Somebody on its ground is shown what is under the
 * plates, and hears it stamp, for long enough to leave. Then it runs at them, once. When a chimney
 * near it works up to boiling over, it shuts itself and lies down with its back to that. It is never
 * wrong.
 */
export class Cinderback {
  readonly walker = new Walker(-Infinity);
  readonly temper = new Temper({
    ...{ notices: 16, ground: 8.5, warns: 5.4, signs: [1.5, 2.8, 3.8, 4.6] },
    ...{ tries: 2.3, reach: 2.9, rests: 30 },
  });
  /** 0 is shut, and 1 has every plate up. */
  plates = 0;
  /** How far it has sunk on its knees. */
  sunk = 0;
  /** It has heard a chimney. */
  sheltering = false;
  /** Set for one frame, as it shuts itself. */
  shuts = false;
  seated = false;
  private wait: number;
  private roll: number;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.roll = index * 7.7 + 1;
    this.wait = 3 + 5 * chance(index);
  }

  /** The middle of its ground. */
  get home(): Vec3 {
    return this.ground.at;
  }

  reset(): void {
    this.temper.reset();
    this.seated = false;
    this.plates = this.sunk = 0;
  }

  update(sea: Sea, land: Footing, deep: Pick<Deep, 'vents'>, dt: number, seconds: number): void {
    const { walker, temper, ground, goal } = this;
    const { visitor } = sea;
    const p = walker.position;
    this.shuts = false;
    if (!this.seated) {
      const y = land.floor(ground.at[0], ground.at[2], ground.at[1] + 2);
      if (y === null) return;
      walker.place([ground.at[0], y, ground.at[2]], this.roll);
      this.seated = true;
    }
    this.wait -= dt;
    const vent = stirring(deep, p, HEARS, seconds);
    const busy = temper.mood === 'striking';
    const shelters = vent !== null && !busy;
    if (shelters && !this.sheltering) this.shuts = true;
    this.sheltering = shelters;
    let plates = 0;
    let sunk = 0;
    let going = false;
    if (vent && shelters) {
      // Nothing that anybody does matters to it now.
      temper.reset();
      const away: Vec3 = [2 * p[0] - vent.at[0], 0, 2 * p[2] - vent.at[2]];
      walker.face(away, dt, 2.5);
      sunk = 1;
    } else {
      temper.update(sea, dt, p, ground.at);
      const { mood } = temper;
      if (mood === 'warning') {
        walker.face(visitor.position, dt, 3);
        plates = temper.eased ? 0.5 : 0.55 + 0.45 * temper.rise;
      } else if (mood === 'striking') {
        plates = 0.8;
        going = walker.walk(land, dt, visitor.position, 7.2, 5);
      } else if (mood === 'wary') {
        walker.face(visitor.position, dt, 1.6);
        plates = 0.12;
      } else if (this.wait <= 0 || flat(p, ground.at) > ground.radius) {
        going = walker.walk(land, dt, goal, 0.5, 1.4) && flat(p, goal) > 0.5;
        if (!going || this.wait < -22) this.pick();
      }
    }
    if (!going) walker.halt(dt);
    walker.lie(land, 1.2);
    this.plates = settle(this.plates, plates, plates > this.plates ? 4 : 2, dt);
    this.sunk = settle(this.sunk, sunk, sunk ? 3 : 1, dt);
    walker.beat = (walker.beat + dt * (0.5 + walker.speed * 3.2)) % (PI * 200);
  }

  /** Lie here for a while, and then go to some other warm place. */
  private pick(): void {
    const { ground, goal } = this;
    this.wait = 14 + 16 * chance((this.roll += 1.93));
    const out = ground.radius * sqrt(chance(this.roll * 1.7));
    const turn = PI * 2 * chance(this.roll * 2.9);
    goal[0] = ground.at[0] + sin(turn) * out;
    goal[2] = ground.at[2] + cos(turn) * out;
  }
}
