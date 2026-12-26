import { DataTexture, MathUtils, type Texture } from 'three';
import type { SkyService } from '../contracts';
import type { SkyLook } from './daylight';

const { clamp, lerp, smoothstep } = MathUtils;

/** Seconds of sky for the light to follow the cloud. Cloud has soft edges. */
const SOFT = 1.3;
/** Sines of the sun's height, below which a cloud on the horizon says nothing about the light here. */
const [LOW, HIGH] = [0.04, 0.16];

/**
 * The shade of the cloud that is in front of the sun. It reads the one place in the painted sheet
 * where the sun stands, so that the light goes when a cloud is seen to cover it, and comes back with
 * its edge. In a wind that is often. It costs nothing to draw.
 */
export function createShade() {
  let grain: { readonly data: Uint8Array; readonly size: number } | null = null;
  let shade = 0;
  let last = Number.NaN;
  /** The same as `texture2D(folds, at).b`. */
  const fold = (u: number, v: number) => {
    if (!grain) return 0;
    const { data, size } = grain;
    const [x, y] = [u * size - 0.5, v * size - 0.5];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const at = (a: number, b: number) =>
      data[
        4 * (MathUtils.euclideanModulo(a, size) + size * MathUtils.euclideanModulo(b, size)) + 2
      ] ?? 0;
    const [s, t] = [x - i, y - j];
    return lerp(lerp(at(i, j), at(i + 1, j), s), lerp(at(i, j + 1), at(i + 1, j + 1), s), t) / 255;
  };
  return {
    setGrain(texture: Texture) {
      if (!(texture instanceof DataTexture)) return;
      const { data, width } = texture.image;
      if (data instanceof Uint8Array) grain = { data, size: width };
    },
    /** Take the light of one hidden sun out of `look`. */
    fall(look: SkyLook, sky: SkyService) {
      const { cloud, gloom, seconds, travel } = sky;
      const [x, y, z] = sky.sun;
      let hidden = 0;
      if (grain && travel && y > LOW) {
        // The same sums as `cloudSheet`, `cloudGrain` and `cloudBody`.
        const far = 0.115 / (y + 0.17);
        const [u, v] = [x * far - travel[0], z * far - travel[1]];
        const [a, b] = [(seconds * 0.00019) % 1, (seconds * 0.00013) % 1];
        const body = fold(u, v) * 0.72 + fold(u * 2.7 + 0.31 + a, v * 2.7 + 0.31 + b) * 0.28;
        const edge = lerp(0.8, 0.26, cloud);
        hidden = smoothstep(body, edge, edge + 0.2) * smoothstep(cloud, 0.1, 0.22);
        // Under a closed sheet it is dark already.
        hidden *= smoothstep(y, LOW, HIGH) * (1 - smoothstep(cloud, 0.6, 0.9)) * (1 - gloom);
      }
      const passed = seconds - last;
      last = seconds;
      const follow = passed >= 0 && passed < 5 ? 1 - Math.exp(-passed / SOFT) : 1;
      shade = clamp(shade + (hidden - shade) * follow, 0, 1);
      if (shade < 0.002) return;
      look.keyPower *= 1 - 0.52 * shade;
      look.beam *= 1 - 0.75 * shade;
      look.disc *= 1 - 0.8 * shade;
      look.sea *= 1 - 0.16 * shade;
    },
  };
}
