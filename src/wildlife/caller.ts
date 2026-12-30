import type { Vec3 } from '../contracts';
import { through, type Pane } from '../core/panes';
import { Countenance } from './countenance';
import { Familiar } from './familiar';
import { settle } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, ease, Rover, type Build, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { acos, hypot, max, min } = Math;
const AXES = [0, 1, 2] as const;

export type CallerHabit = 'keeps_step' | 'asks_for_touch' | 'turns_out';

/** How one kind looks in at a window. */
interface Manners {
  /** Metres that it keeps over the bed and under the surface. */
  readonly clear: number;
  readonly top: number;
  readonly build: Build;
  /** Metres from the glass to its middle. */
  readonly off: number;
  /** Metres that it goes past the edge of the glass to be out of sight, and that it first shows. */
  readonly hides: number;
  readonly shows: number;
  /** From its middle to its eyes, along its nose. */
  readonly head: number;
  /** How far it turns its head aside to look at somebody. */
  readonly aside: number;
  /** How fast it is gone. */
  readonly darts: number;
  /** It only dares while the lights are low. */
  readonly shy: boolean;
  /** Metres of water that it is at home in. */
  readonly depth: readonly [least: number, most: number];
  readonly size: number;
}

export const manners: Readonly<Record<CallerHabit, Manners>> = {
  keeps_step: {
    ...{ clear: 0.4, top: 0.8, build: { girth: 0.3, fore: 0.6, aft: 0.45 } },
    ...{ off: 0.95, hides: 0.62, shows: 0.16, head: 0.24, aside: 0.35, darts: 6.5 },
    ...{ shy: false, depth: [2.5, 200], size: 0.95 },
  },
  asks_for_touch: {
    ...{ clear: 0.35, top: 0.55, build: { girth: 0.25, fore: 0.3, aft: 0.6 } },
    ...{ off: 0.66, hides: 0.46, shows: 0.13, head: 0.16, aside: 0, darts: 5.5 },
    ...{ shy: true, depth: [2.5, 60], size: 1 },
  },
  turns_out: {
    ...{ clear: 0.6, top: 3, build: { girth: 0.6, fore: 0.6, aft: 1.3 } },
    ...{ off: 1.9, hides: 1, shows: 0.4, head: 0.05, aside: 0.9, darts: 7 },
    ...{ shy: true, depth: [48, 330], size: 1.15 },
  },
};

/** One edge of one window, to look in over. */
export interface Post {
  readonly pane: Pane;
  /** Across and up from the middle of the glass. */
  readonly edge: readonly [across: number, up: number];
  /** Metres along that edge. */
  readonly slide: number;
}

/** Whoever is inside, as somebody at the window finds them. */
export interface Host {
  readonly eye: Vec3;
  readonly gaze: Vec3;
  /** Metres a second, and radians a second. */
  readonly speed: number;
  readonly turn: number;
  readonly panes: readonly Pane[];
  /** The lights are low, and nobody shines a torch about. */
  readonly dim: boolean;
  /** Nothing in the room stands between them and that window. */
  readonly clear: boolean;
}

/** Somebody at a window, and how near to it others of its kind keep out of sight. */
export interface Visit {
  readonly caller: Caller;
  near(at: Vec3): boolean;
}

/** Closer than this, straight through the glass, is a face pressed against the window. */
const NOSE = 0.75;
/** How much closer than usual it lets something with teeth come. A wall is a good place to hide. */
const BRAVE = 4;
/** Radians from the middle of a look that count as looking at something. */
const LOOKS = 0.3;
/** Seconds for which somebody has to keep still before it comes back. */
const PATIENCE = 5.5;
/** Nobody comes up to the glass at more of a slant than this. */
const SLANT = 1.2;

/** Where the look from `eye` past an edge ends, `depth` metres beyond the glass. */
export function beyond(
  { pane, edge, slide }: Post,
  eye: Vec3,
  /** Metres into the glass from its edge. Less than 0 is out of sight behind the wall. */
  inset: number,
  depth: number,
  out: Point,
): Point {
  const { at, half } = pane;
  const [ox, oz] = pane.out;
  const [a, u] = edge;
  const across = a * (half[0] - inset) + u * slide;
  const up = u * (half[1] - inset) + (a ? slide : 0);
  const spot: Vec3 = [at[0] - oz * across, at[1] + up, at[2] + ox * across];
  const near = max(0.4, (spot[0] - eye[0]) * ox + (spot[2] - eye[2]) * oz);
  // The part of the look that runs along the glass, for every metre through it.
  const along = clamp(((spot[2] - eye[2]) * ox - (spot[0] - eye[0]) * oz) / near, -SLANT, SLANT);
  const rise = clamp((spot[1] - eye[1]) / near, -SLANT, SLANT);
  out[0] = spot[0] + (ox - oz * along) * depth;
  out[1] = spot[1] + rise * depth;
  out[2] = spot[2] + (oz + ox * along) * depth;
  return out;
}

export type CallerMood = 'coming' | 'lurking' | 'peeking' | 'darting' | 'leaving';

/**
 * Somebody small who has come to look in at a window. It keeps behind the wall and puts half of its
 * face past the edge of the glass. Once it is looked at it is gone. If whoever is in there keeps
 * still it comes back, slowly, and further every time, for as long as nobody makes a sudden move.
 */
export class Caller {
  readonly rover: Rover;
  readonly ways: Manners;
  mood: CallerMood = 'coming';
  private readonly looks = new Countenance();
  readonly mien = this.looks.mien;
  readonly face = this.looks.face;
  light = 0.1;
  spread = 0;
  /** Set for one frame. */
  act: 'hello' | 'dart' | null = null;
  /** What it makes of whoever lives there. */
  familiar = new Familiar();
  /** Which of those that live round here it is. It sounds like that one. */
  who = 0;
  /** It has gone, and can be forgotten. */
  gone = false;
  /** It would like another window. Whoever sent it here gives it one. */
  restless = false;
  /** Times that it was looked at, and times that it came back to somebody who kept still. */
  darts = 0;
  trusts = 0;
  /** Seconds that somebody in the room has kept still. */
  calm = 0;
  /** It trusts whoever is in there, for as long as they do. */
  private bold = false;
  private fled = false;
  private bright = false;
  private since = 0;
  private met = 0;
  private unseen = 0;
  private lost = 0;
  /** How far it is past the edge now. */
  private inset: number;
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];
  private readonly eyes: Point = [0, 0, 0];

  constructor(
    readonly habit: CallerHabit,
    public post: Post,
    /** Where it came from, and where it goes back to. */
    private readonly from: Vec3,
    private readonly random: () => number,
  ) {
    this.ways = manners[habit];
    const { clear, top, build, hides } = this.ways;
    this.rover = new Rover(clear, top, build);
    this.rover.place(from);
    this.inset = -hides;
  }

  /** Whether it can be seen through a window from where they are. */
  shown({ panes, eye }: Pick<Host, 'panes' | 'eye'>): boolean {
    return through(panes, eye, this.eyes);
  }

  move(post: Post): void {
    this.post = post;
    this.restless = false;
    this.unseen = this.lost = 0;
    this.become('coming');
  }

  /** It has had enough, or there is no more to see. */
  leave(): void {
    if (this.mood !== 'leaving') this.become('leaving');
  }

  private become(mood: CallerMood): void {
    this.mood = mood;
    this.since = 0;
  }

  private dart(): void {
    this.become('darting');
    this.act = 'dart';
    this.darts++;
    this.bold = false;
    this.met = this.calm = 0;
  }

  /** `host` is whoever is in the room, or null once they have left it. */
  update(sea: Sea, dt: number, host: Host | null): void {
    const { rover, ways, goal, look, eyes, post, random } = this;
    const { position: p, nose } = rover;
    this.act = null;
    this.since += dt;
    for (const k of AXES) eyes[k] = p[k] + nose[k] * ways.head * ways.size;

    const eye = host?.eye ?? sea.visitor.position;
    const far = apart(eye, eyes);
    const shown = !!host && this.shown(host);
    const [gx, gy, gz] = host?.gaze ?? [0, 0, 0];
    const on = (gx * (eyes[0] - eye[0]) + gy * (eyes[1] - eye[1]) + gz * (eyes[2] - eye[2])) / far;
    const watched = shown && acos(clamp(on, -1, 1)) < LOOKS;
    this.met = watched ? this.met + dt : max(0, this.met - 2 * dt);
    const { speed = 0, turn = 0 } = host ?? {};
    const { known } = this.familiar;
    if (shown) this.familiar.meets(far);
    const still = speed < 0.35 && turn < 0.7;
    this.calm = still ? this.calm + dt : max(0, this.calm - (speed > 1 || turn > 2.5 ? 9 : 1) * dt);
    this.bright = !!host && !host.dim;
    this.lost = host?.clear ? 0 : this.lost + dt;

    // Out in the water with it, a set of teeth, or a light where there was none.
    const scared = !host || !!within(p, sea.around.hunters, -BRAVE) || (ways.shy && !host.dim);
    if (scared && this.mood !== 'leaving') {
      if (shown) this.dart();
      this.become('leaving');
      this.fled = true;
    }

    let pace = 1.2;
    let grip = 2;
    let want = -ways.hides;
    let watches = true;
    switch (this.mood) {
      case 'coming':
        beyond(post, eye, -ways.hides, ways.off, goal);
        pace = apart(p, goal) > 5 ? 2.8 : 1.3;
        watches = false;
        if (apart(p, goal) < 0.5) {
          this.become('lurking');
          this.unseen = 1.5 + 3 * random();
        } else if (this.since > 45 || this.lost > 14) this.leave();
        break;

      case 'lurking': {
        this.unseen -= dt;
        const at = post.pane.at;
        const wide = hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
        const turned = (gx * (at[0] - eye[0]) + gz * (at[2] - eye[2])) / max(0.3, wide) < 0.75;
        // It comes out for somebody who has kept still, whether or not they look this way. Until
        // then it only does while their back is turned.
        const patience = (PATIENCE - min(this.trusts, 3)) * (1 - 0.5 * known);
        if (this.lost > 3) this.restless = true;
        else if (this.darts && this.calm > patience) {
          this.bold = true;
          this.trusts++;
          this.act = 'hello';
          this.become('peeking');
        } else if (this.unseen <= 0 && (turned || this.calm > 12)) this.become('peeking');
        if (this.since > (this.darts > 2 ? 14 : 45)) this.leave();
        break;
      }

      case 'peeking': {
        const { half } = post.pane;
        const middle = post.edge[0] ? half[0] : half[1];
        // First its eyes. Somebody that it trusts gets to see all of it.
        const all = this.bold ? 0.05 + 0.075 * this.since * min(3, this.trusts) : 0;
        want = min(max(ways.shows, middle - 0.08), ways.shows + all);
        pace = this.bold ? 0.7 : 1;
        const sudden = speed > 1.1 + known || turn > 2.6 + 2 * known;
        const close = far < ways.off + NOSE && speed > 0.5;
        const enough = this.bold ? 20 + 14 * this.trusts : 11;
        if (shown && (close || (this.bold ? sudden : this.met > 0.4 + 3 * known))) this.dart();
        else if (this.lost > 1.5) this.become('lurking');
        else if (this.since > enough) {
          // It has seen all there is, or nobody has looked up. Then another window may do better.
          if (this.bold) this.leave();
          else {
            this.restless = true;
            this.unseen = 4 + 6 * random();
            this.become('lurking');
          }
        }
        break;
      }

      case 'darting':
        [pace, grip] = [ways.darts, 11];
        want = -ways.hides - 0.25;
        watches = false;
        if (this.since > 1.1) {
          this.become('lurking');
          this.unseen = 7 + 5 * random();
        }
        break;

      case 'leaving': {
        for (const k of AXES) goal[k] = this.from[k];
        // Back the way it came, and past there.
        const off = max(0.5, apart(p, eye));
        if (apart(p, goal) < 3 || !host)
          for (const k of AXES) goal[k] = p[k] + ((p[k] - eye[k]) / off) * (k === 1 ? 2 : 12);
        [pace, grip] = this.fled && this.since < 2.5 ? [ways.darts, 6] : [2.1, 1.6];
        watches = false;
        const out = far > 36 || (far > 11 && host && !shown);
        if (out || (!host && far > 11 && on < 0.2)) this.gone = true;
        break;
      }
    }

    this.inset += clamp(want - this.inset, -pace * 2 * dt, pace * dt);
    if (this.mood !== 'coming' && this.mood !== 'leaving') {
      if (this.mood === 'darting') this.inset = want;
      beyond(post, eye, this.inset, ways.off, goal);
      // A breath of water, so that it is never quite still.
      if (this.mood === 'peeking') goal[1] += 0.025 * uneven(sea.time * 1.3);
      // Its eyes are ahead of its middle.
      for (const k of [0, 2] as const) goal[k] -= nose[k] * ways.head * ways.size;
      // It has only a little way to go, and does not take all day over it.
      if (this.mood !== 'darting') for (const k of AXES) goal[k] = p[k] + (goal[k] - p[k]) * 1.8;
    }
    if (watches) {
      // Some have their eyes on the sides of their head, and show one of them.
      const aside = clamp(this.post.slide > 0 ? ways.aside : -ways.aside, -1, 1);
      look[0] = eye[0] + (eye[2] - p[2]) * aside;
      look[1] = eye[1];
      look[2] = eye[2] - (eye[0] - p[0]) * aside;
    }
    rover.swim(sea, dt, goal, pace, grip, watches ? look : undefined);
    rover.stroke(
      dt,
      this.habit === 'turns_out' ? 0.55 : 2.6,
      this.habit === 'turns_out' ? 0.5 : 3.3,
    );
    this.hold(sea, dt, eye, watches);
  }

  /** How it carries itself, which tells as much as its eyes do. */
  private hold(sea: Sea, dt: number, eye: Vec3, watches: boolean): void {
    const { mood, bold, since, habit, rover } = this;
    const flees = mood === 'darting' || (mood === 'leaving' && this.fled);
    const peeks = mood === 'peeking';
    const glad = bold ? ease(since, 3, 14) : 0;
    if (habit === 'asks_for_touch')
      this.looks.hold(sea, dt, rover, eye, {
        plumes: flees ? -1 : peeks ? -0.4 + 1.2 * glad : -0.2,
        // Its hands over its eyes at first, and it looks out between them.
        paws: peeks ? (bold ? 1.4 - 0.9 * glad : 1.45) : flees ? 2 : 0.2,
        shut: 0,
        tilt: 0.3 * glad * uneven(sea.time * 0.7),
        fond: glad > 0.5,
        watches,
      });
    const open = habit === 'keeps_step' ? (peeks ? 0.12 + 0.7 * glad : 0.05) : 0;
    this.spread = settle(this.spread, open, 3, dt);
    // A room with its lights on shines on whoever looks in.
    const lamp = this.bright ? 0.45 : 0.15;
    const own = habit === 'keeps_step' ? 0.75 : 0.45;
    const lit = habit === 'turns_out' ? 0.75 + 0.5 * glad : own + lamp + 0.5 * glad;
    this.light = settle(this.light, flees ? 0.02 : peeks ? lit : 0.15, flees ? 14 : 3, dt);
  }
}
