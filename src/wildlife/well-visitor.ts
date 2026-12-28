import { Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { GameServices, Vec3 } from '../contracts';
import type { Well } from '../core';
import { colossus, girth } from './bodies';
import { SPACING } from './colossus';
import { GreatEye } from './great-eye';
import type { Point } from './round';
import { enliven, hide, JOINTS, trail } from './skin';

const { atan2, cos, exp, hypot, max, min, PI, sin } = Math;
/** Metres between two points of the way that it has come. */
const STEP = 0.5;
/** Metres of it that are kept: as long as it is, and some to back out along. */
const KEEPS = JOINTS * SPACING + 26;
/** Seconds for which it looks at them. */
const LOOKS_ON = 21;
/** Metres round which it turns, from its nose to a line beside them when it stops, and from its middle to its chin. */
const [TURNS, HALTS, CHIN] = [5.5, 0.7, 1.35];
/** Metres from its middle to somebody that it stops beside. */
const BESIDE = 3.5;
/** Where its eye is: back from the nose, out to the side, and up. */
const [EYE_BACK, EYE_OUT, EYE_UP] = [1.76, 1.55, -0.4];
const clamp = (value: number) => max(0, min(1, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

type Bed = (x: number, z: number) => number | null;
/** What of its head is solid: how far back that is, and how wide. */
export const HEADS = [
  { back: 1.7, radius: 1.15 },
  { back: 4.4, radius: 1.9 },
  { back: 8, radius: 2.1 },
] as const;
export type VisitMood = 'away' | 'rounding' | 'nosing' | 'looking' | 'leaving' | 'going';

/** The hole that somebody makes in the wall, and where that is. */
export type Hole = [x: number, y: number, z: number, wide: number];

/**
 * One of the largest, who has noticed that there is a hole in the sea. It goes round the outside of
 * it once, as a shadow. Then it puts its head in, looks at whoever stands there, says something, and
 * goes. It is not the one on the round that everybody knows: that one is where the hour says.
 */
export class WellVisitor {
  readonly hole: Hole = [0, 0, 0, 0];
  /** Where its nose is. */
  readonly nose: Point = [0, 0, 0];
  mood: VisitMood = 'away';
  since = 0;
  /** Set for one frame as it comes through, as it speaks, and as it draws back. */
  news: 'through' | 'speaks' | 'out' | null = null;
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly spine = Array.from({ length: JOINTS }, () => new Vector3());
  private readonly live = {
    skinSpine: { value: this.spine },
    skinBeat: { value: 0 },
    skinNight: { value: 0.55 },
    skinWave: { value: 0 },
  };
  /** Where its nose has been, the oldest first. */
  private way: Point[] = [];
  private along = 0;
  private turn = 0;
  private gone = 0;
  private spoke = false;
  private soothed = 0;
  private readonly spot = new Vector3();
  private side = 1;
  /** Which way it swims, in radians. */
  private course = 0;
  /** The way in that it has chosen, on XZ, and on which side of them it passes. */
  private lane: readonly [x: number, z: number, side: number] = [0, 0, 1];
  private readonly eye = new GreatEye();
  private readonly ahead = new Vector3();
  private readonly out = new Vector3();
  private readonly theirs = new Vector3();

  constructor(
    private readonly render: GameServices['render'],
    time: { value: number },
  ) {
    this.mesh = new Mesh(colossus(), hide(0.5));
    this.mesh.name = 'well-visitor';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    render.add(this.mesh, 'world');
    render.add(this.eye.group, 'world');
    enliven(
      this.mesh.material,
      {
        ...{ name: 'colossus', frame: trail(SPACING), marks: 0.9, depth: 0.55, glow: 0xa9dcff },
        uniforms: this.live,
      },
      time,
    );
  }

  get about(): boolean {
    return this.mood !== 'away';
  }

  /** It comes, from the side that they are looking to. `heading` is that way, in radians. */
  come(well: Well, heading: number, floor: number): void {
    this.side = -this.side;
    // Most of a round first, so that they see it go by before it stops.
    this.turn = heading - this.side * 2.5;
    this.gone = 0;
    this.spoke = false;
    this.soothed = 0;
    this.way = [];
    const y = this.height(floor);
    for (let i = 0; i * STEP < KEEPS; i++)
      this.way.push(
        this.round(
          well,
          this.turn - (this.side * (KEEPS / STEP - i) * STEP) / 34,
          y,
          34 + (KEEPS / STEP - i) * 0.12,
        ),
      );
    this.along = this.way.length - 1;
    this.course = this.turn + (this.side * PI) / 2;
    this.set('rounding');
  }

  private height(floor: number): number {
    // Its chin is well clear of the ground, and its eyes are over theirs.
    return max(floor + 4.6, min(floor + 6.4, -3.4));
  }

  private round(well: Well, turn: number, y: number, far: number): Point {
    return [well.x + far * cos(turn), y, well.z + far * sin(turn)];
  }

  private set(mood: VisitMood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** Some of it is in the open, and somebody could walk into it. */
  get inside(): boolean {
    return this.hole[3] > 0;
  }
  /** The middle of each part of its head. */
  heads(): Vec3[] {
    return HEADS.map(({ back }) => {
      const [a, b] = [
        this.spine[Math.floor(back / SPACING)],
        this.spine[Math.ceil(back / SPACING)],
      ];
      if (!a || !b) return [0, -9999, 0];
      return a
        .clone()
        .lerp(b, (back / SPACING) % 1)
        .toArray();
    });
  }

  /** The nearest place on its head to somebody, where they could lay a hand on it. */
  nearest(eye: Vec3, out: [number, number, number]): void {
    let least = Infinity;
    for (let back = 2.7; back < 5; back += 0.25) {
      const [a, b] = [
        this.spine[Math.floor(back / SPACING)],
        this.spine[Math.floor(back / SPACING) + 1],
      ];
      if (!a || !b) return;
      this.spot.copy(a).lerp(b, (back / SPACING) % 1);
      const { x, y, z } = this.spot;
      const [dx, dy, dz] = [eye[0] - x, eye[1] - 0.3 - y, eye[2] - z];
      const [half, high, low] = girth(-back);
      const flat = max(1e-3, hypot(dx, dz));
      const up = max(-0.5, min(0.8, dy / hypot(flat, dy)));
      const side = Math.sqrt(1 - up * up) * half;
      const at: Point = [
        x + (dx / flat) * side,
        y + (up > 0 ? up * high : -up * low),
        z + (dz / flat) * side,
      ];
      const far = hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
      if (far >= least) continue;
      least = far;
      for (const k of [0, 1, 2] as const) out[k] = at[k];
    }
  }

  /** Somebody has a hand on it. It stays for as long as they do. True the first time. */
  soothe(): boolean {
    const first = this.soothed === 0;
    this.soothed++;
    return first;
  }
  stay(dt: number): void {
    if (this.mood === 'looking') this.since = max(4, this.since - dt);
  }

  /** It was never there. */
  vanish(): void {
    this.mood = 'away';
    this.mesh.visible = this.eye.group.visible = false;
    this.hole[3] = 0;
  }

  /** It has had enough, or the wall is about to go. */
  leave(): void {
    if (this.mood === 'nosing' || this.mood === 'looking') this.set('leaving');
    else if (this.mood === 'rounding') this.set('going');
  }

  private at(along: number, out: Point): void {
    const i = max(0, min(this.way.length - 2, Math.floor(along)));
    const [a, b] = [this.way[i], this.way[i + 1]];
    if (!a || !b) return;
    const t = max(0, min(1, along - i));
    for (const k of [0, 1, 2] as const) out[k] = a[k] + (b[k] - a[k]) * t;
  }

  /** Round towards `want`, as fast as something so long can. */
  private steer(want: number, metres: number): number {
    const bend = atan2(sin(want - this.course), cos(want - this.course));
    const most = metres / TURNS;
    this.course += max(-most, min(most, bend));
    return this.course;
  }

  /** `bed` is how high the ground is under a place, and `still` is for somebody who asked for less motion. */
  update(dt: number, well: Well, eye: Vec3, bed: Bed, still: boolean): void {
    this.news = null;
    const { mesh, spine, live, nose } = this;
    if (this.mood === 'away') return;
    this.since += dt;
    const y = this.height(bed(well.x, well.z) ?? -well.foot);
    const last = this.way[this.way.length - 1];
    if (!last) return;
    const from: Point = [last[0], last[1], last[2]];
    // Where its nose is seen from the middle of the well.
    const angle = atan2(from[2] - well.z, from[0] - well.x);
    const far = hypot(from[0] - well.x, from[2] - well.z);
    const wall = well.radius(y);
    let pace = 0;
    if (this.mood === 'rounding') {
      pace = 5.2;
      this.gone += (pace * dt) / max(8, far);
      const goal = max(wall + 6.5, 34 - 9 * ease(this.gone, 0.4, 2));
      // Along the wall, and a little in or out to keep its distance from it.
      const lean = max(-0.35, min(0.35, 0.09 * (goal - far)));
      this.course = angle + this.side * (PI / 2 - lean);
      this.creep(this.course, pace * dt, y + 1.2 * sin(this.gone * 2));
      if (this.gone > 2.5) this.set('nosing');
    } else if (this.mood === 'nosing') {
      // It turns in towards them, and slows down before it touches the wall.
      const [dx, dz] = [eye[0] - from[0], eye[2] - from[2]];
      const off = max(0.1, hypot(dx, dz));
      const in_ = wall - far;
      if (in_ < 2 || !this.lane[0]) {
        const [lx, lz] = [dx / off, dz / off];
        // Past them on the side that it comes from anyway, so that one of its eyes ends up at theirs.
        const by = sin(this.course - atan2(lz, lx)) >= 0 ? 1 : -1;
        this.lane = [lx, lz, by];
      }
      const [lx, lz, by] = this.lane;
      // How far it still has to go until it is there.
      const left = dx * lx + dz * lz - HALTS;
      const goal = [eye[0] - by * lz * BESIDE, eye[2] + by * lx * BESIDE] as const;
      // Quick outside, careful as it breaks through, and slower the nearer it comes to them.
      pace = 1.7 + 2.6 * (1 - ease(in_, -7, -1)) + 0.7 * ease(in_, 1.5, 4);
      pace *= 0.22 + 0.78 * ease(left, 0, 6);
      // Water does not hold it up in here. So it lays its chin on the bed, and comes on like that.
      const ground = (bed(from[0], from[2]) ?? y - 5) + CHIN;
      const low = y + (ground - y) * ease(in_, 0.5, 7);
      // It makes for a point some way past them, so that it lies straight when it stops.
      const want = atan2(goal[1] + lz * 7 - from[2], goal[0] + lx * 7 - from[0]);
      this.creep(this.steer(want, pace * dt), pace * dt, low, 0.35);
      if (in_ > 0 && this.hole[3] === 0) this.news = 'through';
      if (left < 0.1) this.set('looking');
      // Somebody who walks away from it is not followed for ever.
      else if (this.since > 34) this.set(in_ > 5 ? 'looking' : 'leaving');
    } else if (this.mood === 'looking') {
      if (!this.spoke && this.since > 3.4) {
        this.spoke = true;
        this.news = 'speaks';
      }
      if (this.since > LOOKS_ON) this.set('leaving');
    } else if (this.mood === 'leaving') {
      // Back out the way that it came.
      pace = -2.6 * ease(this.since, 0, 2.5);
      this.along = max((JOINTS * SPACING) / STEP, this.along + (pace * dt) / STEP);
      if (far - wall > 3.5 || this.since > 14) {
        this.way.length = Math.floor(this.along) + 1;
        const back = this.way[this.way.length - 5] ?? from;
        this.course = atan2(from[2] - back[2], from[0] - back[0]);
        this.set('going');
        this.news = 'out';
      } else this.at(this.along, from);
    } else {
      // It turns aside along the wall, and is gone in the haze.
      pace = 1.5 + 5 * ease(this.since, 0, 5);
      this.creep(this.steer(angle + this.side * 1.15, pace * dt), pace * dt, y);
      if (far > 95 || this.since > 40) {
        this.set('away');
        this.vanish();
        return;
      }
    }
    if (!still) live.skinBeat.value += dt * (0.55 + 0.12 * Math.abs(pace));
    live.skinWave.value = (this.since * 5.5) % 62;
    const head: Point = [0, 0, 0];
    this.at(this.along, head);
    const looks =
      this.mood === 'looking'
        ? ease(this.since, 0, 2.5)
        : this.mood === 'leaving'
          ? 1 - ease(this.since, 0, 2)
          : 0;
    spine.forEach((joint, i) => {
      const spot: Point = [0, 0, 0];
      this.at(this.along - (i * SPACING) / STEP, spot);
      joint.fromArray(spot);
    });
    const [first, second] = spine;
    if (first && second) {
      // Its head comes round to them, and down to where they are.
      const breath = sin(this.since * 0.8) * 0.12;
      const [dx, dy, dz] = [eye[0] - second.x, eye[1] + 1.1 - second.y, eye[2] - second.z];
      const off = max(0.1, hypot(dx, dy, dz));
      const [bx, by, bz] = [first.x - second.x, first.y - second.y, first.z - second.z];
      const [wx, wy, wz] = [
        bx + ((dx / off) * SPACING - bx) * looks * 0.1,
        by + ((dy / off) * SPACING - by) * looks * 0.1 + breath * looks,
        bz + ((dz / off) * SPACING - bz) * looks * 0.1,
      ];
      const long = max(0.1, hypot(wx, wy, wz));
      first.set(
        second.x + (wx / long) * SPACING,
        second.y + (wy / long) * SPACING,
        second.z + (wz / long) * SPACING,
      );
      nose[0] = first.x;
      nose[1] = first.y;
      nose[2] = first.z;
    }
    mesh.visible = true;
    this.cut(well);
    this.gaze(dt, eye);
  }

  /** The eye on the side where they are. It is wide open once it has stopped. */
  private gaze(dt: number, eye: Vec3): void {
    const { spine, ahead, out, theirs, spot } = this;
    const [a, b] = [
      spine[Math.floor(EYE_BACK / SPACING)],
      spine[Math.floor(EYE_BACK / SPACING) + 1],
    ];
    this.eye.group.visible = this.inside;
    if (!a || !b || !this.inside) return;
    ahead.copy(a).sub(b).normalize();
    out.set(-ahead.z, 0, ahead.x).normalize();
    spot.copy(a).lerp(b, (EYE_BACK / SPACING) % 1);
    theirs.fromArray(eye);
    if (out.dot(theirs) < out.dot(spot)) out.negate();
    spot.addScaledVector(out, EYE_OUT).y += EYE_UP;
    // Its head is still getting wider there, so the skin looks a little ahead, and a little down.
    out.addScaledVector(ahead, 0.36).y -= 0.24;
    out.normalize();
    const wide = this.mood === 'looking' ? 0.6 + 0.4 * ease(this.since, 0.5, 2.5) : 0.6;
    this.eye.update(dt, spot, out, ahead, theirs, wide);
  }

  /** On by less than one point of the way, which adds up. */
  private left = 0;
  private creep(way: number, metres: number, height: number, dips = 0.12): void {
    this.left += metres;
    const last = this.way[this.way.length - 1];
    if (!last || this.left < 0.02) return;
    // The last point is the nose itself, and goes with it until it is far enough from the one before.
    const before = this.way[this.way.length - 2];
    const next: Point = [
      last[0] + cos(way) * this.left,
      last[1] + (height - last[1]) * min(1, dips * this.left),
      last[2] + sin(way) * this.left,
    ];
    this.left = 0;
    if (before && hypot(next[0] - before[0], next[2] - before[2]) < STEP)
      this.way[this.way.length - 1] = next;
    else this.way.push(next);
    const spare = this.way.length - Math.ceil((KEEPS + 8) / STEP);
    if (spare > 0) this.way.splice(0, spare);
    this.along = this.way.length - 1;
  }

  /** Where its neck goes through the wall. */
  private cut(well: Well): void {
    const { spine, hole } = this;
    let wide = 0;
    for (let i = 0; i + 1 < spine.length; i++) {
      const [a, b] = [spine[i], spine[i + 1]];
      if (!a || !b) break;
      const [ra, rb] = [a, b].map((p) => hypot(p.x - well.x, p.z - well.z) - well.radius(p.y));
      if (ra === undefined || rb === undefined || !(ra < 0 && rb >= 0)) continue;
      const t = ra / (ra - rb);
      hole[0] = a.x + (b.x - a.x) * t;
      hole[1] = a.y + (b.y - a.y) * t - 0.2;
      hole[2] = a.z + (b.z - a.z) * t;
      const back = (i + t) * SPACING;
      wide = 0.9 + 3.6 * (1 - exp(-back / 2.6));
    }
    hole[3] = wide;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.render.remove(this.eye.group);
    this.eye.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Which way a look goes, in radians round the middle of the well. */
export const headed = ([x, , z]: Vec3): number => (hypot(x, z) < 1e-3 ? PI : atan2(z, x));
