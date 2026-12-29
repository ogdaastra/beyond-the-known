import type { Vec3 } from '../contracts';
import { lays, pair, type Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { bellRecordings } from './recorded/bell';
import { Strand } from './strand';

/** What there is to be heard in a glass ball on a cable. Each from 0 to 1, unless it says otherwise. */
export interface InBell {
  /** Somebody sits in it, and it hangs in the water. */
  readonly inside: boolean;
  readonly deep: number;
  /** The winch, by how fast it runs, and the way up to it. */
  readonly winch: number;
  /** The water that rises past it, which is the one thing down here that never stops. */
  readonly rises: number;
  /** How much the cable has to hold. */
  readonly pull: number;
  /** Something as long as a street is dragged over the rock: how near, and from where. */
  readonly drags: number;
  readonly from: Vec3;
}

const LOUD = {
  rises: 0.05,
  moan: 0.02,
  winch: 0.035,
  wire: 0.02,
  hangs: 0.02,
  drags: 0.2,
} as const;

/**
 * What goes on for as long as they hang there. It is quiet enough in a ball of glass that somebody
 * who listens knows how fast the winch runs and how hard the water comes up, and hears it stop.
 */
export class BellVoice implements SoundLayer {
  /** It may not go down with the world when something comes near, because then it is all there is. */
  readonly bus = 'loud';
  private library: Library | null = null;
  private nodes: ReturnType<BellVoice['build']> | null = null;
  private fetched = false;

  constructor(private readonly heard: () => InBell) {}

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    _caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    this.library = library;
    this.nodes = this.build(context, field, library);
    signal.addEventListener('abort', () => (this.nodes = this.library = null), { once: true });
  }

  private build(ctx: AudioContext, field: Field, library: Library) {
    const [above, side] = [field.aim(), field.aim()];
    above.point([0, 1, 0], 0.4);
    const round = (name: string, lay = lays.sea) =>
      new Strand(ctx, library, name, field.round, { lay });
    return {
      above,
      side,
      rises: round('world/water-draw-1', lays.underfoot),
      moan: round('world/wind-howl-1', lays.overhead),
      hangs: round('world/bed-trench-1'),
      winch: new Strand(ctx, library, 'tools/bell-winch-1', above.input, { lay: pair }),
      wire: new Strand(ctx, library, 'world/steel-hum-1', above.input, { lay: pair }),
      drags: new Strand(ctx, library, 'tools/brooder-drag-1', side.input, { lay: pair }),
    };
  }

  /** Call a few times a second. */
  update(): void {
    const { library, nodes } = this;
    if (!library || !nodes) return;
    const { inside, deep, winch, rises, pull, drags, from } = this.heard();
    if (inside && !this.fetched) {
      this.fetched = true;
      // Whoever sits in it hears each of these at the moment that it happens, or not at all.
      library.prepare([...bellRecordings.values()].flatMap(({ takes }) => takes));
    }
    const on = inside ? 1 : 0;
    nodes.rises.set(on * LOUD.rises * rises, 0.6, 0.55 + 0.25 * rises);
    nodes.moan.set(on * LOUD.moan * rises ** 1.5, 0.9, 0.36 + 0.2 * rises);
    nodes.hangs.set(on * LOUD.hangs * deep, 1.2, 0.7);
    nodes.winch.set(on * LOUD.winch * winch, 0.25, 0.45 + 0.45 * winch);
    nodes.wire.set(on * LOUD.wire * deep * (0.35 + pull), 0.6, 0.8 + 0.3 * pull);
    nodes.side.point(from, 0.5);
    nodes.drags.set(on * LOUD.drags * drags, 0.35, 0.36 + 0.14 * drags);
  }
}
