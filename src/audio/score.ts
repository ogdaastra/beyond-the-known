import type { AudioHandle, FieldMotif, Presence } from '../contracts';
import { decodeFine } from './fine';
import type { Library } from './library';
import { nearest, orchestraOf, sound, type Stand } from './orchestra';
import { PlaceMusic, type Stem } from './place-music';

// G, A, B, D, E. Keep the glass tones in the register of the piano.
const pitches = [196, 220, 246.94, 293.66, 329.63] as const;
/** How loud each of them is. */
const GLASS = 0.17;

type Phrase = readonly [
  stem: Stem,
  offset: number,
  delay: number,
  duration: number,
  rate: number,
  level: number,
];
const phrases: Record<string, readonly Phrase[]> = {
  score_opening: [
    ['air', 0, 0, 18, 0.88, 0.28],
    ['keys', 0, 2, 16, 0.75, 0.42],
  ],
  /** Home again, with everything done that was set out for. */
  score_home: [['keys', 0, 0, 9, 0.84, 0.6]],
  score_read: [['keys', 8, 0, 7, 1, 0.5]],
  score_listen: [
    ['air', 7, 0, 9, 1, 0.27],
    ['keys', 14, 1.6, 6, 0.63, 0.45],
  ],
  score_witness: [
    ['air', 2, 0, 7, 0.75, 0.22],
    ['keys', 20, 0.6, 6, 0.84, 0.52],
  ],
  score_revelation: [
    ['air', 3, 0, 22, 0.9, 0.37],
    ['keys', 5, 2.8, 22, 1, 0.72],
  ],
  score_sample: [
    ['air', 2, 0, 7, 0.75, 0.26],
    ['keys', 8, 0, 7, 1, 0.6],
  ],
};
export function scorePhrases(cue: string) {
  return Object.hasOwn(phrases, cue) ? phrases[cue] : undefined;
}

/** Two CC0 recordings, in phrases for the moments of the story and under the music of a place. */
export class StoryScore {
  private mix?: GainNode;
  private level = 0.65;
  private active: AudioHandle | null = null;
  private protectedUntil = 0;
  private until = 0;
  /** Told when a phrase begins, so that any other music can make room for it. */
  began: () => void = () => undefined;
  private readonly stems = new Map<Stem, Promise<AudioBuffer | null>>();
  private readonly ready = new Map<Stem, AudioBuffer>();
  private places?: PlaceMusic;
  /** The three glasses that answer the player, always at hand. */
  private glasses?: Stand;
  constructor(private readonly files: Record<Stem, string>) {}

  get playing(): boolean {
    return !!this.active && !!this.mix && this.mix.context.currentTime < this.until;
  }

  connect(ctx: AudioContext, master: GainNode, signal: AbortSignal, library: Library) {
    const orchestra = orchestraOf(library);
    this.glasses = orchestra.stand(pitches.map((pitch) => nearest('glass', pitch).file));
    this.mix = ctx.createGain();
    this.mix.gain.value = this.level;
    this.mix.connect(master);
    this.places = new PlaceMusic(ctx, this.mix, (key) => this.ready.get(key), orchestra);
    for (const key of ['keys', 'air'] as const) {
      const buffer = fetch(this.files[key], { signal })
        .then(async (response) => {
          if (!response.ok || signal.aborted) return null;
          const decoded = await decodeFine(ctx, await response.arrayBuffer());
          this.ready.set(key, decoded);
          return decoded;
        })
        .catch(() => null);
      this.stems.set(key, buffer);
    }
    signal.addEventListener(
      'abort',
      () => {
        this.reset();
        this.places?.stop();
        this.glasses?.leave();
        this.mix?.disconnect();
        this.stems.clear();
        this.ready.clear();
      },
      { once: true },
    );
  }
  setVolume(value: number) {
    this.level = Math.min(1, Math.max(0, value));
    if (this.mix) this.mix.gain.setTargetAtTime(this.level, this.mix.context.currentTime, 0.025);
  }
  /** The music of the places around the player. Silent until somebody is first out in one. */
  follow(places: readonly Presence[]) {
    if (this.level) this.places?.follow(places);
  }
  /** Hush the music of the places while something else is played over it. */
  makeRoom(seconds: number, to: number) {
    this.places?.duck(seconds, to);
  }
  /** How far the world has drawn back, and how dark a place it is, both from 0 to 1. */
  hush(quiet: number, gloom: number) {
    this.places?.drawBack(quiet, gloom);
  }
  pause(paused: boolean) {
    this.places?.pause(paused);
  }
  reset() {
    this.active?.stop(0.3);
    this.active = null;
    this.protectedUntil = 0;
  }
  play(cue: string, announce: (caption: string) => void, motif?: FieldMotif): AudioHandle | null {
    const parts = scorePhrases(cue);
    const mix = this.mix;
    if (!parts || !mix || !this.level) return null;
    const ctx = mix.context;
    const start = ctx.currentTime;
    if (start < this.protectedUntil) return null;
    this.reset();
    if (cue === 'score_revelation') this.protectedUntil = start + 22;
    this.until = start + Math.max(...parts.map(([, , delay, seconds]) => delay + seconds));
    this.began();
    let stopped = false;
    let announced = false;
    const voices = new Map<AudioScheduledSourceNode, GainNode>();
    const route = (source: AudioScheduledSourceNode) => {
      const node = ctx.createGain();
      source.connect(node);
      node.connect(mix);
      voices.set(source, node);
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        node.disconnect();
      };
      return node.gain;
    };
    const handle: AudioHandle = {
      stop: (seconds = 0) => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        for (const [source, node] of voices) {
          const gain = node.gain;
          const level = gain.value;
          gain.cancelScheduledValues(now);
          gain.setValueAtTime(level, now);
          gain.linearRampToValueAtTime(0, now + seconds);
          source.stop(now + seconds);
        }
      },
    };
    this.active = handle;
    this.places?.duck(Math.max(...parts.map(([, , delay, duration]) => delay + duration)));
    // The short answer does not wait for the piano to be downloaded, only for its three glasses, which
    // are there from the first moments on. It fades and stops like the rest when something else is found.
    if (motif)
      void this.glasses?.ready().then((glasses) => {
        if (stopped || ctx.state === 'closed' || ctx.currentTime > start + 2) return;
        const from = ctx.currentTime;
        const answer = motif.flatMap((degree) => {
          const pitch = pitches[degree];
          return (pitch && glasses.note('glass', pitch)) || [];
        });
        if (!answer.length) return;
        answer.forEach((tone, i) => {
          const at = from + 0.24 + i * 0.37;
          const note = sound(ctx, tone, at, at + 1.6);
          const gain = route(note);
          gain.setValueAtTime(GLASS, at);
          gain.setTargetAtTime(0, at + 0.5, 0.25);
        });
        if (announced) return;
        announced = true;
        announce('Music · three soft, ringing notes.');
      });
    for (const [stem, offset, delay, duration, rate, level] of parts) {
      void this.stems.get(stem)?.then((buffer) => {
        if (!buffer || stopped || ctx.state === 'closed' || ctx.currentTime > start + delay + 2)
          return;
        const at = Math.max(start + delay, ctx.currentTime);
        const end = at + duration;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const gain = route(source);
        gain.setValueAtTime(0, at);
        gain.linearRampToValueAtTime(level, at + (stem === 'air' ? 1.7 : 0.5));
        gain.setValueAtTime(level, end - Math.min(4, duration * 0.4));
        gain.linearRampToValueAtTime(0, end);
        source.start(at, offset);
        source.stop(end);
        if (!announced) {
          announced = true;
          announce(
            parts.length > 1 ? 'Music · piano over a low swell.' : 'Music · a quiet piano phrase.',
          );
        }
      });
    }
    return handle;
  }
}
