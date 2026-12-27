import type { Vec3 } from '../contracts';
import { Walls } from '../core/walls';
import { Familiar } from './familiar';
import { settle } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';

const { hypot, max, min, sin } = Math;
const AXES = [0, 1, 2] as const;

/** Metres that it keeps over the bed and under the surface. */
export const KEEPS = { clear: 0.25, top: 0.5 } as const;
export const BUILD = { girth: 0.09, fore: 0.17, aft: 0.2 } as const;

/** A hand on a window, as somebody outside finds it. */
export interface Hand {
  /** The middle of the palm, on the glass. */
  readonly at: Vec3;
  /** Unit vector out of the room, and the way that the fingers point. */
  readonly out: Vec3;
  readonly points: Vec3;
}

/** Whoever that hand belongs to. */
export interface Owner {
  readonly eye: Vec3;
  /** Metres a second, and radians a second. */
  readonly speed: number;
  readonly turn: number;
}

/** From the middle of a palm to where the fin goes: towards the fingertips, to its own side, and out. */
const MEETS = [0.05, 0.05, 0.012] as const;
/** Where it is itself, from there: to its own side, up, and out from the glass, in metres. */
const waits = [0.34, 0.07, 0.8] as const;
const dares = [0.22, 0.03, 0.4] as const;
const touches = [0.12, 0.012, 0.165] as const;
/** Nearer to the glass than this and its nose would be in it. */
const NOSE = 0.15;
/** Seconds of its first quick tap, until it takes the fin back, and until it lays it down for good. */
const TAPS = [0.3, 0.85] as const;
/** For so long it stays like that, and for so much longer with somebody that it knows. */
const STAYS = [1.5, 2.8] as const;
const KNOWS = 4;
/** Seconds for which it does not move at all once it has remembered itself. */
const FREEZES = 0.13;
/** How fast it goes, in metres a second. */
const FLEES = 4.4;
/** Closer than usual by this much, it lets something with teeth come. */
const BRAVE = 4;

export type FretMood =
  'coming' | 'waiting' | 'daring' | 'touching' | 'fleeing' | 'glancing' | 'leaving';

const nothing = new Walls();

/** Along the glass, to the right of somebody who looks out where that hand is. */
export function rightOf({ out }: Hand): Vec3 {
  const flat = max(0.01, hypot(out[0], out[2]));
  return [-out[2] / flat, 0, out[0] / flat];
}

/**
 * A small fish that cannot leave a hand on a window alone. It comes in from open water, loses its
 * nerve once or twice, and then lays a fin on the glass where the hand is. A moment later it seems to
 * notice what it is doing, and is gone.
 */
export class Fret {
  readonly rover = new Rover(KEEPS.clear, KEEPS.top, BUILD);
  mood: FretMood = 'coming';
  light = 0.35;
  /** How far the sail on its back stands up. */
  sail = 0.2;
  /** How far one of its fins is on its way to the glass, and the place there. */
  press = 0;
  readonly meets: Point = [0, 0, 0];
  /** Set for one frame: the fin is on the glass for the first time. */
  act: 'tap' | null = null;
  /** It has gone, and can be forgotten. */
  gone = false;
  familiar = new Familiar();
  /** Along the glass, from the hand to the side that it keeps to. */
  private readonly side: Point = [0, 0, 0];
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];
  private since = 0;
  /** Seconds that it hangs there, and how often it still loses its nerve. */
  private lasts = 0;
  private doubts: number;
  /** Seconds for which it has had its fin down. */
  private down = 0;
  private lost = 0;

  constructor(
    public hand: Hand,
    /** To which side of that hand it keeps, seen from the room: 1 for the right. */
    keeps: -1 | 1,
    /** Where it came from, and where it goes back to. */
    private readonly from: Vec3,
    private readonly random: () => number,
  ) {
    this.rover.place(from);
    for (const [k, along] of rightOf(hand).entries()) this.side[k as 0 | 1 | 2] = along * keeps;
    this.doubts = random() < 0.35 ? 2 : 1;
    this.aim();
  }

  private become(mood: FretMood): void {
    this.mood = mood;
    this.since = 0;
  }

  private aim(): void {
    const { hand, side, meets } = this;
    const [along, aside, off] = MEETS;
    for (const k of AXES)
      meets[k] = hand.at[k] + hand.points[k] * along + side[k] * aside + hand.out[k] * off;
  }

  /** A place beside where the fin goes, in `goal`. */
  private beside([aside, up, off]: readonly [number, number, number]): void {
    const { hand, side, meets, goal } = this;
    for (const k of AXES)
      goal[k] = meets[k] + side[k] * aside + hand.out[k] * (off - MEETS[2]) + (k === 1 ? up : 0);
  }

  private start(): void {
    this.become('fleeing');
  }

  /** Off, but in no hurry. */
  leave(): void {
    if (this.mood !== 'fleeing' && this.mood !== 'glancing' && this.mood !== 'leaving')
      this.become('leaving');
  }

  /** It is at the window, or on its way there. */
  get here(): boolean {
    const { mood } = this;
    return mood === 'coming' || mood === 'waiting' || mood === 'daring' || mood === 'touching';
  }

  /** `hand` is null once there is none on the glass, and `owner` once nobody is in the room. */
  update(sea: Sea, dt: number, hand: Hand | null, owner: Owner | null): void {
    const { rover, goal, look, random, side } = this;
    const { position: p, velocity: v } = rover;
    const { known } = this.familiar;
    this.act = null;
    this.since += dt;
    if (hand) this.hand = hand;
    if (this.here) this.aim();
    const { out } = this.hand;
    this.lost = hand ? 0 : this.lost + dt;
    if (owner) this.familiar.meets(apart(p, owner.eye));

    const far = apart(p, this.meets);
    const sudden = !!owner && (owner.speed > 0.8 + known || owner.turn > 2.4 + 2 * known);
    const teeth = !!within(p, sea.around.hunters, -BRAVE);
    if (this.here && far < 2.2 && (teeth || sudden || !owner)) this.start();
    else if (this.here && (!owner || teeth)) this.leave();

    let [pace, grip] = [1, 3];
    let watches = true;
    let press = 0;
    let quick = 16;
    let sail = 0.35;
    let near = false;
    switch (this.mood) {
      case 'coming':
        this.beside(waits);
        pace = apart(p, goal) > 2.5 ? 3.3 : 1.5;
        watches = false;
        if (apart(p, goal) < 0.35) {
          this.become('waiting');
          this.lasts = 0.6 + 0.9 * random();
        } else if (this.since > 14 || this.lost > 1.5) this.leave();
        break;

      case 'waiting':
        // It hangs there and works itself up to it.
        this.beside(waits);
        goal[1] += 0.02 * sin(this.since * 5);
        if (this.lost > 1.3) this.leave();
        else if (hand && this.since > this.lasts * (1 - 0.6 * known)) this.become('daring');
        break;

      case 'daring':
        near = true;
        this.beside(dares);
        pace = 0.75;
        sail = 0.5;
        if (this.lost > 0.4) this.start();
        else if (apart(p, goal) < 0.12 || this.since > 2) {
          if (this.doubts > 0 && random() > known) {
            // No. Back a little.
            this.doubts--;
            for (const k of AXES) v[k] += out[k] * 1.3 + side[k] * 0.4;
            this.become('waiting');
            this.lasts = 0.5 + 0.6 * random();
          } else {
            this.become('touching');
            this.down = 0;
            this.lasts = STAYS[0] + (STAYS[1] - STAYS[0]) * random() + KNOWS * known;
          }
        }
        break;

      case 'touching': {
        near = true;
        this.beside(touches);
        pace = 0.8;
        grip = 5;
        sail = 0.15;
        const there = apart(p, goal) < 0.05 || this.since > 1.8;
        if (there || this.down > 0) this.down += dt;
        const { down } = this;
        // One quick tap, and then all of it.
        if (down > 0) press = down < TAPS[0] ? 1 : down < TAPS[1] ? 0.45 : 1;
        quick = down < TAPS[1] ? 13 : 7;
        if (down > 0 && down - dt <= 0) this.act = 'tap';
        if (!hand || down > TAPS[1] + this.lasts) this.start();
        break;
      }

      case 'fleeing': {
        // For a moment nothing at all, with everything that it has standing up. Then off, this way and that.
        const { since } = this;
        sail = 1;
        quick = 34;
        near = since < 0.3;
        watches = false;
        if (since < FREEZES) {
          for (const k of AXES) goal[k] = p[k] + out[k] * 0.4;
          [pace, grip] = [0.8, 14];
          break;
        }
        const swerves = 0.9 * sin((since - FREEZES) * 9);
        for (const k of AXES)
          goal[k] =
            p[k] + 4 * (out[k] + side[k] * (0.2 + swerves)) + (k === 1 ? 0.5 * sin(since * 7) : 0);
        [pace, grip] = [FLEES, 9];
        if (since > 1.15) {
          this.become('glancing');
          this.lasts = 0.9 + 0.7 * random();
        }
        break;
      }

      case 'glancing':
        // Far enough. It turns round to see whether anybody minded.
        for (const k of AXES) goal[k] = p[k] + 0.2 * out[k];
        [pace, grip] = [0.35, 3.2];
        sail = 0.7;
        if (this.since > this.lasts + 0.5) this.become('leaving');
        break;

      case 'leaving':
        for (const k of AXES) goal[k] = this.from[k];
        [pace, grip] = [3.6, 3];
        watches = false;
        if (apart(p, goal) < 2 || this.since > 9 || far > 20) this.gone = true;
        break;
    }

    // It has only a little way to go, and does not take all day over it.
    if (near && this.mood !== 'fleeing')
      for (const k of AXES) goal[k] = p[k] + (goal[k] - p[k]) * 2.2;
    // Its nose to the glass, and turned aside a little, so that an eye and a fin are on the hand.
    if (watches) for (const k of AXES) look[k] = p[k] - out[k] * 0.86 + side[k] * 0.5;
    // Right at the window what is solid about the frame would be in its way.
    rover.swim(near ? this.beyond(sea) : sea, dt, goal, pace, grip, watches ? look : undefined);
    if (near) this.hold();
    rover.stroke(dt, 5.5, 5);
    this.press = settle(this.press, press, quick, dt);
    if (press === 1 && this.press > 0.985) this.press = 1;
    this.sail = settle(this.sail, sail, sail === 1 ? 22 : 5, dt);
    const lit = this.mood === 'touching' ? 0.75 : this.mood === 'fleeing' ? 0.25 : 0.5;
    this.light = settle(this.light, lit, 5, dt);
  }

  /** The same sea with nothing built in it. */
  private open: Sea | null = null;
  private beyond(sea: Sea): Sea {
    return (this.open ??= Object.create(sea, { walls: { value: nothing } }) as Sea);
  }

  /** Never into the glass. */
  private hold(): void {
    const { hand, rover } = this;
    const { position: p, velocity: v } = rover;
    const { at, out } = hand;
    const off = AXES.reduce<number>((sum, k) => sum + (p[k] - at[k]) * out[k], 0);
    const more = clamp(NOSE - off, 0, 1);
    if (!more) return;
    const into = min(
      0,
      AXES.reduce<number>((sum, k) => sum + v[k] * out[k], 0),
    );
    for (const k of AXES) {
      p[k] += out[k] * more;
      v[k] -= out[k] * into;
    }
  }
}
