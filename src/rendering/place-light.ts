import { Color } from 'three';
import type { Presence } from '../contracts';
import type { SkyLook } from './daylight';

/** What the air and the water of a place do to the light. Everything multiplies the open day. */
interface Tone {
  /** The haze on the horizon, and the cloud above it. */
  readonly haze: Color;
  readonly zenith: Color;
  /** Sunlight and the light of the sky on the ground. */
  readonly light: Color;
  readonly fog: number;
  readonly sea: Color;
  /** Daylight that gets into the water. */
  readonly depth: number;
}

// The landing is where the eye learns what plain daylight is, so it changes nothing.
const tones: Record<string, Tone> = {
  // Green glass: cool, damp and close.
  submerged_ruins: {
    haze: new Color(0.74, 1, 0.94),
    zenith: new Color(0.62, 0.98, 0.9),
    light: new Color(0.82, 1.02, 0.92),
    fog: 1.25,
    sea: new Color(0.76, 1.05, 0.86),
    depth: 1,
  },
  // Violet and heavy, with the day further off than it should be.
  drowned_expanse: {
    haze: new Color(0.74, 0.66, 0.92),
    zenith: new Color(0.6, 0.5, 0.86),
    light: new Color(0.76, 0.72, 0.94),
    fog: 1.55,
    sea: new Color(1, 0.84, 1.06),
    depth: 0.8,
  },
  // Dry gold: dust in the air, and shadows gone brown.
  silent_city: {
    haze: new Color(1.1, 0.9, 0.6),
    zenith: new Color(1.15, 0.87, 0.56),
    light: new Color(1.1, 0.93, 0.67),
    fog: 1.25,
    sea: new Color(1, 0.96, 0.84),
    depth: 1,
  },
  // Red dust and a low sun, whatever the hour.
  the_fracture: {
    haze: new Color(1.16, 0.82, 0.66),
    zenith: new Color(1.04, 0.8, 0.72),
    light: new Color(1.14, 0.9, 0.74),
    fog: 1.1,
    sea: new Color(1.06, 0.92, 0.84),
    depth: 0.95,
  },
  // Its air is lit from inside, so only the water needs a word: old bronze and bottle green.
  the_hollow: {
    haze: new Color(1, 1, 1),
    zenith: new Color(1, 1, 1),
    light: new Color(1, 1, 1),
    fog: 1,
    sea: new Color(0.95, 0.86, 0.6),
    depth: 1,
  },
};

const plain = new Color(1, 1, 1);

/** Turns the light of the hour into the light of the hour here. Only the walking changes it. */
export class PlaceLight {
  readonly sea = new Color(1, 1, 1);
  private readonly part = new Color();

  private tint(colour: Color, towards: Color, weight: number): void {
    colour.multiply(this.part.lerpColors(plain, towards, weight));
  }

  apply(look: SkyLook, places: readonly Presence[]): void {
    this.sea.copy(plain);
    for (const { region, weight } of places) {
      const tone = weight > 0 ? tones[region] : undefined;
      if (!tone) continue;
      for (const colour of [look.horizon, look.cloudLit, look.cloudShade])
        this.tint(colour, tone.haze, weight);
      this.tint(look.zenith, tone.zenith, weight);
      for (const colour of [look.key, look.sky, look.ground, look.sun])
        this.tint(colour, tone.light, weight);
      look.fog *= 1 + (tone.fog - 1) * weight;
      look.sea *= 1 + (tone.depth - 1) * weight;
      this.tint(this.sea, tone.sea, weight);
    }
  }
}
