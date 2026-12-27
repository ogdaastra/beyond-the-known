import type { Vec3 } from '../contracts';
import type { Aim, Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

/** Running water, as it comes to the ear from all of a stream at once. */
export interface Running {
  /** 0 out of earshot, and 1 beside it. */
  readonly level: number;
  /** Which way it is from here, no longer than 1. It is short when the water is on several sides. */
  readonly from: Vec3;
  /** 0 for a brook over stones, and 1 for a fall. */
  readonly rush: number;
}

/** What a place with running water in it is recorded as: gently, and in full rush. */
export interface Course {
  readonly gentle: string;
  readonly rushing: string;
  /** How loud each of the two is, close by. */
  readonly loud: readonly [gentle: number, rushing: number];
  words(rush: number): string;
}

export const streams: Course = {
  gentle: 'world/stream-brook-1',
  rushing: 'world/stream-fall-1',
  loud: [0.41, 0.16],
  words: (rush) =>
    rush > 0.6
      ? 'Water falls a long way.'
      : rush > 0.12
        ? 'Water splashes into a pool.'
        : 'Water runs over stones.',
};

/** Under water: gas on its way up, and a current that nobody can stand in. */
export const narrows: Course = {
  gentle: 'world/gas-boil-1',
  rushing: 'world/water-rush-1',
  loud: [0.32, 0.65],
  words: (rush) => (rush > 0.6 ? 'Water rushes past.' : 'Gas boils up through the water.'),
};

/** Under water: the breath of something very large. */
export const holes: Course = {
  gentle: 'world/gas-boil-1',
  rushing: 'world/water-rush-1',
  loud: [0.26, 0],
  words: () => 'Air bubbles out of its back.',
};

/** Running water, near or far. It is one of the ways to find water without seeing it. */
export class BrookVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private caption: (text: string) => void = () => undefined;
  private told = false;
  private nodes: {
    readonly gentle: Strand;
    readonly rushing: Strand;
    readonly tone: BiquadFilterNode;
    readonly aim: Aim;
  } | null = null;

  constructor(
    private readonly heard: () => Running,
    private readonly course: Course = streams,
  ) {}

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
    const aim = field.aim();
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.3;
    tone.connect(aim.input);
    const strand = (name: string) => new Strand(context, library, name, tone);
    const { gentle, rushing } = this.course;
    this.nodes = { gentle: strand(gentle), rushing: strand(rushing), tone, aim };
    signal.addEventListener('abort', () => (this.nodes = null), { once: true });
  }

  /** Call a few times a second. Everything slides to its new level. */
  update(): void {
    const { context: ctx, nodes } = this;
    if (!ctx || !nodes) return;
    const { level: loud, from, rush } = this.heard();
    if (loud < 0.004) this.told = false;
    const level = loud < 0.012 ? 0 : loud;
    if (!this.told && level > 0.16) {
      this.told = true;
      this.caption(this.course.words(rush));
    }
    const now = ctx.currentTime;
    const [gentle, rushing] = this.course.loud;
    nodes.gentle.set(gentle * level * Math.sqrt(1 - rush), 0.3);
    nodes.rushing.set(rushing * level * Math.sqrt(rush), 0.3);
    if (!level) return;
    // Air takes the top off anything far away.
    nodes.tone.frequency.setTargetAtTime(700 + 13000 * level ** 1.5, now, 0.3);
    nodes.aim.point(from, 0.15 + 0.85 * (1 - Math.min(1, Math.hypot(...from))));
  }
}
