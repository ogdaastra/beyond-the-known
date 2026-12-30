import type { Vec3 } from '../contracts';
import { HEAD_UP } from './giant-bodies';
import { chance, settle, veer, type Ground } from './land';
import { felt } from './neighbours';
import type { Point } from './round';
import { apart, Swing, type Sea } from './sea';
import { Temper } from './temper';
import { uneven } from '../core/uneven';

const { atan2, cos, hypot, max, min, PI, sin } = Math;
/** A fish this close to its hole is worth a try, and how long it waits between two. */
export const BITE = 4.4;
const HUNGER = 11;
/** Seconds that a lunge takes, and how much of that is left as its jaws shut. */
const LUNGE = 0.7;
const SHUTS = 0.4;
/** Metres from the middle of its hole to the top of the bank round it, for one of size 1. */
const RIM = 0.62;
/** Seconds for which a full one lets everything swim by. */
const FULL = 55;

/**
 * Lives in a hole in the rock, with its head out. It snaps at whatever swims past and has the size of a
 * fish. Somebody larger is stared at, and then shown the inside of its mouth, over and over. If they do
 * not go it comes out as far as it can, once, and then it is nowhere to be seen for a while.
 */
export class Cleftjaw {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly roll = 0;
  beat: number;
  readonly temper = new Temper({
    ...{ notices: 13, ground: 7.5, warns: 5, signs: [1.2, 2.3, 3.2, 3.9, 4.5], roars: 3.2 },
    ...{ tries: 0.9, reach: 3.6, rests: 40 },
  });
  /** The middle of the bank round its hole, and which way that faces. */
  readonly rim: Point = [0, 0, 0];
  readonly lies: Point = [0, 0, 1];
  /** Where its head is. */
  readonly head: Point = [0, 0, 0];
  /** 0 is all the way in, and 1 is as far out as it stands. */
  out = 0.4;
  gape = 0;
  seated = false;
  /** Some of them have lived in their hole for longer than others. */
  readonly size: number;
  /** Set for the frame in which it goes for a fish. */
  snaps = false;
  /** Set for the frame in which its jaws shut on it, or on nothing. */
  shuts = false;
  private readonly aim: Point = [0, 0, 0];
  private snap = 0;
  private hunger: number;
  private heading: number;
  private readonly swing = new Swing();

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.size = 1.25 + 0.5 * chance(index * 2.3);
    this.beat = index * 1.7;
    this.heading = index * 2.1;
    this.hunger = 2 + (index % 5) * 1.3;
  }

  get home(): Vec3 {
    return this.ground.at;
  }

  reset(): void {
    this.temper.reset();
    this.out = 0.4;
    this.gape = this.snap = 0;
  }

  /** In the middle of a lunge. */
  get lunges(): boolean {
    return this.snap > SHUTS;
  }

  /** It has got it, and there is no hurry about the next. */
  fed(): void {
    this.hunger = FULL + 40 * chance(this.beat);
  }

  /** What it has thrown up round its hole lies on the bed as that slopes, and not level. */
  private lay(sea: Sea, bed: number): void {
    const { position: p, rim, lies, size, index } = this;
    let [mean, east, south] = [0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [dx, dz] = [sin(a) * RIM * size, cos(a) * RIM * size];
      const found = sea.floor(p[0] + dx, p[2] + dz, bed + 1.2) ?? bed;
      // A wall beside it, or the edge of a drop, is not what it lies on.
      const off = min(0.6, max(-0.6, found - bed));
      mean += off / 8;
      east += (off * sin(a)) / (4 * RIM * size);
      south += (off * cos(a)) / (4 * RIM * size);
    }
    rim[0] = p[0];
    rim[1] = bed + mean;
    rim[2] = p[2];
    // It faces up the slope. On level ground it faces anywhere.
    const steep = hypot(east, south);
    const [x, z] = steep > 0.02 ? [east / steep, south / steep] : [sin(index), cos(index)];
    const flat = 1 / hypot(1, steep);
    lies[0] = x * flat;
    lies[1] = steep * flat;
    lies[2] = z * flat;
  }

  /** `fish` is whichever one is nearest, if there is any. */
  update(sea: Sea, dt: number, fish: Vec3 | null): void {
    const { position: p, nose, head, temper, ground } = this;
    const { visitor } = sea;
    this.snaps = this.shuts = false;
    if (!this.seated) {
      const [x, y, z] = ground.at;
      const bed = sea.floor(x, z, y + 2);
      if (bed === null) return;
      p[0] = x;
      p[1] = bed - 0.12;
      p[2] = z;
      this.lay(sea, bed);
      this.seated = true;
    }
    const up: Vec3 = [p[0], p[1] + HEAD_UP * this.size, p[2]];
    temper.update(sea, dt, up, up);
    const { mood, rise, eased, clock } = temper;
    // Whatever a storm has stirred up brings the fish right past its door.
    this.hunger -= dt * (1 + sea.around.stirred * felt(p[1]));
    const before = this.snap;
    this.snap = max(0, before - dt);
    this.shuts = before > SHUTS && this.snap <= SHUTS;
    const calm = mood === 'calm';
    if (calm && fish && this.hunger < 0 && apart(fish, up) < BITE) {
      this.hunger = HUNGER;
      this.snap = LUNGE;
      this.snaps = true;
      for (const k of [0, 1, 2] as const) this.aim[k] = fish[k];
    }
    const eyed = this.snap > 0 ? this.aim : calm || mood === 'spent' ? null : visitor.position;
    const want = eyed
      ? atan2(eyed[0] - p[0], eyed[2] - p[2])
      : this.index * 2.1 + 0.9 * uneven(sea.time * 0.23 + this.index);
    const quick = mood === 'striking' || this.snap > 0 ? 9 : 2.4;
    this.heading += this.swing.ease(veer(this.heading, want), quick, dt);
    nose[0] = sin(this.heading);
    nose[2] = cos(this.heading);

    // No further than there is room for, with a wall in front of its hole.
    const room = max(0, sea.walls.gap(up, 9) - 0.4) / (3.6 * this.size);
    const strikes = mood === 'striking' || (mood === 'spent' && clock < 0.2);
    const reach =
      strikes || this.snap > 0.3
        ? 1.32
        : mood === 'spent'
          ? 0
          : mood === 'warning'
            ? eased
              ? 0.7
              : 0.8 + 0.25 * rise
            : mood === 'wary'
              ? 0.62
              : 0.42 + 0.06 * uneven(sea.time * 0.5 + this.index * 2);
    this.out = settle(
      this.out,
      min(reach, 0.3 + room),
      strikes || this.snap > 0.3 ? 12 : mood === 'spent' ? 5 : 1.8,
      dt,
    );
    // Open and shut, faster and faster. What is inside is the brightest thing for a long way round.
    const beats = mood === 'warning' && !eased ? max(0, sin(clock * (4.5 + 5 * rise))) : 0;
    const roars = mood === 'warning' && temper.roared < 1.1;
    const wide = strikes || roars || this.snap > SHUTS ? 1 : 0.95 * beats;
    this.gape = settle(this.gape, wide, 11, dt);
    this.beat = (this.beat + dt * (0.8 + 1.6 * rise)) % (PI * 200);
    const far = max(0, this.out - 0.35) * 1.9 * this.size;
    head[0] = p[0] + nose[0] * far;
    head[1] = p[1] + HEAD_UP * this.size * Math.min(1, this.out * 1.3);
    head[2] = p[2] + nose[2] * far;
  }
}
