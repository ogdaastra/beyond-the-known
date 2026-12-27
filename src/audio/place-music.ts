import type { Presence } from '../contracts';
import { nearest, sound, type Orchestra, type Part, type Stand, type Tone } from './orchestra';

export type Stem = 'keys' | 'air';

/** What one place plays. Pitches are semitones above its root. */
interface Voice {
  /** In Hz, and always the note its wind or water already hums. */
  readonly root: number;
  /** Held notes, in the order they join as the place closes in. */
  readonly chord: readonly number[];
  /** Where those same notes slide to in turn, before they come home again. None where it never moves. */
  readonly turns?: readonly (readonly number[])[];
  /** Struck notes. A phrase walks up and down them by small steps. */
  readonly notes: readonly number[];
  /** Seconds of rest between phrases at the heart of the place. */
  readonly rest: number;
  /** Seconds a struck note rings. */
  readonly ring: number;
  /** Hz above which the held notes are dulled. */
  readonly bright: number;
  /** Speed of the two recordings, which also sets their key. The piano is in E minor. */
  readonly rate: number;
  /** Nobody ever plays the piano here. */
  readonly bare?: boolean;
  readonly level: number;
}

const voices: Record<string, Voice> = {
  // E minor, open and unhurried.
  arrival_basin: {
    root: 82.41,
    chord: [0, 7, 12, 19, 26],
    turns: [
      [-4, 3, 12, 19, 26],
      [-5, 3, 10, 19, 22],
      [-2, 5, 14, 17, 26],
    ],
    notes: [24, 27, 29, 31, 34, 36],
    rest: 11,
    ring: 4.5,
    bright: 1150,
    rate: 1,
    level: 0.8,
  },
  // C sharp minor, under glass.
  submerged_ruins: {
    root: 69.3,
    chord: [0, 7, 12, 15, 22],
    turns: [
      [-4, 3, 12, 19, 22],
      [-7, 5, 12, 15, 20],
      [-5, 7, 11, 14, 19],
    ],
    notes: [19, 22, 24, 27, 31, 34],
    rest: 9,
    ring: 7,
    bright: 780,
    rate: 0.841,
    level: 1,
  },
  // G sharp, with its own flat second and tritone leaning on it.
  drowned_expanse: {
    root: 51.91,
    chord: [0, 12, 7, 18, 25],
    turns: [
      [1, 13, 8, 20, 25],
      [-2, 10, 5, 17, 25],
      [6, 12, 13, 18, 24],
    ],
    notes: [12, 13, 18, 19, 24],
    rest: 14,
    ring: 9,
    bright: 520,
    rate: 0.63,
    bare: true,
    level: 1.25,
  },
  // B with no third, neither glad nor sorry, high and thin.
  silent_city: {
    root: 123.47,
    chord: [0, 7, 14, 19, 26],
    turns: [
      [2, 9, 14, 21, 26],
      [-5, 7, 12, 19, 24],
      [5, 12, 14, 21, 28],
    ],
    notes: [24, 26, 31, 34, 38, 43],
    rest: 7,
    ring: 8,
    bright: 2300,
    rate: 0.749,
    level: 0.85,
  },
  // F sharp and the note a hair above its fifth, which never quite settle with each other.
  the_fracture: {
    root: 92.5,
    chord: [0, 7, 13, 19, 25],
    turns: [
      [-1, 6, 13, 18, 25],
      [3, 10, 15, 22, 25],
      [1, 8, 13, 20, 24],
    ],
    notes: [19, 24, 25, 30, 31, 36],
    rest: 10,
    ring: 6,
    bright: 1500,
    rate: 1.122,
    level: 0.85,
  },
  // E again, lower, and this time with everything in it that was missing at the landing.
  the_hollow: {
    root: 41.2,
    chord: [0, 12, 19, 24, 28],
    turns: [
      [5, 12, 21, 24, 28],
      [9, 16, 21, 24, 28],
      [7, 14, 19, 23, 26],
    ],
    notes: [24, 28, 31, 35, 36, 40, 43],
    rest: 6,
    ring: 11,
    bright: 1700,
    rate: 1,
    level: 1.15,
  },
  // The four rooms under the trench go down through one low E: four times as high in the first of
  // them, then three, then two, and in the last there is only the note itself.
  sounding_fall: {
    root: 82.41,
    chord: [24, 12, 19, 31],
    turns: [
      [22, 10, 19, 31],
      [24, 12, 17, 29],
    ],
    notes: [24, 31, 36, 38, 43],
    rest: 13,
    ring: 8,
    bright: 1300,
    rate: 1,
    bare: true,
    level: 0.8,
  },
  sounding_wood: {
    root: 82.41,
    chord: [19, 12, 26, 22, 31],
    turns: [
      [17, 10, 26, 22, 29],
      [20, 8, 24, 27, 32],
    ],
    notes: [19, 22, 24, 26, 31, 34],
    rest: 9,
    ring: 7,
    bright: 900,
    rate: 0.749,
    bare: true,
    level: 0.95,
  },
  sounding_kilns: {
    root: 82.41,
    chord: [12, 0, 13, 18],
    turns: [
      [13, 1, 12, 19],
      [11, -1, 13, 17],
    ],
    notes: [12, 13, 18, 19, 24],
    rest: 16,
    ring: 5,
    bright: 520,
    rate: 0.63,
    bare: true,
    level: 1.1,
  },
  sounding_still: {
    root: 82.41,
    chord: [0],
    notes: [0],
    rest: 70,
    ring: 12,
    bright: 300,
    rate: 0.5,
    bare: true,
    level: 0.7,
  },
  // The same floor, once somebody has answered.
  sounding_answered: {
    root: 82.41,
    chord: [0, 12, 19, 24, 28],
    notes: [24, 28, 31, 36, 40],
    rest: 12,
    ring: 11,
    bright: 1200,
    rate: 1,
    level: 0.95,
  },
};

/**
 * How much faster or slower a piece in the key of the piano is played to be in the key of a place.
 * Whichever octave changes it least.
 */
export function tuning(region: string | null): number {
  const rate = (region === null ? undefined : voices[region]?.rate) ?? 1;
  return rate < 0.7 ? rate * 2 : rate;
}

/** Level of all of it together, under the wind and the sea. */
const FULL = 2.2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const pitch = (root: number, semitones: number) => root * 2 ** (semitones / 12);

/** How far each held note has come in. The root leads, and the last colours only the heart. */
export function heldNotes(weight: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => ease((weight - (0.66 * i) / count) / 0.42));
}

/**
 * What each held note keeps of itself as the world draws back. The highest go first and the lowest
 * last, so that for a while there is one note left on its own.
 */
export function leftOf(quiet: number, count: number): number[] {
  return Array.from(
    { length: count },
    (_, i) => 1 - ease((quiet - (0.42 * (count - 1 - i)) / Math.max(1, count - 1)) / 0.45),
  );
}

/** Whether a struck note sits well with the ones that are held: on one of them, or not right beside. */
export function agrees(note: number, held: readonly number[]): boolean {
  const apart = held.map((other) => (((note - other) % 12) + 12) % 12);
  return apart.includes(0) || !apart.some((step) => step === 1 || step === 11);
}

/** Seconds that a chord is held before it begins to slide, and how much longer it may be. */
const HOLD = 24;
const LONGER = 18;

/** Seconds of one stretch of the texture, and how long two of them overlap. */
const STRETCH = 17;
const OVERLAP = 6;

/** Below this, in hertz, only a double bass goes. */
const FLOOR = 65;
const holder = (hertz: number): Part => (hertz < FLOOR ? 'basses' : 'strings');
/** How loud a string is, and a struck note. */
const STRING = 0.125;
const GLASS = 0.2;
/** Seconds that one player takes to hand a note on to the next. */
const HAND = 1.6;

/** Somebody who holds one note of the chord, and slides with it to the next. */
class Player {
  private source: AudioBufferSourceNode | null = null;
  private way: GainNode | null = null;
  private tone: Tone | null = null;
  private hertz = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    /** Whatever bends all of the strings at once, in cents. */
    private readonly leaning: readonly AudioNode[],
    private readonly inside: number,
  ) {}

  /**
   * Go to this note. What they play on now may be too far from it to sound like itself, and then
   * another string takes over on the way there.
   */
  play(tone: Tone, hertz: number, at: number): void {
    const { ctx, source, way, hertz: before } = this;
    const glide = (bow: AudioBufferSourceNode, rate: number) =>
      bow.playbackRate.setTargetAtTime(rate, at, 0.85);
    const same = source && this.tone?.buffer === tone.buffer;
    if (source && this.tone) glide(source, (this.tone.rate * hertz) / before);
    if (!same) {
      const next = sound(ctx, tone, at, undefined, this.inside);
      if (source) {
        next.playbackRate.setValueAtTime((tone.rate * before) / hertz, at);
        glide(next, tone.rate);
      }
      for (const lean of this.leaning) lean.connect(next.detune);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.setTargetAtTime(1, at, HAND / 3);
      next.connect(gain).connect(this.out);
      next.onended = () => {
        for (const lean of this.leaning) lean.disconnect(next.detune);
        gain.disconnect();
      };
      way?.gain.setTargetAtTime(0, at, HAND / 3);
      source?.stop(at + HAND * 2.5);
      this.source = next;
      this.way = gain;
    }
    this.tone = tone;
    this.hertz = hertz;
  }

  stop(): void {
    this.source?.stop();
    this.source = null;
  }
}

/** Everything one place has sounding. It is made on the way in and let go on the way out. */
class PlaceVoice {
  private readonly out: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly held: GainNode[] = [];
  private readonly sources = new Set<AudioScheduledSourceNode>();
  private nextPhrase: number;
  private nextStretch = 0;
  private nextKeys: number;
  private step: number;
  private readonly strings: { readonly player: Player; readonly note: number; drift: number }[] =
    [];
  /** The glass, which is here for as long as they are, and the strings of one chord. */
  private readonly glasses: Stand;
  private bows: Stand | null = null;
  private stopped = false;
  /** Everything held leans on these two: how far it has sagged, and how much it sways. */
  private readonly sag: ConstantSourceNode;
  private readonly sway: GainNode;
  private turn = 0;
  private nextTurn: number;
  private now: readonly number[];
  /** Since when nothing of it can be heard. */
  quietSince: number | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly voice: Voice,
    dry: AudioNode,
    wet: AudioNode,
    private readonly stem: (key: Stem) => AudioBuffer | undefined,
    private readonly orchestra: Orchestra,
    private readonly random: () => number,
  ) {
    const now = ctx.currentTime;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dry);
    const room = ctx.createGain();
    room.gain.value = 0.7;
    this.out.connect(room).connect(wet);
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.3;
    this.tone.frequency.value = voice.bright * 0.3;
    this.tone.connect(this.out);
    this.now = voice.chord;
    // A tape that has been wet. The deeper it is, the less sure of its notes the music gets.
    this.sag = ctx.createConstantSource();
    this.sag.offset.value = 0;
    const slow = ctx.createOscillator();
    slow.frequency.value = 0.31;
    this.sway = ctx.createGain();
    this.sway.gain.value = 3;
    slow.connect(this.sway);
    this.sources.add(this.sag);
    this.sources.add(slow);
    voice.chord.forEach((_, i) => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.tone);
      this.held.push(gain);
      // Each note breathes at its own pace, so the chord never repeats itself.
      const swell = ctx.createGain();
      swell.gain.value = 0.62;
      swell.connect(gain);
      const tide = ctx.createOscillator();
      tide.frequency.value = 0.037 + 0.013 * i;
      const reach = ctx.createGain();
      reach.gain.value = i % 2 ? 0.36 : -0.36;
      tide.connect(reach).connect(swell.gain);
      this.sources.add(tide);
      // Two players a hair apart, one to each side, so the note drifts across instead of throbbing.
      for (const [drift, level, side, inside] of [
        [-0.13, 0.5, -0.55, 0],
        [0.17, 0.42, 0.55, 1],
      ] as const) {
        const share = ctx.createGain();
        share.gain.value = level * STRING;
        const place = ctx.createStereoPanner();
        place.pan.value = i % 2 ? -side : side;
        share.connect(place).connect(swell);
        const player = new Player(ctx, share, [this.sag, this.sway], inside);
        this.strings.push({ player, note: i, drift });
      }
    });
    this.glasses = orchestra.stand(
      voice.notes.map((note) => nearest('glass', pitch(voice.root, note)).file),
    );
    this.take(voice.chord, 0);
    for (const source of this.sources) source.start();
    this.nextTurn = now + HOLD;
    this.nextPhrase = now + 5;
    this.nextKeys = now + 26;
    this.step = Math.floor(voice.notes.length / 2);
  }

  /**
   * Follow the weight, and schedule whatever falls due before the next call. `quiet` is how far the
   * world has drawn back, and `gloom` how dark a place this is.
   */
  set(weight: number, quiet: number, gloom: number): void {
    const { ctx, voice } = this;
    const now = ctx.currentTime;
    this.out.gain.setTargetAtTime(voice.level * weight ** 0.8 * (1 - ease(quiet)), now, 1.6);
    this.tone.frequency.setTargetAtTime(
      voice.bright * (0.28 + 0.72 * weight ** 1.5) * (1 - 0.45 * gloom),
      now,
      2,
    );
    const left = leftOf(quiet, this.held.length);
    heldNotes(weight, this.held.length).forEach((level, i) => {
      this.held[i]?.gain.setTargetAtTime(level * (left[i] ?? 1), now, quiet > 0.1 ? 0.9 : 2.2);
    });
    // It goes flat as it dies, like something with its power cut.
    this.sag.offset.setTargetAtTime(-140 * quiet ** 1.4, now, 1.4);
    this.sway.gain.setTargetAtTime(3 + 21 * gloom + 30 * quiet, now, 2);
    if (weight > 0) this.quietSince = null;
    else this.quietSince ??= now;
    if (weight < 0.08) return;
    if (now >= this.nextTurn) this.slide(now);
    if (quiet > 0.3) {
      // Not one note is struck now, nor in the first moments after it.
      this.nextPhrase = Math.max(this.nextPhrase, now + 4);
      this.nextKeys = Math.max(this.nextKeys, now + 12);
      return;
    }
    if (now >= this.nextStretch) this.texture(now, weight);
    if (now >= this.nextPhrase && weight > 0.3) this.phrase(now, weight);
    if (now >= this.nextKeys && weight > 0.72 && gloom < 0.4 && !voice.bare) this.keys(now);
  }

  /** On to the next chord. Every held note bends there by itself, the low ones first. */
  private slide(now: number): void {
    const { voice, random } = this;
    this.nextTurn = now + HOLD + LONGER * random();
    if (!voice.turns) return;
    this.turn = (this.turn + 1) % (voice.turns.length + 1);
    const next = this.turn ? voice.turns[this.turn - 1] : voice.chord;
    if (!next) return;
    this.take(next, 0.7);
  }

  /** Everybody goes to these notes, once the strings for them are here, and each `apart` after the last. */
  private take(chord: readonly number[], apart: number): void {
    const { voice, orchestra, ctx } = this;
    const hertz = chord.map((note) => pitch(voice.root, note));
    const bows = orchestra.stand(hertz.map((note) => nearest(holder(note), note).file));
    void bows.ready().then(() => {
      if (this.stopped) {
        bows.leave();
        return;
      }
      this.bows?.leave();
      this.bows = bows;
      this.now = chord;
      for (const { player, note, drift } of this.strings) {
        const goal = (hertz[note] ?? voice.root) + drift;
        const tone = bows.note(holder(goal - drift), goal);
        if (tone) player.play(tone, goal, ctx.currentTime + apart * note);
      }
    });
  }

  private play(source: AudioScheduledSourceNode, gain: GainNode, to: AudioNode): void {
    source.connect(gain);
    gain.connect(to);
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }

  /** A long soft stretch of the recorded air, over the end of the last one. */
  private texture(now: number, weight: number): void {
    this.nextStretch = now + STRETCH - OVERLAP;
    const buffer = this.stem('air');
    if (!buffer) {
      this.nextStretch = now + 1;
      return;
    }
    const { ctx, voice } = this;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = voice.rate;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.13, now + OVERLAP);
    gain.gain.setValueAtTime(0.13, now + STRETCH - OVERLAP);
    gain.gain.linearRampToValueAtTime(0, now + STRETCH);
    this.play(source, gain, weight > 0.5 ? this.out : this.tone);
    // The recording starts and ends in silence. Stay inside it.
    const spare = Math.max(0, buffer.duration - 4 - STRETCH * voice.rate);
    source.start(now, 4 + this.random() * spare);
    source.stop(now + STRETCH);
  }

  /** A few struck notes that wander, then a rest. More of them, and less rest, further in. */
  private phrase(now: number, weight: number): void {
    const { voice, random } = this;
    const count = 1 + Math.floor(random() * (1 + 3.4 * weight));
    let at = now + 0.1;
    for (let i = 0; i < count; i++) {
      const lean = this.step < voice.notes.length / 2 ? 0.62 : 0.38;
      this.step += (random() < lean ? 1 : -1) * (random() < 0.25 ? 2 : 1);
      this.step = Math.min(voice.notes.length - 1, Math.max(0, this.step));
      const note = voice.notes[this.step] ?? 12;
      if (agrees(note, this.now)) this.strike(at, note, 0.55 + 0.45 * random());
      at += 0.55 + random() * 1.15;
    }
    this.nextPhrase = at + voice.rest * (0.7 + 0.7 * random()) * (2.1 - 1.1 * weight);
  }

  private strike(at: number, semitones: number, force: number): void {
    const { ctx, voice } = this;
    const tone = this.glasses.note('glass', pitch(voice.root, semitones));
    if (!tone) return;
    const place = ctx.createStereoPanner();
    place.pan.value = 1.1 * this.random() - 0.55;
    place.connect(this.out);
    const source = sound(ctx, tone, at);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(GLASS * force, at);
    // It rings by itself, and in a small place not for as long as it could.
    gain.gain.setTargetAtTime(0, at + voice.ring * 0.25, voice.ring / 5);
    this.play(source, gain, place);
    source.stop(at + voice.ring * 1.3);
  }

  /** Now and then the piano itself, slowed into the key of the place. */
  private keys(now: number): void {
    const { ctx, voice, random } = this;
    this.nextKeys = now + 55 + 45 * random();
    const buffer = this.stem('keys');
    if (!buffer) return;
    const starts = [0, 8, 14, 20];
    const from = starts[Math.floor(random() * starts.length)] ?? 0;
    const length = 6.6 / voice.rate;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = voice.rate;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.7);
    gain.gain.setValueAtTime(0.34, now + length * 0.55);
    gain.gain.linearRampToValueAtTime(0, now + length);
    this.play(source, gain, this.out);
    source.start(now, from);
    source.stop(now + length);
    this.nextPhrase = Math.max(this.nextPhrase, now + length + 2);
  }

  stop(): void {
    this.stopped = true;
    for (const source of this.sources) source.stop();
    this.sources.clear();
    for (const { player } of this.strings) player.stop();
    this.bows?.leave();
    this.glasses.leave();
    this.out.disconnect();
  }
}

/** A long soft hall, worked out once. Its far end is darker than its near one. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  const { sampleRate } = ctx;
  const length = Math.floor(sampleRate * 4.6);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  let seed = 7;
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      dull += (seed / 2147483648 - dull) * (0.5 - 0.42 * t);
      samples[i] = dull * Math.min(1, i / (sampleRate * 0.03)) * (1 - t) ** 3.2;
    }
  }
  return buffer;
}

/**
 * The music of being somewhere. Every place has its own, and all of them can sound at once: each
 * is as loud, as bright and as busy as its place is near. Nothing marks the line between two.
 */
export class PlaceMusic {
  private quiet = 0;
  private gloom = 0;
  private readonly bus: GainNode;
  private readonly hush: GainNode;
  private readonly wet: ConvolverNode;
  private readonly playing = new Map<string, PlaceVoice>();

  constructor(
    private readonly ctx: BaseAudioContext,
    output: AudioNode,
    private readonly stem: (key: Stem) => AudioBuffer | undefined,
    private readonly orchestra: Orchestra,
    private readonly random: () => number = Math.random,
  ) {
    this.bus = ctx.createGain();
    this.bus.gain.value = FULL;
    this.hush = ctx.createGain();
    this.bus.connect(this.hush).connect(output);
    this.wet = ctx.createConvolver();
    this.wet.buffer = hall(ctx);
    const back = ctx.createGain();
    back.gain.value = 0.55;
    this.wet.connect(back).connect(this.bus);
  }

  /** How far the world has drawn back, and how dark a place it is. */
  drawBack(quiet: number, gloom: number): void {
    this.quiet = quiet;
    this.gloom = gloom;
  }

  /** Call this a few times a second. */
  follow(places: readonly Presence[]): void {
    const now = this.ctx.currentTime;
    for (const { region, weight } of places) {
      const voice = voices[region];
      let playing = this.playing.get(region);
      if (!voice || (!playing && weight === 0)) continue;
      if (!playing) {
        const { ctx, bus, wet, stem, orchestra, random } = this;
        playing = new PlaceVoice(ctx, voice, bus, wet, stem, orchestra, random);
        this.playing.set(region, playing);
      }
      playing.set(weight, this.quiet, this.gloom);
      // Let the last notes ring out before the rest is let go.
      if (playing.quietSince !== null && now - playing.quietSince > 14) {
        playing.stop();
        this.playing.delete(region);
      }
    }
  }

  /** Make room for a moment of the story, or for a piece of its own. */
  duck(seconds: number, to = 0.22): void {
    const now = this.ctx.currentTime;
    const { gain } = this.bus;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(to * FULL, now, 0.5);
    gain.setTargetAtTime(FULL, now + seconds, 2.5);
  }

  /** The world has stopped, or goes on again. */
  pause(paused: boolean): void {
    this.hush.gain.setTargetAtTime(paused ? 0.3 : 1, this.ctx.currentTime, 0.5);
  }

  stop(): void {
    for (const voice of this.playing.values()) voice.stop();
    this.playing.clear();
    this.hush.disconnect();
  }
}
