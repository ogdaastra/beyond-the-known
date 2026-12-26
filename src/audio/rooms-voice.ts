import type { Vec3 } from '../contracts';
import { lays, pair, type Field, type Lay } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

/** What the water of a great room under the sea floor is doing round the explorer. Each from 0 to 1. */
export interface Rooms {
  /** Inside at all. Less of it comes through a hull. */
  readonly level: number;
  /** Sand coming down, and which way it is: short when it is on every side. */
  readonly sand: number;
  readonly fall: Vec3;
  /** Water being drawn past them, down through a narrow place. */
  readonly draw: number;
  readonly mouth: Vec3;
  /** A forest that moves overhead. */
  readonly leaves: number;
  /** Rock that is hot from below. */
  readonly heat: number;
  /** Something is said about each room once. The name of this one, and the words. */
  readonly room: string | null;
  readonly words: string | null;
}

const LOUD = { sand: 0.31, draw: 0.084, leaves: 0.09, heat: 0.048, simmer: 0.028 } as const;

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
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.caption = caption;
    this.nodes = this.build(context, field, library);
    signal.addEventListener('abort', () => (this.nodes = null), { once: true });
  }

  private build(ctx: AudioContext, field: Field, library: Library) {
    const [fall, mouth] = [field.aim(), field.aim()];
    const strand = (name: string, lay: Lay, to: AudioNode = field.round) =>
      new Strand(ctx, library, `world/${name}-1`, to, { lay });
    return {
      fall,
      mouth,
      sand: strand('sand-fall', pair, fall.input),
      draw: strand('water-draw', pair, mouth.input),
      leaves: strand('plants-sway', lays.overhead),
      heat: strand('rock-heat', lays.underfoot),
      simmer: strand('rock-simmer', lays.sea),
    };
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, nodes } = this;
    if (!ctx || !nodes) return;
    const { level, sand, fall, draw, mouth, leaves, heat, room, words } = this.heard();
    if (room && words && level > 0.5 && !this.told.has(room)) {
      this.told.add(room);
      this.caption(words);
    }
    nodes.fall.point(fall, 0.15 + 0.85 * (1 - Math.min(1, Math.hypot(...fall))));
    nodes.mouth.point(mouth, 0.35);
    nodes.sand.set(level * LOUD.sand * sand, 0.4);
    // It is drawn faster the harder it pulls.
    nodes.draw.set(level * LOUD.draw * draw, 0.4, 0.75 + 0.35 * draw);
    nodes.leaves.set(level * LOUD.leaves * leaves);
    nodes.heat.set(level * LOUD.heat * heat);
    nodes.simmer.set(level * LOUD.simmer * heat ** 2);
  }
}
