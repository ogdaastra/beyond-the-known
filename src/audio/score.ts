import type { AudioHandle } from '../contracts';

type Stem = 'keys' | 'air';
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
  score_arrival: [['keys', 0, 0, 9, 0.84, 0.6]],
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

/** Two CC0 recordings, scheduled on the audio clock. No frame callbacks or looping music. */
export class StoryScore {
  private mix?: GainNode;
  private level = 0.65;
  private active: AudioHandle | null = null;
  private protectedUntil = 0;
  private readonly stems = new Map<Stem, Promise<AudioBuffer | null>>();
  constructor(private readonly files: Record<Stem, string>) {}

  connect(ctx: AudioContext, master: GainNode, signal: AbortSignal) {
    this.mix = ctx.createGain();
    this.mix.gain.value = this.level;
    this.mix.connect(master);
    for (const key of ['keys', 'air'] as const) {
      const buffer = fetch(this.files[key], { signal })
        .then(async (response) => {
          if (!response.ok || signal.aborted) return null;
          return ctx.decodeAudioData(await response.arrayBuffer());
        })
        .catch(() => null);
      this.stems.set(key, buffer);
    }
    signal.addEventListener(
      'abort',
      () => {
        this.reset();
        this.mix?.disconnect();
        this.stems.clear();
      },
      { once: true },
    );
  }
  setVolume(value: number) {
    this.level = Math.min(1, Math.max(0, value));
    if (this.mix) this.mix.gain.setTargetAtTime(this.level, this.mix.context.currentTime, 0.025);
  }
  reset() {
    this.active?.stop(0.3);
    this.active = null;
    this.protectedUntil = 0;
  }
  play(cue: string, announce: (caption: string) => void): AudioHandle | null {
    const parts = scorePhrases(cue);
    const mix = this.mix;
    if (!parts || !mix || !this.level) return null;
    const ctx = mix.context;
    const start = ctx.currentTime;
    if (start < this.protectedUntil) return null;
    this.reset();
    if (cue === 'score_revelation') this.protectedUntil = start + 22;
    let stopped = false;
    let announced = false;
    const voices = new Map<AudioBufferSourceNode, GainNode>();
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
    for (const [stem, offset, delay, duration, rate, level] of parts) {
      void this.stems.get(stem)?.then((buffer) => {
        if (!buffer || stopped || ctx.state === 'closed' || ctx.currentTime > start + delay + 2)
          return;
        const at = Math.max(start + delay, ctx.currentTime);
        const end = at + duration;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        const node = ctx.createGain();
        const gain = node.gain;
        gain.setValueAtTime(0, at);
        gain.linearRampToValueAtTime(level, at + (stem === 'air' ? 1.7 : 0.5));
        gain.setValueAtTime(level, end - Math.min(4, duration * 0.4));
        gain.linearRampToValueAtTime(0, end);
        source.connect(node);
        node.connect(mix);
        voices.set(source, node);
        source.onended = () => {
          voices.delete(source);
          source.disconnect();
          node.disconnect();
        };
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
