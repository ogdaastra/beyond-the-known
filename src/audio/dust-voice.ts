import type { LocalWeather, SkyService } from '../contracts';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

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
 * Dust going by over bare rock: the hiss of a sandstorm, and the moan of the wind under it. When the
 * wind drops only the hiss is left, very soft, for as long as it hangs.
 */
export class DustVoice implements SoundLayer {
  private caption: ((text: string) => void) | null = null;
  private strands: { readonly hiss: Strand; readonly moan: Strand } | null = null;
  private heard = false;

  constructor(private readonly weather: () => Blown) {}

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
  ): void {
    this.caption = caption;
    this.strands = {
      hiss: new Strand(context, library, 'world/wind-dust-1', output, { wide: 0.9 }),
      moan: new Strand(context, library, 'world/wind-howl-1', output, { wide: 0.5 }),
    };
    signal.addEventListener('abort', () => (this.strands = null), { once: true });
  }

  /** Call a few times a second. */
  update(): void {
    if (!this.strands) return;
    const { dust, wind, walls } = this.weather();
    if (dust < 0.02) this.heard = false;
    if (!this.heard && dust > 0.2) {
      this.heard = true;
      this.caption?.(walls ? 'Dust scours the hull.' : 'Dust hisses over the rock.');
    }
    const { hiss, moan } = this.strands;
    const gale = Math.max(0, (wind - 0.2) / 0.7);
    const here = dust < 0.02 ? 0 : dust;
    hiss.set(here * (walls ? 0.04 : 0.27) * (0.28 + 0.72 * gale));
    moan.set(here * (walls ? 0.086 : 0.22) * gale, 0.8, 0.9 + 0.2 * gale);
  }
}
