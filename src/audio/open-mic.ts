import { SYSTEM_ORDER, type GameSystem, type Microphone, type MicState } from '../contracts';
import type { HeardVoice } from './heard-voice';
import { LOOK, MicEar, type Heard } from './mic-ear';

/** Where this computer keeps the choice. It is in no save, or a save from elsewhere could turn it on. */
const KEY = 'btk.mic';
/** Decibels that the sensitivity is worth at either end. */
const REACH = 16;
/** How plain even the smallest thing that counts is, and what a scream is worth: from 0 to 1. */
const LEAST = 0.35;
/** Seconds between two looks. They overlap, so nothing is missed. */
const AGAIN = 0.02;
/** Seconds until nobody remembers a scream. Less than that is over sooner. */
const REMEMBERED = 5;

/** Where the sound of the game comes together, and what it is made with. */
export interface Speakers {
  readonly context: AudioContext;
  /** All that comes out of the game, to be looked at and not changed. */
  readonly out: AnalyserNode;
}

const decibels = (samples: Float32Array) =>
  10 * Math.log10(samples.reduce((sum, one) => sum + one * one, 0) / samples.length + 1e-12);

/** What a microphone could not be opened for. */
const reason = (error: unknown): MicState => {
  const name = error instanceof DOMException ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'refused' : 'missing';
};

/**
 * The microphone of whoever plays, if they want the sea to hear them. It is only ever looked at, a
 * twentieth of a second at a time, and nothing of it is kept or sent: there is no way from it to a save
 * or to the tape of the game. Only if they ask for that as well do they hear what a place would give
 * back of their voice (heard-voice.ts).
 */
export class OpenMic implements GameSystem, Microphone {
  readonly id = 'open-mic';
  /** Before their whistle (whistle.ts). */
  readonly order = SYSTEM_ORDER.gameplay + 4;
  state: MicState = 'off';
  /** How plainly they can still be heard, from 0 to 1. */
  noise = 0;
  /** How well it hears them, in percent. The middle is right for most. */
  sensitivity = 50;
  private readonly ear: MicEar;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private mic: AnalyserNode | null = null;
  private speakers: Speakers | null = null;
  private readonly heardMic = new Float32Array(LOOK);
  private readonly heardGame = new Float32Array(LOOK);
  private last = 0;
  private pressed = -Infinity;
  /** Whether it was opened for somebody who wears headphones. */
  private bare = false;
  /** Which of several tries this is. Whoever has changed their mind meanwhile gets no microphone. */
  private attempt = 0;
  private readonly events = new AbortController();

  constructor(
    private readonly open: () => Promise<Speakers | null>,
    /** They have whistled, for real. */
    whistled: (call: 'rising' | 'falling') => void,
    private readonly paused: () => boolean,
    /** They wear headphones, as far as they have said. */
    private readonly worn: () => boolean,
    readonly echo?: HeardVoice,
  ) {
    this.ear = new MicEar((call) => {
      if (!this.paused()) whistled(call);
    });
  }

  /** How loud it is at the microphone, from 0 to 1, and what that is taken for. */
  get level(): number {
    return this.state === 'on' ? this.ear.level : 0;
  }
  get heard(): Heard | null {
    return this.state === 'on' ? this.ear.heard : null;
  }
  get whistling(): boolean {
    return this.state === 'on' && this.ear.whistling;
  }

  init(): void {
    const options = { signal: this.events.signal, capture: true, passive: true };
    const press = (event: Event) => {
      // A key that is held down says so again and again, and makes no sound.
      if (event instanceof KeyboardEvent && event.repeat) return;
      this.pressed = performance.now();
    };
    for (const name of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'wheel'] as const)
      window.addEventListener(name, press, options);
    // Nobody listens in while the game is behind another window.
    document.addEventListener(
      'visibilitychange',
      () => {
        this.shade();
      },
      options,
    );
    const { sensitivity, on } = this.recall();
    this.sensitivity = sensitivity;
    if (on) void this.again();
  }

  /** It was on the last time. The browser is not made to ask again: without a yes it stays off. */
  private async again(): Promise<void> {
    try {
      const { state } = await navigator.permissions.query({ name: 'microphone' });
      if (state !== 'granted' || this.state !== 'off') return;
    } catch {
      return;
    }
    // There is no sound before the first key or click, and nothing to hold against it either.
    const begin = () => {
      stop.abort();
      if (this.state === 'off') void this.turnOn();
    };
    const stop = new AbortController();
    this.events.signal.addEventListener(
      'abort',
      () => {
        stop.abort();
      },
      { once: true },
    );
    window.addEventListener('pointerup', begin, { signal: stop.signal });
    window.addEventListener('keydown', begin, { signal: stop.signal });
  }

  /** Asks the browser, which asks them. */
  async turnOn(): Promise<void> {
    if (this.state === 'on' || this.state === 'asking') return;
    const attempt = ++this.attempt;
    this.state = 'asking';
    const bare = this.worn();
    let stream: MediaStream | null = null;
    try {
      // Not every page and browser has these, whatever their types say.
      const devices = navigator.mediaDevices as MediaDevices | undefined;
      if (!devices) throw new DOMException('No microphones here', 'NotFoundError');
      stream = await devices.getUserMedia({
        // Out of speakers the browser has to take its own sound out again. That can put the whole
        // computer into the mode for calls, which dulls all it plays. From headphones so little gets
        // into a microphone that the ear sees to it. Noise stays, since it may be a whistle.
        audio: { echoCancellation: !bare, noiseSuppression: false, autoGainControl: false },
      });
      const speakers = await this.open();
      if (!speakers) throw new DOMException('No sound here', 'NotFoundError');
      if (attempt !== this.attempt || this.events.signal.aborted) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      this.source = speakers.context.createMediaStreamSource(stream);
      this.mic = speakers.context.createAnalyser();
      this.mic.fftSize = LOOK;
      this.source.connect(this.mic);
      this.speakers = speakers;
      this.stream = stream;
      this.bare = bare;
      for (const track of stream.getAudioTracks())
        track.addEventListener('ended', () => {
          if (this.stream !== stream) return;
          this.close();
          this.state = 'lost';
        });
      this.ear.reset();
      this.last = speakers.context.currentTime;
      this.state = 'on';
      this.shade();
      this.keep();
      this.echo?.use(stream);
    } catch (error) {
      for (const track of stream?.getTracks() ?? []) track.stop();
      if (attempt !== this.attempt) return;
      this.close();
      this.state = reason(error);
    }
  }

  turnOff(): void {
    this.attempt++;
    this.close();
    this.state = 'off';
    this.keep();
  }

  tune(sensitivity: number): void {
    this.sensitivity = sensitivity;
    this.keep();
  }

  private close(): void {
    this.echo?.use(null);
    this.source?.disconnect();
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.source = this.mic = this.stream = this.speakers = null;
    this.noise = 0;
    this.ear.reset();
  }

  private shade(): void {
    for (const track of this.stream?.getTracks() ?? []) track.enabled = !document.hidden;
    this.echo?.shade(document.hidden);
    this.ear.reset();
  }

  update(dt: number): void {
    if (this.state === 'on' && this.bare !== this.worn()) {
      // From headphones to speakers, or back. The other way of listening needs it opened anew.
      this.close();
      this.state = 'off';
      void this.turnOn();
    }
    const { ear, mic, speakers } = this;
    const paused = this.paused();
    if (!paused) this.noise = Math.max(0, this.noise - dt / REMEMBERED);
    if (!mic || !speakers) return;
    // By the clock of the sound, since that of the game can stand still or hurry.
    const { currentTime, sampleRate } = speakers.context;
    const passed = currentTime - this.last;
    if (passed < AGAIN) return;
    this.last = currentTime;
    mic.getFloatTimeDomainData(this.heardMic);
    speakers.out.getFloatTimeDomainData(this.heardGame);
    ear.lift = ((this.sensitivity - 50) / 50) * REACH;
    const key = (performance.now() - this.pressed) / 1000;
    const since = Math.min(0.25, passed);
    ear.hear(this.heardMic, this.heardGame, sampleRate, since, key);
    if (this.echo?.on) {
      const { level, heard } = ear;
      this.echo.hear({ decibels: decibels(this.heardMic), level, heard, key }, since, paused);
    }
    // A whistle has a meaning of its own, which goes out once it is over.
    if (paused || !ear.heard || ear.heard === 'whistle') return;
    this.noise = Math.max(this.noise, LEAST + (1 - LEAST) * ear.loud);
  }

  private recall(): { on: boolean; sensitivity: number } {
    try {
      const [on, much] = (localStorage.getItem(KEY) ?? '').split(' ');
      const sensitivity = Number(much ?? 50);
      const fine = sensitivity >= 0 && sensitivity <= 100;
      return { on: on === 'on', sensitivity: fine ? sensitivity : 50 };
    } catch {
      return { on: false, sensitivity: 50 };
    }
  }

  private keep(): void {
    try {
      const on = this.state === 'on' || this.state === 'lost' ? 'on' : 'off';
      localStorage.setItem(KEY, `${on} ${String(this.sensitivity)}`);
    } catch {
      // It works all the same, and is off again the next time.
    }
  }

  dispose(): void {
    this.events.abort();
    this.attempt++;
    this.close();
  }
}
