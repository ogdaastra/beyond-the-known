import type { SoundName } from './messages';
import { HOP, type Happening } from './swim';

/** All of it together. The recordings are as loud as a file can be, and this is only for waiting. */
const LOUD = 0.65;
/** The notes of a row of bubbles, upwards. The last two are the first ones an octave higher. */
const ROW: readonly (readonly [SoundName, number])[] = [
  ['g', 1],
  ['a', 1],
  ['b', 1],
  ['d', 1],
  ['e', 1],
  ['g', 2],
  ['a', 2],
];

/** The same recordings as in the game itself. A browser plays nothing before the first press. */
export class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private readonly files = new Map<SoundName, ArrayBuffer>();
  private readonly ready = new Map<SoundName, AudioBuffer>();
  private turn = 0;

  constructor(private readonly volume: () => number) {}

  add(name: SoundName, file: ArrayBuffer): void {
    this.files.set(name, file);
    if (this.context) this.read();
  }

  /** Has to be called while a key or a button goes down. */
  wake(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.out = this.context.createGain();
      // Several at once never clip.
      const limit = this.context.createDynamicsCompressor();
      this.out.connect(limit).connect(this.context.destination);
      this.read();
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => undefined);
  }

  private read(): void {
    for (const [name, file] of this.files) {
      this.files.delete(name);
      this.context
        ?.decodeAudioData(file)
        .then((sound) => this.ready.set(name, sound))
        // It is only a sound.
        .catch(() => undefined);
    }
  }

  private play(name: SoundName, loud: number, speed = 1, after = 0): void {
    const { context, out } = this;
    const buffer = this.ready.get(name);
    if (!context || !out || !buffer || context.state !== 'running') return;
    out.gain.value = this.volume();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const level = context.createGain();
    level.gain.value = LOUD * loud;
    source.connect(level).connect(out);
    source.start(context.currentTime + after);
  }

  tell(one: Happening, row: number): void {
    const other = this.turn++ % 2 ? 1 : 2;
    const vary = 0.94 + 0.12 * Math.random();
    switch (one.kind) {
      case 'out':
        this.play(`out-${other}`, 0.45, vary);
        break;
      case 'in': {
        const { landing, height, turns } = one.leap;
        this.play(
          `in-${other}`,
          Math.min(0.8, 0.12 + 0.035 * one.speed),
          landing === 'flop' ? 0.72 : vary,
        );
        // One step up the scale for every good landing in a row.
        const [note, octave] = ROW[Math.min(6, Math.floor(row))] ?? ['g', 1];
        if (landing === 'clean' && height > HOP) this.play(note, 0.3, octave, 0.03);
        if (turns && landing !== 'flop') this.play('glad', 0.55, 1.05, 0.12);
        if (landing === 'flop') this.play('peep', 0.6, 0.86, 0.25);
        break;
      }
      case 'bubble': {
        const [note, octave] = ROW[Math.min(6, one.row)] ?? ['g', 1];
        this.play(note, 0.38, octave);
        break;
      }
      case 'bell':
        this.play('bell', 0.6);
        break;
      case 'balloon':
        this.play('peep', 0.6, 1.12);
        this.play('d', 0.22, 0.5);
        break;
      case 'record':
        this.play('glad', 0.6, 1.12);
        break;
      case 'top':
        break;
    }
  }

  hush(): void {
    const { context, out } = this;
    if (context && out) out.gain.setTargetAtTime(0, context.currentTime, 0.12);
  }
}
