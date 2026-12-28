import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Song,
  type SongEnd,
  type SongSpeaker,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Led } from './corners';
import type { Field } from './field';
import type { SoundLayer } from './layer';
import type { Between } from './machine-voices';
import type { Point } from './point';

/** How loud the tapes of the crew come out, and the highest that a peak of a song may get. */
const LOUD = 0.066;
const PEAK = 0.8;
/** What a quiet recording is lifted by at most, and what one that is too long to measure is left with. */
const LIFT = 3;
const UNKNOWN = 0.33;
/** Longer than this, unpacking all of it only to measure it would take more memory than the game. */
const LONGEST = 12 * 60;
/** Hertz at which it is measured. The ear hardly counts anything under the second one. */
const RATE = 16000;
const LOW = 150;

/** As far as the tapes are heard, and how it goes from there. */
const CARRY = 3;
const GIRTH = 0.8;
/** What the room gives back of it. */
const ANSWERED = 0.8;
/** Metres from which nobody hears it any more, and at which it goes on from where it was. */
const [GONE, BACK] = [120, 105];
/** Seconds between two looks at what is in the way of it, for it to come and to go. */
const LOOKS = 0.2;
const [COMES, GOES] = [0.04, 0.12];
/** Milliseconds that a file has to say what it is. */
const PATIENCE = 15000;

/**
 * What to multiply a recording by so that it is as loud as a tape. Its pauses do not count, or a song
 * with a long quiet beginning would be far too loud after that.
 */
export function levelOf(samples: Float32Array, rate: number): number {
  const span = Math.floor(rate / 10);
  const slip = 1 - Math.exp((-2 * Math.PI * LOW) / rate);
  const parts: number[] = [];
  let [low, sum, count, peak] = [0, 0, 0, 0];
  for (const value of samples) {
    low += (value - low) * slip;
    sum += (value - low) ** 2;
    peak = Math.max(peak, Math.abs(value));
    if (++count < span) continue;
    parts.push(sum / span);
    sum = count = 0;
  }
  const mean = (all: readonly number[]) => all.reduce((a, b) => a + b, 0) / (all.length || 1);
  const least = mean(parts) / 10;
  const loud = Math.sqrt(mean(parts.filter((part) => part > least)));
  return loud > 0 ? Math.min(LIFT, LOUD / loud, PEAK / peak) : 1;
}

/** Both sides of it at once, as they come out of the machine. */
function together(whole: AudioBuffer): Float32Array {
  const { numberOfChannels: sides, length } = whole;
  const all = whole.getChannelData(0);
  if (sides !== 2) return all;
  const other = whole.getChannelData(1);
  for (let i = 0; i < length; i++) all[i] = ((all[i] ?? 0) + (other[i] ?? 0)) / 2;
  return all;
}

/** Nothing of it is kept in memory: the browser reads the file as it goes along. */
function player(sound: Blob): HTMLAudioElement {
  const element = new Audio();
  element.src = URL.createObjectURL(sound);
  return element;
}
function letGo(element: HTMLAudioElement): void {
  const { src } = element;
  element.pause();
  element.removeAttribute('src');
  element.load();
  URL.revokeObjectURL(src);
}

interface Playing {
  readonly element: HTMLAudioElement;
  readonly at: () => Vec3 | null;
  readonly over: (how: SongEnd) => void;
  readonly wall: BiquadFilterNode;
  readonly gain: GainNode;
  readonly point: Point;
  readonly led: Led | undefined;
  readonly reply: GainNode | null;
  readonly nodes: readonly AudioNode[];
  /** They are too far off to hear it, or the game is out of sight. */
  held: boolean;
}

/**
 * The player's own songs, out of the tape player at home. They come from where it stands, round the same
 * corners and through the same walls as the machines, and the room answers them.
 */
export class HomeMusic implements GameSystem, SoundLayer, SongSpeaker {
  readonly id = 'home-music';
  readonly order = SYSTEM_ORDER.audio + 2;
  private context: AudioContext | null = null;
  private field: Field | null = null;
  private caption: (text: string) => void = () => undefined;
  private services: Pick<GameServices, 'bus' | 'render'> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly ear: [number, number, number] = [0, 0, 0];
  private playing: Playing | null = null;
  private lookIn = 0;

  constructor(private readonly between: Between) {}

  init(services: GameServices): void {
    this.services = services;
    const look = () => {
      this.look();
    };
    document.addEventListener('visibilitychange', look);
    this.off.push(
      () => {
        document.removeEventListener('visibilitychange', look);
      },
      services.bus.on('save:loaded', () => {
        this.stop();
      }),
      // One machine and one button: a tape takes the place of a song, and what stops one stops both.
      services.bus.on('audio:cue', ({ cue }) => {
        if (cue.startsWith('tape_')) this.stop();
      }),
    );
  }

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    _library: unknown,
    field: Field,
  ): void {
    Object.assign(this, { context, caption, field });
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.field = null;
      },
      { once: true },
    );
  }

  get placed(): number {
    return this.playing ? 1 : 0;
  }

  async measure(file: Blob): Promise<Pick<Song, 'seconds' | 'level'> | null> {
    const element = player(file);
    const long = await new Promise<number | null>((resolve) => {
      const late = window.setTimeout(resolve, PATIENCE, null);
      const say = (seconds: number | null) => {
        window.clearTimeout(late);
        resolve(seconds);
      };
      element.onloadedmetadata = () => {
        say(element.duration);
      };
      element.onerror = () => {
        say(null);
      };
      element.preload = 'metadata';
    });
    element.onerror = element.onloadedmetadata = null;
    letGo(element);
    if (long === null) return null;
    const seconds = Number.isFinite(long) ? long : 0;
    if (!seconds || seconds > LONGEST) return { seconds, level: UNKNOWN };
    try {
      const whole = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(
        await file.arrayBuffer(),
      );
      return { seconds, level: levelOf(together(whole), RATE) };
    } catch {
      return { seconds, level: UNKNOWN };
    }
  }

  play(song: Song, sound: Blob, at: () => Vec3 | null, over: (how: SongEnd) => void): void {
    this.stop();
    const { context: ctx, field, between, services } = this;
    const position = at();
    if (!ctx || !field || !position) {
      over('failed');
      return;
    }
    const element = player(sound);
    const source = ctx.createMediaElementSource(element);
    // It is one machine in one place, so both sides of a song come out of it together.
    const level = ctx.createGain();
    level.channelCount = 1;
    level.channelCountMode = 'explicit';
    level.gain.value = song.level;
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = between.muffle(position) ?? 20000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, COMES);
    source.connect(level).connect(wall).connect(gain);
    const point = field.point();
    point.refDistance = CARRY;
    const led = between.lead(position, { carry: CARRY, girth: GIRTH });
    let heard: AudioNode = gain;
    if (led) {
      const [dull, soft] = led.connect(ctx);
      gain.connect(dull);
      soft.connect(point.input);
      between.follow(led, point);
      heard = dull;
    } else {
      point.place(position);
      gain.connect(point.input);
    }
    const reply = between.reply(heard);
    const nodes = [source, level, wall, gain];
    const playing: Playing = {
      ...{ element, at, over, wall, gain, point, led, reply, nodes },
      held: false,
    };
    this.playing = playing;
    const ends = (how: SongEnd) => () => {
      if (this.playing === playing) this.finish(how);
    };
    element.onended = ends('ended');
    element.onerror = ends('failed');
    this.look();
    element.play().catch((error: unknown) => {
      // Somebody who stops it before it has begun is no fault of the file.
      if (!(error instanceof DOMException && error.name === 'AbortError')) ends('failed')();
    });
    services?.bus.emit('music:own', { playing: true });
    this.caption(`Your music: ${song.name}.`);
  }

  stop(): void {
    if (this.playing) this.finish('stopped');
  }

  private finish(how: SongEnd): void {
    const { playing, context: ctx, between } = this;
    if (!playing || !ctx) return;
    this.playing = null;
    const { element, gain, point, led, reply, nodes, over } = playing;
    element.onended = element.onerror = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, GOES / 4);
    window.setTimeout(() => {
      letGo(element);
      for (const node of nodes) node.disconnect();
      reply?.disconnect();
      point.drop();
      if (led) between.leave(led);
    }, 1000 * GOES);
    this.services?.bus.emit('music:own', { playing: false });
    over(how);
  }

  /** Where it is heard from now, and through what. */
  private look(): void {
    const { playing, context: ctx, between, services, ear } = this;
    if (!playing || !ctx || !services) return;
    const at = playing.at();
    if (!at) {
      this.stop();
      return;
    }
    services.render.camera.position.toArray(ear);
    const { element, wall, point, led, reply } = playing;
    const away = Math.hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]);
    const held = document.hidden || away > (playing.held ? BACK : GONE);
    if (held !== playing.held) {
      playing.held = held;
      if (held) element.pause();
      else void element.play().catch(() => undefined);
    }
    led?.move(at);
    if (led?.plain ?? true) point.place(at);
    const now = ctx.currentTime;
    reply?.gain.setTargetAtTime(ANSWERED * between.share(away, CARRY), now, 0.2);
    wall.frequency.setTargetAtTime(between.muffle(at, led) ?? 20000, now, 0.12);
  }

  update(dt: number): void {
    if (!this.playing) return;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOKS;
    this.look();
  }

  dispose(): void {
    this.stop();
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
