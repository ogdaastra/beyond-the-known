import type { Vec3 } from '../contracts';

/** A part of the mix with nodes of its own. It joins once the browser has allowed any sound. */
export interface SoundLayer {
  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
  ): void;
}

/** What stands between a short sound and the ear: a wall, the water, the room it is heard in. */
export interface Passage {
  /** Returns the node to listen to in place of `source`. `carry` is how far it is loud, in metres. */
  pass(source: AudioNode, position?: Vec3, carry?: number): AudioNode;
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
