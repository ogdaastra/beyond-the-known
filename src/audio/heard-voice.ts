import type { VoiceEcho } from '../contracts';
import type { Desk } from './desk';
import { Echoing } from './echoing';
import { VoiceGate, type Sounding } from './voice-gate';

/** Where this computer keeps the choice, beside that of the microphone. */
const KEY = 'btk.mic.echo';
/** Decibels that the loudness is worth at either end. */
const REACH = 12;
/** What a voice in somebody's own mouth gets of an answer. Water carries it so well that it gets less there. */
const SHARE = { air: 0.35, water: 0.2 } as const;
/** Seconds for the way out to open and to shut. */
const [OPENS, SHUTS] = [0.006, 0.09];
/** Seconds that a microphone takes when it does not say. */
const TAKES = 0.02;
/** Milliseconds until a new context knows its own delay. */
const SETTLES = 300;
/** Hertz that get out: of a bare mouth in air, of a mask, and into water. In a mask a voice booms. */
const TOP = { air: 9000, mask: 1100, water: 700 } as const;
const BOOM = { hertz: 320, decibels: 5 } as const;

/** What the voice needs to know about whoever it belongs to. */
export interface Speaking {
  /** A second desk beside that of the game, or none any more when it is given nothing. */
  desk(context: AudioContext | null): Desk | null;
  /** The place that answers. */
  accompany(echoing: Echoing | null): void;
  masked(): boolean;
  wet(): boolean;
  /** Out of speakers it would go straight back into the microphone. */
  worn(): boolean;
}

/**
 * Lets whoever plays hear their own voice where the explorer is: only what the rock, the room or the
 * water gives back, and never the voice itself, which they hear anyway. It has an audio context of its
 * own. That one is quicker than the one of the game, and nothing leads from it into the mix, to the tape
 * of the camera or into a save. So it is heard once and gone.
 */
export class HeardVoice implements VoiceEcho {
  on = false;
  loud = 50;
  late: number | null = null;
  private readonly gate = new VoiceGate();
  private stream: MediaStream | null = null;
  private live: {
    readonly context: AudioContext;
    readonly echoing: Echoing;
    readonly level: GainNode;
    readonly way: GainNode;
    readonly top: BiquadFilterNode;
    readonly boom: BiquadFilterNode;
  } | null = null;
  private heard: readonly number[] = [];
  /** Called off when they change their mind while it is being set up. */
  private waiting: AbortController | null = null;

  constructor(private readonly speaking: Speaking) {
    try {
      const [on, loud] = (localStorage.getItem(KEY) ?? '').split(' ');
      this.on = on === 'on';
      const much = Number(loud ?? 50);
      if (much >= 0 && much <= 100) this.loud = much;
    } catch {
      // It is off, then.
    }
  }

  get worn(): boolean {
    return this.speaking.worn();
  }

  turn(on: boolean): void {
    this.on = on;
    this.keep();
    if (on) void this.start();
    else this.stop();
  }

  tune(loud: number): void {
    this.loud = loud;
    this.keep();
  }

  /** There is a microphone, or none any more. */
  use(stream: MediaStream | null): void {
    this.stop();
    this.stream = stream;
    if (stream && this.on) void this.start();
  }

  private async start(): Promise<void> {
    const { stream, speaking } = this;
    if (!stream || this.live) return;
    this.waiting?.abort();
    const waiting = (this.waiting = new AbortController());
    const context = new AudioContext({ latencyHint: 'interactive' });
    await context.resume().catch(() => undefined);
    // It only knows how late it is once it has run for a moment.
    await new Promise((resolve) => setTimeout(resolve, SETTLES));
    const desk = waiting.signal.aborted ? null : speaking.desk(context);
    if (!desk) return void context.close().catch(() => undefined);
    this.late = this.lateness(context);
    const echoing = new Echoing(context, desk.field('answer'), this.late);
    const [level, way, top, boom, low] = [
      context.createGain(),
      context.createGain(),
      context.createBiquadFilter(),
      context.createBiquadFilter(),
      context.createBiquadFilter(),
    ];
    // A desk that rumbles and breath on the microphone are not their voice.
    low.type = 'highpass';
    low.frequency.value = 90;
    way.gain.value = 0;
    top.type = 'lowpass';
    boom.type = 'peaking';
    boom.frequency.value = BOOM.hertz;
    context.createMediaStreamSource(stream).connect(low).connect(level).connect(way);
    way.connect(top).connect(boom);
    boom.connect(echoing.send);
    boom.connect(echoing.walls.input);
    this.heard = [];
    this.live = { context, echoing, level, way, top, boom };
    speaking.accompany(echoing);
    this.shade(document.hidden);
  }

  /** Seconds from their mouth to their ears, as far as the browser knows. */
  private lateness(context: AudioContext): number {
    const { latency = TAKES } = (this.stream?.getAudioTracks()[0]?.getSettings() ?? {}) as {
      latency?: number;
    };
    return (context.outputLatency || context.baseLatency || 0) + latency;
  }

  private stop(): void {
    const { live, speaking } = this;
    this.waiting?.abort();
    this.live = null;
    this.late = null;
    this.gate.shut();
    if (!live) return;
    speaking.accompany(null);
    live.echoing.dispose();
    speaking.desk(null);
    void live.context.close().catch(() => undefined);
  }

  /** The browser is somewhere else, or back. */
  shade(hidden: boolean): void {
    const context = this.live?.context;
    void (hidden ? context?.suspend() : context?.resume())?.catch(() => undefined);
  }

  /** What the microphone has now, a few dozen times a second. */
  hear(sounding: Sounding, dt: number, paused: boolean): void {
    const { live, gate, speaking } = this;
    if (!live) return;
    this.late = this.lateness(live.context);
    if (paused || !speaking.worn()) gate.shut();
    else gate.hear(sounding, dt);
    const [masked, wet] = [speaking.masked(), speaking.wet()];
    const much =
      SHARE[wet ? 'water' : 'air'] * 10 ** ((gate.gain + ((this.loud - 50) / 50) * REACH) / 20);
    const hertz = wet ? TOP.water : masked ? TOP.mask : TOP.air;
    const next = [gate.open ? 1 : 0, much, hertz, masked ? BOOM.decibels : 0];
    if (next.every((one, i) => Math.abs(one - (this.heard[i] ?? -1)) <= 0.01 * one)) return;
    this.heard = next;
    const now = live.context.currentTime;
    live.way.gain.setTargetAtTime(gate.open ? 1 : 0, now, gate.open ? OPENS : SHUTS);
    live.level.gain.setTargetAtTime(much, now, 0.2);
    live.top.frequency.setTargetAtTime(hertz, now, 0.05);
    live.boom.gain.setTargetAtTime(masked ? BOOM.decibels : 0, now, 0.05);
  }

  private keep(): void {
    try {
      localStorage.setItem(KEY, `${this.on ? 'on' : 'off'} ${String(this.loud)}`);
    } catch {
      // It works all the same, and is off again the next time.
    }
  }
}
