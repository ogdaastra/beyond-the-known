import { Color, MathUtils, Vector3, type Vector4 } from 'three';
import type { LocalWeather, SkyService } from '../contracts';
import type { SkyLook } from './daylight';

/** Colours for light that is still as bright as it was, so they are above and below 1. */
const RUST = new Color(1.52, 0.8, 0.44);
const RUST_HIGH = new Color(1.42, 0.72, 0.42);
/** The same red a long way down, and what a warm lake stirs up. */
const SILT = new Color(2.3, 0.9, 0.42);
const MILK = new Color(1.32, 1.3, 0.78);
/** Light lost to every metre of water with that in it, on top of what the water takes. */
const SILT_LOSS = new Vector3(0.014, 0.036, 0.052);
const MILK_LOSS = new Vector3(0.016, 0.018, 0.026);

const luma = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const part = new Color();
const redden = (colour: Color, to: Color, share: number, level = 1) =>
  colour.lerp(part.copy(to).multiplyScalar(luma(colour) * level), share);

/** What the weather of one region does to the light over it, once the place has had its say. */
export function weatherLight(look: SkyLook, local: LocalWeather, flash: number): void {
  const { dust, swell, heave, silt } = local;
  if (dust > 0) {
    redden(look.horizon, RUST, 0.94 * dust, 0.78);
    // Nothing is left of the sky but the dust in front of it.
    look.zenith.lerp(part.copy(look.horizon).multiplyScalar(0.72), 0.85 * dust);
    look.cloudLit.lerp(look.horizon, 0.9 * dust);
    look.cloudShade.lerp(look.horizon, 0.86 * dust);
    redden(look.key, RUST, 0.7 * dust);
    redden(look.sky, RUST, 0.8 * dust);
    redden(look.ground, RUST, 0.6 * dust);
    redden(look.sun, RUST_HIGH, 0.8 * dust);
    look.keyPower *= 1 - 0.62 * dust;
    look.fillPower *= 1 - 0.12 * dust;
    look.fog *= 1 + 2.7 * dust;
    look.disc *= 1 - 0.75 * dust;
    look.beam *= 1 - 0.85 * dust;
    look.painted *= 1 - dust;
  }
  look.sea *= 1 - 0.38 * Math.max(dust, silt);
  look.beam *= 1 - 0.6 * silt;
  if (swell > 0) {
    look.fog *= 1 + 0.6 * swell;
    // There is more water overhead under a crest. Every wave can be seen going by from below.
    look.sea *= 1 - 0.13 * swell * (1 + heave);
    // The only light that finds the deep in such weather.
    look.sea += 1.3 * swell * flash;
  }
}

/** Mist off a lake under a roof. It holds the light in the middle, and hides what is behind it. */
export function breathLight(look: SkyLook, breath: number): void {
  if (breath <= 0) return;
  look.fog *= 1 + 2.4 * breath;
  look.horizon.multiplyScalar(1 + 0.22 * breath);
  look.zenith.lerp(look.horizon, 0.6 * breath);
  look.keyPower *= 1 - 0.3 * breath;
  look.fillPower *= 1 + 0.08 * breath;
}

/** What it puts into the water. `open` is 1 in the open sea and 0 in the rooms under its floor. */
export function weatherWater(
  { silt, breath }: LocalWeather,
  open: number,
  tint: Color,
  stain: Vector4,
  murk: Vector3,
): void {
  const red = silt * open,
    pale = breath * open;
  const [colour, loss, share] =
    red >= pale ? [SILT, SILT_LOSS, 0.88 * red] : [MILK, MILK_LOSS, 0.55 * pale];
  stain.set(colour.r, colour.g, colour.b, share);
  murk.copy(loss).multiplyScalar(share);
  tint.multiply(part.setRGB(1, 1, 1).lerp(colour, 0.35 * share));
}

/** Wind and dust over the ground, for whoever stands in it: how much, and which way in m/s. */
export function dustOn(
  { dust, wind, drift }: Pick<SkyService, 'wind' | 'drift'> & { readonly dust: number },
  out: Vector3,
): number {
  const speed = 1 + 13 * MathUtils.smoothstep(wind, 0.2, 0.9);
  out.set(drift[0] * speed, -0.5, drift[1] * speed);
  return dust;
}
