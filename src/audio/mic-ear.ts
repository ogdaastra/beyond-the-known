const { PI, abs, cos, exp, log10, max, min, round, sin } = Math;

/** Samples that are looked at together. At 48 kHz that is 43 ms. */
export const LOOK = 2048;
/** With as much silence behind them, so that what comes round again can be told from the edge. */
const SIZE = 2 * LOOK;
/** Pieces of a look, each short enough to see how suddenly something began. */
const PIECES = 8;

/** Hertz that count at all. Under it a desk rumbles and breath thumps on the microphone. */
const BAND = [150, 8000] as const;
/** Hertz that lips can whistle, and how much of all that is heard has to be that one note. */
const LIPS = [600, 4200] as const;
const PURE = 0.8;
/** A breath can be nearly one note as well, but it never repeats itself as a whistle does. */
const CLEAN = 0.85;
/** Hertz of a voice, from a low one to a scream, and how well it has to repeat itself. */
const VOICE = [75, 1300] as const;
const REPEATS = 0.55;

/** As quiet as any room is taken to be, in decibels under the loudest there is. */
const SILENCE = -64;
/** Decibels in a second by which a room may get louder without anybody meaning it. */
const CREEPS = 2.5;
/** Seconds to find out how loud the room is before anything counts. */
const SETTLES = 0.7;
/** Decibels over the room for a voice, a whistle, a thing that falls over, and anything at all. */
const OVER = { voice: 9, whistle: 9, knock: 21, scream: 28 } as const;
/** Decibels between a voice that is only just there and one that is as loud as it gets. */
const SPAN = 40;
/** Decibels by which a knock is louder than the moment before it. Breath is never that sudden. */
const SUDDEN = 14;
/** Seconds after that in which it may still get as loud as it will. */
const RINGS = 0.08;
/** Seconds that somebody has to go on for. A click or a creak that sounds like a voice does not. */
const GOES_ON = 0.13;
/** The same while keys are being pressed, some of which ring for a while. */
const OVER_KEYS = 0.3;
/** Seconds around a key or a button in which a click is only that. */
const KEYS = 0.3;

/** Seconds that the sound of the game may take from the computer to the microphone. */
const LATE = 0.4;
/** Hertz that a note may be off by and still be the one from the game, as a share. */
const SAME = 0.04;

/** Seconds of a whistle that is one, of a gap in it, and of the longest breath for one. */
const [SHORTEST, GAP, LONGEST] = [0.1, 0.1, 4];
/** Seconds from which one is long, and semitones that say up or down whatever its length. */
const LONG = 0.6;
const GLIDE = 3;

export type Heard = 'voice' | 'whistle' | 'knock';

/** The turns of a whole circle, worked out once. */
const COS = Float32Array.from({ length: SIZE / 2 }, (_, i) => cos((-2 * PI * i) / SIZE));
const SIN = Float32Array.from({ length: SIZE / 2 }, (_, i) => sin((-2 * PI * i) / SIZE));

/** The spectrum of SIZE numbers, in place. It runs in every other frame, so it is written for speed. */
function transform(re: Float32Array, im: Float32Array): void {
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i >= j) continue;
    const [r, m] = [re[i] ?? 0, im[i] ?? 0];
    re[i] = re[j] ?? 0;
    im[i] = im[j] ?? 0;
    re[j] = r;
    im[j] = m;
  }
  for (let half = 1; half < SIZE; half <<= 1) {
    const step = SIZE / (2 * half);
    for (let k = 0; k < half; k++) {
      const wr = COS[k * step] ?? 0;
      const wi = SIN[k * step] ?? 0;
      for (let a = k; a < SIZE; a += 2 * half) {
        const b = a + half;
        const br = re[b] ?? 0;
        const bi = im[b] ?? 0;
        const xr = br * wr - bi * wi;
        const xi = br * wi + bi * wr;
        const ar = re[a] ?? 0;
        const ai = im[a] ?? 0;
        re[a] = ar + xr;
        im[a] = ai + xi;
        re[b] = ar - xr;
        im[b] = ai - xi;
      }
    }
  }
}

const window = Float32Array.from({ length: LOOK }, (_, i) => 0.5 - 0.5 * cos((2 * PI * i) / LOOK));
/** What the window leaves of the loudness, and what turning it into a spectrum adds. */
const SCALE = 2 / (SIZE * LOOK * 0.375);
const loudness = (power: number) => 10 * log10(power + 1e-12);

/** What one look at a sound says. */
interface Look {
  /** In decibels, 0 being as loud as it goes. */
  level: number;
  /** The strongest note, and how much of everything it is, from 0 to 1. */
  hertz: number;
  pure: number;
  /** How well it repeats itself at the pitch of a voice, from 0 to 1. */
  voiced: number;
}

const re = new Float32Array(SIZE);
const im = new Float32Array(SIZE);

function look(samples: Float32Array, rate: number, voice: boolean): Look {
  im.fill(0);
  re.fill(0);
  for (let i = 0; i < LOOK; i++) re[i] = (samples[i] ?? 0) * (window[i] ?? 0);
  transform(re, im);
  const bin = rate / SIZE;
  const [low, high] = [round(BAND[0] / bin), min(SIZE / 2 - 1, round(BAND[1] / bin))];
  let [sum, best, top] = [0, 0, 0];
  for (let i = 0; i <= SIZE / 2; i++) {
    const inside = i >= low && i <= high;
    const power = inside ? (re[i] ?? 0) ** 2 + (im[i] ?? 0) ** 2 : 0;
    re[i] = power;
    if (i) re[SIZE - i] = power;
    sum += power;
    if (power > top) [top, best] = [power, i];
  }
  const wide = max(5, round(best * 0.06));
  let note = 0;
  for (let i = max(low, best - wide); i <= min(high, best + wide); i++) note += re[i] ?? 0;
  const seen: Look = {
    level: loudness(sum * SCALE),
    hertz: best * bin,
    pure: sum ? note / sum : 0,
    voiced: 0,
  };
  if (!voice || !sum) return seen;
  im.fill(0);
  transform(re, im);
  const all = re[0] ?? 1;
  const last = min(LOOK / 2, round(rate / VOICE[0]));
  // Everything is like itself a moment later. It counts once it has first been something else.
  let lag = 1;
  while (lag < last && (re[lag] ?? 0) > 0.25 * all) lag++;
  for (lag = max(lag, round(rate / VOICE[1])); lag < last; lag++) {
    // What has moved on has less of itself left to be compared with.
    const alike = (re[lag] ?? 0) / (all * (1 - lag / LOOK));
    if (alike > seen.voiced) seen.voiced = alike;
  }
  return seen;
}

/**
 * Tells a whistle, a voice and a thing that falls over from the room round somebody, their breath,
 * their keys, and the game itself coming out of their headphones. It is given the last moment of
 * sound again and again, and keeps nothing of it but a few numbers.
 */
export class MicEar {
  /** How loud it is now, from 0 to 1, whatever it is. For somebody who wants to see that it works. */
  level = 0;
  /** What is heard now, and how loud, from 0 to 1. */
  heard: Heard | null = null;
  loud = 0;
  /** More decibels for a microphone that hears little, or fewer. */
  lift = 0;
  /** What the room has, and what comes through from the game, both in decibels. */
  private room = 0;
  private leak = 0;
  private age = 0;
  private going = 0;
  private struck = -Infinity;
  /** What the game has just played, as it may still be on its way. */
  private readonly played: { at: number; level: number; hertz: number; pure: number }[] = [];
  private now = 0;
  private note: { from: number; to: number; first: number; last: number } | null = null;

  constructor(
    /** One whistle, once it is over: up or down. */
    private readonly whistled: (call: 'rising' | 'falling') => void,
  ) {}

  /** In the middle of a whistle, or only just after it. */
  get whistling(): boolean {
    return !!this.note && this.note.last - this.note.first >= SHORTEST;
  }

  reset(): void {
    this.level = this.loud = this.age = this.going = this.room = this.leak = 0;
    this.heard = this.note = null;
    this.struck = -Infinity;
    this.played.length = 0;
  }

  /**
   * `mic` and `game` are the last LOOK samples of each, `dt` the seconds since the last time, and
   * `key` the seconds since a key or a button went down or up.
   */
  hear(
    mic: Float32Array,
    game: Float32Array | null,
    rate: number,
    dt: number,
    key = Infinity,
  ): void {
    const now = (this.now += dt);
    const { level, hertz, pure, voiced } = look(mic, rate, true);
    const base = max(this.outside(level, dt), this.through(game, rate, level, dt));
    this.age += dt;
    const over = level - base;
    // Something has to be there at all. A silent room makes any whisper look large.
    const settled = this.age > SETTLES && level + this.lift > SILENCE + 6;
    this.level = this.age > SETTLES ? min(1, max(0, (over + this.lift - 3) / SPAN)) : 0;

    const from = this.played.some(
      (one) => one.pure > 0.12 && abs(one.hertz / hertz - 1) < SAME && one.level > level - 45,
    );
    const lips =
      settled &&
      pure > PURE &&
      voiced > CLEAN &&
      hertz > LIPS[0] &&
      hertz < LIPS[1] &&
      over + this.lift > OVER.whistle &&
      !from;
    this.follow(lips, hertz, now);

    // Whoever screams is hoarse, and has no pitch left. Nothing else is that loud for that long.
    const voice = voiced > REPEATS && over + this.lift > OVER.voice && !from;
    const speaks = settled && !lips && (voice || over + this.lift > OVER.scream);
    this.going = speaks ? min(0.5, this.going + dt) : max(0, this.going - 2 * dt);
    if (sudden(mic) > SUDDEN && key > KEYS) this.struck = now;
    const knocks =
      settled && !lips && over + this.lift > OVER.knock && now - this.struck < RINGS && key > KEYS;
    if (lips || this.whistling) this.heard = 'whistle';
    else if (speaks && this.going > (key > KEYS ? GOES_ON : OVER_KEYS)) this.heard = 'voice';
    else this.heard = knocks ? 'knock' : null;
    this.loud = this.heard ? this.level : 0;
  }

  /** How loud the room is by itself. It is as quiet as it ever gets between two sounds. */
  private outside(level: number, dt: number): number {
    if (this.age === 0) this.room = level;
    else if (level < this.room) this.room += (level - this.room) * (1 - exp(-dt / 0.12));
    else this.room += min(level - this.room, CREEPS * dt);
    return max(SILENCE, this.room);
  }

  /**
   * How loud the game would be in the microphone. Open headphones let some of it out. How much is found
   * out by itself: the microphone never hears less than that.
   */
  private through(game: Float32Array | null, rate: number, level: number, dt: number): number {
    const { played, now } = this;
    if (game) played.push({ at: now, ...look(game, rate, false) });
    while (played[0] && played[0].at < now - LATE) played.shift();
    let [most, least] = [-Infinity, Infinity];
    for (const one of played) {
      most = max(most, one.level);
      least = min(least, one.level);
    }
    if (most < -70) return -Infinity;
    // Only where nothing has just begun, since that may not have got there yet.
    const steady = most - least < 7 && most > -48;
    if (steady && level - most < this.leak)
      this.leak += (level - most - this.leak) * (1 - exp(-dt / 0.2));
    else if (steady) this.leak = min(6, this.leak + dt);
    return most + this.leak;
  }

  private follow(lips: boolean, hertz: number, now: number): void {
    const { note } = this;
    if (lips) {
      if (note) {
        note.last = now;
        note.to = hertz;
      } else this.note = { from: hertz, to: hertz, first: now, last: now };
    }
    if (!note) return;
    const long = note.last - note.first;
    if (now - note.last <= GAP && long < LONGEST) return;
    this.note = null;
    if (long < SHORTEST) return;
    const glide = 12 * Math.log2(note.to / note.from);
    const down = abs(glide) >= GLIDE ? glide < 0 : long >= LONG;
    this.whistled(down ? 'falling' : 'rising');
  }
}

/** By how many decibels the loudest piece of it stands over the quietest before that. */
function sudden(samples: Float32Array): number {
  const each = LOOK / PIECES;
  let [least, jump, before] = [Infinity, 0, samples[0] ?? 0];
  for (let piece = 0; piece < PIECES; piece++) {
    let sum = 0;
    for (let i = piece * each; i < (piece + 1) * each; i++) {
      // From one sample to the next, so that no rumble hides in it.
      const now = samples[i] ?? 0;
      sum += (now - before) ** 2;
      before = now;
    }
    const level = loudness(sum / each);
    jump = max(jump, level - least);
    least = min(least, level);
  }
  return jump;
}
