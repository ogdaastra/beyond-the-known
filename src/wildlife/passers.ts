import type { Vec2, Vec3 } from '../contracts';
import { chance, flat, OVERHEAD, settle, standable, Walker, type Land } from './land';
import type { Point } from './round';
import { HIP, LEGS } from './stilt';
import { uneven } from '../core/uneven';

/** Asks for a path that somebody has worn into the land, so far off at least and at most. */
export type Find = (near: number, far: number) => readonly Vec2[] | null;

/** Seconds from one that comes along to the next, at least, and as many again by chance. */
const SELDOM = 260;
/** How near a path has to be for one to be seen on it, and how near it never starts. */
const [NEAR, FAR] = [24, 62];
/** Metres at which it notices somebody, and at which it runs. */
const NOTICES = 15;
const RUNS = 9;
const GONE = 72;
/** Seconds that it may take over all of it. */
const PATIENCE = 60;

/**
 * One small runner, away from home by itself. The way that somebody else has trodden down is easier
 * on short legs than what grows beside it, so it takes that, stops to look, and goes on.
 */
export class Wayfarer {
  readonly walker = new Walker();
  /** It is about, for as long as there is a way in front of it. */
  out = false;
  rise = 0.25;
  private way: readonly Vec2[] = [];
  private next = 0;
  private wait = SELDOM * 0.5;
  private time = 0;
  private fled = false;
  private readonly goal: Point = [0, 0, 0];

  reset(): void {
    this.out = false;
    this.wait = SELDOM * (0.5 + Math.random());
  }

  update(land: Land, dt: number, eye: Vec3, find: Find): void {
    const by = land.dark < 0.55 && land.wet < 0.3 && land.omen < 0.1;
    if (!this.out) {
      if (by) this.wait -= dt;
      if (this.wait <= 0) this.set(land, find);
      return;
    }
    const { walker, goal } = this;
    const { position: p } = walker;
    const { visitor } = land;
    const off = flat(p, eye);
    this.time += dt;
    const near = visitor.near ? flat(p, visitor.position) : Infinity;
    const loud = visitor.noise > 0.3 || land.around.clap > 0.5;
    if (!this.fled && (near < RUNS || (loud && near < 40) || !by)) this.flee(visitor.position);
    const ahead = this.way[this.next];
    // Nobody sees it go, or it has got so far off that nobody can.
    if (off > GONE || (!ahead && !this.fled) || this.time > PATIENCE) {
      if (off > NEAR) {
        this.reset();
        return;
      }
      if (!this.fled) this.flee(visitor.position);
    }
    // Now and then, and whenever somebody is close, it gets up to see who else is about.
    const looks = !this.fled && (uneven(this.time * 1.3) > 0.72 || (near < NOTICES && uneven(this.time * 2.1) > -0.5)); // prettier-ignore
    if (looks) {
      walker.halt(dt);
      if (near < NOTICES * 1.6) walker.face(visitor.position, dt);
    } else {
      if (!this.fled && ahead) [goal[0], goal[2]] = ahead;
      const went = walker.walk(land, dt, goal, this.fled ? 5 : 1.9, 12);
      if (flat(p, goal) < (this.fled ? 1 : 0.7) || !went) {
        if (this.fled) this.flee(visitor.position);
        else this.next++;
      }
    }
    this.rise = settle(this.rise, looks ? 1 : 0.18, 8, dt);
    walker.step(dt, 0.085, 1.5, 0.32);
    walker.lie(land, 0.11, 0.95 * Math.max(0, this.rise - 0.25) * 1.33);
  }

  private set(land: Land, find: Find): void {
    this.wait = 20;
    const way = find(NEAR, FAR);
    const [first, second] = way ?? [];
    if (!way || !first || !second) return;
    const y = land.floor(...first);
    if (y === null || !standable(land, ...first, y, 0.2)) return;
    this.way = way;
    this.next = 1;
    this.time = 0;
    this.fled = false;
    this.out = true;
    const heading = Math.atan2(second[0] - first[0], second[1] - first[1]);
    this.walker.place([first[0], y, first[1]], heading);
  }

  /** Off the path, and away from whoever that is. */
  private flee([x, , z]: Vec3): void {
    const { position: p } = this.walker;
    this.fled = true;
    const turn = Math.atan2(p[0] - x, p[2] - z) + 0.9 * (chance(this.time * 3.3) - 0.5);
    this.goal[0] = p[0] + Math.sin(turn) * 9;
    this.goal[2] = p[2] + Math.cos(turn) * 9;
  }
}

/** Metres between two steps of the same leg, and from the middle of it to each foot. */
const PACE = 0.92;
const SPLAY = 0.62;
/** How many nights have such a trail. */
const NIGHTS = 0.45;
/** How far off it has to be, so that nobody sees it come into being. */
const UNSEEN = [38, 130] as const;

/**
 * What the explorer finds on their own path in the morning: feet that are not theirs. Something came
 * along it in the dark, as far as it liked, stood there for a while, and left it again.
 */
export class NightWalk {
  private asked = false;
  private wait = 0;

  reset(): void {
    this.asked = false;
    this.wait = 0;
  }
  /** A whole night has gone by at once. */
  slept(): void {
    this.asked = true;
    this.wait = Math.random() < NIGHTS ? 0.5 : 0;
  }

  update(land: Land, dt: number, find: Find, print: (at: Vec3, heading: number) => void): void {
    if (land.dark < 0.2) this.asked = this.asked && this.wait > 0;
    else if (land.dark > 0.8 && !this.asked) {
      this.asked = true;
      // Some time in the first half of the night.
      this.wait = Math.random() < NIGHTS ? 20 + 200 * Math.random() : 0;
    }
    if (this.wait <= 0) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    const way = land.wet > 0.2 ? null : find(...UNSEEN);
    if (way) this.leave(land, way, print);
  }

  private leave(
    land: Land,
    way: readonly Vec2[],
    print: (at: Vec3, heading: number) => void,
  ): void {
    const tread = (x: number, z: number, heading: number) => {
      const y = land.floor(x, z);
      if (y !== null && standable(land, x, z, y, 0.3)) print([x, y + OVERHEAD / 4, z], heading);
    };
    const stand = ([x, z]: Vec2, heading: number, on: number) => {
      for (let leg = 0; leg < LEGS; leg++) {
        const turn = heading + (leg / LEGS) * Math.PI * 2 + HIP;
        const along = on + leg * 0.3 + 0.06 * Math.sin(x * 9 + leg);
        tread(
          x + Math.sin(turn) * SPLAY + Math.sin(heading) * along,
          z + Math.cos(turn) * SPLAY + Math.cos(heading) * along,
          turn,
        );
      }
    };
    let far = 0;
    let last: Vec2 = way[0] ?? [0, 0];
    let heading = 0;
    for (const at of way.slice(1, 26)) {
      const long = Math.hypot(at[0] - last[0], at[1] - last[1]);
      heading = Math.atan2(at[0] - last[0], at[1] - last[1]);
      far += long;
      last = at;
      if (far < PACE) continue;
      far -= PACE;
      stand(at, heading, 0);
    }
    // Here it stood, and turned on the spot.
    const aside = heading + (Math.random() < 0.5 ? 1.5 : -1.5);
    for (const share of [0.35, 0.7]) stand(last, heading + (aside - heading) * share, 0);
    for (let n = 1; n < 8; n++)
      stand(
        [last[0] + Math.sin(aside) * PACE * n, last[1] + Math.cos(aside) * PACE * n],
        aside + 0.12 * Math.sin(n * 1.7),
        0,
      );
  }
}
