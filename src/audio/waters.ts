import type { Presence } from '../contracts';
import { hush, type SoundLayer } from './layer';
import { noise } from './field-sounds';

/** What the open water of one place is made of. Levels are for the middle of it. */
interface Water {
  /** The long push and pull under everything: pitch and level. */
  readonly surge: readonly [hertz: number, level: number];
  /** The body of it: pitch, sharpness and level. */
  readonly body: readonly [hertz: number, q: number, level: number];
  /** The edge: pitch and level. */
  readonly edge: readonly [hertz: number, level: number];
  /** Two notes that the place itself rings with. Sharp ones, that only just stand out of the water. */
  readonly rings: readonly [low: number, high: number, level: number];
  /** Thousands of small claws in the rocks. */
  readonly crackle: number;
  /** How fast it all moves. */
  readonly sway: number;
}

/** The notes are those of the music there, so that neither is ever out of tune with the other. */
const waters: Readonly<Record<string, Water>> = {
  // Light, busy water over reefs.
  arrival_basin: {
    ...{ surge: [130, 0.5], body: [520, 0.7, 0.32], edge: [2600, 0.09] },
    ...{ rings: [329.6, 493.9, 0.05], crackle: 0.42, sway: 0.16 },
  },
  // Halls of drowned stone, that hum back.
  submerged_ruins: {
    ...{ surge: [105, 0.55], body: [280, 1.4, 0.3], edge: [1500, 0.03] },
    ...{ rings: [277.2, 415.3, 0.42], crackle: 0.1, sway: 0.09 },
  },
  // Water through pipes and windows. High and thin, and always on one note.
  silent_city: {
    ...{ surge: [150, 0.3], body: [740, 2, 0.17], edge: [3300, 0.05] },
    ...{ rings: [493.9, 740, 0.5], crackle: 0.05, sway: 0.21 },
  },
  // So much of it that there is nothing to hear. Only the weight, coming and going.
  drowned_expanse: {
    ...{ surge: [78, 1], body: [165, 0.9, 0.5], edge: [900, 0.012] },
    ...{ rings: [207.7, 220, 0.12], crackle: 0, sway: 0.045 },
  },
  // Rock that is still moving. Grit in the water, and two notes that rub.
  the_fracture: {
    ...{ surge: [96, 0.7], body: [390, 0.8, 0.42], edge: [1900, 0.075] },
    ...{ rings: [370, 392, 0.26], crackle: 0.16, sway: 0.27 },
  },
  // A lake with a roof. Hardly any water in the sound at all, and a great deal of roof.
  the_hollow: {
    ...{ surge: [82, 0.45], body: [247, 3.5, 0.3], edge: [1200, 0.01] },
    ...{ rings: [329.6, 415.3, 0.34], crackle: 0, sway: 0.06 },
  },
};
/** What is heard in it now and then, and the least and most seconds between two of them. */
export const chances: Readonly<
  Record<string, readonly [cue: string, least: number, most: number]>
> = {
  arrival_basin: ['sea_grunts', 14, 40],
  submerged_ruins: ['sea_toll', 22, 60],
  silent_city: ['sea_pipes', 18, 48],
  the_fracture: ['sea_cracks', 16, 45],
  the_hollow: ['sea_drops', 9, 30],
};

const LOUD = 0.42;

export interface Swimming {
  /** 0 out of the water, or in a place that has a voice of its own. Less through a hull. */
  readonly level: number;
  readonly depth: number;
  readonly places: readonly Presence[];
  /** Long waves overhead, and where in one of them this is: 1 under a crest, -1 under a trough. */
  readonly swell?: number;
  readonly heave?: number;
  /** Dust on its way down through the water. */
  readonly silt?: number;
}

/** Shrimps, mostly, or whatever does here what shrimps do. */
function crackling(ctx: BaseAudioContext): AudioBuffer {
  const rate = 24000;
  const seconds = 7.3;
  const buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
  const samples = buffer.getChannelData(0);
  const random = noise(3301);
  for (let n = 0; n < 520; n++) {
    const at = Math.floor(Math.abs(random()) * samples.length);
    const level = 0.12 + 0.88 * Math.abs(random()) ** 5;
    const pitch = 0.9 + 0.7 * Math.abs(random());
    for (let i = 0; i < 90; i++) {
      const k = (at + i) % samples.length;
      samples[k] = (samples[k] ?? 0) + level * Math.sin(i * pitch) * Math.exp(-i / 13);
    }
  }
  return buffer;
}

/**
 * The open sea of each region. All of them are the same few bands of noise, tuned to wherever the
 * explorer is, so going from one place to the next is a slide and costs nothing.
 */
export class Waters implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private nodes: ReturnType<Waters['start']> | null = null;
  private caption: ((text: string) => void) | null = null;
  /** What it has said in words already. Again only after it has been gone. */
  private readonly said = new Set<string>();

  constructor(private readonly swimming: () => Swimming) {}

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption?: (text: string) => void,
  ): void {
    this.caption = caption ?? null;
    this.context = context;
    this.output = output;
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = null;
      },
      { once: true },
    );
  }

  private start(ctx: AudioContext, output: AudioNode) {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(output);
    const sources: AudioScheduledSourceNode[] = [];
    const sheet = hush(ctx, 131, 7.7);
    const band = (type: BiquadFilterType, from: number, side: number, pace = 1) => {
      const source = ctx.createBufferSource();
      source.buffer = sheet;
      source.loop = true;
      // No two of them are ever at the same place in it twice.
      source.playbackRate.value = pace;
      source.start(0, from);
      sources.push(source);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      source.connect(filter).connect(gain).connect(place).connect(out);
      return { filter, level: gain.gain };
    };
    const swayed = (param: AudioParam, share: number) => {
      const depth = ctx.createGain();
      depth.gain.value = 0;
      param.value = 0;
      const slow = ctx.createOscillator();
      slow.frequency.value = 0.1 * share;
      slow.connect(depth).connect(param);
      slow.start();
      sources.push(slow);
      return { rate: slow.frequency, reach: depth.gain, share };
    };
    const surge = band('lowpass', 0, 0);
    const [left, right] = [band('bandpass', 1.9, -0.6, 0.89), band('bandpass', 4.4, 0.6, 1.07)];
    const edge = band('bandpass', 3.1, 0.2, 0.94);
    edge.filter.Q.value = 0.5;
    const rings = [band('bandpass', 5.3, -0.45, 0.41), band('bandpass', 0.8, 0.45, 0.47)];
    for (const { filter } of rings) filter.Q.value = 55;
    const crackle = ctx.createGain();
    crackle.gain.value = 0;
    crackle.connect(out);
    const rocks = crackling(ctx);
    for (const [pace, side] of [
      [1, -0.7],
      [0.83, 0.7],
    ] as const) {
      const claws = ctx.createBufferSource();
      claws.buffer = rocks;
      claws.loop = true;
      claws.playbackRate.value = pace;
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      claws.connect(place).connect(crackle);
      claws.start();
      sources.push(claws);
    }
    return {
      ...{ out, sources, surge, left, right, edge, rings, crackle: crackle.gain },
      sways: [surge, left, right, edge].map(({ level }, i) =>
        swayed(level, [1, 0.71, 0.59, 1.37][i] ?? 1),
      ),
    };
  }

  private tell(what: string, much: number): void {
    if (much < 0.02) this.said.delete(what);
    if (much < 0.35 || this.said.has(what)) return;
    this.said.add(what);
    this.caption?.(what);
  }

  /** Call a few times a second. Everything slides to where it belongs. */
  update(): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    const { level, depth, places, swell = 0, heave = 0, silt = 0 } = this.swimming();
    if (level > 0) {
      this.tell('The sea heaves, slow and heavy.', swell);
      this.tell('Fine grit ticks through the water.', silt);
    }
    let all = 0;
    for (const { region, weight } of places) if (waters[region]) all += weight;
    if (level <= 0 || all <= 0) {
      this.stop(1.5);
      return;
    }
    this.nodes ??= this.start(ctx, output);
    const { nodes } = this;
    const now = ctx.currentTime;
    const mix = (pick: (water: Water) => number) => {
      let sum = 0;
      for (const { region, weight } of places) {
        const water = waters[region];
        if (water) sum += (pick(water) * weight) / all;
      }
      return sum;
    };
    const slide = (param: AudioParam, value: number, seconds = 1.5) =>
      param.setTargetAtTime(value, now, seconds);
    // Light and claws belong to the top of the sea. Further down only the slow parts are left.
    const down = Math.exp(-depth / 34);
    slide(nodes.out.gain, LOUD * level * Math.min(1, all * 1.3), 0.5);
    slide(nodes.surge.filter.frequency, mix(({ surge }) => surge[0]) * (0.7 + 0.3 * down));
    for (const [i, { filter }] of [nodes.left, nodes.right].entries()) {
      slide(filter.frequency, mix(({ body }) => body[0]) * (0.62 + 0.38 * down) * (1 + 0.13 * i));
      slide(
        filter.Q,
        mix(({ body }) => body[1]),
      );
    }
    slide(
      nodes.edge.filter.frequency,
      mix(({ edge }) => edge[0]),
    );
    // Each long wave is heard as it is felt: loudest as the crest goes over.
    const wave = swell * (0.35 + 0.75 * Math.max(0, heave));
    const levels = [
      mix(({ surge }) => surge[1]) * (0.75 + 0.5 * (1 - down)) * (1 + wave),
      mix(({ body }) => body[2]) * (0.6 + 0.4 * down) * (1 + 0.9 * wave),
      mix(({ body }) => body[2]) * (0.6 + 0.4 * down) * (1 + 0.9 * wave),
      mix(({ edge }) => edge[1]) * down + 0.16 * silt,
    ];
    const sway = mix((water) => water.sway);
    [nodes.surge, nodes.left, nodes.right, nodes.edge].forEach(({ level: gain }, i) => {
      slide(gain, 0.64 * (levels[i] ?? 0));
      const slow = nodes.sways[i];
      if (!slow) return;
      slide(slow.reach, 0.33 * (levels[i] ?? 0));
      slide(slow.rate, sway * slow.share);
    });
    nodes.rings.forEach(({ filter, level: gain }, i) => {
      slide(
        filter.frequency,
        mix(({ rings }) => rings[i as 0 | 1]),
      );
      slide(gain, mix(({ rings }) => rings[2]) * (1.6 - 0.5 * i));
    });
    slide(nodes.crackle, 0.5 * mix(({ crackle }) => crackle) * down + 0.5 * silt);
  }

  stop(after = 0): void {
    if (!this.nodes || !this.context) return;
    const { sources, out } = this.nodes;
    this.nodes = null;
    const now = this.context.currentTime;
    out.gain.setTargetAtTime(0, now, after / 4 + 0.01);
    for (const source of sources) source.stop(now + after);
    const [first] = sources;
    if (first)
      first.onended = () => {
        out.disconnect();
      };
  }
}
