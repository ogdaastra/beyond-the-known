import { PETTING, stroking, type Call, type Vec3 } from '../contracts';
import { Bond } from './bonds';
import { BACK, CROWN } from './burble-body';
import { Countenance } from './countenance';
import { Ear } from './ear';
import { chance, settle, type Ground } from './land';
import { dread, within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, ease, lit, Rover, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { atan2, cos, hypot, max, min, PI, sin } = Math;
const TURN = PI * 2;
const AXES = [0, 1, 2] as const;

/** Metres from which it notices somebody: when it is bold, and when it is shy. */
const NOTICES = 17;
const WARY = 14;
/** How far a shy one keeps away, and how close is too close. */
const KEEPS = 4.6;
const TOO_CLOSE = 3.2;
/** Where it stops to ask, in metres from their eyes, and where its head is while it is stroked. */
const ASKS = 1.08;
const STROKED = 0.7;
/** A hand reaches this far. */
export const IN_REACH = 1.9;
/** They have met before if they were further apart than this, or for longer than this. */
const PARTED = 45;
const FORGETS = 240;
/** It goes this far from home for somebody, and has had enough after so many strokes. */
const LEASH = 38;
const ENOUGH = 5;
/** Nobody has to be asked more often than this. */
const ASKED = 3;
/** Seconds that somebody has to be still before a shy one comes by itself. */
const PATIENCE = 15;

/** For somebody that it knows well it looks this much further, comes this much further and faster. */
const LOOKS_OUT = 9;
const FOLLOWS = 22;
const HURRIES = 2.2;
/** How fond it has to be to lie down beside somebody, and seconds that it sleeps there at most. */
const AT_HOME = 0.6;
const SLEEPS = 150;
/** Seconds from seeing who it is to being on its way, and that it looks after them when they go. */
const SURE = 1.1;
const LOOKS_AFTER = 5;
/** Seconds that it takes to root something out of the bed. */
const ROOTS = 1.7;
/** Metres that it goes down for it, and no further. */
const DIGS_DOWN = 9;
/** Metres from which it hears somebody whistle, and how much further off it knows a friend by it. */
const HEARS = 32;
const KNOWS_IT = 24;
/** Seconds for which it goes on looking for whoever that was. */
const SEEKS = 26;
/** What a low whistle is worth to a shy one, in seconds of sitting still. */
const SOOTHES = 6;
/** Where it holds what it has brought, in its own frame, between both flippers. */
const HELD = { along: 0.075, up: -0.205 } as const;

export type BurbleMood =
  | ('home' | 'peeking' | 'hiding' | 'coming' | 'asking' | 'petted' | 'glad' | 'leaving' | 'fled')
  /** Only with somebody that it knows: it sees who it is, sleeps next to them, watches them go. */
  | ('knowing' | 'dozing' | 'parting')
  /** It swims off for something, and roots about in the bed until it has it. */
  | ('fetching' | 'rooting');
/** All that it stops doing when a storm is near. */
const BUSY = new Set<BurbleMood>(['coming', 'asking', 'knowing', 'fetching', 'rooting', 'dozing']);
/** What it calls back to somebody who whistles, however far off they are. A shy one says less. */
type Answer = 'call' | 'shy';
export type BurbleCall = 'warble' | 'ask' | 'purr' | 'glad' | 'start' | 'peep' | 'doze' | Answer;

/**
 * Soft, alone, and never of the same mind twice. One day it hides its eyes behind its flippers, and
 * the next it comes warbling, stops in front of somebody and holds up its head to be stroked. A shy
 * one can be won over by anybody who keeps still for long enough. Each remembers who has stroked it.
 */
export class Burble {
  readonly rover = new Rover(0.45, 0.55, { girth: 0.25, fore: 0.3, aft: 0.6 });
  mood: BurbleMood = 'home';
  /** What it is like this time. */
  shy = false;
  /** Something that it says, set for one frame. */
  act: BurbleCall | null = null;
  private says: BurbleCall | null = null;
  /** It fled because somebody told it to, and holds that against nobody. */
  private warned = false;
  private readonly looks = new Countenance();
  /** See `burble-body`: how it holds its eyes, plumes and flippers, and which way its head is. */
  readonly mien = this.looks.mien;
  readonly face = this.looks.face;
  light = 0.25;
  /** Light runs along its back. */
  wave = 0;
  /** Seconds for which it does that, because somebody asked who is there. */
  private shows = 0;
  /** How often it was stroked since they met. */
  strokes = 0;
  seated = false;
  /** What it has for somebody, held under its chin. Whoever runs all this says what, and when. */
  present: string | null = null;
  /** It has given up waiting for them to take that, and lets it go in this frame. */
  drops = false;
  /** Seconds in this mood. */
  private since = 0;
  private wait = 0;
  private calm = 0;
  private asked = 0;
  private met = false;
  private away = 0;
  private meetings = 0;
  /** How many times in a row it was as it is now. */
  private same = 0;
  private drawn = false;
  private readonly ear = new Ear(0.35);
  /** Seconds for which it is still on its way to somebody who has called it. */
  private called = 0;
  /** Where it means to ask, and which way they looked when it chose that. */
  private readonly spot: Point = [0, 0, 0];
  private readonly toward: Point = [0, 0, 1];
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
    readonly bond = new Bond(),
  ) {
    this.rover.beat = index * 2.3;
  }

  reset(): void {
    this.become('home');
    this.seated = this.met = false;
    this.strokes = this.asked = this.wait = this.called = 0;
    this.present = null;
    this.drops = false;
  }

  /** It holds still for a hand, `far` metres from their eyes. */
  offers(far: number): boolean {
    return this.mood === 'asking' && !this.present && far < IN_REACH;
  }

  /** It holds something out to them, for whoever puts out a hand. */
  gives(far: number): boolean {
    return this.mood === 'asking' && !!this.present && far < IN_REACH;
  }

  /** They have taken what it brought. */
  taken(): void {
    this.present = null;
    this.asked = 0;
    this.become('glad');
    this.says = 'glad';
  }

  /** Go and look for something to give to them. It says so itself when it can be `present`. */
  fetch(sea: Sea, eye: Vec3): boolean {
    const { goal, rover, index } = this;
    const { position: p } = rover;
    // Off to one side, where they can see what it is up to.
    const turn = atan2(this.toward[0], this.toward[2]) + (chance(sea.time + index) < 0.5 ? 1 : -1);
    const [x, z] = [eye[0] + sin(turn) * 4.6, eye[2] + cos(turn) * 4.6];
    const bed = sea.floor(x, z, p[1] + 2);
    if (bed === null || p[1] - bed > DIGS_DOWN || bed > p[1] + 1) return false;
    [goal[0], goal[1], goal[2]] = [x, bed + 0.5, z];
    this.become('fetching');
    return true;
  }

  /** Somebody puts out a hand. */
  pet(): boolean {
    if (this.mood !== 'asking' || this.present) return false;
    this.become('petted');
    this.strokes++;
    return true;
  }

  /** The hand goes away before it is done. It is still glad of whatever it got. */
  letGo(): void {
    if (this.mood !== 'petted') return;
    if (this.since > PETTING.touch + 0.3) {
      this.become('glad');
      this.says = 'glad';
      this.bond.stroked();
    } else {
      this.strokes--;
      this.become('asking');
      this.wait = 3;
    }
    this.asked = 0;
  }

  private become(mood: BurbleMood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** A point on its body: metres along its nose, and up from its middle. */
  at(out: Point, along: number, up: number): Point {
    const { position: p, nose: n } = this.rover;
    const flat = max(1e-4, hypot(n[0], n[2]));
    out[0] = p[0] + n[0] * along - ((n[0] * n[1]) / flat) * up;
    out[1] = p[1] + n[1] * along + flat * up;
    out[2] = p[2] + n[2] * along - ((n[2] * n[1]) / flat) * up;
    return out;
  }

  /** Where the palm lies now, or is about to. */
  palm(out: Point): Point {
    const { along } = stroking(this.since);
    return this.at(
      out,
      CROWN.along + (BACK.along - CROWN.along) * along,
      CROWN.up + (BACK.up - CROWN.up) * along,
    );
  }

  /** Where what it holds is. */
  held(out: Point): Point {
    return this.at(out, HELD.along, HELD.up);
  }

  /**
   * Make up its mind about somebody. It is never the same three times running, but seldom shy with
   * somebody that it knows.
   */
  private meet(time: number): void {
    const { fond } = this.bond;
    this.met = true;
    this.bond.meets();
    this.strokes = this.asked = 0;
    const draw = chance(this.index * 3.71 + this.meetings++ * 1.93 + (time % 97));
    const turn = draw < 0.45 * (1 - 0.85 * fond);
    const shy = this.same >= 2 && (this.drawn || !fond) ? !this.drawn : turn;
    this.same = shy === this.drawn ? this.same + 1 : 1;
    this.shy = this.drawn = shy;
    this.wait = 0;
    this.calm = 0;
  }

  /** `eye` is where the visitor looks from, and `gaze` the way. */
  update(sea: Sea, dt: number, eye: Vec3, gaze: Vec3): void {
    const { rover, ground, goal, look, index, spot, toward } = this;
    const { visitor, around, time } = sea;
    const p = rover.position;
    const { fond } = this.bond;
    this.act = this.says;
    this.says = null;
    this.drops = false;
    if (!this.seated) {
      const turn = index * 2.39996;
      const out = ground.radius * 0.6 * chance(index * 1.7);
      rover.place([ground.at[0] + sin(turn) * out, ground.at[1], ground.at[2] + cos(turn) * out]);
      this.seated = true;
    }
    this.since += dt;
    this.wait -= dt;
    this.shows = max(0, this.shows - dt);
    const far = visitor.near ? apart(p, eye) : Infinity;
    const home = hypot(p[0] - ground.at[0], p[2] - ground.at[2]);

    this.away = far > PARTED ? FORGETS : far > NOTICES + LOOKS_OUT * fond + 6 ? this.away + dt : 0;
    this.called = max(0, this.called - dt);
    if (this.away >= FORGETS && !this.called) this.met = false;

    // Haste, motors and anything with teeth.
    const [vx, vy, vz] = visitor.velocity;
    const closing =
      far < 5
        ? ((p[0] - eye[0]) * vx + (p[1] - eye[1]) * vy + (p[2] - eye[2]) * vz) / max(0.3, far)
        : 0;
    const crowded =
      this.shy && far < 1.7 && this.mood !== 'coming' && this.mood !== 'asking' && !fond;
    // Under a hand it trusts them, and does not start at every small move.
    const rushed = closing > 3.2 + 1.2 * fond && this.mood !== 'petted';
    const alarmed = rushed || crowded || (visitor.noise > 0.45 && far < 9);
    const shies = within(p, around.hunters, 2) ?? (alarmed ? visitor : null);
    if (shies && this.mood !== 'fled') {
      this.warned = false;
      this.flees(shies.position);
    }

    const call = this.ear.hear(around.whistles, dt, p, HEARS + KNOWS_IT * fond);
    if (call && visitor.near && dread(around, p[1], 0.3) < 0.2) this.whistled(call, far, eye, time);

    let pace = 0.4;
    let grip = 1.5;
    let plumes = 0.15 + 0.15 * uneven(time * 0.5 + index);
    let paws = 0;
    let shut = 0;
    /** How far its body is held upright to look at somebody, in metres above their eyes. */
    let upright = 0;
    const sees = NOTICES + LOOKS_OUT * fond;
    let watches = far < sees;
    let tilt = 0;
    let glow = 0.3 + 0.35 * sea.dark;
    let wave = 0;
    const gentle = visitor.speed < 3 + fond && visitor.noise < 0.25;
    /** It does not like storms, and has no time for anybody while there is one. */
    const wary = dread(around, p[1], 0.3);
    if (wary > 0.5 && BUSY.has(this.mood)) this.leave(25);

    switch (this.mood) {
      case 'home': {
        // It noses about over the bed, one slow loop after another.
        const a = time * 0.11 + index * 2.4;
        goal[0] = ground.at[0] + ground.radius * 0.55 * sin(a);
        goal[2] = ground.at[2] + ground.radius * 0.55 * cos(a * 1.4);
        goal[1] =
          (sea.floor(goal[0], goal[2], p[1] + 2) ?? ground.at[1] - 1.2) +
          0.9 -
          0.55 * wary +
          0.35 * (1 - wary) * uneven(time * 0.4 + index);
        // Flat on the bed, with both flippers over its eyes whenever it thunders.
        paws = wary * (0.7 + 1.3 * ease(around.clap, 0.05, 0.4));
        shut = wary * ease(around.clap, 0.05, 0.4);
        plumes -= 1.1 * wary;
        glow *= 1 - 0.8 * wary;
        for (const k of AXES) look[k] = p[k] + rover.nose[k];
        watches = far < WARY + LOOKS_OUT * fond && uneven(time * 0.7 + index) > 0;
        if (far > (this.shy && !fond ? WARY : sees) || this.wait > 0 || wary > 0.2) break;
        if (!around.sees(p)) break;
        if (!this.met) this.meet(time);
        if (this.shy || visitor.craft) {
          this.become('peeking');
          this.wait = 3;
        } else if (gentle) this.comes();
        break;
      }

      case 'knowing': {
        // It stops where it is, puts its head on one side, and then every plume goes up at once.
        const sure = ease(this.since, 0.45, 0.7);
        for (const k of AXES) {
          goal[k] = p[k];
          look[k] = eye[k];
        }
        [pace, grip] = [0.4, 4];
        upright = 0.5 * sure;
        tilt = 0.42 * (1 - sure);
        plumes = -0.3 + 1.3 * sure;
        glow = 0.3 + 0.9 * sure;
        wave = sure;
        if (this.since - dt < 0.55 && this.since >= 0.55) this.act = 'glad';
        if (this.since > SURE) this.become('coming');
        break;
      }

      case 'peeking':
      case 'hiding': {
        const hides = this.mood === 'hiding';
        const off = max(0.3, hypot(p[0] - eye[0], p[2] - eye[2]));
        const keep = max(KEEPS, min(off, KEEPS + 0.8));
        // Round them rather than away, so that they never quite lose sight of it.
        const round = 0.25 * uneven(time * 0.23 + index * 2);
        const [ox, oz] = [(p[0] - eye[0]) / off, (p[2] - eye[2]) / off];
        goal[0] = eye[0] + (ox * cos(round) - oz * sin(round)) * keep;
        goal[2] = eye[2] + (oz * cos(round) + ox * sin(round)) * keep;
        const bed = sea.floor(goal[0], goal[2], p[1] + 2) ?? p[1] - 1;
        goal[1] = bed + (hides ? 0.3 : 0.75);
        for (const k of AXES) look[k] = eye[k];
        [pace, grip] = far < TOO_CLOSE + 1 ? [2, 2.6] : [0.6, 1.6];
        // Both flippers over its eyes. Then it has to see whether they are still there.
        const peeps = hides && sin(this.since * 1.15 - 1.2) > 0.72;
        plumes = hides ? -1 : -0.45 + 0.3 * uneven(time * 0.9);
        paws = hides ? (peeps ? 1.45 : 2) : 0.8 * ease(uneven(time * 0.31 + index), 0.3, 0.7);
        shut = hides && !peeps ? 1 : 0;
        glow = hides ? 0 : 0.15;
        tilt = hides ? 0 : 0.18 * uneven(time * 0.6);
        const still = visitor.speed < 0.6 && visitor.noise < 0.1 && !visitor.craft;
        this.calm = still && far < WARY ? this.calm + dt : max(0, this.calm - 1.5 * dt);
        if (hides) {
          if (this.since > 5 && (still || far > KEEPS + 1)) this.become('peeking');
        } else if (far < TOO_CLOSE || (far < 8 && visitor.speed > 2.4)) {
          this.become('hiding');
          this.act = 'peep';
        } else if (this.wait <= 0) {
          this.act = 'peep';
          this.wait = 7 + 6 * chance(time);
        }
        const slow = (PATIENCE + 6 * chance(index + this.meetings)) * (1 - 0.75 * fond);
        if (this.calm > slow) {
          // Nothing bad has happened for a whole while. That settles it.
          this.shy = false;
          this.comes();
        } else if (far > WARY + 6) this.leave(30);
        break;
      }

      case 'coming': {
        const off = this.choose(eye, gaze, ASKS);
        const sway = min(1, off / 5);
        // It cannot swim straight for joy.
        const a = time * 1.9 + index;
        goal[0] = spot[0] + toward[2] * sway * 1.5 * sin(a);
        goal[1] = spot[1] + sway * 0.8 * cos(a * 0.8);
        goal[2] = spot[2] - toward[0] * sway * 1.5 * sin(a);
        for (const k of AXES) look[k] = eye[k];
        const haste = 0.7 + (0.55 + 0.35 * fond) * off + visitor.speed;
        [pace, grip] = [min(3.4 + HURRIES * fond, haste), 2.2 + 0.8 * fond];
        if (this.present) paws = 1;
        plumes = 0.85;
        glow = 0.65;
        if (off > 4 && this.since > 5 && this.wait <= 0) {
          this.act = 'warble';
          this.wait = 7;
        }
        if (off < 0.45) {
          this.become('asking');
          this.wait = 0.7;
        } else if (!this.company(far, home) || visitor.craft || this.since > 25) this.part();
        break;
      }

      case 'asking': {
        this.choose(eye, gaze, ASKS);
        goal[0] = spot[0];
        goal[1] = spot[1] + 0.05 * uneven(time * 1.7);
        goal[2] = spot[2];
        for (const k of AXES) look[k] = eye[k];
        [pace, grip] = [min(3, 0.8 + 1.1 * visitor.speed), 2.6];
        upright = 0.9;
        // Its hands together under its chin, and its head on one side and then on the other.
        const lean = uneven(time * 0.75 + index);
        paws = 1;
        plumes = 0.75 + 0.25 * uneven(time * 2.1);
        tilt = 0.32 * clamp(lean * 2.2, -1, 1);
        glow = 0.6 + 0.2 * uneven(time * 2.1);
        if (far > 4.5) this.become('coming');
        else if (this.wait <= 0) {
          if (this.asked >= ASKED + min(this.strokes, 3)) {
            this.drops = !!this.present;
            if (!this.settles(far, eye)) this.leave(70);
          } else {
            this.act = 'ask';
            this.asked++;
            this.wait = 7.5 + 3 * chance(time);
          }
        }
        if (visitor.craft || !this.company(far, home)) this.part();
        break;
      }

      case 'petted': {
        const { press } = stroking(this.since);
        const [rx, rz] = [-toward[2], toward[0]];
        // It turns its cheek, so that the arm is not in front of its face, and comes up into the palm.
        this.choose(eye, gaze, STROKED);
        const [nx, nz] = [0.55 * rx - 0.835 * toward[0], 0.55 * rz - 0.835 * toward[2]];
        goal[0] = spot[0] - nx * CROWN.along;
        goal[1] = spot[1] - CROWN.up + 0.03 * press;
        goal[2] = spot[2] - nz * CROWN.along;
        // A hand is waiting, so it does not ease in as it would anywhere else.
        for (const k of AXES) goal[k] = p[k] + (goal[k] - p[k]) * 2.8;
        look[0] = p[0] + nx * 3;
        look[1] = p[1] + 0.5;
        look[2] = p[2] + nz * 3;
        [pace, grip] = [1.8, 5];
        watches = false;
        shut = ease(this.since, PETTING.touch - 0.12, PETTING.touch + 0.25);
        plumes = 0.4 - 0.9 * press;
        paws = 0.55 + 0.45 * sin(this.since * 5) * shut;
        tilt = -0.16 * shut + 0.14 * sin(this.since * 1.9);
        glow = 0.55 + 0.6 * shut;
        wave = shut;
        if (this.since - dt < PETTING.touch && this.since >= PETTING.touch) this.act = 'purr';
        if (this.since > PETTING.over || far > 2.6) {
          this.become('glad');
          this.act = 'glad';
          this.asked = 0;
          this.bond.stroked();
        }
        break;
      }

      case 'glad': {
        // Once right round itself, and up and over.
        const t = this.since / 1.5;
        this.choose(eye, gaze, ASKS + 0.35);
        goal[0] = spot[0] + toward[2] * 0.7 * sin(t * PI);
        goal[1] = spot[1] + 0.35 * sin(t * PI);
        goal[2] = spot[2] - toward[0] * 0.7 * sin(t * PI);
        for (const k of AXES) look[k] = eye[k];
        [pace, grip] = [2.2, 3.4];
        plumes = 1;
        shut = t < 0.8 ? 1 : 0;
        glow = 1.1;
        wave = 1;
        if (this.since > 2.4) {
          this.become('asking');
          this.wait = 5;
          if (this.strokes >= ENOUGH && !this.settles(far, eye)) this.leave(75);
        }
        break;
      }

      case 'fetching':
      case 'rooting': {
        // `goal` was chosen when it set out, and does not change on the way.
        const roots = this.mood === 'rooting';
        for (const k of AXES) look[k] = goal[k];
        [pace, grip] = roots ? [0.5, 4] : [2.8, 2.4];
        watches = false;
        plumes = roots ? 0.2 + 0.5 * sin(this.since * 11) : 0.5;
        paws = roots ? 0.6 + 0.4 * sin(this.since * 13) : 0;
        tilt = roots ? 0.2 * sin(this.since * 7) : 0;
        glow = 0.6;
        // Nose down in the sand.
        if (roots) look[1] -= 1.6;
        if (!roots && (apart(p, goal) < 0.6 || this.since > 7)) this.become('rooting');
        else if (roots && this.since > ROOTS) {
          this.become('coming');
          this.act = 'glad';
        }
        if (visitor.craft || !this.company(far, home)) this.part();
        break;
      }

      case 'dozing': {
        // Beside them, for as long as they stay where they are.
        goal[0] = spot[0];
        goal[1] = spot[1] + 0.04 * uneven(time * 0.8);
        goal[2] = spot[2];
        const deep = ease(this.since, 2, 5);
        // Across their view, with its face half turned to them.
        const side = index % 2 ? 1 : -1;
        look[0] = p[0] + 2 * (toward[2] * side - 0.7 * toward[0]);
        look[1] = p[1];
        look[2] = p[2] - 2 * (toward[0] * side + 0.7 * toward[2]);
        [pace, grip] = [1.2, 1.8];
        watches = this.since < 2.5;
        shut = deep;
        plumes = 0.2 - 0.6 * deep;
        paws = 1;
        tilt = 0.24 * deep;
        glow = 0.3 + 0.15 * uneven(time * 0.8);
        if (deep >= 1 && this.wait <= 0) {
          this.act = 'doze';
          this.wait = 9 + 5 * chance(time);
        }
        if (far > 3.4 || visitor.speed > 1.6 || visitor.craft) {
          this.become('asking');
          this.act = 'peep';
          this.wait = 4;
          this.asked = 1;
        } else if (this.since > SLEEPS) this.leave(75);
        break;
      }

      case 'parting': {
        // It comes no further, and looks after them until they are out of sight.
        const gone = ease(this.since, 0.6, LOOKS_AFTER - 1);
        for (const k of AXES) {
          goal[k] = spot[k];
          look[k] = eye[k];
        }
        goal[1] += 0.06 * uneven(time * 1.3);
        [pace, grip] = [0.6, 2.4];
        upright = 0.5;
        plumes = 0.7 - 1.2 * gone;
        paws = 0.9 * gone;
        glow = 0.6 - 0.4 * gone;
        if (this.since - dt < 1.4 && this.since >= 1.4) this.act = 'peep';
        if (!visitor.craft && far < 9 && this.company(far, home)) this.become('coming');
        else if (this.since > LOOKS_AFTER) this.leave(20);
        break;
      }

      case 'leaving':
        for (const k of AXES) goal[k] = look[k] = ground.at[k];
        pace = 1;
        plumes = this.strokes ? 0.6 : -0.2;
        watches = far < 8 && uneven(time * 0.9) > 0.2;
        if (home < ground.radius || this.since > 20) this.become('home');
        break;

      case 'fled':
        for (const k of AXES) look[k] = goal[k];
        [pace, grip] = this.since < 1.6 ? [5.5, 6] : [0.7, 1.6];
        plumes = -1;
        glow = 0;
        watches = this.since > 2.5;
        if (this.since > 5) {
          // Whoever it was, it will not go up to them again for now.
          if (far < NOTICES && !this.warned) this.shy = true;
          this.leave(6);
        }
        break;
    }

    if (this.shows && this.mood !== 'fled') [glow, wave, plumes] = [1, 1, 1];
    look[1] += upright * max(0.6, far);
    rover.swim(sea, dt, goal, pace, grip, look);
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3 : 0.55);
    if (this.mood === 'glad' && !sea.still)
      rover.roll = TURN * ease(this.since, 0, 1.25) * (index % 2 ? 1 : -1);
    rover.stroke(dt, 2.6, 3.2);

    const wants = this.mood === 'asking';
    this.looks.hold(sea, dt, rover, eye, { plumes, paws, shut, tilt, watches, fond: wants });
    this.light = settle(this.light, glow + 0.25 * ease(lit(sea.lamps, p), 0.02, 0.4), 4, dt);
    this.wave = settle(this.wave, wave, 5, dt);
  }

  private flees(from: Vec3): void {
    const { goal } = this;
    const p = this.rover.position;
    this.become('fled');
    this.act = 'start';
    this.drops = !!this.present;
    const off = max(0.3, apart(p, from));
    for (const k of AXES) goal[k] = p[k] + ((p[k] - from[k]) / off) * 11;
    goal[1] = min(goal[1], p[1] - 0.6);
  }

  private leave(wait: number): void {
    this.become('leaving');
    this.wait = wait;
    this.asked = 0;
    // What nobody was there to take goes back where it came from.
    if (!this.drops) this.present = null;
  }

  /** Somebody has whistled, and this is what it makes of that. It is never told what they meant. */
  private whistled(call: Call, far: number, eye: Vec3, time: number): void {
    const { fond } = this.bond;
    const { mood } = this;
    if (call === 'falling') {
      this.calm += SOOTHES;
      if (mood === 'hiding') this.become('peeking');
      else if (mood === 'fled' && this.since > 1.6) this.leave(3);
      // Somebody that it trusts can sing it to sleep.
      else if (mood === 'asking' && !this.present) this.settles(far, eye);
      else if (mood === 'dozing') this.since = min(this.since, 5);
      return;
    }
    if (call === 'thrice') {
      if (mood === 'fled') return;
      this.warned = true;
      this.flees(this.ear.from);
      return;
    }
    if (call === 'long-short') {
      if (['coming', 'asking', 'knowing', 'dozing', 'peeking', 'hiding'].includes(mood)) {
        this.act = 'peep';
        this.leave(40);
      } else if (mood === 'home') this.wait = max(this.wait, 30);
      return;
    }
    if (call === 'twice') {
      // It says where it is, and stays there.
      if (mood === 'fled' || mood === 'hiding') return;
      this.act = this.shy ? 'shy' : 'call';
      this.shows = 3;
      return;
    }
    if (call === 'short-long') {
      // It takes longer to win over a shy one, but this is a good start.
      this.calm += 2 * SOOTHES;
      if (mood === 'fled') this.leave(0);
      else if (mood === 'hiding') this.become('peeking');
      if (mood === 'hiding' || mood === 'peeking') return;
      this.wait = min(this.wait, 0);
    }
    switch (this.mood) {
      case 'home': {
        if (!this.met) this.meet(time);
        this.act = this.shy ? 'shy' : 'call';
        if (this.shy) {
          // It would like to know, but not as much as that.
          if (far < WARY + 4) this.become('peeking');
          this.wait = 3;
        } else if (fond || this.wait <= 0) {
          this.called = call === 'short-long' ? 2 * SEEKS : SEEKS;
          this.comes();
        } else this.wait -= 15;
        break;
      }
      case 'leaving':
      case 'parting':
        this.act = 'call';
        if (this.shy && !fond) break;
        this.called = SEEKS;
        this.become('coming');
        break;
      case 'peeking':
      case 'hiding':
        this.act = 'shy';
        if (far < 9) this.become('hiding');
        break;
      case 'dozing':
        this.act = 'peep';
        this.become('asking');
        this.wait = 4;
        this.asked = 1;
        break;
      case 'coming':
      case 'asking':
        this.act = 'call';
        this.wait = max(this.wait, 3);
        break;
      default:
    }
  }

  /** Off to them, straight away or as soon as it has seen who that is. */
  private comes(): void {
    const { fond } = this.bond;
    this.become(fond ? 'knowing' : 'coming');
    if (!fond) this.act = 'warble';
  }

  /** They go where it does not. */
  private part(): void {
    if (!this.bond.fond) {
      this.leave(25);
      return;
    }
    this.present = null;
    for (const k of AXES) this.spot[k] = this.rover.position[k];
    this.become('parting');
  }

  /** Lie down beside somebody who stays where they are. */
  private settles(far: number, eye: Vec3): boolean {
    const { bond, spot, toward, rover } = this;
    if (bond.fond < AT_HOME || far > 3) return false;
    const side = this.index % 2 ? 1 : -1;
    // To one side and a little lower, where it is still in the corner of their eye.
    spot[0] = eye[0] + toward[0] * 1 - toward[2] * 0.75 * side;
    spot[1] = min(eye[1] - 0.55, rover.position[1]);
    spot[2] = eye[2] + toward[2] * 1 + toward[0] * 0.75 * side;
    this.become('dozing');
    this.asked = 0;
    return true;
  }

  /** Still worth it: neither of them has gone too far. */
  private company(far: number, home: number): boolean {
    const { fond } = this.bond;
    const seeks = this.called ? HEARS : 0;
    return (
      far < NOTICES + 8 + LOOKS_OUT * fond + seeks &&
      home < this.ground.radius + LEASH + FOLLOWS * fond
    );
  }

  /**
   * Choose a place `metres` in front of their eyes, a little below, and keep to it while they only
   * look about. Returns how far off it is.
   */
  private choose(eye: Vec3, gaze: Vec3, metres: number): number {
    const { spot, toward, rover } = this;
    const flat = hypot(gaze[0], gaze[2]);
    const close = this.mood === 'petted';
    const [gx, gz] = flat > 0.05 ? [gaze[0] / flat, gaze[2] / flat] : [toward[0], toward[2]];
    const drop = close ? 0.1 : 0.22;
    // Not straight overhead, and not under their feet.
    const climb = clamp(gaze[1], -0.6, 0.35);
    const out = metres * Math.sqrt(1 - climb * climb);
    const [x, y, z] = [eye[0] + gx * out, eye[1] + climb * metres - drop, eye[2] + gz * out];
    // Water that carries them along slowly may not leave it under their chin.
    const slack = close ? 0.12 : this.mood === 'glad' ? 0 : 0.3;
    const off = hypot(x - spot[0], y - spot[1], z - spot[2]);
    if (off > slack || this.mood === 'coming') {
      const by = this.mood === 'coming' ? 1 : (off - slack) / off;
      spot[0] += (x - spot[0]) * by;
      spot[1] += (y - spot[1]) * by;
      spot[2] += (z - spot[2]) * by;
      const long = max(0.05, hypot(spot[0] - eye[0], spot[2] - eye[2]));
      toward[0] = (spot[0] - eye[0]) / long;
      toward[2] = (spot[2] - eye[2]) / long;
    }
    return apart(rover.position, spot);
  }
}
