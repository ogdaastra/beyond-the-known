import type { Vec3 } from '../contracts';
import type { Aim, Field } from './field';
import type { Library } from './library';

/** A recording that goes round and round. Each pair is how it rests, and how much full load adds. */
interface Voice {
  /** Its name in the library. */
  readonly take: string;
  readonly speed: readonly [number, number];
  /** Hertz. What is above this stays inside the casing. */
  readonly bright: readonly [number, number];
  readonly gain: readonly [number, number];
  /** Seconds to follow a change while it runs, and to run down. */
  readonly slew?: readonly [number, number];
  /** How loud and how bright it is goes by how far it carries, and only its speed by the load. */
  readonly hushed?: boolean;
  /** Which way it is, on both sides of there. Without it, it is held in both hands. */
  readonly from?: Vec3;
}

/** Under the floor, and through the seat. */
const below: Vec3 = [0, -1, 0];
const ahead: Vec3 = [0, -0.35, -1];

export const voices = {
  /** Held at arm's length: a small motor under water, thin and close. */
  skimmer: {
    take: 'tools/motor-skimmer-1',
    speed: [0.7, 0.5],
    bright: [900, 2600],
    gain: [0.03, 0.08],
  },
  /** Two big fans behind a sealed cabin: a propeller, and the water that it throws. */
  manta: {
    take: 'tools/motor-manta-1',
    speed: [0.55, 0.5],
    bright: [600, 1400],
    gain: [0.045, 0.16],
    from: below,
  },
  /** Six electric motors in the hubs. */
  strider: {
    take: 'tools/motor-strider-1',
    speed: [0.7, 0.45],
    bright: [1100, 2600],
    gain: [0.035, 0.12],
    from: below,
  },
  /** Pumps behind thick plate, that lean in when the legs ask for more. */
  atlas: {
    take: 'tools/motor-atlas-1',
    speed: [0.75, 0.35],
    bright: [800, 1900],
    gain: [0.034, 0.11],
    from: below,
  },
  /** An engine room a long way down. Going quietly takes the edge off it. */
  horizon: {
    take: 'tools/motor-horizon-1',
    speed: [0.6, 0.35],
    bright: [500, 1300],
    gain: [0.04, 0.12],
    hushed: true,
    from: below,
  },
  /** A bit in rock, out in front of the glass. It goes slower and louder the harder it has it. */
  drill: {
    take: 'tools/motor-drill-1',
    speed: [1.12, -0.24],
    bright: [1300, 3400],
    gain: [0.03, 0.15],
    from: ahead,
  },
} as const satisfies Record<string, Voice>;

/**
 * Air moving through the vents of a powered room. It is the sound of being safe, so it stays quiet
 * and never changes suddenly. A room without power has no voice at all.
 */
export const roomVoice: Voice = {
  take: 'tools/room-1',
  speed: [0.85, 0],
  bright: [2200, 0],
  gain: [0.06, 0],
  slew: [0.7, 0.3],
  from: [0, 1, 0],
};

/** Motors spin up faster than water lets them run down. */
const SLEW = [0.09, 0.22] as const;
/** Seconds of running down after which it has stopped, as many times as it takes to follow. */
const REST = 8;

/** Something that runs, and whose recording follows its load. Stopped, and gone, when nothing runs. */
export class EngineVoice {
  private nodes: {
    readonly sources: readonly AudioBufferSourceNode[];
    readonly casing: BiquadFilterNode;
    readonly out: GainNode;
    /** The same motor outside of the hull, where no casing dulls it. */
    readonly sent: GainNode | null;
  } | null = null;
  private rest = 0;
  private load = 0;
  private noise = 0;
  private asked = false;
  private aim: Aim | null = null;

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    private readonly library: Library,
    private readonly voice: Voice,
    private readonly field: Field,
    /** Whoever answers what it sends out into the water. */
    private readonly outside: AudioNode | null = null,
  ) {}

  private start(buffer: AudioBuffer) {
    const { context: ctx, voice } = this;
    const { from } = voice;
    const both = ctx.createChannelMerger(from ? 2 : 1);
    const sources = (from ? [0, 1] : [0]).map((side) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = voice.speed[0];
      source.connect(both, 0, side);
      source.start(0, Math.random() * buffer.duration);
      return source;
    });
    const casing = ctx.createBiquadFilter();
    casing.type = 'lowpass';
    casing.frequency.value = voice.bright[0];
    const out = ctx.createGain();
    out.gain.value = 0;
    both.connect(casing).connect(out);
    if (from && !this.aim) {
      this.aim = this.field.aim();
      this.aim.point(from, 0.5);
    }
    out.connect(this.aim?.input ?? this.output);
    let sent: GainNode | null = null;
    if (this.outside) {
      sent = ctx.createGain();
      sent.gain.value = 0;
      both.connect(sent).connect(this.outside);
    }
    return { sources, casing, out, sent };
  }

  set(load: number, noise = load): void {
    this.load = load;
    this.noise = noise;
    if (!this.nodes && load <= 0) return;
    window.clearTimeout(this.rest);
    if (!this.nodes) {
      const buffer = this.library.get(this.voice.take);
      if (!buffer) {
        this.wait();
        return;
      }
      this.nodes = this.start(buffer);
    }
    const { sources, casing, out, sent } = this.nodes;
    const { speed, bright, gain, hushed, slew = SLEW } = this.voice;
    const now = this.context.currentTime;
    const follow = load > 0 ? slew[0] : slew[1];
    const loud = hushed ? Math.min(1, noise) : load;
    const at = ([rest, span]: readonly [number, number], share: number) => rest + span * share;
    for (const { playbackRate } of sources)
      playbackRate.setTargetAtTime(at(speed, load), now, follow);
    casing.frequency.setTargetAtTime(at(bright, loud), now, follow);
    for (const node of [out, sent])
      node?.gain.setTargetAtTime(load > 0 ? at(gain, loud) : 0, now, follow);
    if (load <= 0)
      this.rest = window.setTimeout(
        () => {
          this.stop();
        },
        follow * REST * 1000,
      );
  }

  /** It is running before its recording is here, and is heard as soon as that comes. */
  private wait(): void {
    if (this.asked) return;
    this.asked = true;
    void this.library.load(this.voice.take).then((buffer) => {
      if (buffer && !this.nodes) this.set(this.load, this.noise);
    });
  }

  stop(): void {
    window.clearTimeout(this.rest);
    this.load = 0;
    if (!this.nodes) return;
    const { sources, out, sent } = this.nodes;
    this.nodes = null;
    for (const source of sources) source.stop();
    out.disconnect();
    sent?.disconnect();
  }
}
