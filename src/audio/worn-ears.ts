import type { Vec3 } from '../contracts';
import { WORDS, type Heard } from './ear-bench';
import worklet from './ears.worklet.ts?worker&url';
import type { Told } from './ears.worklet';

/** Sounds that can be heard through them at once, and groups of the mix that they can belong to. */
const SEATS = 64;
const GROUPS = 16;

/** A sound among those that are heard through somebody's ears. */
export interface Seat {
  /** Where it goes in, which is one of the inputs of `node`. */
  readonly node: AudioNode;
  readonly input: number;
  /** A direction, seen from the head, and how many metres off it is. */
  aim(way: Vec3, far: number): void;
  leave(): void;
}

const loads = new WeakMap<BaseAudioContext, Promise<void>>();

/** Real ears that stand in for those that a browser has. */
export class WornEars {
  private readonly free: number[];
  private readonly groups = new Map<AudioNode, number>();
  private readonly said = new Map<number, number[]>();
  private telling = false;

  private constructor(
    private readonly node: AudioWorkletNode,
    seats: number,
  ) {
    this.free = Array.from({ length: seats }, (_, i) => seats - 1 - i);
  }

  static async make(context: BaseAudioContext, seats = SEATS): Promise<WornEars> {
    // Only a page with a safe connection has them.
    if (!('audioWorklet' in context)) throw new Error('No worklets');
    let load = loads.get(context);
    if (!load) loads.set(context, (load = context.audioWorklet.addModule(worklet)));
    await load;
    return new WornEars(
      new AudioWorkletNode(context, 'ears', {
        numberOfInputs: seats,
        numberOfOutputs: GROUPS,
        outputChannelCount: Array.from({ length: GROUPS }, () => 2),
        // Whatever has a place has one channel.
        channelCount: 1,
        channelCountMode: 'explicit',
      }),
      seats,
    );
  }

  private post(told: Told): void {
    this.node.port.postMessage(told);
  }

  wear(heard: Heard): void {
    this.post(heard);
  }

  /** Null if there is no room for another. */
  seat(output: AudioNode): Seat | null {
    let group = this.groups.get(output);
    if (group === undefined) {
      group = this.groups.size;
      if (group >= GROUPS) return null;
      this.groups.set(output, group);
      this.node.connect(output, group);
    }
    const input = this.free.pop();
    if (input === undefined) return null;
    const { node, said, free } = this;
    let fresh = 1;
    const out = group;
    return {
      node,
      input,
      aim: ([x, y, z], far) => {
        const before = said.get(input);
        said.set(input, [input, Math.max(fresh, before?.[1] ?? 0), out, x, y, z, far]);
        fresh = 0;
        this.tell();
      },
      leave: () => {
        said.delete(input);
        free.unshift(input);
      },
    };
  }

  /** All that has moved in one frame is said at once. */
  private tell(): void {
    if (this.telling) return;
    this.telling = true;
    queueMicrotask(() => {
      this.telling = false;
      if (!this.said.size) return;
      const words = new Float32Array(WORDS * this.said.size);
      let at = 0;
      for (const each of this.said.values()) words.set(each, WORDS * at++);
      this.said.clear();
      this.post(words);
    });
  }

  dispose(): void {
    this.post(null);
    this.node.disconnect();
  }
}
