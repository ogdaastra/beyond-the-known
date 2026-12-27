import type { SeaWaves, WaveAt, Vec2, Vec3 } from '../contracts';

/**
 * The waves of the open sea. Rules only, written out by the clock. A few trains of waves are added up,
 * and the same sum shapes the surface that is drawn, says how high the water stands at a point, and
 * how it moves whatever is in it. So the crest that is seen coming is the one that lifts somebody.
 *
 * `src/rendering/sea-waves.ts` has the same sum for the graphics card. Change both or neither.
 */

const { abs, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;
const smooth = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where the big seas go: out of the north-west, as the weather does. Weather veers, they do not. */
const BEARING = 2.5;
const GRAVITY = 9.81;

/** One train: metres from crest to crest, metres over still water in a full storm, radians aside. */
const seas = [
  { long: 84, high: 0.5, off: 0.13, from: 1.1 },
  { long: 47, high: 1, off: -0.07, from: 0 },
  { long: 31, high: 0.55, off: 0.4, from: 2.3 },
  { long: 19.5, high: 0.3, off: -0.5, from: 4.4 },
  { long: 12.5, high: 0.15, off: 0.8, from: 0.7 },
] as const;

interface Train {
  /** Radians for each metre along x and z, and along the way that it goes. */
  readonly kx: number;
  readonly kz: number;
  readonly k: number;
  /** The way it goes. */
  readonly x: number;
  readonly z: number;
  readonly high: number;
  /** Radians a second. Long waves are the faster ones, as on any sea. */
  readonly turn: number;
  readonly from: number;
}
export const TRAINS: readonly Train[] = seas.map(({ long, high, off, from }) => {
  const k = (2 * PI) / long;
  const [x, z] = [sin(BEARING + off), -cos(BEARING + off)];
  return { kx: k * x, kz: k * z, k, x, z, high, turn: sqrt(GRAVITY * k), from };
});
/** The way that the sea as a whole is going, on XZ. */
export const SEAWARD: Vec2 = [sin(BEARING), -cos(BEARING)];

/** How much steeper a wave is in front than behind, and how much more so as it comes on a shoal. */
export const LEAN = 0.5;
export const SURF_LEAN = 0.35;
/** What that adds to the middle of a wave. It is taken off again, so the sea stays at its level. */
export const LEAN_MEAN = 0.116;
/** Crests are sharper than troughs. */
export const SHARP = 0.13;
/** The middle of the square of all trains together. */
export const SPREAD = seas.reduce((sum, { high }) => sum + (high * high) / 2, 0);
/** How far a crest has to stand out among the others to break, and how much sooner on a shoal. */
export const BREAKS: Vec2 = [0.95, 1.7];
export const SURF_BREAKS = 1.1;
/** Height of the whole sea, as a share of a full storm, from which its crests break at all. */
export const BREAKING: Vec2 = [0.2, 0.65];

/** Metres down to which all of a wave's height counts as depth, and at which none of it does. */
const PRESSES: Vec2 = [4, 14];
/** Metres down at which nothing of a storm is left. */
export const STILL_WATER = 16;
/** Metres a second at the top of a breaking wave: onwards, and down. */
const THROW = 5.2;
const PLUNGE = 2.6;
/** Metres down by which most of that is gone. */
const FROTH = 1.1;
/** What the sea carries along for good, in metres a second, and metres down by which most is gone. */
const DRIFT = 0.1;
const DRIFTS = 3;

/** How rough the sea has to be for any waves: more than in a shower. */
const RISES = 0.26;
/** How high the sea stands for how rough it is: nothing in fair weather, and nothing in rain. */
export const heightOf = (rough: number): number =>
  max(0, min(1, (rough - RISES) / (1 - RISES))) ** 1.35;

/** Where waves get to: a chart of the whole sea, made by tools/terrain/open-sea.ts. */
export interface OpenSea {
  /** For each point, how much of their height is left, and how much they break. Up to 255 each. */
  readonly points: Uint8Array<ArrayBuffer>;
  readonly size: number;
}
/** Its corner, and metres from point to point. */
export const CHART = { min: -768, pitch: 4, size: 384 } as const;

export class Waves implements SeaWaves {
  height = 0;
  /** Where each train has got to, in radians. */
  readonly phases = new Float64Array(TRAINS.length);
  /** Something wide and heavy that the sea is calmer round: its middle, and metres to either edge. */
  readonly lee: { x: number; z: number; inner: number; outer: number } = {
    x: 0,
    z: 0,
    inner: 0,
    outer: 0,
  };
  chart: OpenSea | null = null;
  private reach = 0;
  private surf = 0;
  private readonly here = { rise: 0, rate: 0, slope: [0, 0] as [number, number], breaks: 0 };

  /** `height` is a share of a full storm. */
  set(height: number, seconds: number): void {
    this.height = this.chart && height > 0.004 ? height : 0;
    TRAINS.forEach(({ turn, from }, i) => {
      this.phases[i] = (from - turn * seconds) % (2 * PI);
    });
  }

  /** Reads the chart as the graphics card does, between its points. */
  private look(x: number, z: number): void {
    this.reach = this.surf = 0;
    if (!this.chart) return;
    const { points, size } = this.chart;
    const last = size - 1;
    const u = max(0, min(last, (x - CHART.min) / CHART.pitch - 0.5));
    const v = max(0, min(last, (z - CHART.min) / CHART.pitch - 0.5));
    const [i, j] = [min(last - 1, Math.floor(u)), min(last - 1, Math.floor(v))];
    const [s, t] = [u - i, v - j];
    const at = 2 * (j * size + i);
    const under = 2 * size;
    const read = (n: number) =>
      (((points[n] ?? 0) * (1 - s) + (points[n + 2] ?? 0) * s) * (1 - t) +
        ((points[n + under] ?? 0) * (1 - s) + (points[n + under + 2] ?? 0) * s) * t) /
      255;
    this.reach = read(at);
    this.surf = read(at + 1);
    const { lee } = this;
    if (lee.outer > 0)
      this.reach *= 0.2 + 0.8 * smooth(hypot(x - lee.x, z - lee.z), lee.inner, lee.outer);
  }

  /** Metres that the water stands over its level here, or under it. */
  rise(x: number, z: number): number {
    return this.at(x, z).rise;
  }

  /** The surface here. The answer is written over by the next call. */
  at(x: number, z: number): WaveAt {
    const { here, phases } = this;
    here.rise = here.rate = here.breaks = here.slope[0] = here.slope[1] = 0;
    if (!this.height) return here;
    this.look(x, z);
    const share = this.height * this.reach;
    if (share < 0.002) return here;
    const lean = LEAN + SURF_LEAN * this.surf;
    let [sum, rate, sx, sz] = [0, 0, 0, 0];
    for (let i = 0; i < TRAINS.length; i++) {
      const train = TRAINS[i];
      if (!train) continue;
      const t = train.kx * x + train.kz * z + (phases[i] ?? 0);
      const q = t + lean * (1 - cos(t));
      sum += train.high * (cos(q) - LEAN_MEAN);
      const falls = train.high * sin(q) * (1 + lean * sin(t));
      rate += falls * train.turn;
      sx -= falls * train.kx;
      sz -= falls * train.kz;
    }
    const high = share * sum;
    const sharper = share * (1 + 2 * SHARP * high);
    here.rise = high + SHARP * (high * high - share * share * SPREAD);
    here.rate = rate * sharper;
    here.slope[0] = sx * sharper;
    here.slope[1] = sz * sharper;
    here.breaks =
      smooth(sum + SURF_BREAKS * this.surf, ...BREAKS) *
      smooth(this.height * max(this.reach, 0.7 * this.surf), ...BREAKING);
    return here;
  }

  /**
   * How the water moves at a point this far under the surface, in metres a second. It goes round
   * with every wave. A breaking crest throws whatever is in it onwards and then down, and the sea as
   * a whole drifts the way that the waves go. Returns how hard a crest is breaking here, from 0 to 1.
   */
  flow([x, , z]: Vec3, depth: number, out: [number, number, number]): number {
    out[0] = out[1] = out[2] = 0;
    const down = max(0, depth);
    const calm = 1 - smooth(down, 0.45 * STILL_WATER, STILL_WATER);
    if (!this.height || calm <= 0) return 0;
    const { rate, slope, breaks } = this.at(x, z);
    const { phases, reach, surf } = this;
    const share = this.height * reach;
    if (share < 0.002) return 0;
    const lean = LEAN + SURF_LEAN * surf;
    // At the surface it goes up and down exactly as the surface does.
    const top = exp(-down / 2);
    let up = 0;
    for (let i = 0; i < TRAINS.length; i++) {
      const train = TRAINS[i];
      if (!train) continue;
      const { kx, kz, k, high, turn } = train;
      const t = kx * x + kz * z + (phases[i] ?? 0);
      const q = t + lean * (1 - cos(t));
      const speed = calm * share * high * turn * exp(-k * down);
      // Without what a leaning wave adds to the middle, it would pull everybody down for good.
      const on = speed * (cos(q) - LEAN_MEAN);
      out[0] += train.x * on;
      out[2] += train.z * on;
      up += speed * sin(q) * (1 + lean * sin(t));
    }
    const [wx, wz] = SEAWARD;
    out[1] = up + (rate + slope[0] * out[0] + slope[1] * out[2] - up) * top * calm;
    const drift = DRIFT * share * exp(-down / DRIFTS);
    // Only the front of a crest falls. Behind it the water is on its way up again.
    const front = breaks * smooth(-(slope[0] * wx + slope[1] * wz), -0.08, 0.16);
    const thrown = front * exp(-down / FROTH);
    out[0] += wx * (drift + THROW * thrown);
    out[2] += wz * (drift + THROW * thrown);
    out[1] -= thrown * (PLUNGE + 0.75 * abs(out[1]));
    return thrown;
  }
}

/** How much of a wave's height presses on a point so many metres under still water. */
export const pressing = (depth: number): number => 1 - smooth(depth, ...PRESSES);
