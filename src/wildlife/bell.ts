import type { Vec3 } from '../contracts';
import { chance, OVERHEAD, settle, type Ground, type Land } from './land';
import { Ear, IN_AIR } from './ear';
import { within } from './neighbours';
import type { Point } from './round';
import { apart, clamp } from './sea';
import { uneven } from '../core/uneven';

export type BellMood = 'waiting' | 'swelling' | 'loose' | 'leaving';

/** Close enough to be pushed aside by somebody walking past. */
const TOUCH = 1.35;
/** Metres from which a whistle sets it ringing, as a wet glass does. */
const RINGS = 14;

/**
 * Swells out of damp ground in mist or early light, lets go, and drifts with the air a little
 * over head height. When the sun is up it goes too, straight up and out of sight.
 */
export class Bell {
  readonly position: Point = [0, 0, 0];
  readonly velocity: Point = [0, 0, 0];
  /** It has no front, and hangs upright. */
  readonly nose: Vec3 = [0, 0, 1];
  readonly roll = 0;
  mood: BellMood = 'waiting';
  /** 0 is nothing yet, and 1 is full size. */
  size = 0;
  /** Its own light. */
  glow = 0;
  beat: number;
  /** Set for one frame, when it has been touched. */
  chime = false;
  /** The way its threads trail: a lean on each side, in metres for each metre down. */
  readonly trail: [number, number] = [0, 0];
  private wait: number;
  private high = 1.6;
  private age = 0;
  private struck = 0;
  private born = 0;
  private readonly ear = new Ear(0.12, IN_AIR);

  constructor(
    readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.beat = seed * 1.7;
    this.wait = 9 * chance(seed);
  }

  reset(): void {
    this.mood = 'waiting';
    this.size = 0;
    this.wait = 7 * chance(this.seed + this.born);
  }

  private get full(): number {
    return 0.75 + 0.5 * chance(this.seed * 2.3);
  }

  update(land: Land, dt: number): void {
    const { position: p, velocity: v, seed } = this;
    this.chime = false;
    // Each makes up its own mind about the air.
    const damp = Math.max(land.mist, land.morning) - 0.5 * land.gale;
    const fit = damp > 0.3 + 0.25 * chance(seed * 4.4);
    this.struck = Math.max(0, this.struck - dt * 0.7);
    const light = 0.22 + 0.5 * land.dark + 0.35 * land.pulse;
    this.glow = settle(this.glow, light + 1.6 * this.struck, 5, dt);
    this.beat += dt * (0.8 + 0.5 * this.struck);

    if (this.mood === 'waiting') {
      this.size = 0;
      this.wait -= dt;
      if (!fit || this.wait > 0) return;
      const turn = chance(seed + this.born * 0.37) * Math.PI * 2;
      const far = this.ground.radius * Math.sqrt(chance(seed * 1.9 + this.born * 0.61));
      this.born++;
      const x = this.ground.at[0] + Math.sin(turn) * far;
      const z = this.ground.at[2] + Math.cos(turn) * far;
      const roof = this.ground.at[1] + OVERHEAD;
      const y = land.floor(x, z, roof);
      this.wait = 3;
      if (y === null || y < 0.05 || !land.clear(x, z, roof)) return;
      p[0] = x;
      p[1] = y + 0.1;
      p[2] = z;
      v.fill(0);
      this.age = 0;
      this.mood = 'swelling';
      this.high = 1.5 + 2.4 * chance(seed * 3.3 + this.born);
      return;
    }
    this.age += dt;
    const floor = land.floor(p[0], p[2], p[1] + 1) ?? p[1] - 1.5;
    if (this.mood === 'swelling') {
      this.size = Math.min(1, this.size + dt / 7);
      p[1] = floor + 0.1 + 0.55 * this.size * this.full;
      // It strains upwards before it goes.
      if (this.size >= 1) this.mood = 'loose';
      if (!fit && this.size < 0.5) this.mood = 'leaving';
      return;
    }

    if (this.mood === 'loose' && (!fit || this.age > 110)) this.mood = 'leaving';
    const calm = land.still ? 0.4 : 1;
    const eddy = uneven(land.time * 0.31 + seed * 2.1);
    const want0 = land.wind[0] * 0.55 + 0.22 * eddy * calm;
    const want2 = land.wind[2] * 0.55 + 0.22 * Math.cos(land.time * 0.27 + seed) * calm;
    const goal = floor + this.high + 0.35 * Math.sin(this.beat * 0.8) * calm;
    const rise = this.mood === 'leaving' ? 1.1 : clamp((goal - p[1]) * 0.6, -0.4, 0.45);
    v[0] = settle(v[0], want0, 0.7, dt);
    v[1] = settle(v[1], rise, 0.9, dt);
    v[2] = settle(v[2], want2, 0.7, dt);
    const { visitor } = land;
    if (visitor.near) {
      const reach = TOUCH + (visitor.craft ? 1.8 : 0);
      const far = apart(p, visitor.position);
      if (far < reach) {
        const push = ((reach - far) / reach) * (2.2 + visitor.speed) * Math.min(1, dt * 9);
        for (const k of [0, 1, 2] as const)
          v[k] += ((p[k] - visitor.position[k]) / Math.max(0.1, far)) * push;
        if (this.struck <= 0) {
          this.chime = true;
          this.struck = 1;
        }
      }
    }
    // Wings and long legs set it ringing just as well.
    const other =
      within(p, land.around.giants, -1.7)?.position ??
      land.overhead.find((wing) => apart(p, wing) < 1.6);
    if (other) {
      const far = Math.max(0.1, apart(p, other));
      for (const k of [0, 1, 2] as const) v[k] += ((p[k] - other[k]) / far) * 4 * dt;
      if (this.struck <= 0) {
        this.chime = true;
        this.struck = 1;
      }
    }
    const call = this.ear.hear(land.around.whistles, dt, p, RINGS);
    if (call && this.struck <= 0) {
      this.chime = true;
      this.struck = call === 'falling' ? 0.6 : 1;
    }
    // A clap of thunder goes through it, and it lights up without a touch.
    if (land.around.clap > 0.6) this.struck = Math.max(this.struck, 0.6);
    for (const k of [0, 1, 2] as const) p[k] += v[k] * dt;
    p[1] = Math.max(p[1], floor + 0.55);
    land.sea?.walls.keep(p, v, 0.45 * this.scale, dt, { roof: Infinity, bed: floor + 0.55 });
    if (!land.clear(p[0], p[2], p[1] + 1) && p[1] < floor + 2.4) v[1] += 1.4 * dt;
    this.trail[0] = settle(this.trail[0], clamp(-v[0] * 0.35, -0.7, 0.7), 1.2, dt);
    this.trail[1] = settle(this.trail[1], clamp(-v[2] * 0.35, -0.7, 0.7), 1.2, dt);
    if (this.mood !== 'leaving') return;
    // It thins out as it climbs, until there is nothing left to see.
    this.size -= dt / 9;
    if (this.size > 0) return;
    this.size = 0;
    this.mood = 'waiting';
    this.wait = 6 + 14 * chance(seed + this.born);
  }

  /** How wide it is now, in metres to one metre of its model. */
  get scale(): number {
    const { size } = this;
    return Math.max(0.001, size * (2 - size)) * this.full;
  }
}
