import type { Presence } from '../contracts';
import { lays, type Field, type Lay } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Drops } from './drops';
import { crowdOf, livesAt, SeaHoursVoice, type SeaHours } from './sea-hours';
import { Strand } from './strand';

/** What the open water of one place sounds like: a recording made under water somewhere on Earth. */
interface Water {
  readonly recording: string;
  readonly level: number;
  /** How fast it goes by, where 1 is as it was recorded. Slower is larger. */
  readonly pace?: number;
}

const waters: Readonly<Record<string, Water>> = {
  // Light, busy water over a rocky reef.
  arrival_basin: { recording: 'world/sea-reef-1', level: 0.18 },
  // Still water at night, with small life far off in it.
  submerged_ruins: { recording: 'world/sea-halls-1', level: 0.22 },
  // The inside of a pipe that stands in the water.
  silent_city: { recording: 'world/sea-pipe-1', level: 0.24 },
  // The open Pacific. Only the weight of it, coming and going.
  drowned_expanse: { recording: 'world/sea-open-1', level: 0.18, pace: 0.8 },
  // Sand and gravel that never quite lie still, heard from inside them.
  the_fracture: { recording: 'world/sea-stones-1', level: 0.47 },
  // A lake under ice.
  the_hollow: { recording: 'world/sea-ice-1', level: 0.35 },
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
/** Levels beside the water of the place itself. */
const DEEP = 0.06;
const SWELL = 0.62;
const GRIT = 0.27;
const RAIN = 0.22;
/** Single drops: how many in a second in the hardest rain, and how loud one is right overhead. */
const PLINKS = 26;
const PLINK = 0.45;
/** Hertz that come through at the top of the sea, and far down in it. */
const BRIGHT = 16000;
const DULL = 900;

/** The top of the sea belongs to the waves: how much of everything else is left at a depth. */
export const underWaves = (depth: number) => Math.min(1, 0.35 + depth / 4);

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
  /** Rain on the surface. Close under it every drop is heard, and far down only that it rains. */
  readonly rain?: number;
  /** What the hour is to those who live there, and how many of them have not gone into hiding. */
  readonly hours?: SeaHours;
  readonly calm?: number;
}

const DAY: SeaHours = { dusk: 0, night: 0, dawn: 0 };

/**
 * The open sea of each region. Every place has a recording of its own, and going from one to the
 * next is a slow change from one of them to the other. Under all of them lies the same deep water.
 */
export class Waters implements SoundLayer {
  private context: AudioContext | null = null;
  private nodes: ReturnType<Waters['build']> | null = null;
  private caption: ((text: string) => void) | null = null;
  /** What it has said in words already. Again only after it has been gone. */
  private readonly said = new Set<string>();

  constructor(private readonly swimming: () => Swimming) {}

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    { round }: Field,
  ): void {
    this.caption = caption;
    this.context = context;
    this.nodes = this.build(context, round, library);
    signal.addEventListener('abort', () => (this.nodes = null), { once: true });
  }

  private build(ctx: AudioContext, output: AudioNode, library: Library) {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(output);
    // The light and the claws belong to the top of the sea.
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.Q.value = 0.3;
    top.frequency.value = BRIGHT;
    top.connect(out);
    const strand = (name: string, to: AudioNode, lay: Lay = lays.sea) =>
      new Strand(ctx, library, `world/${name}-1`, to, { lay });
    return {
      out,
      top: top.frequency,
      places: Object.entries(waters).map(
        ([region, { recording, level, pace = 1 }]) =>
          [
            region,
            level,
            new Strand(ctx, library, recording, top, { lay: lays.sea, pace }),
          ] as const,
      ),
      deep: strand('sea-deep', out, lays.underfoot),
      swell: strand('sea-swell', out, lays.overhead),
      grit: strand('sea-grit', out),
      rain: strand('rain-below', out, lays.overhead),
      plinks: new Drops(ctx, library, 'world/rain-plink-1', out, 0.15),
      hours: new SeaHoursVoice(ctx, library, top),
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
    const { context: ctx, nodes } = this;
    if (!ctx || !nodes) return;
    const swimming = this.swimming();
    const { level, depth, places, swell = 0, heave = 0, silt = 0, rain = 0 } = swimming;
    const { hours = DAY, calm = 1 } = swimming;
    let all = 0;
    let crowd = 0;
    for (const { region, weight } of places) {
      if (!waters[region]) continue;
      all += weight;
      crowd += weight * crowdOf(region);
    }
    // They live in the upper sea, and the water above them is where the hour comes from.
    const alive = all > 0 ? (crowd / all) * livesAt(depth) * calm : 0;
    if (level > 0) {
      this.tell('Croaks and grunts rise on every side.', alive * hours.dusk);
      this.tell('Purrs and knocks, near and far.', alive * hours.night * (1 - hours.dusk));
      this.tell('Quick chirps, more and more of them.', alive * hours.dawn);
      this.tell('The sea heaves, slow and heavy.', swell);
      this.tell('Fine grit ticks through the water.', silt);
    }
    const here = all > 0 ? level : 0;
    const now = ctx.currentTime;
    const down = Math.exp(-depth / 34);
    nodes.out.gain.setTargetAtTime(LOUD * here * Math.min(1, all * 1.3), now, 0.5);
    nodes.top.setTargetAtTime(DULL + (BRIGHT - DULL) * down ** 1.5, now, 1.5);
    const on = here > 0 ? 1 : 0;
    // Each long wave is heard as it is felt: loudest as the crest goes over.
    const wave = swell * (0.35 + 0.75 * Math.max(0, heave));
    for (const [region, loud, strand] of nodes.places) {
      const share = places.find((place) => place.region === region)?.weight ?? 0;
      strand.set(on * loud * Math.sqrt(share / (all || 1)) * (0.45 + 0.55 * down), 1.5);
    }
    nodes.deep.set(on * DEEP * (0.25 + 0.75 * (1 - down)), 1.5);
    nodes.swell.set(on * SWELL * wave, 1.5);
    nodes.grit.set(on * GRIT * silt, 1.5);
    nodes.hours.set(hours, on * alive);
    // Rain is loudest right under the surface, so it does not make way for the waves.
    const wet = (on * rain * Math.exp(-depth / 14)) / underWaves(depth);
    nodes.rain.set(RAIN * wet, 1.5);
    nodes.plinks.fall(PLINKS * Math.sqrt(rain), PLINK * wet, {
      above: depth,
      reach: 0.6 + 1.5 * depth,
    });
  }
}
