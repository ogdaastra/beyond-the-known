/* eslint-disable @typescript-eslint/no-non-null-assertion -- every index here is inside its row, and this runs 375 times a second */
import { closeness, PARTS, REACH, WARMTH, warmth } from './closeness';

/** The directions that a pair of ears is known for: ten degrees round, fifteen up and down. */
export const ROUND = 36;
export const RINGS = 12;
export const LOWEST = -75;
const STEP = 15;
export const GRID = ROUND * RINGS;

/** Samples that a browser works out at a time. */
const BLOCK = 128;
/**
 * Blocks by which everything is late. What a sound is and where it comes from arrive by different ways,
 * and it must not begin where the one before it was.
 */
const WAITS = 2;
/** Seconds for something to get to where it is now. */
const FOLLOWS = 0.012;
/** So close, and it is there. */
const THERE = 0.0015;

/** Samples that are turned into tones at once. More of them where a second has more samples. */
export const windowFor = (rate: number): number => (rate > 50000 ? 512 : 256);

/**
 * Somebody's ears. For each direction and ear `tones` has the real parts and then the imaginary ones of
 * what gets there, and `apart` the samples by which the right ear hears it later than the left one.
 */
export interface Heard {
  readonly tones: Float32Array;
  readonly apart: Float32Array;
}

/** Turns samples into tones and back, in place. The way back is the same with both halves swapped. */
export class Tones {
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly swap: Uint16Array;

  constructor(readonly size: number) {
    const bits = Math.log2(size);
    this.cos = Float64Array.from({ length: size / 2 }, (_, i) =>
      Math.cos((2 * Math.PI * i) / size),
    );
    this.sin = Float64Array.from(
      { length: size / 2 },
      (_, i) => -Math.sin((2 * Math.PI * i) / size),
    );
    this.swap = Uint16Array.from({ length: size }, (_, i) => {
      let back = 0;
      for (let bit = 0; bit < bits; bit++) back |= ((i >> bit) & 1) << (bits - 1 - bit);
      return back;
    });
  }

  run(re: Float32Array, im: Float32Array): void {
    const { size, cos, sin, swap } = this;
    for (let i = 0; i < size; i++) {
      const j = swap[i]!;
      if (j <= i) continue;
      const a = re[i]!;
      const b = im[i]!;
      re[i] = re[j]!;
      im[i] = im[j]!;
      re[j] = a;
      im[j] = b;
    }
    // In the first two rounds there is nothing to turn, or a quarter.
    for (let i = 0; i < size; i += 4) {
      const ar = re[i]! + re[i + 1]!;
      const ai = im[i]! + im[i + 1]!;
      const br = re[i]! - re[i + 1]!;
      const bi = im[i]! - im[i + 1]!;
      const cr = re[i + 2]! + re[i + 3]!;
      const ci = im[i + 2]! + im[i + 3]!;
      const dr = re[i + 2]! - re[i + 3]!;
      const di = im[i + 2]! - im[i + 3]!;
      re[i] = ar + cr;
      im[i] = ai + ci;
      re[i + 1] = br + di;
      im[i + 1] = bi - dr;
      re[i + 2] = ar - cr;
      im[i + 2] = ai - ci;
      re[i + 3] = br - di;
      im[i + 3] = bi + dr;
    }
    for (let half = 4; half < size; half *= 2) {
      const stride = size / (2 * half);
      for (let k = 0; k < half; k++) {
        const c = cos[k * stride]!;
        const s = sin[k * stride]!;
        for (let i = k; i < size; i += 2 * half) {
          const j = i + half;
          const x = re[j]!;
          const y = im[j]!;
          const a = x * c - y * s;
          const b = x * s + y * c;
          re[j] = re[i]! - a;
          im[j] = im[i]! - b;
          re[i] = re[i]! + a;
          im[i] = im[i]! + b;
        }
      }
    }
  }
}

interface Seat {
  /** What came in last, the oldest first. */
  readonly past: Float32Array;
  /** The part of it that is heard now. */
  readonly recent: Float32Array;
  /** Samples of silence at the end of that. */
  silent: number;
  out: number;
  /** Where it is, where it is going, and how many metres off it is. */
  readonly at: [number, number, number, number];
  readonly to: [number, number, number, number];
  /** Blocks until it can be heard. Before that it can still be put anywhere. */
  begins: number;
  still: boolean;
  /** In this block it is heard from `tones` first and from `next` in the end. */
  moves: boolean;
  /** What both ears make of it from there: left and right, and of each the real and the imaginary parts. */
  tones: Float32Array;
  next: Float32Array;
}

/** What is said about a seat: which, whether somebody new sits on it, where it is heard, and from where. */
export const WORDS = 7;

/**
 * Lets many sounds at once be heard through one pair of real ears. Each is turned into tones once, and
 * all that is heard in one group of the mix is turned back together, so that one more costs very little.
 * A sound that moves is heard from where it was and from where it is, and goes over from one to the
 * other within every block. So nothing ever steps, and nothing crackles.
 */
export class EarBench {
  private readonly size: number;
  private readonly bins: number;
  private readonly keep: number;
  private readonly tones: Tones;
  private readonly seats: Seat[] = [];
  private heard: Heard | null = null;
  private turn = 0;
  private readonly re: Float32Array;
  private readonly im: Float32Array;
  /** Sums for each group: what stays, what goes and what comes. */
  private readonly sums: Float32Array[][] = [];
  private readonly used: boolean[][] = [];
  /** What is left over a bend of one pole, for the sounds that are close. */
  private readonly high: readonly [Float32Array, Float32Array];
  private readonly low: readonly [Float32Array, Float32Array];
  private readonly follows: number;

  constructor(
    rate: number,
    seats: number,
    private readonly groups: number,
  ) {
    const size = (this.size = windowFor(rate));
    const bins = (this.bins = size / 2 + 1);
    this.keep = size + WAITS * BLOCK;
    this.tones = new Tones(size);
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
    this.follows = 1 - Math.exp((-2 * BLOCK) / rate / FOLLOWS);
    for (let i = 0; i < seats; i++) {
      const past = new Float32Array(this.keep);
      this.seats.push({
        ...{ past, recent: past.subarray(0, size), silent: this.keep, out: 0 },
        ...{ at: [0, 0, -1, 9], to: [0, 0, -1, 9], begins: WAITS, still: false, moves: false },
        ...{ tones: new Float32Array(4 * bins), next: new Float32Array(4 * bins) },
      });
    }
    for (let i = 0; i < groups; i++) {
      this.sums.push([0, 1, 2].map(() => new Float32Array(4 * bins)));
      this.used.push([false, false, false]);
    }
    const pass = (hertz: number) => {
      const left = Math.exp((-2 * Math.PI * hertz) / rate);
      const [re, im] = [new Float32Array(bins), new Float32Array(bins)];
      for (let k = 0; k < bins; k++) {
        const turn = (2 * Math.PI * k) / size;
        const [a, b] = [1 - left * Math.cos(turn), left * Math.sin(turn)];
        const over = (1 - left) / (a * a + b * b);
        re[k] = a * over;
        im[k] = -b * over;
      }
      return [re, im] as const;
    };
    this.low = pass(WARMTH);
    const [re, im] = pass(PARTS);
    this.high = [re.map((n) => 1 - n), im.map((n) => -n)];
  }

  wear(heard: Heard): void {
    this.heard = heard;
    for (const seat of this.seats) seat.still = false;
  }

  /** Some seats, `WORDS` numbers for each. */
  tell(words: Float32Array): void {
    for (let i = 0; i + WORDS <= words.length; i += WORDS) {
      const seat = this.seats[words[i]!];
      if (!seat) continue;
      if (words[i + 1]) {
        seat.past.fill(0);
        seat.silent = this.keep;
        seat.begins = WAITS;
      }
      seat.out = words[i + 2]!;
      for (let k = 0; k < 4; k++) seat.to[k] = words[i + 3 + k]!;
      seat.still = false;
    }
  }

  process(
    inputs: readonly (readonly Float32Array[])[],
    outputs: readonly (readonly Float32Array[])[],
  ): void {
    if (!this.heard) return;
    this.turn ^= 1;
    let first: Seat | null = null;
    for (let i = 0; i < this.seats.length; i++) {
      const seat = this.seats[i]!;
      if (!this.listen(seat, inputs[i]?.[0])) continue;
      this.move(seat, i);
      if (first) {
        this.pair(first, seat);
        first = null;
      } else first = seat;
    }
    if (first) this.pair(first, null);
    for (let group = 0; group < this.groups; group++) this.give(group, outputs[group]);
  }

  /** Takes in one more block. False if there is nothing in it, nor in what came before. */
  private listen(seat: Seat, block: Float32Array | undefined): boolean {
    const { past } = seat;
    let loud = false;
    if (block) for (let i = 0; i < BLOCK && !loud; i++) loud = block[i] !== 0;
    if (!loud && seat.silent >= this.keep) return false;
    past.copyWithin(0, BLOCK);
    if (loud && block) {
      past.set(block, this.keep - BLOCK);
      if (seat.silent >= this.keep) seat.begins = WAITS;
      seat.silent = 0;
    } else {
      past.fill(0, this.keep - BLOCK);
      seat.silent += BLOCK;
    }
    return true;
  }

  private move(seat: Seat, index: number): void {
    const { at, to } = seat;
    if (seat.begins) seat.begins--;
    if (seat.still && !seat.begins) return;
    if (seat.begins) {
      for (let k = 0; k < 4; k++) at[k] = to[k]!;
      this.build(seat, seat.tones, true);
      seat.still = true;
      return;
    }
    // Every other time is often enough, for one half of them and then for the other.
    if ((this.turn + index) & 1) return;
    let off = 0;
    for (let k = 0; k < 4; k++) {
      const by = to[k]! - at[k]!;
      off = Math.max(off, Math.abs(by));
      at[k] = at[k]! + by * this.follows;
    }
    seat.still = off < THERE;
    if (seat.still) for (let k = 0; k < 4; k++) at[k] = to[k]!;
    this.build(seat, seat.next, seat.still);
    seat.moves = true;
  }

  /**
   * What both ears make of a sound from there, between the four directions round it that are known. At
   * rest each ear is late by whole samples, because anything in between takes the edge off.
   */
  private build(seat: Seat, into: Float32Array, whole: boolean): void {
    const { heard, bins, size, high, low } = this;
    if (!heard) return;
    const [x, y, z, far] = seat.at;
    const long = Math.hypot(x, y, z) || 1;
    const round = ((Math.atan2(x, -z) / (2 * Math.PI)) * ROUND + ROUND) % ROUND || 0;
    const up = Math.max(
      0,
      Math.min(
        RINGS - 1,
        ((Math.asin(Math.max(-1, Math.min(1, y / long))) * 180) / Math.PI - LOWEST) / STEP,
      ),
    );
    const c = Math.floor(round) % ROUND;
    const r = Math.min(RINGS - 2, Math.floor(up));
    const along = round - Math.floor(round);
    const rise = up - r;
    const d = (c + 1) % ROUND;
    const [i0, i1, i2, i3] = [
      r * ROUND + c,
      r * ROUND + d,
      (r + 1) * ROUND + c,
      (r + 1) * ROUND + d,
    ];
    const w0 = (1 - rise) * (1 - along);
    const w1 = (1 - rise) * along;
    const w2 = rise * (1 - along);
    const w3 = rise * along;
    const { tones, apart } = heard;
    const each = 4 * bins;
    const [o0, o1, o2, o3] = [i0 * each, i1 * each, i2 * each, i3 * each];
    for (let k = 0; k < each; k++)
      into[k] =
        w0 * tones[o0 + k]! + w1 * tones[o1 + k]! + w2 * tones[o2 + k]! + w3 * tones[o3 + k]!;

    const later = apart[i0]! * w0 + apart[i1]! * w1 + apart[i2]! * w2 + apart[i3]! * w3;
    const close = far < REACH;
    const warm = close ? 10 ** (warmth(far) / 20) - 1 : 0;
    for (let ear = 0; ear < 2; ear++) {
      const right = ear === 1;
      const waits = Math.max(0, right ? later : -later);
      const late = whole ? Math.round(waits) : waits;
      const a = 2 * ear * bins;
      const b = a + bins;
      if (late) {
        // Being late is the same as every tone being turned by as much more as it is higher.
        const turn = (-2 * Math.PI * late) / size;
        const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
        let p = 1;
        let q = 0;
        for (let k = 0; k < bins; k++) {
          const re = into[a + k]!;
          const im = into[b + k]!;
          into[a + k] = re * p - im * q;
          into[b + k] = re * q + im * p;
          const next = p * cs - q * sn;
          q = p * sn + q * cs;
          p = next;
        }
        // The very highest tone has no other half to turn.
        into[b + bins - 1] = 0;
      }
      if (!close) continue;
      const bend = closeness(far, ((right ? 1 : -1) * x) / long);
      const level = 10 ** (bend.low / 20);
      const top = 10 ** ((bend.high - bend.low) / 20) - 1;
      for (let k = 0; k < bins; k++) {
        const p = level * (1 + top * high[0][k]! + warm * low[0][k]!);
        const q = level * (top * high[1][k]! + warm * low[1][k]!);
        const re = into[a + k]!;
        const im = into[b + k]!;
        into[a + k] = re * p - im * q;
        into[b + k] = re * q + im * p;
      }
    }
  }

  /** Two sounds are turned into tones for the price of one. */
  private pair(one: Seat, other: Seat | null): void {
    const { re, im, size } = this;
    re.set(one.recent);
    if (other) im.set(other.recent);
    else im.fill(0, 0, size);
    this.tones.run(re, im);
    this.add(one, false);
    if (other) this.add(other, true);
  }

  private add(seat: Seat, second: boolean): void {
    const sums = this.sums[seat.out];
    const used = this.used[seat.out];
    if (!sums || !used) return;
    if (!seat.moves) {
      this.through(seat.tones, sums[0]!, second);
      used[0] = true;
      return;
    }
    this.through(seat.tones, sums[1]!, second);
    this.through(seat.next, sums[2]!, second);
    used[1] = used[2] = true;
    const old = seat.tones;
    seat.tones = seat.next;
    seat.next = old;
    seat.moves = false;
  }

  /** What is heard of the first or the second sound of a pair through these tones. */
  private through(by: Float32Array, sum: Float32Array, second: boolean): void {
    const { re, im, size, bins } = this;
    for (let k = 0; k < bins; k++) {
      const m = k ? size - k : 0;
      const a = second ? im[k]! + im[m]! : re[k]! + re[m]!;
      const b = second ? re[m]! - re[k]! : im[k]! - im[m]!;
      const lr = by[k]!;
      const li = by[bins + k]!;
      const rr = by[2 * bins + k]!;
      const ri = by[3 * bins + k]!;
      sum[k] = sum[k]! + a * lr - b * li;
      sum[bins + k] = sum[bins + k]! + a * li + b * lr;
      sum[2 * bins + k] = sum[2 * bins + k]! + a * rr - b * ri;
      sum[3 * bins + k] = sum[3 * bins + k]! + a * ri + b * rr;
    }
  }

  /** Both ears of one group, turned back into samples in one go. */
  private give(group: number, output: readonly Float32Array[] | undefined): void {
    const used = this.used[group];
    const [left, right] = output ?? [];
    if (!used) return;
    const { re, im, size, bins } = this;
    for (let kind = 0; kind < 3; kind++) {
      const sum = this.sums[group]?.[kind];
      if (!used[kind] || !sum) continue;
      used[kind] = false;
      if (left && right) {
        // The left ear is the real part of it and the right ear the other. Swapped, for the way back.
        for (let k = 0; k < bins; k++) {
          const lr = sum[k]!;
          const li = sum[bins + k]!;
          const rr = sum[2 * bins + k]!;
          const ri = sum[3 * bins + k]!;
          im[k] = lr - ri;
          re[k] = li + rr;
          if (k === 0 || k === bins - 1) continue;
          im[size - k] = lr + ri;
          re[size - k] = rr - li;
        }
        this.tones.run(re, im);
        const from = size - BLOCK;
        const share = 0.5 / size;
        for (let i = 0; i < BLOCK; i++) {
          const on = kind === 0 ? share : (share * (kind === 1 ? BLOCK - i : i)) / BLOCK;
          left[i] = left[i]! + on * im[from + i]!;
          right[i] = right[i]! + on * re[from + i]!;
        }
      }
      sum.fill(0);
    }
  }
}
