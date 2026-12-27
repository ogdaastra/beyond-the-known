import type { Vec3 } from '../contracts';
import type { Led, Manner } from './corners';
import type { Bus } from './desk';
import type { Field } from './field';
import type { Library } from './library';
import type { Point } from './point';

/** A part of the mix with nodes of its own. It joins once the browser has allowed any sound. */
export interface SoundLayer {
  /** The world, unless it says otherwise. */
  readonly bus?: Bus;
  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void;
  /** How many of its sounds have a place that each ear hears in its own way, where that counts. */
  readonly placed?: number;
  /** Where what this engine sends out into the water goes, once this has joined the mix. */
  outside?(engine: string): AudioNode | null;
}

/** What stands between a short sound and the ear: a wall, the water, the room it is heard in. */
export interface Passage {
  /** Dry, and under rock that nobody built. */
  readonly underRock?: boolean;
  /**
   * Returns the node to listen to in place of `source`. `carry` is how far it is loud, in metres, and
   * `answer` how much of the room's answer there is to be, from 0 to 1.
   */
  pass(source: AudioNode, position?: Vec3, carry?: number, answer?: number, led?: Led): AudioNode;
  /** A second way out of something that never stops, by way of the room, with nothing in it yet. */
  reply?(source: AudioNode): GainNode | null;
  /** How much of a sound from `away` metres the room gives back, where 1 is all that it ever does. */
  share?(away: number, carry: number): number;
  /** Finds the way that a sound takes from there to the ear. */
  lead?(position: Vec3, manner: Manner): Led | undefined;
  /** Keeps `point` where the sound is heard from, until `leave`. */
  follow?(led: Led, point: Point): void;
  leave?(led: Led): void;
}

/** Four seconds of even noise. Long enough that nobody hears it come round. */
export function hush(context: BaseAudioContext, seed: number, seconds = 4): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let state = seed;
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    samples[i] = state / 2147483648;
  }
  return buffer;
}
