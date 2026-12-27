import type { Vector3 } from 'three';
import { z } from 'zod';
import type { SaveSectionProvider } from '../contracts';

/** The rock overhead at one point: its height, and the way that it faces, which is down. */
export interface Roof {
  y: number;
  nx: number;
  ny: number;
  nz: number;
}
/** Looks up from a point for rock that has water under it, by so many metres at most. */
export type Feel = (x: number, y: number, z: number, reach: number, out: Roof) => boolean;

/** Air that hangs under rock. It lies there about as thick as water lets it. */
export interface Pool extends Roof {
  x: number;
  z: number;
  /** Cubic metres of it, and the most that stays here before the rest runs on. */
  air: number;
  room: number;
  /** Half its width as it is seen, which follows what it holds. */
  wide: number;
  /** How much it trembles, from 0 to 1, and for how long it has been there in this sitting. */
  stir: number;
  age: number;
  /** The one that it is running into. */
  into: Pool | null;
  /** The rock over it has been felt since the game began. */
  seated: boolean;
  /** Goes up whenever its shape has to be made again. */
  turn: number;
  readonly own: number;
}

/** Anything that comes up under the rock and runs along it. */
export interface Climber {
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly size: number;
  /** Height of the rock over it, or null in open water. */
  under: number | null;
  /** Metres that it has run along the rock, or below 0 before it has touched any. */
  ran: number;
  /** Seconds since the rock was felt over it, and how it lay there. */
  since: number;
  readonly lie: Roof;
}

/** Metres of air between the rock and the water under it. */
const THICK = 0.007;
/** The widest that one of them gets, in metres from its middle. Further air makes another beside it. */
const WIDEST = 1.15;
/** Sine of the slope under which air no longer runs, and over which nothing keeps it. */
const [LEVEL, STEEP] = [0.09, 0.68];
/** Seconds that a bubble runs on along the rock as it was, before that is felt again. */
const AGAIN = 0.03;
/** Metres that air runs before some roughness of the rock stops it. */
const FURTHEST = 5;
/** Side of the squares of rock with one small hollow in each. */
const HOLLOW = 0.62;
const SQUARE = 2.5;
/** Pools that are kept. The smallest makes room. */
const MOST = 1500;
/** Metres within which a pool that was saved looks for its rock again. */
const SEAT = 34;

export const widthOf = (air: number): number => Math.sqrt(air / (Math.PI * THICK)) + 0.004;
export const airOf = (wide: number): number => Math.PI * THICK * Math.max(0, wide - 0.004) ** 2;
/** The air in one bubble. */
export const airIn = (size: number): number => (4 / 3) * Math.PI * size ** 3;

const clamp = (v: number, from: number, to: number) => Math.min(to, Math.max(from, v));
/** A number from 0 to 1 that belongs to one place for good. */
function lot(x: number, y: number, z: number, n: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(z, 668265263) ^
    Math.imul(y, 1440662683) ^
    Math.imul(n, 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const saveSchema = z.object({ pools: z.string().max(40_000).default('') });
type AirSave = z.infer<typeof saveSchema>;
/** Metres to a step in a save, and numbers to a pool: where it is, and how wide in millimetres. */
const [STEP, EACH] = [0.04, 4];

/**
 * All the air that the explorer has left under the rock. It runs up along the roof of a cave until a
 * hollow or a level place holds it, joins what is there, and stays for good.
 */
export class RoofAir {
  private readonly squares = new Map<number, Pool[]>();
  private readonly all = new Set<Pool>();
  /** Air on its way up to a roof too high to follow it to. */
  private readonly rising: { at: Vector3; air: number; wait: number }[] = [];
  private readonly here: Roof = { y: 0, nx: 0, ny: -1, nz: 0 };
  private readonly there: Roof = { y: 0, nx: 0, ny: -1, nz: 0 };
  private look = 0;

  constructor(
    private readonly feel: Feel,
    /** Whether the rock there can be felt yet. Land comes in a while after whoever goes there. */
    private readonly firm: (x: number, z: number) => boolean = () => true,
  ) {}

  get pools(): ReadonlySet<Pool> {
    return this.all;
  }

  /** Height of the rock over a point, or null under open water. */
  above({ x, y, z }: Vector3, reach: number): number | null {
    return this.feel(x, y, z, reach, this.here) ? this.here.y : null;
  }

  /**
   * One step of a bubble that is up against the rock. False once it has become a part of what hangs
   * there. Where the rock ends it is in open water again.
   */
  creep(bubble: Climber, dt: number): boolean {
    const { here } = this;
    const { at, velocity, size, lie } = bubble;
    const fresh = bubble.ran < 0;
    if (fresh) bubble.ran = 0;
    bubble.since += dt;
    if (!fresh && bubble.since < AGAIN) {
      this.run(bubble, dt);
      return true;
    }
    bubble.since = 0;
    if (!this.feel(at.x, at.y - 0.25, at.z, 0.7, here)) return this.free(bubble);
    const { y } = here;
    const air = airIn(size);
    // Over the top, and it would be going down again.
    if (!fresh && y < lie.y - 0.003 && bubble.ran > 0.12)
      return !this.settle(at.x, y, at.z, air, WIDEST) && bubble.ran < 1;
    Object.assign(lie, here);
    at.y = y - size * 0.55;
    const steep = Math.hypot(lie.nx, lie.nz);
    const pool = this.near(at.x, y, at.z, size);
    if (pool && pool.air < pool.room) {
      this.pour(pool, air);
      return false;
    }
    if (!pool && steep < STEEP) {
      const hold = this.hollow(at.x, y, at.z, 0.14 + size);
      if (hold && this.settle(hold.x, y, hold.z, air, hold.wide)) return false;
    }
    const pace = Math.hypot(velocity.x, velocity.z);
    const slow = steep < LEVEL && pace < 0.14;
    if (slow || bubble.ran > (steep < STEEP ? FURTHEST : 30)) {
      this.settle(at.x, y, at.z, air);
      return false;
    }
    this.run(bubble, dt);
    return true;
  }

  /** On up the slope that it is on. */
  private run(bubble: Climber, dt: number): void {
    const { at, velocity, lie } = bubble;
    const steep = Math.hypot(lie.nx, lie.nz);
    const speed = 1.15 * Math.sqrt(Math.max(0, steep - LEVEL * 0.5));
    const k = 1 - Math.exp(-dt * 8);
    const [ux, uz] = steep > 1e-4 ? [lie.nx / steep, lie.nz / steep] : [0, 0];
    velocity.x += (ux * speed - velocity.x) * k;
    velocity.z += (uz * speed - velocity.z) * k;
    velocity.y = 0;
    const pace = Math.hypot(velocity.x, velocity.z);
    const part = Math.min(dt, 0.1 / Math.max(pace, 0.001));
    const [dx, dz] = [velocity.x * part, velocity.z * part];
    at.x += dx;
    at.z += dz;
    at.y -= (lie.nx * dx + lie.nz * dz) / Math.min(-0.15, lie.ny);
    bubble.ran += pace * part;
  }

  private free(bubble: Climber): true {
    bubble.under = this.above(bubble.at, 7);
    bubble.ran = -1;
    return true;
  }

  /** What a bubble holds, when there is no room left to draw it: it arrives without being seen. */
  arrive(at: Vector3, air: number, wait = 0): void {
    if (wait > 0) {
      this.rising.push({ at: at.clone(), air, wait });
      return;
    }
    const unseen: Climber = {
      at,
      velocity: at.clone().set(0, 0, 0),
      size: Math.cbrt(air / airIn(1)),
      under: at.y,
      ran: -1,
      since: 0,
      lie: { y: at.y, nx: 0, ny: -1, nz: 0 },
    };
    for (let i = 0; i < 60 && this.creep(unseen, 0.09); i++) if (unseen.ran < 0) return;
  }

  /** Something goes by at this point, and the air near it trembles. */
  disturb({ x, y, z }: Vector3, reach: number, force: number): void {
    this.around(x, z, reach + WIDEST, (pool) => {
      const far = Math.hypot(pool.x - x, pool.y - y, pool.z - z) - pool.wide;
      if (far < reach)
        pool.stir = Math.max(pool.stir, Math.min(1, force * (1 - Math.max(0, far) / reach)));
    });
  }

  update(dt: number, eye: Vector3): void {
    for (let i = this.rising.length - 1; i >= 0; i--) {
      const one = this.rising[i];
      if (!one || (one.wait -= dt) > 0) continue;
      this.rising.splice(i, 1);
      this.arrive(one.at, one.air);
    }
    this.look -= dt;
    let seats = 0;
    if (this.look <= 0) {
      this.look = 0.5;
      seats = 40;
    }
    const fade = Math.exp(-dt / 1.7);
    const grow = 1 - Math.exp(-dt * 3.2);
    for (const pool of this.all) {
      pool.age += dt;
      pool.stir *= fade;
      if (!pool.seated) {
        if (seats > 0 && Math.hypot(pool.x - eye.x, pool.y - eye.y, pool.z - eye.z) < SEAT) {
          seats--;
          if (this.firm(pool.x, pool.z)) this.seat(pool);
        }
        continue;
      }
      if (pool.into) {
        this.meet(pool, pool.into, dt);
        continue;
      }
      const wide = widthOf(pool.air);
      if (Math.abs(wide - pool.wide) > 0.0008) {
        pool.wide += (wide - pool.wide) * grow;
        if (Math.abs(wide - pool.wide) <= 0.0008) pool.wide = wide;
        pool.turn++;
      }
    }
  }

  /** Two that touch are one a moment later, as drops on a window are. */
  private meet(pool: Pool, into: Pool, dt: number): void {
    const [dx, dz] = [into.x - pool.x, into.z - pool.z];
    const far = Math.hypot(dx, dz);
    const step = Math.min(far, dt * (0.25 + 1.6 * far));
    if (!this.all.has(into)) pool.into = null;
    else if (far < into.wide * 0.55 + 0.01 || far < 0.02) {
      this.drop(pool);
      this.pour(into, pool.air, 0.75);
    } else if (
      this.feel(
        pool.x + (dx / far) * step,
        pool.y - 0.3,
        pool.z + (dz / far) * step,
        0.8,
        this.here,
      )
    ) {
      this.move(pool, pool.x + (dx / far) * step, pool.z + (dz / far) * step, this.here);
      pool.stir = Math.max(pool.stir, 0.5);
    } else {
      this.drop(pool);
      this.pour(into, pool.air);
    }
  }

  private move(pool: Pool, x: number, z: number, roof: Roof): void {
    this.unlist(pool);
    Object.assign(pool, roof, { x, z });
    this.list(pool);
    pool.turn++;
  }

  /** One from a save looks for its rock. If the land has changed since, it is gone. */
  private seat(pool: Pool): void {
    const { here } = this;
    if (!this.feel(pool.x, pool.y - 0.5, pool.z, 1.1, here) || here.ny > -0.6) {
      this.drop(pool);
      return;
    }
    Object.assign(pool, here);
    pool.seated = true;
    pool.room = Math.max(pool.air, this.roomOf(pool.x, pool.z, here));
    pool.turn++;
  }

  private pour(pool: Pool, air: number, stir = 0.12 + Math.min(0.5, Math.cbrt(air) * 7)): void {
    pool.air += air;
    pool.stir = Math.max(pool.stir, Math.min(1, stir));
    pool.turn++;
    if (pool.into) return;
    const wide = widthOf(pool.air);
    let other: Pool | null = null;
    this.around(pool.x, pool.z, wide + WIDEST, (one) => {
      if (one === pool || one.into || !one.seated) return;
      const far = Math.hypot(one.x - pool.x, one.z - pool.z);
      if (far > (wide + widthOf(one.air)) * 0.94 || Math.abs(one.y - pool.y) > 0.12 + 0.5 * far)
        return;
      if (!other || one.air > other.air) other = one;
    });
    const met = other as Pool | null;
    if (!met) return;
    const [large, small] = met.air > pool.air ? [met, pool] : [pool, met];
    const together = large.air + small.air;
    // Side by side is all that two large ones on a slope can be.
    if (together > Math.max(airOf(WIDEST * 0.8), large.room * 1.5)) {
      pool.room = Math.min(pool.room, pool.air);
      return;
    }
    small.into = large;
    large.room = Math.max(large.room, together * 1.15);
  }

  /** Air that has stopped running. True when there is a place for it. */
  private settle(x: number, y: number, z: number, air: number, wide?: number): boolean {
    let [px, py, pz] = [x, y, z];
    const { there } = this;
    // Where it is full it goes to the edge of what is there, and on from that to the next.
    for (let hop = 0; hop < 7; hop++) {
      const pool = this.near(px, py, pz, 0.02);
      if (!pool) {
        if (!this.feel(px, py - 0.3, pz, 0.8, there) || Math.hypot(there.nx, there.nz) > STEEP)
          return false;
        const room = Math.max(air, wide && !hop ? airOf(wide) : 0, this.roomOf(px, pz, there));
        this.add(px, pz, there, air, room);
        return true;
      }
      if (pool.air < pool.room) {
        this.pour(pool, air);
        return true;
      }
      const turn = pool.own * 6.283 + pool.turn * 2.39996 + hop;
      const out = widthOf(pool.air) + 0.03 + 0.05 * lot(pool.turn, hop, 0, 3);
      [px, py, pz] = [pool.x + Math.cos(turn) * out, pool.y, pool.z + Math.sin(turn) * out];
      pool.turn++;
    }
    return false;
  }

  private add(x: number, z: number, roof: Roof, air: number, room: number): Pool {
    if (this.all.size >= MOST) {
      let least: Pool | null = null;
      for (const pool of this.all) if (!least || pool.air < least.air) least = pool;
      if (least) this.drop(least);
    }
    const pool: Pool = {
      ...{ x, y: roof.y, z, nx: roof.nx, ny: roof.ny, nz: roof.nz },
      ...{ air, room, wide: Math.min(0.006, widthOf(air)), stir: 0.5, age: 0 },
      ...{ into: null, seated: true, turn: 0 },
      own: lot(Math.round(x * 97), Math.round(roof.y * 13), Math.round(z * 97), 5),
    };
    this.all.add(pool);
    this.list(pool);
    return pool;
  }

  /** The most that stays at one place: a great deal on the level, and next to nothing on a slope. */
  private roomOf(x: number, z: number, { y, nx, nz }: Roof): number {
    const steep = Math.hypot(nx, nz);
    const own = lot(Math.floor(x / 0.4), Math.floor(y), Math.floor(z / 0.4), 9);
    const wide =
      steep < LEVEL ? WIDEST * (0.45 + 0.55 * own) : 0.3 * (1 - steep / 0.8) * (0.5 + own);
    return airOf(clamp(wide, 0.03, WIDEST));
  }

  /** The small hollow in the rock beside a point, if it is one that holds air. */
  private hollow(x: number, y: number, z: number, reach: number) {
    const [cx, cy, cz] = [Math.floor(x / HOLLOW), Math.floor(y / 2), Math.floor(z / HOLLOW)];
    if (lot(cx, cy, cz, 0) > 0.62) return null;
    const hx = (cx + 0.15 + 0.7 * lot(cx, cy, cz, 1)) * HOLLOW;
    const hz = (cz + 0.15 + 0.7 * lot(cx, cy, cz, 2)) * HOLLOW;
    if (Math.hypot(hx - x, hz - z) > reach) return null;
    return { x: hx, z: hz, wide: 0.05 + 0.2 * lot(cx, cy, cz, 3) ** 2 };
  }

  /** The pool that a point lies in. */
  private near(x: number, y: number, z: number, more: number): Pool | null {
    let found: Pool | null = null;
    let least = Infinity;
    this.around(x, z, WIDEST + more, (pool) => {
      const far = Math.hypot(pool.x - x, pool.z - z);
      const over = far - widthOf(pool.air) - more;
      if (over > 0 || over >= least || Math.abs(pool.y - y) > 0.12 + 0.8 * far || pool.into) return;
      least = over;
      found = pool;
    });
    return found;
  }

  private around(x: number, z: number, reach: number, each: (pool: Pool) => void): void {
    const from = (v: number) => Math.floor((v - reach) / SQUARE);
    const to = (v: number) => Math.floor((v + reach) / SQUARE);
    for (let i = from(x); i <= to(x); i++)
      for (let j = from(z); j <= to(z); j++) this.squares.get(keyOf(i, j))?.forEach(each);
  }
  private list(pool: Pool): void {
    const key = keyOf(Math.floor(pool.x / SQUARE), Math.floor(pool.z / SQUARE));
    const square = this.squares.get(key);
    if (square) square.push(pool);
    else this.squares.set(key, [pool]);
  }
  private unlist(pool: Pool): void {
    const key = keyOf(Math.floor(pool.x / SQUARE), Math.floor(pool.z / SQUARE));
    const square = this.squares.get(key);
    if (!square) return;
    square.splice(square.indexOf(pool), 1);
    if (!square.length) this.squares.delete(key);
  }
  private drop(pool: Pool): void {
    this.unlist(pool);
    this.all.delete(pool);
  }
  private clear(): void {
    this.all.clear();
    this.squares.clear();
    this.rising.length = 0;
  }

  saveProvider(): SaveSectionProvider<AirSave> {
    return {
      key: 'roof_air',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => {
        const numbers = new Int16Array(this.all.size * EACH);
        let i = 0;
        for (const { x, y, z, air } of this.all) {
          numbers.set([x / STEP, y / STEP, z / STEP, widthOf(air) * 1000].map(Math.round), i);
          i += EACH;
        }
        return { pools: pack(numbers) };
      },
      restore: ({ pools }) => {
        this.clear();
        const numbers = unpack(pools);
        for (let i = 0; i + EACH <= numbers.length && this.all.size < MOST; i += EACH) {
          const [x = 0, y = 0, z = 0, wide = 0] = numbers.subarray(i, i + EACH);
          if (wide <= 0) continue;
          const air = airOf(Math.min(wide / 1000, WIDEST * 1.3));
          const roof = { y: y * STEP, nx: 0, ny: -1, nz: 0 };
          const pool = this.add(x * STEP, z * STEP, roof, air, air);
          Object.assign(pool, { seated: false, stir: 0, wide: widthOf(air) });
        }
      },
      reset: () => {
        this.clear();
      },
    };
  }
}

const keyOf = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;

function pack(numbers: Int16Array): string {
  let text = '';
  for (const byte of new Uint8Array(numbers.buffer)) text += String.fromCharCode(byte);
  return btoa(text);
}
function unpack(text: string): Int16Array {
  try {
    const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    return new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  } catch {
    // Written over by hand. It is only air.
    return new Int16Array();
  }
}
