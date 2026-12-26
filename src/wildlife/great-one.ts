import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import type { Deep } from './deep';
import { LINKS, SPACING } from './great-body';
import { settle, veer } from './land';
import { Round, swims, type Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';

const { atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;
/** Metres a second. About fourteen minutes for the whole round. */
export const PACE = 2.2;
/** Further off than this it is only a voice. */
const FAR = 190;
/** Nobody can see so far down here. Beyond it, it can be anywhere. */
const UNSEEN = 85;
/** How much of its way it swims when it has been called, and how fast it does. */
const APPROACH = 135;
const HASTE = 8;

/**
 * Which way is left, all along a way that goes straight up in places. Where it does, there is no
 * telling from the way itself, so it goes on turning evenly from the last heading to the next.
 */
export class Course {
  private readonly turns: Float32Array;

  constructor(readonly round: Round) {
    const n = Math.ceil(round.length);
    const heads: (number | null)[] = [];
    const [a, b]: [Point, Point] = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < n; i++) {
      round.sample(i - 2, a);
      round.sample(i + 2, b);
      const [x, z] = [b[0] - a[0], b[2] - a[2]];
      heads.push(hypot(x, z) > 0.35 * apart(a, b) ? atan2(x, z) : null);
    }
    const first = max(
      0,
      heads.findIndex((head) => head !== null),
    );
    const even = new Float32Array(n);
    let from = heads[first] ?? 0;
    let since = 0;
    for (let i = 1; i <= n; i++) {
      const head = heads[(first + i) % n];
      if (head === null || head === undefined) continue;
      const by = veer(from, head);
      for (let k = 1; k <= i - since; k++)
        even[(first + since + k) % n] = from + (by * k) / (i - since);
      from = head;
      since = i;
    }
    this.turns = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      // Rounded off, so that a corner in its way is not a twist in its body.
      let [x, z] = [0, 0];
      for (let k = -9; k <= 9; k++) {
        const head = even[(i + k + n) % n] ?? 0;
        x += sin(head) * (10 - Math.abs(k));
        z += cos(head) * (10 - Math.abs(k));
      }
      const long = max(1e-6, hypot(x, z));
      this.turns[i * 2] = x / long;
      this.turns[i * 2 + 1] = z / long;
    }
  }

  /** To the left of it, level. */
  side(s: number, out: Point): Point {
    const { turns, round } = this;
    const n = turns.length / 2;
    const at = (((s % round.length) + round.length) % round.length) * (n / round.length);
    const i = floor(at) % n;
    const j = (i + 1) % n;
    const t = at - floor(at);
    const x = (turns[i * 2] ?? 0) * (1 - t) + (turns[j * 2] ?? 0) * t;
    const z = (turns[i * 2 + 1] ?? 1) * (1 - t) + (turns[j * 2 + 1] ?? 1) * t;
    const long = max(1e-6, hypot(x, z));
    out[0] = z / long;
    out[1] = 0;
    out[2] = -x / long;
    return out;
  }

  /** How far along it is nearest to `at`. */
  nearest(at: Vec3): number {
    const spot: Point = [0, 0, 0];
    let [best, least] = [0, Infinity];
    for (let s = 0; s < this.round.length; s++) {
      const far = apart(this.round.sample(s, spot), at);
      if (far < least) [best, least] = [s, far];
    }
    return best;
  }
}

export type GreatMood = 'round' | 'hurrying' | 'coming' | 'answering' | 'leaving';

/**
 * The last of its kind. It goes round and round, through all four rooms and out over the trench, and
 * on every beat it calls. Where it is depends only on the hour, so it is always somewhere. Once in its
 * life something answers. Then it comes to see what that is.
 */
export class GreatOne {
  readonly spine: Point[] = Array.from({ length: LINKS }, (): Point => [0, 0, 0]);
  readonly sides: Point[] = Array.from({ length: LINKS }, (): Point => [1, 0, 0]);
  /** Which way its head goes. */
  readonly heading: Point = [0, 0, 1];
  /** Metres to the nearest part of it. */
  far = Infinity;
  beat = 0;
  mood: GreatMood = 'round';
  /** Set for one frame. */
  call: 'call' | 'answer' | null = null;
  /** The light in each of its chambers, from the lowest note to the highest. */
  readonly notes: [number, number, number, number] = [0, 0, 0, 0];
  /** Metres back along its body that the end of the call has come. */
  run = -99;
  private room: Room | null = null;
  private readonly course: Course;
  /** The same way, but by the place that it can be called to. */
  private readonly aside: Course;
  private readonly stop: number;
  /** How far it is ahead of where the hour would have it. */
  private lead = 0;
  private along = 0;
  private speed = PACE;
  /** 0 is on its round, and 1 is on the way aside. */
  private lean = 0;
  private answers = 0;
  private bar = -1;
  private answered = false;
  private readonly other: Point = [0, 0, 0];

  constructor(private readonly deep: Pick<Deep, 'beat' | 'notes' | 'round' | 'visit'>) {
    this.course = new Course(new Round(deep.round));
    const { way, stop } = deep.visit;
    this.aside = new Course(new Round(way));
    this.stop = this.aside.nearest(stop);
  }

  get length(): number {
    return this.course.round.length;
  }

  /** The middle of its throat, where its voice comes from. */
  get throat(): Vec3 {
    return this.spine[3] ?? [0, 0, 0];
  }

  /** Something has answered it. */
  summon(): void {
    if (this.mood === 'round') this.mood = 'hurrying';
  }

  /** Back to where the hour has it. What is remembered of the visit is not its affair. */
  forget(): void {
    this.mood = 'round';
    this.lead = this.lean = this.answers = 0;
    this.speed = PACE;
    this.bar = -1;
    this.answered = false;
  }

  /** `hour` is the planet's own count of seconds, and `seconds` the clock that the beat is on. */
  update(sea: Sea, dt: number, hour: number, seconds: number, eye: Vec3): void {
    this.call = null;
    this.sing(seconds);
    this.go(dt, hour);
    const room = (this.room ??= swims(sea, 6, -3.5, 3.5));
    this.course.round.heed(sea.walls, room, dt);
    this.aside.round.heed(sea.walls, room, dt);
    const { spine, sides, course, heading } = this;
    const nose = spine[0] ?? [0, 0, 0];
    this.place(0);
    if (this.mood === 'round' && apart(nose, eye) > FAR + SPACING * LINKS) {
      // Its voice is all there is of it, and that comes from about here.
      for (const joint of spine) for (const k of [0, 1, 2] as const) joint[k] = nose[k];
      this.far = apart(nose, eye);
      return;
    }
    let least = Infinity;
    for (let i = 0; i < LINKS; i++) {
      if (i) this.place(i);
      const side = sides[i] ?? [1, 0, 0];
      course.side(this.along - i * SPACING, side);
      if (this.lean > 0) {
        this.aside.side(this.along - i * SPACING, this.other);
        for (const k of [0, 2] as const) side[k] += (this.other[k] - side[k]) * this.lean;
      }
      least = min(least, apart(spine[i] ?? nose, eye));
    }
    this.far = least;
    const neck = spine[1] ?? nose;
    const long = max(0.01, apart(nose, neck));
    for (const k of [0, 1, 2] as const) heading[k] = (nose[k] - neck[k]) / long;
    if (!sea.still) this.beat = (this.beat + dt * (0.75 + 0.2 * this.speed)) % (PI * 2000);
  }

  private place(i: number): void {
    const joint = this.spine[i];
    if (!joint) return;
    const s = this.along - i * SPACING;
    this.course.round.sample(s, joint);
    if (this.lean <= 0) return;
    this.aside.round.sample(s, this.other);
    for (const k of [0, 1, 2] as const) joint[k] += (this.other[k] - joint[k]) * this.lean;
  }

  private sing(seconds: number): void {
    const { deep, notes } = this;
    const bar = floor(seconds / deep.beat);
    if (bar !== this.bar) {
      // Two answers, and on the beat after those it goes on with its round.
      if (this.mood === 'answering' && this.answers++ >= 2) this.mood = 'leaving';
      this.answered = this.mood === 'answering';
      if (this.bar >= 0) this.call = this.answered ? 'answer' : 'call';
      this.bar = bar;
    }
    const t = seconds - bar * deep.beat;
    const last = deep.notes.at(-1) ?? 0;
    for (const [i, at] of deep.notes.entries()) {
      const since = t - at;
      const sung = since < 0 ? 0 : min(1, since / 0.16) * exp(-max(0, since - 0.5) / 0.55);
      // An answer ends with all four of them together.
      const whole = t - last - 1.5;
      const held = this.answered && whole > 0 ? min(1, whole / 0.3) * exp(-whole / 1.6) : 0;
      if (i < 4) notes[i as 0 | 1 | 2 | 3] = max(sung, held);
    }
    this.run = (t - last) * 15 - 6;
  }

  private go(dt: number, hour: number): void {
    const { length, stop } = this;
    const own = hour * PACE + this.lead;
    /** Metres from here to the place that it is called to, the way that it goes. */
    const left = () => (((stop - this.along) % length) + length) % length;
    switch (this.mood) {
      case 'round':
        this.along = own;
        return;
      case 'hurrying': {
        // Not in front of anybody. It swims away first, if it happens to be here.
        this.along += (this.speed = settle(this.speed, HASTE, 0.4, dt)) * dt;
        const ahead = left();
        if (ahead > APPROACH && this.far < UNSEEN) break;
        if (ahead > APPROACH) this.along += ahead - APPROACH;
        this.mood = 'coming';
        break;
      }
      case 'coming': {
        const ahead = left();
        // The two ways are the same one to begin with.
        this.lean = min(1, this.lean + dt / 4);
        const pace = min(HASTE, 0.25 + sqrt(ahead) * 0.95);
        this.speed = settle(this.speed, pace, 1.6, dt);
        this.along += min(ahead, this.speed * dt);
        if (ahead > 0.6 && ahead < length / 2) break;
        this.mood = 'answering';
        this.answers = 0;
        break;
      }
      case 'answering':
        this.speed = settle(this.speed, 0, 2, dt);
        break;
      case 'leaving': {
        this.speed = settle(this.speed, PACE, 0.25, dt);
        this.along += this.speed * dt;
        this.lean = max(0, this.lean - dt / 14);
        if (this.lean > 0) break;
        this.mood = 'round';
        this.speed = PACE;
      }
    }
    this.lead = this.along - hour * PACE;
  }

  /**
   * The water it moves. Close to its side this is a firm push outwards, so that nobody can swim into
   * it, and further off a pull along the way it is going.
   */
  wash(at: Vec3, out: Point): boolean {
    if (this.far > 60) return false;
    const { spine } = this;
    let [best, least] = [0, Infinity];
    spine.forEach((joint, i) => {
      const far = apart(joint, at);
      if (far < least) [best, least] = [i, far];
    });
    if (least > 13) return false;
    const joint = spine[best] ?? [0, 0, 0];
    const [fore, aft] = [
      spine[max(0, best - 1)] ?? joint,
      spine[min(LINKS - 1, best + 1)] ?? joint,
    ];
    const long = max(0.01, apart(fore, aft));
    const way = [0, 1, 2].map((k) => ((fore[k] ?? 0) - (aft[k] ?? 0)) / long) as Point;
    const off = [0, 1, 2].map((k) => (at[k] ?? 0) - (joint[k] ?? 0)) as Point;
    const along = off[0] * way[0] + off[1] * way[1] + off[2] * way[2];
    // Straight out from its side, and from the end of it at either end.
    const ends = best === 0 ? min(0, along) : best === LINKS - 1 ? max(0, along) : along;
    for (const k of [0, 1, 2] as const) off[k] -= way[k] * ends;
    const far = max(0.2, hypot(...off));
    const girth = 3 * clamp(1.2 - best / LINKS, 0.15);
    const push = 5.5 * (1 - ease(far - girth, 0.2, 2.6));
    const pull = 0.36 * this.speed * (1 - ease(far - girth, 1, 8.5));
    for (const k of [0, 1, 2] as const) out[k] = (off[k] / far) * push + way[k] * pull;
    return true;
  }
}
