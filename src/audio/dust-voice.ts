import type { LocalWeather, SkyService } from '../contracts';
import { hush, type SoundLayer } from './layer';

/** What of the storm reaches the ear: through a wall it is only the push of it. */
export interface Blown {
  readonly dust: number;
  readonly wind: number;
  readonly walls: boolean;
}
export const calm: Blown = { dust: 0, wind: 0, walls: false };
export const blown = (
  sky: (Pick<SkyService, 'wind'> & { readonly local?: LocalWeather }) | undefined,
  walls: boolean,
): Blown => (sky?.local?.dust ? { dust: sky.local.dust, wind: sky.wind, walls } : calm);

/**
 * Dust going by over bare rock: a dry hiss that leans to one side and then the other, and a low
 * moan under it. When the wind drops only the hiss is left, very soft, for as long as it hangs.
 */
export class DustVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private caption: ((text: string) => void) | null = null;
  private nodes: ReturnType<DustVoice['start']> | null = null;
  private heard = false;

  constructor(private readonly weather: () => Blown) {}

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
  ): void {
    this.context = context;
    this.output = output;
    this.caption = caption;
    signal.addEventListener(
      'abort',
      () => {
        this.stop();
        this.context = this.output = this.caption = null;
      },
      { once: true },
    );
  }

  private start(ctx: AudioContext, output: AudioNode) {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(output);
    const sheet = hush(ctx, 907, 6.1);
    const sources: AudioScheduledSourceNode[] = [];
    const band = (hertz: number, q: number, from: number, side: number, gusts: number) => {
      const source = ctx.createBufferSource();
      source.buffer = sheet;
      source.loop = true;
      source.start(0, from);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hertz;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      // Gusts: two slow waves that never fall together twice.
      const slow = ctx.createOscillator();
      slow.frequency.value = gusts;
      const depth = ctx.createGain();
      depth.gain.value = 0;
      slow.connect(depth).connect(gain.gain);
      slow.start();
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      source.connect(filter).connect(gain).connect(place).connect(out);
      sources.push(source, slow);
      return { level: gain.gain, gust: depth.gain, pitch: filter.frequency };
    };
    return {
      out,
      sources,
      hiss: [band(3100, 0.6, 0, -0.55, 0.13), band(4300, 0.7, 2.3, 0.55, 0.19)],
      moan: band(310, 3.2, 4.4, 0.1, 0.083),
    };
  }

  /** Call a few times a second. */
  update(): void {
    const { context: ctx, output } = this;
    if (!ctx || !output) return;
    const { dust, wind, walls } = this.weather();
    if (dust < 0.02) {
      this.stop(1.5);
      this.heard = false;
      return;
    }
    if (!this.heard && dust > 0.2) {
      this.heard = true;
      this.caption?.(walls ? 'Dust scours the hull.' : 'Dust hisses over the rock.');
    }
    this.nodes ??= this.start(ctx, output);
    const { out, hiss, moan } = this.nodes;
    const now = ctx.currentTime;
    const slide = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, 0.8);
    const gale = Math.max(0, (wind - 0.2) / 0.7);
    slide(out.gain, dust);
    for (const { level, gust } of hiss) {
      const loud = (walls ? 0.02 : 0.075) * (0.18 + 0.82 * gale);
      slide(level, loud);
      slide(gust, 0.55 * loud);
    }
    slide(moan.level, (walls ? 0.2 : 0.3) * gale);
    slide(moan.gust, 0.14 * gale);
    slide(moan.pitch, 250 + 120 * gale);
  }

  private stop(after = 0): void {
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
