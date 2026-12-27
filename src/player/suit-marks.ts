import { chance, clamp, mix, ramp } from './springs';

const { abs, atan2, ceil, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
const TAU = 2 * PI;

/** Every part of the suit that they can see for themselves. */
export const LIMBS = ['left-arm', 'right-arm', 'trunk', 'left-leg', 'right-leg'] as const;
export type Limb = (typeof LIMBS)[number];

/**
 * How a limb is laid out flat: once round it, and all of it from one end to the other. Along an arm
 * is counted from the middle of the palm to the shoulder, and along the rest downwards from the eyes
 * or the hip, in metres. `round` is how far it is round it.
 */
export interface Chart {
  readonly from: number;
  readonly to: number;
  readonly round: number;
}
const arm: Chart = { from: -0.2, to: 0.66, round: 0.24 };
const leg: Chart = { from: -0.88, to: 0.08, round: 0.34 };
export const charts: Readonly<Record<Limb, Chart>> = {
  'left-arm': arm,
  'right-arm': arm,
  trunk: { from: -0.88, to: -0.18, round: 0.95 },
  'left-leg': leg,
  'right-leg': leg,
};

/** Where things are on it, as a share of the way round and in metres along it. */
export interface Place {
  /** 0 is the inside of an arm and the palm, a quarter the side of the thumb, and half the back. */
  readonly turn: number;
  readonly along: number;
}

/** Squares round a limb and along it, for what covers it like a film. */
export const ROUND = 16;
export const LONG = 28;
/** What there is of each in a square: silt, salt and water, and how far scratches are washed out. */
const [SILT, SALT, WET, FADED] = [0, 1, 2, 3] as const;
type What = 0 | 1 | 2 | 3;
const EACH = 4;

/** Dots round a limb and along it, for what has cut into it. */
export const FINE = { round: 384, long: 896 } as const;

/**
 * What a mark comes from. A palm that slides over rock is only roughened, an arm that is dragged
 * past it is scored, teeth go in, and a shell shuts all the way round.
 */
export const KINDS = ['scuff', 'scrape', 'bite', 'clamp'] as const;
export type Kind = (typeof KINDS)[number];

/** Something that has cut into the suit. */
export interface Cut extends Place {
  readonly kind: Kind;
  readonly limb: Limb;
  /** Which way it runs: 0 is along the limb, and a quarter turn is round it. */
  readonly lean: number;
  /** Metres. */
  readonly long: number;
  /** From 0 to 1. Whatever is as deep as `KEEPS` does not wash out. */
  readonly deep: number;
  readonly seed: number;
  /** How much of it is still there, while it is washed. */
  left?: number;
}
export const KEEPS = 0.5;
/** More than this a suit does not show. The faintest of the old ones goes first. */
const MOST = 40;
/** Of those that never wash out, for the same reason. */
const SCARS = 16;

/** The weather, and whatever else gets at a suit in the open. */
export interface Air {
  /** How warm and how bright it is, from 0 to 1. */
  readonly sun: number;
  /** From 0 to 1, for somebody whom it reaches. */
  readonly rain: number;
}

const byte = (n: number) => round(clamp(n, 0, 1) * 255);

/** One limb: a film over it, and what has cut into it. */
export class Sheet {
  readonly film = new Uint8Array(ROUND * LONG * EACH);
  /** The same, without the steps that a byte goes in. */
  private readonly much = new Float32Array(ROUND * LONG * EACH);
  /** How close to the middle of a line each dot is, and how deep that line goes. */
  readonly fine = new Uint8Array(FINE.round * FINE.long * 2);
  readonly cuts: Cut[] = [];
  /** Those that are still to be drawn, or to be taken away again. One takes about a millisecond. */
  private readonly due: { readonly cut: Cut; readonly off: boolean }[] = [];
  /** They go up with every change, for whoever has a copy. */
  filmed = 1;
  scored = 1;

  constructor(readonly limb: Limb) {}

  private row(along: number): number {
    const { from, to } = charts[this.limb];
    return ((along - from) / (to - from)) * LONG - 0.5;
  }
  /** Metres along the limb of that row of squares. */
  along(row: number): number {
    const { from, to } = charts[this.limb];
    return from + ((row + 0.5) / LONG) * (to - from);
  }
  private get(row: number, turn: number, what: What): number {
    return this.much[(row * ROUND + turn) * EACH + what] ?? 0;
  }
  private set(row: number, turn: number, what: What, much: number): void {
    const i = row * ROUND + turn;
    this.much[i * EACH + what] = clamp(much, 0, 1);
    this.film[i * EACH + what] = byte(much);
  }

  /** Something soft comes off on it, and thins out towards `wide` metres from there. */
  smear({ turn, along }: Place, wide: number, much: number, most = 1): void {
    const { round: about, from, to } = charts[this.limb];
    const rows = (wide / (to - from)) * LONG;
    const middle = this.row(along);
    for (let r = max(0, floor(middle - rows)); r <= min(LONG - 1, ceil(middle + rows)); r++)
      for (let t = 0; t < ROUND; t++) {
        const off = (t + 0.5) / ROUND - turn;
        const side = (off - round(off)) * about;
        const far = hypot(side, this.along(r) - along) / wide;
        if (far >= 1) continue;
        const now = this.get(r, t, SILT);
        if (now < most) this.set(r, t, SILT, min(most, now + much * (1 - far * far)));
      }
    this.filmed++;
  }

  /**
   * It is in the water as far as `under` says, from 0 to 1 for that place on it. `rush` is how hard
   * the water goes past, which takes with it whatever is loose.
   */
  soak(dt: number, under: (along: number) => number, rush: number): void {
    const [melts, rinses] = [Math.exp(-dt / 5), 0.004 + 0.05 * rush];
    for (let r = 0; r < LONG; r++) {
      const deep = under(this.along(r));
      if (deep <= 0) continue;
      for (let t = 0; t < ROUND; t++) {
        this.set(r, t, WET, max(this.get(r, t, WET), deep));
        this.set(r, t, SALT, this.get(r, t, SALT) * melts);
        // What has got into the cloth stays there.
        const silt = this.get(r, t, SILT);
        const stays = 0.34 * min(1, silt * 2);
        if (silt > stays) this.set(r, t, SILT, max(stays, silt - rinses * dt * silt));
      }
    }
    this.filmed++;
  }

  /**
   * It dries, from the shoulders down and in patches, and the sea leaves its salt behind. `brine` is
   * how much of the water in it is sea. Returns how wet it still is.
   */
  dry(dt: number, { sun, rain }: Air, brine: number): number {
    let sum = 0;
    let before = 0;
    const { limb } = this;
    const upright = limb !== 'left-arm' && limb !== 'right-arm';
    for (let r = 0; r < LONG; r++)
      for (let t = 0; t < ROUND; t++) {
        let wet = this.get(r, t, WET);
        before += wet;
        if (rain > 0.02) {
          wet = min(1, wet + rain * dt * 0.06);
          for (const what of [SALT, SILT] as const) {
            const now = this.get(r, t, what);
            if (now > 0) this.set(r, t, what, now * Math.exp((-dt * rain) / (what ? 25 : 70)));
          }
          this.set(r, t, WET, wet);
        } else if (wet > 0) {
          const luck = 0.6 + 0.8 * chance(r * ROUND + t, 11);
          // Water runs down it, so the lowest part is wet for longest.
          const high = upright ? 0.55 + (0.9 * r) / LONG : 0.6 + 0.8 * abs((2 * r) / LONG - 0.9);
          const gone = min(wet, dt * (0.006 + 0.016 * sun) * luck * high);
          this.set(r, t, WET, wet - gone);
          const salt = this.get(r, t, SALT);
          // It dries out where the last of the water was, and that is where the most of it is left.
          if (brine > 0)
            this.set(r, t, SALT, salt + gone * brine * (0.2 + 0.3 * (1 - wet)) * (1.1 - salt));
          wet -= gone;
        }
        sum += wet;
      }
    if (before > 0 || rain > 0.02) this.filmed++;
    return sum / (ROUND * LONG);
  }

  /**
   * Fresh water runs over it, `wide` metres to either side of there. Takes away as much as there is
   * time for, and returns how much silt came off, for the colour of what runs down. `turn` is the
   * side that it comes from. What is on the other one hardly gets any of it.
   */
  rinse(along: number, wide: number, much: number, turn: number | null = null): number {
    const gets = (from: number) =>
      turn === null ? 1 : 0.12 + 0.88 * max(0, min(1, 0.3 + cos((from - turn) * TAU))) ** 1.5;
    let off = 0;
    let all = 0;
    for (let r = 0; r < LONG; r++) {
      const near = 1 - abs(this.along(r) - along) / wide;
      if (near <= 0) continue;
      const water = min(1, much * min(1, near * 2));
      for (let t = 0; t < ROUND; t++) {
        const stays = 1 - water * gets((t + 0.5) / ROUND);
        const silt = this.get(r, t, SILT);
        off += silt * (1 - stays);
        all++;
        // The last of it goes too, and does not only get less and less.
        for (const what of [SILT, SALT] as const) {
          const now = this.get(r, t, what) * stays;
          this.set(r, t, what, now < 0.02 ? 0 : now);
        }
        this.set(r, t, WET, max(this.get(r, t, WET), min(1, 1.4 * near)));
        this.set(r, t, FADED, this.get(r, t, FADED) + 1 - stays);
      }
    }
    this.filmed++;
    for (const cut of [...this.cuts]) {
      if (cut.deep >= KEEPS || abs(cut.along - along) > wide) continue;
      cut.left = (cut.left ?? 1) - much * gets(cut.turn);
      if (cut.left <= 0) this.lose(cut);
    }
    return all ? off / all : 0;
  }

  /** How much there is on the whole of it on average, from 0 to 1. */
  share(what: 'silt' | 'salt'): number {
    let sum = 0;
    const n = what === 'silt' ? SILT : SALT;
    for (let i = n; i < this.much.length; i += EACH) sum += this.much[i] ?? 0;
    return sum / (ROUND * LONG);
  }
  /** How wet, dirty or salty it is at one place. */
  at({ turn, along }: Place): {
    readonly silt: number;
    readonly salt: number;
    readonly wet: number;
  } {
    const row = clamp(round(this.row(along)), 0, LONG - 1);
    const t = floor((((turn % 1) + 1) % 1) * ROUND);
    return {
      silt: this.get(row, t, SILT),
      salt: this.get(row, t, SALT),
      wet: this.get(row, t, WET),
    };
  }

  cut(one: Cut): void {
    this.cuts.push(one);
    this.due.push({ cut: one, off: false });
    // A new one on a sleeve that has been washed is not washed out.
    const [middle, wide] = [this.row(one.along), 0.12];
    const { from, to, round: about } = charts[this.limb];
    const rows = (wide / (to - from)) * LONG;
    for (let r = max(0, floor(middle - rows)); r <= min(LONG - 1, ceil(middle + rows)); r++)
      for (let t = 0; t < ROUND; t++) {
        const off = (t + 0.5) / ROUND - one.turn;
        if (abs(off - round(off)) * about < wide) this.set(r, t, FADED, 0);
      }
    this.filmed++;
  }
  /** It is not there any more. */
  lose(one: Cut): void {
    this.cuts.splice(this.cuts.indexOf(one), 1);
    this.due.push({ cut: one, off: true });
  }

  /** Draw the next one of them, or all of them at once. Says whether there was any. */
  draw(all = false): boolean {
    const any = this.due.length > 0;
    for (let next = this.due.shift(); next; next = all ? this.due.shift() : undefined) {
      engrave(this.fine, next.cut, next.off);
      this.scored++;
    }
    return any;
  }

  clear(): void {
    this.film.fill(0);
    this.much.fill(0);
    this.fine.fill(0);
    this.cuts.length = this.due.length = 0;
    this.filmed++;
    this.scored++;
  }

  /** Silt and salt, four squares in one, a figure from 0 to 15 for each. Null when it is clean. */
  pack(): string | null {
    let any = false;
    let text = '';
    for (let r = 0; r < LONG; r += 2)
      for (let t = 0; t < ROUND; t += 2)
        for (const what of [SILT, SALT] as const) {
          const mean =
            (this.get(r, t, what) +
              this.get(r, t + 1, what) +
              this.get(r + 1, t, what) +
              this.get(r + 1, t + 1, what)) /
            4;
          const n = round(mean * 15);
          any ||= n > 0;
          text += n.toString(16);
        }
    return any ? text : null;
  }
  unpack(text: string): void {
    for (let r = 0; r < LONG; r++)
      for (let t = 0; t < ROUND; t++)
        for (const what of [SILT, SALT] as const) {
          const i = (floor(r / 2) * (ROUND / 2) + floor(t / 2)) * 2 + what;
          this.set(r, t, what, parseInt(text[i] ?? '0', 16) / 15);
        }
    this.filmed++;
  }
}
/** Figures in the text for one limb. */
export const PACKED = (ROUND / 2) * (LONG / 2) * 2;

/** One line that gets thinner towards its ends, with an edge that is not quite clean. */
function line(
  fine: Uint8Array,
  chart: Chart,
  from: readonly [turn: number, along: number],
  to: readonly [turn: number, along: number],
  bow: number,
  wide: number,
  deep: number,
  seed: number,
  off: boolean,
): void {
  const { round: about, from: start, to: end } = chart;
  const [dx, dy] = [(to[0] - from[0]) * about, to[1] - from[1]];
  const long = hypot(dx, dy) || 1e-6;
  const steps = max(2, ceil(long / 0.0009));
  // Wider than it looks, so that it can be drawn with a sharp edge from few dots.
  const reach = 0.0011 + wide * 2;
  const [across, down] = [(reach / about) * FINE.round, (reach / (end - start)) * FINE.long];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bent = bow * sin(t * PI) + 0.0002 * sin(t * 17 + seed * 9);
    const x = from[0] + ((dx * t - (dy / long) * bent) / about || 0);
    const y = from[1] + dy * t + (dx / long) * bent;
    const [cx, cy] = [x * FINE.round, ((y - start) / (end - start)) * FINE.long];
    // It goes in at once, and comes out slowly. Here and there it skips.
    const taper = min(1, t * 9) * sqrt(max(0, 1 - t ** 3));
    const skips = chance(floor(t * long * 160), seed * 100) < 0.12 ? 0.45 : 1;
    const full = taper * skips;
    if (full <= 0.05) continue;
    for (let v = floor(cy - down); v <= ceil(cy + down); v++) {
      if (v < 0 || v >= FINE.long) continue;
      for (let u = floor(cx - across); u <= ceil(cx + across); u++) {
        const far = hypot((u + 0.5 - cx) / across, (v + 0.5 - cy) / down);
        if (far >= 1) continue;
        const at = (v * FINE.round + (((u % FINE.round) + FINE.round) % FINE.round)) * 2;
        if (off) {
          fine[at] = fine[at + 1] = 0;
          continue;
        }
        const near = byte(full * (1 - far));
        if (near <= (fine[at] ?? 0)) continue;
        fine[at] = near;
        fine[at + 1] = byte(deep);
      }
    }
  }
}

/** What a cut looks like, always the same from the same numbers. `off` takes it away again. */
function engrave(fine: Uint8Array, cut: Cut, off: boolean): void {
  const { kind, limb, turn, along, lean, long, seed, deep } = cut;
  const chart = charts[limb];
  // Of one that never washes out, no line does.
  const sinks = (share: number) => (deep >= KEEPS ? mix(KEEPS, deep, share) : deep * share);
  const luck = (n: number) => chance(n, seed * 255 + 3);
  const [s, c] = [sin(lean), cos(lean)];
  /** From metres along it and across it to a place on the limb. */
  const put = (far: number, side: number): readonly [number, number] => [
    turn + (far * s + side * c) / chart.round,
    along + far * c - side * s,
  ];
  switch (kind) {
    case 'scuff':
    case 'scrape': {
      const scrape = kind === 'scrape';
      const many = scrape ? 3 + floor(luck(1) * 3) : 7 + floor(luck(1) * 6);
      const spread = scrape ? 0.02 : 0.026;
      for (let i = 0; i < many; i++) {
        const side = ((i + 0.7 * luck(10 + i)) / many - 0.5) * spread;
        const share = 0.35 + 0.65 * luck(30 + i);
        const starts = (luck(50 + i) - 0.5) * 0.35 * long;
        // One or two of them went in, and the others only ran along with those.
        const strong = i === floor(many / 2) ? 1 : 0.35 + 0.5 * luck(70 + i);
        line(
          fine,
          chart,
          put(starts - 0.5 * long * share, side),
          put(starts + 0.5 * long * share, side + (luck(90 + i) - 0.5) * 0.006),
          (luck(110) - 0.5) * 0.1 * long,
          scrape ? 0.0004 + 0.0007 * strong : 0.0003,
          sinks(strong),
          seed + i,
          off,
        );
      }
      return;
    }
    case 'bite': {
      // Two rows of teeth, bent towards each other, and each tooth has torn a little.
      for (const row of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const t = (i + 0.5) / 6 - 0.5 + (luck(i + 7 * row) - 0.5) * 0.05;
          const far = t * long;
          const side = row * (0.019 - 0.05 * t * t * (long / 0.08));
          const tear = 0.006 + 0.009 * luck(20 + i + 9 * row);
          line(
            fine,
            chart,
            put(far, side),
            put(far + 0.003 * row, side + row * tear),
            0,
            0.0011 + 0.0006 * luck(40 + i),
            sinks(0.7 + 0.3 * luck(60 + i + row)),
            seed + i,
            off,
          );
        }
      return;
    }
    case 'clamp': {
      // The edge of a shell is wavy, and its two halves meet.
      for (const row of [0, 1])
        for (let i = 0; i < 19; i++) {
          const t = i / 19 + 0.016 * luck(i);
          const wave = 0.004 * sin(t * TAU * 5 + row * PI) + (row - 0.5) * 0.011;
          line(
            fine,
            chart,
            [turn + t, along + wave],
            [turn + t + 0.05, along + wave + 0.004 * (luck(30 + i) - 0.5)],
            0.0008,
            0.001,
            sinks(0.5 + 0.5 * luck(60 + i + row * 20)),
            seed + i,
            off,
          );
        }
    }
  }
}

/** The colour of what a suit picks up, before it has ever picked anything up. */
const PLAIN = 0x9a8a68;

/** Everything that one suit still shows of where it has been. */
export class SuitMarks {
  readonly sheets: Readonly<Record<Limb, Sheet>> = {
    'left-arm': new Sheet('left-arm'),
    'right-arm': new Sheet('right-arm'),
    trunk: new Sheet('trunk'),
    'left-leg': new Sheet('left-leg'),
    'right-leg': new Sheet('right-leg'),
  };
  /** How much of the water in it is sea, from 0 to 1. */
  brine = 0;
  wet = 0;
  /** What colour the silt on it is: red, green and blue from 0 to 1. */
  readonly earth: [number, number, number] = [0, 0, 0];

  constructor() {
    this.stain(PLAIN, 1);
  }

  private get all(): readonly Sheet[] {
    return LIMBS.map((limb) => this.sheets[limb]);
  }

  /** The ground here has that colour, and so much of what is on them comes from it. */
  stain(tint: number, share: number): void {
    for (const i of [0, 1, 2] as const)
      this.earth[i] += (((tint >> (16 - 8 * i)) & 255) / 255 - this.earth[i]) * share;
  }

  /** Something has cut into it. What nobody would miss makes room for it. */
  cut(fresh: Cut): void {
    const { all } = this;
    // It looks the same now as it will once it has been saved.
    const one = unpackCut(packCut(fresh));
    this.sheets[one.limb].cut(one);
    const faintest = (among: readonly Cut[]) =>
      among.reduce<Cut | null>((a, b) => (!a || b.deep < a.deep ? b : a), null);
    const cuts = all.flatMap(({ cuts: some }) => some).filter((other) => other !== one);
    const scars = cuts.filter(({ deep }) => deep >= KEEPS);
    const out =
      one.deep >= KEEPS && scars.length >= SCARS
        ? faintest(scars)
        : cuts.length >= MOST
          ? faintest(cuts)
          : null;
    if (!out) return;
    this.sheets[out.limb].lose(out);
  }

  soak(dt: number, under: (limb: Limb, along: number) => number, rush: number): void {
    for (const sheet of this.all) sheet.soak(dt, (along) => under(sheet.limb, along), rush);
    this.brine += (1 - this.brine) * (1 - Math.exp(-dt / 3));
    this.wet = 1;
  }
  dry(dt: number, air: Air): void {
    if (this.wet <= 0 && air.rain <= 0.02) return;
    if (air.rain > 0.02) this.brine *= Math.exp((-dt * air.rain) / 20);
    let wet = 0;
    for (const sheet of this.all) wet = max(wet, sheet.dry(dt, air, this.brine));
    this.wet = wet < 0.002 ? 0 : wet;
  }

  /** Draw what has not been drawn yet: one thing at a time, or all of it at once. */
  draw(all = false): void {
    for (const sheet of this.all) if (sheet.draw(all) && !all) return;
  }

  clear(): void {
    for (const sheet of this.all) sheet.clear();
    this.brine = this.wet = 0;
    this.stain(PLAIN, 1);
  }

  capture(): MarksSave | null {
    const film: Partial<Record<Limb, string>> = {};
    for (const sheet of this.all) {
      const text = sheet.pack();
      if (text) film[sheet.limb] = text;
    }
    const cuts = this.all.flatMap(({ cuts: some }) => some.map(packCut));
    if (!cuts.length && !Object.keys(film).length) return null;
    const earth = this.earth.reduce((sum, part) => sum * 256 + byte(part), 0);
    return { earth, film, cuts };
  }
  restore({ earth, film, cuts }: MarksSave): void {
    this.clear();
    this.stain(earth, 1);
    for (const sheet of this.all) {
      const text = film[sheet.limb];
      if (text) sheet.unpack(text);
    }
    for (const packed of cuts) {
      const cut = unpackCut(packed);
      this.sheets[cut.limb].cut(cut);
    }
  }
}

/** Whole numbers from 0 to 255: kind and limb, place, lean, length, depth and seed. */
export type PackedCut = readonly number[];
export interface MarksSave {
  readonly earth: number;
  readonly film: Readonly<Partial<Record<Limb, string>>>;
  readonly cuts: readonly PackedCut[];
}
export const CUT_LONG = 7;
/** The longest that a mark can be, in metres. */
const LONGEST = 0.255;

function packCut({ kind, limb, turn, along, lean, long, deep, seed }: Cut): PackedCut {
  const { from, to } = charts[limb];
  return [
    KINDS.indexOf(kind) * LIMBS.length + LIMBS.indexOf(limb),
    byte(((turn % 1) + 1) % 1),
    byte((along - from) / (to - from)),
    byte((((lean / PI) % 1) + 1) % 1),
    byte(long / LONGEST),
    byte(deep),
    byte(seed),
  ];
}
function unpackCut(packed: PackedCut): Cut {
  const [what = 0, turn = 0, along = 0, lean = 0, long = 0, deep = 0, seed = 0] = packed;
  const limb = LIMBS[what % LIMBS.length] ?? 'left-arm';
  const { from, to } = charts[limb];
  return {
    kind: KINDS[floor(what / LIMBS.length)] ?? 'scuff',
    limb,
    turn: turn / 255,
    along: from + (along / 255) * (to - from),
    lean: (lean / 255) * PI,
    long: (long / 255) * LONGEST,
    deep: deep / 255,
    seed: seed / 255,
  };
}

/** The way round a limb of a point beside its middle, as a share of a whole turn. */
export const turnOf = (x: number, y: number): number => (atan2(y, x) / TAU + 1) % 1;
/** From 0 to 1, for water that stands so high up on something. */
export const drowned = (level: number, high: number): number =>
  ramp(level, high - 0.02, high + 0.03);
