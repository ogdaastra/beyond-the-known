import { Quaternion, Vector3 } from 'three';
import type { PhysicsService, RaycastHit, Vec3 } from '../contracts';
import { SHOULDER } from './arm';
import { blank, CURL, pose, type Pose } from './pose';
import { chance, clamp, drift, ease, Glide, mix, ramp, smooth, turnTo } from './springs';

/** Metres from its shoulder to what a hand goes out for, and to what it stays on. */
const REACHES = 0.64;
const DRAWN = 0.72;
/** Metres from the middle of a palm to what it lies on. */
const PALM = 0.046;
/** Metres to a wall that somebody goes along with their fingers on it, and to one that they lean at. */
const BESIDE = 0.52;
const CLOSE = 0.64;
/**
 * Metres a second into a wall for which somebody puts their hands out, on foot and in water, where
 * they come head first. And seconds until they are there.
 */
const RUSH = [1.5, 0.8] as const;
const SOON = 0.42;
/** Between these, in metres a second, somebody has time to feel a wall that they go past. */
const STROLL = [0.5, 3] as const;
/** Nobody reaches for anything while they turn round faster than this, in radians a second. */
const TURNING = 0.9;
/** Seconds between two looks round. */
const LOOKS = 0.1;
/** Seconds for which a wall has to run along beside them, before they touch it in passing. */
const RUNS = 0.4;
/**
 * Seconds for which a hand floats over a hollow, or stays held out to what is only just too far. An
 * arm does not snap back the moment that it feels nothing.
 */
const FLOATS = 0.5;
/** A wall is touched once. Metres and seconds away from any before the next one is a new one. */
const CLEAR = 1.25;
const GONE = 1.5;
/** Degrees to its own side in which a hand looks for something. The first is for a brace. */
const ways = [9, 34, 48] as const;
/** Hands go on what stands there. Plants give way, and are only something to be held off. */
const FIRM = ['terrain', 'built'] as const;
const AHEAD = ['terrain', 'static'] as const;
const rad = Math.PI / 180;
/** Of the way that the last of them looks, how much goes to the side. */
const WIDE = Math.sin(ways[2] * rad);
/** Metres that a hand on a wall beside them is ahead of them at least, or they would not see it. */
const LEADS = 0.36;
/** Degrees to the side in which such a hand is. Close to a wall it goes further ahead. */
const leads = (gap: number) => Math.min(ways[2], Math.atan2(Math.max(gap, 0.12), LEADS) / rad);
/** Where each fingertip is from the middle of the palm: along the hand, and towards the thumb. */
const tips = [
  [0.112, 0.036],
  [0.122, 0.012],
  [0.114, -0.012],
  [0.092, -0.036],
] as const;
/** The hand on its way hangs from the wrist, and its fingers with it. */
const hanging = [0.32, 0.4, 0.46, 0.52] as const;

/** Somebody who may put a hand on something. */
export interface Toucher {
  readonly dt: number;
  readonly eye: Vector3;
  readonly turn: Quaternion;
  readonly yaw: number;
  /** The way that they go, in metres a second. */
  readonly course: Vector3;
  /** Whether each hand has nothing else to do, the left one first. */
  readonly free: readonly [boolean, boolean];
  /** How much of a stroke they swim, from 0 to 1. Then a hand is only put out to stop them. */
  readonly stroke: number;
  /** From a point in the world to where it shows beside the hands. */
  readonly toView: (point: Vector3, out: Vector3) => Vector3;
}

/** One hand on something, in the space that the hands are drawn in. */
export interface Rest {
  readonly pose: Pose;
  /** How far it is on its way there, from 0 to 1. */
  readonly amount: number;
  /** It is there or on its way there, and not on its way back. */
  readonly held: boolean;
  /** It has hold of something that moves by itself, and goes where that goes. */
  readonly firm?: boolean;
}

/** Laid down and left there, drawn along a wall in passing, or put out to stop them. */
type Kind = 'lies' | 'trails' | 'stops';

export class Palm implements Rest {
  readonly pose = blank();
  /** The way there and back, as an arm goes: slow, fast and slow again. */
  readonly way = new Glide();
  /** How much of the hand is down: first the heel, then one finger after the other. */
  readonly down = new Glide();
  /** Where it lies in the world, and which way that faces. */
  readonly at = new Vector3();
  readonly normal = new Vector3();
  /** Along that wall, the way that the fingers point. */
  readonly points = new Vector3(0, 1, 0);
  /** From the eyes to where it was last, once it is taken away. */
  readonly off = new Vector3();
  /** How much each finger has to bend to lie on what is under it, and does by now. */
  readonly bends = [0, 0, 0, 0];
  readonly bent = [0, 0, 0, 0];
  kind: Kind = 'lies';
  held = false;
  landed = false;
  /** Seconds since it went out or came back, and how long it stays or keeps away. */
  time = 0;
  lasts = 0;
  /** What it lies on is rock, and nothing that somebody built. */
  rough = false;
  /** What it lies on is a window. */
  glass = false;
  /** It has touched this wall, and leaves it at that. */
  done = false;
  clear = 0;
  /** For how long a wall has run along beside it, and how far to the side that is. */
  runs = 0;
  gap = 0;
  /** For how long it has had nothing to lie on, or has been too far off. */
  adrift = 0;
  over = false;
  /** How much it lies there as one that slides along, and as one that holds them off. */
  slides = 0;
  holds = 0;
  height = 0;
  count = 0;
  /** A finger that is lifted for a moment, and when. */
  finger = 0;
  lifts = 0;

  constructor(readonly side: -1 | 1) {}
  get amount(): number {
    return this.way.value;
  }
  between(low: number, high: number): number {
    return mix(low, high, chance(++this.count, this.side * 3 + 5));
  }
}

const [seen, facing, fingers, across, ray, spot, from] = Array.from(
  { length: 7 },
  () => new Vector3(),
) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
const back = new Quaternion();
const up = new Vector3(0, 1, 0);
/** What is before a hand, and whether that is a window. */
export type Found = RaycastHit & { readonly glass?: boolean };
export interface Looks {
  raycast(...way: Parameters<PhysicsService['raycast']>): Found | null;
}

/**
 * Hands that know what is beside them. Somebody who stands at a rock lays one on it and leaves it
 * there while they look about. Somebody who strolls along a wall draws their fingers over it, and
 * whoever would run into one puts their hands out. Each of these is done once and not again until
 * that wall is behind them, because nobody pats a rock over and over.
 */
export class Feeler {
  readonly palms: readonly [Palm, Palm] = [new Palm(-1), new Palm(1)];
  /** Hands that have come down on something since the start, and how hard the last one did. */
  touches = 0;
  force = 0;
  private lookIn = 0;
  private stood = 0;
  private pace = 0;
  private yaw = 0;
  /** How fast they turn round. */
  private spin = 0;
  /** How far away the last look saw something, along that look. */
  private far = 0;
  private rough = false;
  private glass = false;

  /** Somebody comes to that hand. Whoever sees that leaves it where it is for a while longer. */
  stay(palm: Palm, seconds: number): void {
    if (palm.held && palm.kind === 'lies') palm.lasts = Math.max(palm.lasts, palm.time + seconds);
  }

  forget(): void {
    for (const palm of this.palms) {
      palm.held = palm.landed = palm.done = false;
      palm.way.set(0);
      palm.down.set(0);
      palm.clear = palm.runs = 0;
    }
  }

  update(who: Toucher, physics: Looks | undefined): void {
    const { dt, eye, course, yaw } = who;
    if (dt <= 0) return;
    this.pace = Math.hypot(course.x, course.z);
    this.stood = this.pace < 0.25 ? this.stood + dt : 0;
    const turned = turnTo(this.yaw, yaw);
    this.spin += (Math.abs(turned) / dt - this.spin) * ease(dt, 8);
    this.yaw = yaw;
    this.lookIn -= dt;
    const looks = this.lookIn <= 0 ? physics : undefined;
    if (looks) this.lookIn = LOOKS;
    for (const palm of this.palms) {
      palm.time += dt;
      const free = who.free[palm.side > 0 ? 1 : 0];
      // One that is taken away goes along with them, and does not reach back for where it was.
      if (!palm.held && palm.amount > 0) {
        palm.normal.applyAxisAngle(up, turned);
        palm.at.copy(eye).add(palm.off.applyAxisAngle(up, turned));
      }
      if (palm.held) this.keep(palm, who, free, looks);
      else if (looks) this.look(palm, who, free, looks);
      if (palm.held) palm.off.copy(palm.at).sub(eye);
      palm.way.step(dt);
      palm.down.step(dt);
      if (palm.held && !palm.landed && !palm.adrift && palm.amount > 0.93) this.land(palm);
      if (palm.amount > 0) this.lay(palm, who);
    }
  }

  private land(palm: Palm): void {
    palm.landed = true;
    const { kind } = palm;
    palm.down.to(1, kind === 'stops' ? 0.12 : kind === 'trails' ? 0.25 : 0.38);
    palm.lifts = palm.between(2.5, 6);
    this.touches++;
    this.force = kind === 'stops' ? clamp(0.5 + 0.2 * this.pace, 0, 1) : 0.25;
  }

  /** Metres from its shoulder to that point, or Infinity where no arm would go. */
  private strain(point: Vector3, who: Toucher, side: -1 | 1, there: boolean): number {
    const { x, y, z } = who.toView(point, seen);
    // Beside them or over their head they would not see their own hand. One that lies there already
    // stays while they look about, for as long as it is not behind them.
    const more = there ? 0.18 : 0;
    if (z > -0.3 + more || x * side < -0.1 - 1.5 * more) return Infinity;
    if (y > 0.16 + more || y < -0.36 - more) return Infinity;
    return Math.hypot(x + SHOULDER.x * side, y - SHOULDER.y, z - SHOULDER.z);
  }

  private go(palm: Palm, kind: Kind, seconds: number, lasts: number): void {
    palm.at.copy(spot);
    palm.normal.copy(facing);
    palm.kind = kind;
    palm.rough = this.rough;
    palm.glass = this.glass;
    palm.held = true;
    palm.landed = false;
    palm.time = palm.adrift = 0;
    palm.lasts = lasts;
    palm.height = spot.y;
    palm.slides = Number(kind === 'trails');
    palm.holds = Number(kind === 'stops');
    palm.way.to(1, seconds);
  }

  private leave(palm: Palm): void {
    palm.held = palm.landed = false;
    palm.done = true;
    palm.clear = palm.runs = palm.time = 0;
    palm.over = false;
    palm.lasts = palm.between(14, 26);
    // The palm comes off first and the fingertips last, and then the arm only sinks.
    palm.down.to(0, 0.3);
    palm.way.to(0, palm.between(0.8, 1.05) * mix(0.6, 1, palm.amount));
  }

  /** Whether it still lies well, or is taken away. */
  private keep(palm: Palm, who: Toucher, free: boolean, physics: Looks | undefined): void {
    const { at, normal, side } = palm;
    const { dt, eye, yaw, stroke } = who;
    if (!free) {
      this.leave(palm);
      return;
    }
    // Whoever is held up by a wall and slides off along it takes their hand along on it.
    if (palm.kind === 'stops' && palm.landed && physics && this.past(who, normal)) {
      const gap = palm.gap;
      if (this.beside(palm, who, physics)) {
        palm.kind = 'trails';
        palm.lasts = palm.time + palm.between(1.6, 3.4);
      } else palm.gap = gap;
    }
    let lost = false;
    if (palm.kind === 'trails') {
      const way = leads(palm.gap);
      if (physics) {
        const near = this.cast(who, side, way, FIRM, physics);
        const gap = this.far * Math.sin(way * rad);
        // Round a corner there is nothing under the fingers any more.
        palm.over = near === null || Math.abs(gap - palm.gap) > 0.17 || facing.dot(normal) < 0.5;
        if (!palm.over) {
          palm.glass = this.glass;
          // It rides on what stands out, and does not dip into every hollow.
          palm.gap = mix(palm.gap, gap, gap < palm.gap ? 0.7 : 0.25);
          normal.lerp(facing, 0.3).normalize();
          this.shape(palm, who, physics);
        }
      }
      lost = palm.over || palm.gap > BESIDE + 0.12 || this.pace > STROLL[1] + 0.8;
      // It goes along with them, on the wall and not at the height of a head that nods.
      const turn = yaw - side * way * rad;
      ray.set(-Math.sin(turn), 0, -Math.cos(turn));
      palm.height += (eye.y - 0.16 - palm.height) * ease(dt, 3);
      const far = clamp(palm.gap / Math.sin(way * rad), 0.3, 0.8);
      spot.set(eye.x + ray.x * far, palm.height, eye.z + ray.z * far);
      // Rough rock pushes it in and out, and an arm takes a moment to give.
      at.addScaledVector(who.course, dt).lerp(spot, ease(dt, 6));
    }
    const strain = this.strain(at, who, side, true);
    lost ||= strain > DRAWN;
    // Whoever stops leaves it where it is.
    if (palm.kind !== 'lies' && palm.landed && !lost && this.stood > 0.12) {
      palm.kind = 'lies';
      palm.lasts = palm.time + palm.between(5, 10);
    }
    palm.adrift = lost ? palm.adrift + dt : 0;
    // One that is put out to stop them waits until they are there.
    const waits = palm.kind === 'stops' && !palm.landed ? 0.9 : palm.over ? 0.6 * FLOATS : FLOATS;
    // Whoever swims needs their hands again.
    const lasts = palm.kind === 'stops' && stroke > 0.3 ? Math.min(palm.lasts, 2.6) : palm.lasts;
    if (palm.time > lasts || palm.adrift > waits || strain === Infinity) this.leave(palm);
  }

  /** What is there, that many degrees to that side, in `spot` and `facing`. Returns how far off. */
  private cast(
    { eye, yaw }: Toucher,
    side: -1 | 1,
    way: number,
    groups: typeof FIRM | typeof AHEAD,
    physics: Looks,
  ): number | null {
    const turn = yaw - side * way * rad;
    ray.set(-Math.sin(turn), 0, -Math.cos(turn));
    // From where the arms hang, a little under the eyes.
    const origin: Vec3 = [eye.x, eye.y - 0.16, eye.z];
    const hit = physics.raycast(origin, [ray.x, ray.y, ray.z], 1.5, groups);
    // Nobody leans on the ground, or on a ceiling.
    if (!hit || Math.abs(hit.normal[1]) > 0.62) return null;
    facing.fromArray(hit.normal);
    spot.fromArray(hit.point);
    this.far = hit.distance;
    this.rough = hit.group === 'terrain';
    this.glass = !!hit.glass;
    return Math.abs(ray.dot(facing)) * hit.distance;
  }

  /** Whether they go along a wall that faces that way, slowly enough to feel it. */
  private past({ course }: Toucher, normal: Vector3): boolean {
    const { pace } = this;
    return pace > STROLL[0] && pace < STROLL[1] && Math.abs(course.dot(normal)) < 0.45 * pace;
  }

  /** Whether there is a wall close beside them, where a hand could slide along. Left in `spot`. */
  private beside(palm: Palm, who: Toucher, physics: Looks): boolean {
    if (this.cast(who, palm.side, ways[2], FIRM, physics) === null) return false;
    palm.gap = this.far * WIDE;
    if (palm.gap > BESIDE) return false;
    const way = leads(palm.gap);
    if (this.cast(who, palm.side, way, FIRM, physics) === null) return false;
    palm.gap = this.far * Math.sin(way * rad);
    return palm.gap <= BESIDE;
  }

  private look(palm: Palm, who: Toucher, free: boolean, physics: Looks): void {
    const { side } = palm;
    const { course, stroke } = who;
    let near = Infinity;
    let runs = false;
    // Whoever only brushed it, and then stands there for a while, may still lean on it.
    const again = palm.kind !== 'lies' && palm.time > 4;
    for (const [n, way] of ways.entries()) {
      const stops = n === 0;
      const gap = this.cast(who, side, way, stops ? AHEAD : FIRM, physics);
      if (gap === null) continue;
      near = Math.min(near, gap);
      if (!free || palm.amount > 0.02 || (palm.done && !again)) continue;
      const into = -course.dot(facing);
      if (stops) {
        if (palm.done || into < RUSH[stroke > 0.2 ? 1 : 0] || gap - 0.34 > into * SOON) continue;
        if (this.strain(spot, who, side, false) > 1.1) continue;
        // One hand is always a little behind the other.
        const seconds = clamp((gap - 0.3) / into, 0.3, SOON) * (side > 0 ? 1.25 : 1);
        this.go(palm, 'stops', seconds, palm.between(2.5, 5));
        this.shape(palm, who, physics);
        return;
      }
      if (this.spin > TURNING || stroke > 0.2) continue;
      const other = this.palms[side > 0 ? 0 : 1];
      if (other.held) continue;
      const settled = 0.9 + 1.4 * chance(palm.count + 1, side);
      const lies = this.stood > settled && gap < CLOSE;
      if (!lies) {
        if (palm.done) continue;
        if (way !== ways[2] || !this.past(who, facing)) continue;
        const before = palm.gap;
        if (!this.beside(palm, who, physics)) continue;
        runs = palm.runs === 0 || Math.abs(palm.gap - before) < 0.12;
        if (palm.runs < RUNS) continue;
      }
      // Hands are not put down in the same place twice.
      spot.y += palm.between(-0.05, 0.03);
      const far = this.strain(spot, who, side, false);
      if (far > REACHES) continue;
      const seconds = palm.between(0.62, 0.78) + 0.5 * Math.max(0, far - 0.4);
      if (lies) this.go(palm, 'lies', seconds, palm.between(8, 18));
      else this.go(palm, 'trails', seconds, palm.between(3, 5.5));
      this.shape(palm, who, physics);
      return;
    }
    palm.runs = runs ? palm.runs + LOOKS : 0;
    // The next wall is a new one. So is this one, once they have been at it for long enough.
    palm.clear = near > CLEAR ? palm.clear + LOOKS : 0;
    if (palm.done && (palm.clear > GONE || palm.time > palm.lasts)) palm.done = false;
  }

  /** Up along the wall, and ahead along it the more it goes past them. */
  private along(palm: Palm, who: Toucher): number {
    const { normal, slides } = palm;
    ray.set(-Math.sin(who.yaw), 0, -Math.cos(who.yaw));
    fingers.set(0, 1, 0).addScaledVector(ray, mix(0.4, 0.95, slides));
    fingers.addScaledVector(normal, -fingers.dot(normal)).normalize();
    palm.points.copy(fingers);
    // Of a wall at their side only the fingers and the heel of the hand touch anything.
    return ramp(1 - Math.abs(ray.dot(normal)), 0.35, 1);
  }

  /** Feel what lies under each finger, so that it bends over an edge and lies on a bulge. */
  private shape(palm: Palm, who: Toucher, physics: Looks): void {
    const { at, normal, side } = palm;
    this.along(palm, who);
    across.crossVectors(normal, fingers).multiplyScalar(-side);
    for (const [f, [long, wide]] of tips.entries()) {
      from.copy(at).addScaledVector(normal, 0.12);
      from.addScaledVector(fingers, long).addScaledVector(across, wide);
      const hit = physics.raycast(
        [from.x, from.y, from.z],
        [-normal.x, -normal.y, -normal.z],
        0.3,
        FIRM,
      );
      const deep = (hit?.distance ?? 0.18) - 0.12;
      // No finger goes looking for the bottom of a hole.
      palm.bends[f] = deep > 0.07 ? 0.14 : clamp(Math.atan2(deep, 0.08) / 1.9, -0.05, 0.34);
    }
  }

  /** How the hand lies there, as they see it now. */
  private lay(palm: Palm, who: Toucher): void {
    const { at, normal, amount, kind, side, held, landed, bends, bent } = palm;
    const { dt } = who;
    // Whoever stops with a hand on a wall turns it a little, and does not lay it down again.
    palm.slides += (Number(kind === 'trails') - palm.slides) * ease(dt, 4);
    palm.holds += (Number(kind === 'stops') - palm.holds) * ease(dt, 2.5);
    const down = palm.down.value;
    const away = 1 - amount;
    back.copy(who.turn).invert();
    // It comes up from below and in from a little way off, so that it meets the wall squarely.
    from.copy(at).addScaledVector(normal, PALM + 0.012 * (1 - down) + 0.1 * away);
    from.y -= 0.06 * away;
    who.toView(from, seen);
    // Too far to be reached yet, the arm is only held out towards it.
    from.set(SHOULDER.x * -side, SHOULDER.y, SHOULDER.z);
    const long = seen.distanceTo(from);
    if (long > DRAWN)
      seen
        .sub(from)
        .multiplyScalar(DRAWN / long)
        .add(from);
    const aside = this.along(palm, who);
    // The heel comes down first, and the fingers leave last.
    const lean = held ? 0.42 * (1 - down) : -0.34 * (1 - down);
    const heel = mix(0.12 * aside, 0.34, palm.slides);
    fingers.addScaledVector(normal, lean - heel * down).applyQuaternion(back);
    facing
      .copy(normal)
      .negate()
      .addScaledVector(ray, mix(0.2, 0.4, palm.slides) * aside)
      .applyQuaternion(back);

    palm.pose.set(
      pose(
        [seen.x * -side, seen.y, seen.z],
        [fingers.x * -side, fingers.y, fingers.z],
        [facing.x * -side, facing.y, facing.z],
        hanging,
        {
          thumb: mix(0.26, 0.02, down),
          spread: 0.02 + 0.07 * down,
          elbow: mix(0.24, 0.5, palm.holds),
        },
      ),
    );
    // A finger is lifted now and then, and nothing of a living hand is ever quite still.
    if (landed && kind === 'lies' && palm.time > palm.lifts + 0.5) {
      palm.lifts = palm.time + palm.between(2.5, 7);
      palm.finger = Math.floor(palm.between(0, 3.99));
    }
    const lift = landed ? smooth(1 - Math.abs(palm.time - palm.lifts - 0.22) / 0.22) : 0;
    const early = kind === 'stops' ? ramp(amount, 0.1, 0.6) : 0.55 * ramp(amount, 0.55, 1);
    for (let f = 0; f < 4; f++) {
      bent[f] = mix(bent[f] ?? 0, bends[f] ?? 0, landed ? ease(dt, 9) : 1);
      // They come down from the first to the last, and a hand that leaves lets them hang again.
      const flat = Math.max(held ? early : 0, clamp(down * 1.45 - 0.15 * f, 0, 1));
      const rests = (bent[f] ?? 0) + 0.018 * drift(palm.time * 0.7, f * 5 + side);
      palm.pose[CURL + f] =
        mix(hanging[f] ?? 0, rests, flat) - (f === palm.finger ? 0.09 * lift : 0);
    }
  }
}
