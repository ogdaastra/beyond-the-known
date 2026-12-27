/**
 * How five pipes on a hoop hang, swing and knock. A disc hangs in the middle of them on the same
 * cord as a sail, so the water moves it much more than it moves them. All of it is in the frame of
 * the chime: metres, seconds, and lean as metres along x and z for each metre that something hangs.
 */
const { abs, cos, hypot, min, PI, sin, sqrt } = Math;

/** Metres. The hoop, what hangs from it, and how far down the disc is. */
export const HOOP = { at: [0.22, 2.06, 0], out: 0.17 } as const;
export const DISC = { down: 0.5, half: 0.072 } as const;
export const PIPE = 0.021;
/** A pipe that sounds higher is shorter. `src/audio/recorded/tools.ts` has the same five, in order. */
export const pipes = [1, 1.122, 1.26, 1.498, 1.682].map((higher, i) => ({
  long: 0.92 / sqrt(higher),
  // The long ones do not all hang on one side.
  turn: ([0, 2, 4, 1, 3][i] ?? 0) * ((PI * 2) / 5) + 0.3,
}));
const TOUCH = DISC.half + PIPE;

/** Something that hangs from a cord: how fast it swings, how soon it stops, and what water does to it. */
class Bob {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  constructor(
    private readonly pace: number,
    private readonly loss: number,
    private readonly sail: number,
  ) {}
  step(dt: number, x: number, z: number): void {
    const { pace, loss, sail } = this;
    this.vx += (pace * pace * (sail * x - this.x) - 2 * loss * pace * this.vx) * dt;
    this.vz += (pace * pace * (sail * z - this.z) - 2 * loss * pace * this.vz) * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    // Nothing on a cord ever swings right up to its own hoop.
    const lean = hypot(this.x, this.z);
    if (lean < STEEP) return;
    const back = STEEP / lean;
    this.x *= back;
    this.z *= back;
    this.vx *= 0.5;
    this.vz *= 0.5;
  }
}
const STEEP = 0.75;
/** Metres a second at which water pushes half as hard as it ever can. */
const HARD = 1.3;
/** Metres a second at which the disc has to meet a pipe to be heard, and that is as loud as it gets. */
const [FAINT, FULL] = [0.03, 1];
/** Seconds until the same pipe can be told apart from its last note. */
const AGAIN = 0.22;
const STEP = 1 / 90;

export interface Strike {
  readonly pipe: number;
  /** From 0 to 1. */
  readonly force: number;
}

export class Swinging {
  readonly disc = new Bob(3.1, 0.13, 0.62);
  readonly hung = pipes.map((_, i) => new Bob(4.1 + 0.27 * i, 0.09, 0.13));
  private readonly rests = pipes.map(() => 0);
  private left = 0;
  private readonly struck: Strike[] = [];

  /** Water or wind goes by at so many metres a second. The list is written anew by the next call. */
  step(dt: number, [x, z]: readonly [x: number, z: number]): readonly Strike[] {
    this.struck.length = 0;
    const flow = hypot(x, z);
    const soft = 1 / (1 + flow / HARD);
    // After a stall there is nothing to catch up with.
    this.left = min(0.1, this.left + dt);
    for (; this.left >= STEP; this.left -= STEP) {
      this.disc.step(STEP, x * soft, z * soft);
      for (const bob of this.hung) bob.step(STEP, x * soft, z * soft);
      this.knock();
    }
    return this.struck;
  }

  private knock(): void {
    const { disc, hung, rests } = this;
    for (const [i, bob] of hung.entries()) {
      const { turn } = pipes[i] ?? { turn: 0 };
      rests[i] = (rests[i] ?? 0) - STEP;
      const dx = cos(turn) * HOOP.out + (bob.x - disc.x) * DISC.down;
      const dz = sin(turn) * HOOP.out + (bob.z - disc.z) * DISC.down;
      const apart = hypot(dx, dz);
      if (apart >= TOUCH) continue;
      const [nx, nz] = apart > 1e-6 ? [dx / apart, dz / apart] : [cos(turn), sin(turn)];
      const inside = (TOUCH - apart) / DISC.down;
      disc.x -= nx * inside * 0.7;
      disc.z -= nz * inside * 0.7;
      bob.x += nx * inside * 0.3;
      bob.z += nz * inside * 0.3;
      const meet = (disc.vx - bob.vx) * nx + (disc.vz - bob.vz) * nz;
      if (meet <= 0) continue;
      disc.vx -= 1.05 * meet * nx;
      disc.vz -= 1.05 * meet * nz;
      bob.vx += 0.5 * meet * nx;
      bob.vz += 0.5 * meet * nz;
      const speed = meet * DISC.down;
      if (speed < FAINT || (rests[i] ?? 0) > 0) continue;
      rests[i] = AGAIN;
      this.struck.push({ pipe: i, force: min(1, speed / FULL) });
    }
  }

  /** How far the whole of it is from hanging still. */
  get stir(): number {
    return hypot(this.disc.vx, this.disc.vz) + abs(this.hung[0]?.vx ?? 0);
  }
}

/**
 * Water that seems to stand still never does. It breathes for a while, and then it hardly moves.
 * Metres a second along x and z, for a chime of its own `seed`, in water that goes by at `flow`.
 */
export function breathing(
  seconds: number,
  seed: number,
  flow: number,
): readonly [x: number, z: number] {
  const t = seconds + seed * 37;
  const rise = 0.5 + 0.5 * sin(t * 0.19);
  const swell = rise ** 4 * (0.45 + 0.55 * (0.5 + 0.5 * sin(t * 0.071 + seed)));
  const size = 0.04 + 0.29 * swell + 0.4 * min(1.1, flow);
  const way = t * 0.13 + 1.4 * sin(t * 0.31 + seed);
  const along =
    size * (0.75 * sin(t * 2.9) + 0.5 * sin(t * 1.73 + 1.1) + 0.3 * sin(t * 4.6 + seed));
  const across = size * 0.6 * sin(t * 2.37 + seed * 2.2);
  return [cos(way) * along - sin(way) * across, sin(way) * along + cos(way) * across];
}
