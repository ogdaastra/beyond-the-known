import { Vector3, type PerspectiveCamera } from 'three';
import type { CharacterBody, PhysicsService, Vec3 } from '../contracts';
import { FLOAT, Manta, type Traits } from './manta';

const { abs, asin, atan, atan2, cos, hypot, max, min, PI, sin, tan } = Math;
type Triple = [number, number, number];
/** x, y, z, yaw, pitch, roll. */
export type Pose = [number, number, number, number, number, number];

const clamp = (n: number, low: number, high: number) => max(low, min(high, n));
const wrap = (angle: number) => atan2(sin(angle), cos(angle));
const apart = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const along = (from: Vec3, way: Vec3, by: number): Triple => [
  from[0] + way[0] * by,
  from[1] + way[1] * by,
  from[2] + way[2] * by,
];

/** Metres from the middle of a hull to what has to fit through beside it, and over and under it. */
const [WIDE, HIGH] = [2.3, 1.3];
/** Metres from somebody at which a hull stays. */
export const STAND = 5.6;
/** Metres that it comes from, at the least and at the most, and those that are liked best. */
const [NEAREST, FARTHEST, LIKED] = [32, 64, 54];
/** Metres that the middle of a hull is under the sea, for one that nobody may see arrive. */
const UNDER = 1.6;
/** And for somebody who looks at the sea from above, with metres from their eyes. */
const [MURK, OFF] = [6, 40];
/** Metres of a gap that is only wide enough for a swimmer, to where a hull can wait. */
const mouths = [5, 9, 14] as const;
const [ROUND, slopes, bends] = [20, [-0.5, -0.18, 0.1, 0.45], [-0.35, 0, 0.35]] as const;
/** Metres of sea that nothing can be seen through, however clear it is there. */
const MURKY = 220;
/** Radians past the edge of the picture that still count as seen. */
const EDGE = 0.25;

export interface Waters {
  readonly physics: PhysicsService;
  heightAt(x: number, z: number, below?: number): number | null;
}

const flank = ([x, , z]: Vec3): Vec3 => {
  const flat = hypot(x, z);
  return flat > 1e-4 ? [-z / flat, 0, x / flat] : [1, 0, 0];
};
const solid = ['terrain', 'static'] as const;

/** Metres that a hull can go this way before anything is near its nose, its wings or its belly. */
function room({ physics }: Waters, from: Vec3, way: Vec3, metres: number): number {
  const hit = (at: Vec3, to: Vec3, far: number) => physics.raycast(at, to, far, [...solid]);
  let far = hit(from, way, metres)?.distance ?? metres;
  const side = flank(way);
  for (const [out, by] of [
    [side, WIDE],
    [[-side[0], 0, -side[2]], WIDE],
    [[0, 1, 0], HIGH],
    [[0, -1, 0], HIGH],
  ] as const) {
    if (far <= 0) return 0;
    // There is nothing solid about the surface, and the hull floats on it by itself.
    if (hit(from, out, by)) return 0;
    far = min(far, hit(along(from, out, by), way, far)?.distance ?? far);
  }
  return far;
}

/** Can a hull go straight from here to `short` metres before there, and is nothing in between? */
export function clearWay(waters: Waters, from: Vec3, to: Vec3, short = 0): boolean {
  const far = apart(from, to);
  if (far < 0.5) return true;
  const way: Vec3 = [(to[0] - from[0]) / far, (to[1] - from[1]) / far, (to[2] - from[2]) / far];
  if (waters.physics.raycast(from, way, far, [...solid])) return false;
  const goes = far - short;
  return goes <= 0 || room(waters, from, way, goes) >= goes - 0.01;
}

const look = new Vector3();
const eye = new Vector3();
/** Could any of a hull that is here be in the picture? What rock hides is not. */
export function inSight({ physics }: Waters, camera: PerspectiveCamera, at: Vec3): boolean {
  camera.getWorldDirection(look);
  eye.setFromMatrixPosition(camera.matrixWorld);
  const from = eye.toArray();
  const far = apart(from, at);
  if (far < 4) return true;
  if (from[1] < 0 && at[1] < 0 && far > MURKY) return false;
  const half = atan(tan((camera.fov * PI) / 360) * hypot(1, camera.aspect));
  const to: Vec3 = [(at[0] - from[0]) / far, (at[1] - from[1]) / far, (at[2] - from[2]) / far];
  const off = Math.acos(clamp(to[0] * look.x + to[1] * look.y + to[2] * look.z, -1, 1));
  if (off > half + EDGE + asin(min(1, 3 / far))) return false;
  const side = flank(to);
  return [
    at,
    along(at, side, 2.6),
    along(at, side, -2.6),
    along(at, [0, 1, 0], 0.9),
    along(at, [0, 1, 0], -0.9),
  ].some((point) => {
    const span = apart(from, point);
    const way = point.map((value, i) => (value - (from[i] ?? 0)) / span) as Triple;
    return !physics.raycast(from, way, span, [...solid]);
  });
}

/** Where a hull starts from, and the places that it passes, in their order. */
export interface Route {
  readonly from: Vec3;
  readonly by: readonly Vec3[];
}

/**
 * A place out of sight from which a hull can swim all the way to `goal`, straight or round one
 * corner. It is found from the goal outwards, so there is always a way. `deepest` is metres down.
 */
export function approach(
  waters: Waters,
  camera: PerspectiveCamera,
  goal: Vec3,
  deepest: number,
): Route | null {
  const watcher = eye.setFromMatrixPosition(camera.matrixWorld).toArray();
  const best: { route: Route | null; cost: number } = { route: null, cost: Infinity };
  const weigh = (from: Vec3, by: readonly Vec3[], gone: number) => {
    const bed = waters.heightAt(from[0], from[2], from[1]);
    if (bed === null || from[1] > -UNDER || from[1] < -deepest) return;
    const far = apart(from, watcher);
    if (far < NEAREST) return;
    const cost = abs(gone - LIKED) + 25 * by.length;
    if (cost >= best.cost) return;
    const sunk = watcher[1] > 0.1 && from[1] < -MURK && far > OFF;
    if (!sunk && inSight(waters, camera, from)) return;
    best.route = { from, by };
    best.cost = cost;
  };
  /** The far end of every way out of here that a hull can take. */
  const fan = (from: Vec3, pitches: readonly number[], metres: number) => {
    const ends: { readonly at: Vec3; readonly way: Vec3; readonly far: number }[] = [];
    for (const pitch of pitches)
      for (let i = 0; i < ROUND; i++) {
        const yaw = (2 * PI * i) / ROUND;
        const way: Vec3 = [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)];
        const up = way[1] > 0 ? max(0, -UNDER - 0.1 - from[1]) / way[1] : Infinity;
        const down = way[1] < 0 ? max(0, from[1] + deepest) / -way[1] : Infinity;
        const far = room(waters, from, way, min(metres, up, down)) - 2.5;
        if (far > 4) ends.push({ at: along(from, way, far), way, far });
      }
    return ends;
  };
  // Right at the surface there would be no room over it.
  const start: Vec3 = [goal[0], min(goal[1], -UNDER), goal[2]];
  const corners: { readonly at: Vec3; readonly far: number; readonly by: Vec3 }[] = [];
  const near = fan(start, slopes, FARTHEST);
  const open: { from: Vec3; ends: ReturnType<typeof fan> }[] = [{ from: start, ends: near }];
  if (!near.length)
    // Somebody in a narrow place. A hull waits where that widens.
    for (let i = 0; i < 8; i++) {
      const way: Vec3 = [sin((PI * i) / 4), 0, cos((PI * i) / 4)];
      const far = waters.physics.raycast(goal, way, 16, [...solid])?.distance ?? 16;
      const mouth = mouths.find(
        (by) => by < far - 1.5 && room(waters, along(goal, way, by), way, 6),
      );
      if (mouth === undefined) continue;
      const from = along(goal, way, mouth);
      open.push({ from, ends: fan(from, slopes, FARTHEST) });
    }
  for (const { from, ends } of open)
    for (const { at, way, far } of ends) {
      for (let by = far; by > NEAREST - 6; by -= 10) weigh(along(from, way, by), [from], by);
      corners.push({ at, far, by: from });
    }
  if (best.route) return best.route;
  corners.sort((a, b) => b.far - a.far);
  // Neighbours lead to much the same places.
  const apartEnough: typeof corners = [];
  for (const corner of corners) {
    if (apartEnough.length >= 7) break;
    if (apartEnough.every(({ at }) => apart(at, corner.at) > 8)) apartEnough.push(corner);
  }
  for (const { at, far, by } of apartEnough)
    for (const { way, far: more } of fan(at, bends, FARTHEST))
      for (let to = more; to > 6; to -= 8) weigh(along(at, way, to), [at, by], far + to);
  return best.route;
}

/** Seconds of a look at how it gets on, metres that it has to come in that time, and all it gets. */
const [CHECK, GAINS, PATIENCE] = [2, 1.2, 75];
/** Seconds from the clamps of a dock into open water, and metres. */
const [CASTS, CLEARS] = [2.4, 5.5];
/** Seconds that it takes at most to lie still, once it is there. */
const SETTLES = 4;

/**
 * A hull on its way to somebody, with nobody in it. It has the motors and the inertia that it has
 * under a pilot, and is as solid as it is then, so it can go nowhere that a pilot could not.
 */
export class Homing {
  readonly craft = new Manta();
  readonly lie: Pose;
  readonly before: Pose;
  /** Charge that it has taken since this was last read. */
  used = 0;
  forward = 0;
  rise = 0;
  private body: CharacterBody | null = null;
  private by: Vec3[] = [];
  private casting: { readonly from: Vec3; readonly out: Vec3; age: number } | null = null;
  private age = 0;
  private looked = 0;
  private direct = false;
  private checked = 0;
  private was: Vec3;
  private there = 0;
  private readonly want: Triple = [0, 0, 0];

  constructor(
    private readonly waters: Waters,
    position: Vec3,
    heading: number,
    /** The way out, for one that hangs in a dock. */
    out: Vec3 | null = null,
  ) {
    this.lie = [...position, heading, 0, 0];
    this.before = [...this.lie];
    this.was = [...position];
    this.craft.stop(heading);
    if (out) this.casting = { from: [...position], out, age: 0 };
  }

  get at(): Vec3 {
    return [this.lie[0], this.lie[1], this.lie[2]];
  }

  /** It begins somewhere else, and is under way already. Only for where nobody sees it. */
  start({ from, by }: Route): void {
    this.casting = null;
    this.by = [...by];
    const [to] = by;
    const heading = to ? atan2(from[0] - to[0], from[2] - to[2]) : this.lie[3];
    this.craft.stop(heading);
    const nose = this.craft.heading();
    for (const i of [0, 1, 2] as const) {
      this.lie[i] = from[i];
      this.craft.velocity[i] = nose[i] * 5;
    }
    [this.lie[3], this.lie[4], this.lie[5]] = [heading, 0, 0];
    this.before.splice(0, 6, ...this.lie);
    this.body?.teleport([from[0], from[1] - 1.1, from[2]]);
    this.was = from;
    this.checked = this.looked = 0;
    this.direct = false;
  }

  /** Whoever it goes to has moved. Where they swam there may be a way for it as well. */
  private trail(goal: Vec3): void {
    const last = this.by.at(-1);
    if (!this.direct && (!last || apart(last, goal) > 6)) this.by.push(goal);
  }

  /**
   * One step towards `goal`. `stand` is how far from it is near enough. `stuck` when it gets no
   * further, and `there` once it lies still.
   */
  step(dt: number, goal: Vec3, stand: number, traits: Traits): 'comes' | 'stuck' | 'there' {
    const { before, by, casting, craft, lie, want, waters } = this;
    for (const i of [0, 1, 2, 3, 4, 5] as const) before[i] = lie[i];
    this.age += dt;
    if (casting) {
      casting.age += dt;
      const t = min(1, casting.age / CASTS);
      const eased = t * t * (3 - 2 * t);
      for (const i of [0, 1, 2] as const)
        lie[i] = casting.from[i] + casting.out[i] * CLEARS * eased;
      craft.load = 0.3 * sin(PI * t);
      if (t >= 1) this.casting = null;
      return 'comes';
    }
    const { at } = this;
    this.looked -= dt;
    if (this.looked <= 0) {
      this.looked = 0.25;
      this.direct = clearWay(waters, at, goal, stand);
      if (this.direct) by.length = 0;
      else this.trail([...goal]);
    }
    while (by[0] && apart(by[0], at) < 3.6) by.shift();
    const to = by[0] ?? goal;
    const far = apart(goal, at);
    const left = this.direct || far < stand ? far - stand : Infinity;
    if (left < 0.9) this.there += dt;
    // They swam on in the meantime.
    else if (left > 2.5) this.there = 0;
    const arrived = this.there > 0;
    const [dx, dy, dz] = [to[0] - at[0], to[1] - at[1], to[2] - at[2]];
    const flat = hypot(dx, dz);
    const yaw = flat > 0.5 ? atan2(-dx, -dz) : craft.yaw;
    // It comes round first, and does not swing out wide on the way.
    const turned = 1 - 0.6 * min(1, abs(wrap(yaw - craft.yaw)) / 1.6);
    this.forward = arrived ? (craft.speed > 0.7 ? -0.5 : 0) : clamp(left / 13, 0.12, 1) * turned;
    this.rise = arrived ? 0 : clamp(dy / 5, -1, 1) * (abs(dy) > 0.6 * flat || left < 12 ? 1 : 0);
    const helm = {
      forward: this.forward,
      right: 0,
      rise: this.rise,
      boost: turned > 0.8 ? clamp((left - 20) / 12, 0, 1) : 0,
      quiet: false,
      yaw: arrived ? craft.yaw : yaw,
      pitch: arrived || flat < 0.5 ? 0 : clamp(atan2(dy, flat), -0.9, 0.9),
    };
    const sea = { depth: -lie[1], current: null };
    const state = { powered: true, sound: true };
    this.used += craft.step(dt, arrived && !this.forward ? null : helm, traits, sea, state, want);
    this.body ??= waters.physics.createCharacter({
      position: [at[0], at[1] - 1.1, at[2]],
      radius: 1.1,
      height: 2.2,
      stepHeight: 0,
      maxSlope: PI / 2,
      vessel: true,
    });
    const { body } = this;
    const asked: Vec3 = [...want];
    if (waters.heightAt(at[0] + want[0], at[2] + want[2]) === null) want[0] = want[2] = 0;
    craft.meet(asked, body.move(want).applied);
    lie[0] = body.position[0];
    lie[1] = min(body.position[1] + 1.1, -FLOAT);
    lie[2] = body.position[2];
    lie[3] = craft.yaw;
    lie[4] = craft.pitch;
    lie[5] = craft.roll;
    if (arrived) {
      const still = craft.speed < 0.15 && abs(craft.pitch) + abs(craft.roll) < 0.02;
      return still || this.there > SETTLES ? 'there' : 'comes';
    }
    if (this.age > PATIENCE) return 'there';
    this.checked += dt;
    if (this.checked < CHECK) return 'comes';
    this.checked = 0;
    const gained = apart(this.was, this.at);
    this.was = this.at;
    return gained < GAINS ? 'stuck' : 'comes';
  }

  dispose(): void {
    this.body?.dispose();
    this.body = null;
  }
}
