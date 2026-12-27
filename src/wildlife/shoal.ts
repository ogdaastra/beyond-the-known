import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { apart, clamp, ease, type Sea } from './sea';
import { dread, felt } from './neighbours';
import type { Point } from './round';

/** Something a shoal gets out of the way of. */
export interface Fright {
  readonly position: Vec3;
  /** Metres it is feared from. */
  readonly reach: number;
  /** It is the explorer, whom one can get used to. */
  readonly person?: true;
}

/** An animal that some of a shoal pick clean, and how wide its back is. */
export interface Host {
  readonly at: Vec3;
  readonly count: number;
  readonly wide: number;
}

/** Which of them it is, and where it is going. It is not afraid of anybody. */
export interface Stray {
  readonly which: number;
  readonly to: Vec3;
}
/** Metres a second that it does. */
const HURRY = 3.4;

/** Seconds until another has joined them in the place of one that was eaten, and until it is seen. */
const JOINS = 160;
const GROWS = 4;
/** They are never fewer than this share of what they were. */
const FEWEST = 0.7;
/** The inside of the wheel, in metres, for the smallest kind. */
const NEAREST = 0.7;
/** Metres from its middle to a wall, and metres that one of them leaves between that and itself. */
const ROOM = 1.6;
const GIRTH = 0.3;
/** Metres down that they go to be out of storm waves, if there is that much water. */
const LEE = -17;
/** How close to the surface they come for what a storm has left. */
const FEAST = -2.8;
/** How much of what they keep between themselves and somebody is left for one they know well. */
const CLOSER = 0.62;
/** How well they have to know somebody to come over, and how long that one has to keep still. */
const COMES = 0.4;
const STILL = 5;
/** Metres that they come for that, and what they add to it for one they know well. */
const CALLS = 9;
/** Seconds that they stay, and that they then go about their own business. */
const STAYS = 24;
const RESTS = 110;
/** Metres round somebody that they leave free, so that there is something to see. */
const ROUND = 1.5;
/** Anybody further from their place than this looks for a way round. */
const ASTRAY = 2;
const NOTHING: Fright = { position: [0, 0, 0], reach: 0 };

/**
 * Many small swimmers with one mind. Each keeps a place in a slow wheel that drifts round its home
 * ground, and drops it when something comes too close. The wheel closes again when it is gone.
 */
export class Shoal {
  /** x, y, z, then velocity, for each swimmer. */
  readonly body: Float32Array;
  readonly beat: Float32Array;
  /** How far each is bent into its turn, up or down, and how hard it swims. */
  readonly move: Float32Array;
  readonly middle: Point;
  /** How much there is to see of each: 1, or nothing once something has eaten it. */
  readonly here: Float32Array;
  /** What the first few of them are busy with. Whoever keeps them at it says so in every frame. */
  host: Host | null = null;
  /** One of them that has left the wheel, on its way somewhere. Whoever sent it says so in every frame. */
  stray: Stray | null = null;
  /** 0 settled, 1 scattered. */
  fear = 0;
  /** 1 while something drives them into a ball. It has to say so again in every frame. */
  driven = 0;
  /** How closely they keep together down there because of a storm. */
  huddle = 0;
  /** What they make of the explorer. Whoever looks after them may know better. */
  familiar = new Familiar();
  /** They come over to somebody that they know. Some have a way of their own to do that. */
  joins = true;
  /** How much of the wheel goes round somebody, from 0 to 1. */
  company = 0;
  private visit = 0;
  private rests = 0;
  /** How far off each fright counts in this frame. */
  private readonly keeps: number[] = [];
  /** They have had the fright that goes with it. */
  private warned = false;
  /** How far they are up in the light, with their mouths open. */
  private feeds = 0;
  private ball = 0;
  private readonly loose: number;
  private readonly top: number;
  private readonly seats: Float32Array;
  private readonly bed: Float32Array;
  /** Seconds until each of those that were eaten is made up for. */
  private readonly due: Float32Array;
  private lost = 0;
  private turn = 0;
  private wander: number;
  private round = 0;
  private settled = false;

  constructor(
    /** Whoever leads them somewhere moves this. */
    readonly home: Point,
    /** Metres that the wheel wanders from there. */
    public range: number,
    readonly count: number,
    private readonly seed: number,
    /** How much looser it swims than the smallest kind does, and how high its water stands. */
    { loose = 1, top = 0 } = {},
  ) {
    this.loose = loose;
    this.top = top;
    this.body = new Float32Array(count * 6);
    this.beat = new Float32Array(count);
    this.move = new Float32Array(count * 3);
    this.bed = new Float32Array(count).fill(-Infinity);
    this.here = new Float32Array(count).fill(1);
    this.due = new Float32Array(count);
    this.seats = new Float32Array(count * 4);
    this.wander = seed * 2.1;
    this.middle = [...home];
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996 + seed) % 6.2832;
      const spread = Math.sqrt((i + 0.5) / count);
      const wild = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      const r = wild - Math.floor(wild);
      this.seats.set([a, NEAREST + 1.9 * spread, (r - 0.5) * 1.9, 0.8 + 0.4 * r], i * 4);
      this.beat[i] = r * 6.28;
    }
  }

  /** Nobody saw where they were before, so they are wherever home is now. */
  forget(): void {
    this.settled = false;
    this.company = this.visit = 0;
    for (const k of [0, 1, 2] as const) this.middle[k] = this.home[k];
  }

  /** Which of them is nearest to a point and no further off than `reach`, or -1. */
  nearest([x, y, z]: Vec3, reach: number): number {
    const { body, here, count } = this;
    let best = -1;
    let least = reach;
    for (let i = 0; i < count; i++) {
      if ((here[i] ?? 0) < 0.5) continue;
      const o = i * 6;
      const far = Math.hypot((body[o] ?? 0) - x, (body[o + 1] ?? 0) - y, (body[o + 2] ?? 0) - z);
      if (far >= least) continue;
      least = far;
      best = i;
    }
    return best;
  }

  /** Something has eaten the one nearest to its mouth. False if there was none within reach. */
  lose(mouth: Vec3, reach: number): boolean {
    const i = this.lost < Math.round(this.count * (1 - FEWEST)) ? this.nearest(mouth, reach) : -1;
    if (i < 0) return false;
    this.here[i] = 0;
    this.due[i] = JOINS * (0.7 + 0.6 * ((i * 0.618) % 1));
    this.lost++;
    return true;
  }

  /** Whether that one was eaten, and nobody has taken its place yet. */
  misses(i: number): boolean {
    return (this.due[i] ?? 0) > 0;
  }

  private mend(dt: number): void {
    const { due, here, count } = this;
    this.lost = 0;
    for (let i = 0; i < count; i++) {
      const left = due[i] ?? 0;
      if (left <= 0) continue;
      this.lost++;
      due[i] = left - dt;
      here[i] = clamp(1 - (left - dt) / GROWS);
    }
  }

  /** The bed under a swimmer. An arch overhead is not one, and the inside of a rock has none. */
  private under(sea: Sea, x: number, y: number, z: number): number | null {
    const highest = sea.floor(x, z, this.top || undefined);
    if (highest === null || highest <= y + 2) return highest;
    const below = sea.floor(x, z, y + 2);
    return below !== null && below > y - 60 ? below : highest;
  }

  private wheel(i: number, out: Point): Point {
    const { seats, middle, fear, turn, ball, host, huddle, feeds, company } = this;
    if (host && i < host.count) {
      // In over its back for a mouthful, and out again.
      const { at, wide } = host;
      const way = i * 2.39996 + turn * (i % 2 ? 0.5 : -0.4);
      const peck = Math.max(0, Math.sin(turn * 4.6 + i * 2.1)) ** 3;
      const off = wide * (1.5 - 0.95 * peck);
      out[0] = at[0] + Math.cos(way) * off;
      out[1] = at[1] + wide * (0.75 + 0.35 * Math.sin(i * 5.3) - 0.3 * peck);
      out[2] = at[2] + Math.sin(way) * off;
      return out;
    }
    const loose = this.loose * (1 - 0.5 * Math.max(ball, huddle)) * (1 + 0.35 * feeds);
    const [a = 0, seat = 1, h = 0, pace = 1] = seats.subarray(i * 4, i * 4 + 4);
    const r = seat + company * Math.max(0, ROUND / loose - NEAREST);
    const angle = a + (turn * pace) / Math.sqrt(r);
    const wide = r * loose * (1 + 1.5 * fear);
    // A slow roll keeps it from reading as a flat ring.
    const tilt = 0.3 * Math.sin(this.wander * 1.7);
    out[0] = middle[0] + Math.cos(angle) * wide;
    out[1] = middle[1] + h * loose * (1 + 0.7 * fear) + Math.sin(angle) * wide * tilt;
    out[2] = middle[2] + Math.sin(angle) * wide;
    return out;
  }

  private readonly seat: Point = [0, 0, 0];
  private readonly goal: Point = [0, 0, 0];
  private readonly at: Point = [0, 0, 0];
  private readonly go: Point = [0, 0, 0];

  /** What the body of one of them does about a change of course: it was going (`x`, `y`, `z`). */
  private flex(i: number, dt: number, x: number, y: number, z: number, bolt: number): void {
    const { body, beat, move } = this;
    const [vx = 0, vy = 0, vz = 0] = [body[i * 6 + 3], body[i * 6 + 4], body[i * 6 + 5]];
    const before = Math.hypot(x, y, z);
    const speed = Math.hypot(vx, vy, vz);
    const both = Math.max(0.05, before * speed) * Math.max(0.004, dt);
    const o = i * 3;
    const steady = 1 - Math.exp(-14 * dt);
    const round = clamp((0.13 * (vx * z - vz * x)) / both, -1.5, 1.5);
    const climb = clamp((0.13 * (vy * before - y * speed)) / both, -0.7, 0.7);
    move[o] = (move[o] ?? 0) + (round - (move[o] ?? 0)) * steady;
    move[o + 1] = (move[o + 1] ?? 0) + (climb - (move[o + 1] ?? 0)) * steady;
    // A few quick strokes and a glide, each in its own time. Nobody glides who is afraid.
    const at = beat[i] ?? 0;
    const own = 0.3 + 0.17 * Math.min(3, speed) + 0.32 * Math.sin(at * 0.17 + i * 2.4);
    const work = clamp(bolt > 0.05 ? 0.6 + bolt : own, 0.06);
    const push = move[o + 2] ?? 0;
    move[o + 2] = push + (work - push) * (1 - Math.exp(-(work > push ? 12 : 3) * dt));
    beat[i] = (at + dt * (6 + 9 * Math.min(4, speed)) * (0.4 + 0.8 * push)) % 6283.2;
  }

  /** A storm sends them down, all at once and close together. What it leaves brings them up. */
  private weather({ around }: Sea, dt: number): void {
    const { home, seed, settled } = this;
    const wary = dread(around, home[1], (seed * 0.618) % 1);
    if (wary > 0.1 && !this.warned) {
      this.warned = true;
      if (settled) this.fear = Math.max(this.fear, 0.8 * felt(home[1]));
    } else if (!wary) this.warned = false;
    const feeds = around.stirred * felt(home[1]);
    // Nobody saw how they were before.
    const pull = settled ? 1 - Math.exp(-0.7 * dt) : 1;
    this.huddle += (wary - this.huddle) * pull;
    this.feeds += (feeds - this.feeds) * (settled ? 1 - Math.exp(-0.25 * dt) : 1);
  }

  /** Somebody that they know has kept still for a while. They come over, and go round them. */
  private join({ visitor }: Sea, dt: number): void {
    const { familiar, middle, loose } = this;
    const { known } = familiar;
    const far = visitor.near ? apart(middle, visitor.position) : Infinity;
    familiar.meets(Math.max(0, far - 2 * loose));
    this.rests = Math.max(0, this.rests - dt);
    const busy = !!this.host || this.driven > 0 || this.huddle > 0.1 || this.fear > 0.35;
    const willing = this.joins && !busy && !visitor.craft && known > COMES && !this.rests;
    const still = (visitor.rest ?? 0) > (this.visit ? 0 : STILL);
    const comes = willing && still && far < CALLS * (1 + known) && this.visit < STAYS * (1 + known);
    if (comes) this.visit += dt;
    else if (this.visit) {
      this.visit = 0;
      this.rests = RESTS * (1.4 - known);
    }
    this.company = clamp(this.company + (comes ? dt / 6 : -dt / 3));
  }

  update(sea: Sea, dt: number, frights: readonly Fright[]): void {
    const { body, bed, home, middle, seat, count } = this;
    const top = this.top - (sea.rough ?? 0);
    this.weather(sea, dt);
    this.join(sea, dt);
    const { huddle, keeps } = this;
    const { known } = this.familiar;
    const guest = ease(this.company, 0, 1);
    const range = this.range * (1 - 0.6 * huddle);
    this.ball += (this.driven - this.ball) * (1 - Math.exp(-0.9 * dt));
    this.driven = 0;
    if (this.lost) this.mend(dt);
    // Driven, they go nowhere, and faster round.
    this.wander += (dt * 0.55 * (1 - 0.8 * this.ball)) / this.range;
    this.turn += dt * (0.62 + 1.1 * this.fear + 1.5 * this.ball);
    const w = this.wander;
    const gx = home[0] + range * Math.sin(w) * (0.75 + 0.25 * Math.cos(w * 0.7));
    const gz = home[2] + range * Math.cos(w * 1.27 + this.seed) * 0.8;
    const ground = this.under(sea, gx, middle[1], gz);
    // By night they hang lower and closer to the bed, and in a storm lower still.
    const { storm, clap } = sea.around;
    const shaken = felt(home[1]);
    const drop = 1.2 * sea.dark + 2.4 * storm * shaken;
    const hang = home[1] - drop;
    const lift = (this.host ? 0 : 0.6 * this.feeds) * Math.max(0, FEAST - hang);
    const sink = huddle * Math.max(0, hang - LEE);
    const gy = clamp(hang + lift - sink, (ground ?? -Infinity) + 2.1, top - 1.9);
    const { walls } = sea;
    const { goal, at, go } = this;
    goal[0] = gx;
    goal[1] = gy;
    goal[2] = gz;
    if (guest) {
      const [x, y, z] = sea.visitor.position;
      const bed = this.under(sea, x, y, z) ?? -Infinity;
      goal[0] += (x - gx) * guest;
      goal[1] += (clamp(y, bed + 1.2, top - 1.2) - gy) * guest;
      goal[2] += (z - gz) * guest;
    }
    const roof = top - 0.4;
    // Round a home, or over it, with as much of the wheel as there is room for.
    const room = Math.min(ROOM * this.loose, 3);
    const way = walls.detour(middle, goal, room, roof - 1, goal);
    const on = (way * (1 - Math.exp(-0.5 * dt))) / Math.max(1e-6, apart(middle, goal));
    for (const k of [0, 1, 2] as const) middle[k] += (goal[k] - middle[k]) * Math.min(1, on);
    const blocks = walls.around(middle, 14 + 5 * this.loose) ?? undefined;

    let scared = 0;
    frights.forEach(({ position: f, reach: from, person }, n) => {
      const reach = person ? from * (1 - CLOSER * known) : from;
      keeps[n] = reach;
      const dx = middle[0] - f[0];
      const dy = middle[1] - f[1];
      const dz = middle[2] - f[2];
      const far = Math.hypot(dx, dy, dz);
      if (far > reach + 3) return;
      const gives = person ? 1 - guest : 1;
      const push = (gives * dt * 2.4 * (1 - far / (reach + 3))) / Math.max(0.2, far);
      middle[0] += dx * push;
      middle[2] += dz * push;
    });
    if (!this.settled) {
      if (blocks) walls.free(middle, room, roof - 1);
      for (let i = 0; i < count; i++) {
        this.wheel(i, seat);
        if (blocks) walls.free(seat, GIRTH, roof, blocks);
        body.set(seat, i * 6);
      }
      this.settled = true;
    }
    this.round = (this.round + 1) % 6;
    const drag = Math.exp(-1.7 * dt);
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      let x = body[o] ?? 0;
      let y = body[o + 1] ?? 0;
      let z = body[o + 2] ?? 0;
      let vx = body[o + 3] ?? 0;
      let vy = body[o + 4] ?? 0;
      let vz = body[o + 5] ?? 0;
      const goes = this.stray?.which === i ? this.stray.to : null;
      if (goes) for (const k of [0, 1, 2] as const) seat[k] = goes[k];
      else this.wheel(i, seat);
      if (blocks) {
        at[0] = x;
        at[1] = y;
        at[2] = z;
        walls.free(seat, GIRTH, roof, blocks);
        if (apart(at, seat) > ASTRAY) walls.detour(at, seat, GIRTH, roof, seat);
      }
      const [wasX, wasY, wasZ] = [vx, vy, vz];
      const ax = seat[0] - x;
      const ay = seat[1] - y;
      const az = seat[2] - z;
      const pull = (goes ? 14 : 2.3) / Math.max(1, Math.hypot(ax, ay, az) / 1.6);
      vx += ax * pull * dt;
      vy += ay * pull * dt;
      vz += az * pull * dt;
      let bolt = 0;
      for (let n = 0; n < frights.length; n++) {
        const { position: f, person } = frights[n] ?? NOTHING;
        if (person && goes) continue;
        const reach = keeps[n] ?? 0;
        const dx = x - f[0];
        const dy = y - f[1];
        const dz = z - f[2];
        const far = dx * dx + dy * dy + dz * dz;
        if (far >= reach * reach) continue;
        const d = Math.max(0.15, Math.sqrt(far));
        const near = 1 - d / reach;
        const kick = ((person ? 46 * (1 - 0.4 * known) : 46) * near * dt) / d;
        vx += dx * kick;
        vy += dy * kick * 0.6;
        vz += dz * kick;
        bolt = Math.max(bolt, near);
      }
      if (bolt > 0.12) scared++;
      vx *= drag;
      vy *= drag;
      vz *= drag;
      const speed = Math.hypot(vx, vy, vz);
      const limit = bolt ? 6.5 : goes ? HURRY : 2.6;
      if (speed > limit) {
        const k = limit / speed;
        vx *= k;
        vy *= k;
        vz *= k;
      }
      if (blocks) {
        go[0] = vx;
        go[1] = vy;
        go[2] = vz;
        walls.cushion(at, go, GIRTH, blocks);
        [vx, vy, vz] = go;
      }
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (i % 6 === this.round) bed[i] = this.under(sea, x, y, z) ?? -Infinity;
      const low = (bed[i] ?? -Infinity) + 0.35;
      y = clamp(y, low, Math.max(top - 0.35, Math.min(this.top - 0.35, low)));
      if (blocks) {
        at[0] = x;
        at[1] = y;
        at[2] = z;
        if (walls.keep(at, go, GIRTH, dt, { bed: low, roof, blocks })) {
          [x, y, z] = at;
          [vx, vy, vz] = go;
        }
      }
      body[o] = x;
      body[o + 1] = y;
      body[o + 2] = z;
      body[o + 3] = vx;
      body[o + 4] = vy;
      body[o + 5] = vz;
      this.flex(i, dt, wasX, wasY, wasZ, bolt);
      if (bolt > 0.3 && sea.dark > 0.4 && (i + this.round) % 5 === 0)
        sea.stir('spark', [x, y, z], [vx * 0.1, 0, vz * 0.1], 0.035, 1.3);
    }
    this.host = this.stray = null;
    // Thunder goes through all of them at once.
    const alarm = Math.max(ease(scared / count, 0.04, 0.3), clap * shaken > 0.5 ? clap : 0);
    this.fear += (alarm - this.fear) * (1 - Math.exp(-(alarm > this.fear ? 6 : 0.42) * dt));
  }
}
