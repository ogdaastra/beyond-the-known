import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

/** What the water of a great room under the sea floor is doing round the explorer. Each from 0 to 1. */
export interface Rooms {
  /** Inside at all. Less of it comes through a hull. */
  readonly level: number;
  /** Sand coming down, and on which side of them: -1 on the left, and 1 on the right. */
  readonly sand: number;
  readonly side: number;
  /** Water being drawn past them, down through a narrow place. */
  readonly draw: number;
  /** A forest that moves overhead. */
  readonly leaves: number;
  /** Rock that is hot from below. */
  readonly heat: number;
  /** Something is said about each room once. The name of this one, and the words. */
  readonly room: string | null;
  readonly words: string | null;
}

const LOUD = { sand: 0.31, draw: 0.084, leaves: 0.09, heat: 0.048, simmer: 0.019 } as const;

/**
 * The sounds with no beginning in the rooms under the trench. There is no hum of the open sea down
 * here. Whatever is heard comes from something, and on the last floor there is nothing.
 */
export class RoomsVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private caption: (text: string) => void = () => undefined;
  private readonly told = new Set<string>();
  private nodes: ReturnType<RoomsVoice['build']> | null = null;

  constructor(private readonly heard: () => Rooms) {}

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
  ): void {
    this.context = context;
    this.caption = caption;
    this.nodes = this.build(context, output, library);
    signal.addEventListener('abort', () => (this.nodes = null), { once: true });
  }

  private build(ctx: AudioContext, output: AudioNode, library: Library) {
    const pan = ctx.createStereoPanner();
    pan.connect(output);
    const strand = (name: string, wide: number, to: AudioNode = output) =>
      new Strand(ctx, library, `world/${name}-1`, to, { wide });
    return {
      pan: pan.pan,
      sand: strand('sand-fall', 0.3, pan),
      draw: strand('water-draw', 0.5),
      leaves: strand('plants-sway', 0.9),
      heat: strand('rock-heat', 0.5),
      simmer: strand('rock-simmer', 0.9),
    };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, nodes } = this;
    if (!ctx || !nodes) return;
    const { level, sand, side, draw, leaves, heat, room, words } = this.heard();
    if (room && words && level > 0.5 && !this.told.has(room)) {
      this.told.add(room);
      this.caption(words);
    }
    nodes.pan.setTargetAtTime(side * 0.7, ctx.currentTime, 0.15);
    nodes.sand.set(level * LOUD.sand * sand, 0.4);
    // It is drawn faster the harder it pulls.
    nodes.draw.set(level * LOUD.draw * draw, 0.4, 0.75 + 0.35 * draw);
    nodes.leaves.set(level * LOUD.leaves * leaves);
    nodes.heat.set(level * LOUD.heat * heat);
    nodes.simmer.set(level * LOUD.simmer * heat ** 2);
  }
}
