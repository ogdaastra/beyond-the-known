import { Color, Vector3 } from 'three';
import type { Presence, Reach } from '../contracts';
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

/** The water of one place near the shore. */
interface Water {
  readonly sea: Color;
  /** Daylight that gets into it. */
  readonly depth: number;
  /** Light that each metre takes on top of what the sea takes everywhere: less than 0 is clearer. */
  readonly murk: Vector3;
}
const water = (
  [r, g, b]: readonly [number, number, number],
  depth: number,
  [x, y, z]: readonly [number, number, number],
): Water => ({ sea: new Color(r, g, b), depth, murk: new Vector3(x, y, z) });

const waters: Record<string, Water> = {
  // Brown with leaves, and dark under so many blades.
  forest: water([0.86, 1.1, 0.6], 1.05, [0.0, 0.008, 0.03]),
  // The sun goes right through it.
  garden: water([1, 1.1, 1.08], 1.3, [-0.04, -0.009, -0.008]),
  narrows: water([0.72, 0.86, 1.2], 1.35, [0.03, 0.004, -0.006]),
  // Milk and sulphur, thickest over the vents.
  springs: water([1.7, 1.12, 0.62], 1.75, [-0.05, 0.004, 0.03]),
  canopy: water([1.75, 0.8, 0.5], 1.6, [-0.05, 0.002, 0.024]),
  tables: water([1.45, 0.9, 0.86], 1.7, [-0.06, -0.004, -0.002]),
  dunes: water([0.95, 1.04, 1.12], 1.8, [-0.05, -0.016, -0.014]),
  columns: water([0.7, 0.84, 1.2], 1, [0.03, 0.004, -0.006]),
  basins: water([0.74, 1.2, 1.06], 1.6, [0, -0.012, -0.004]),
  gullies: water([1.3, 1, 0.72], 1.6, [-0.04, 0, 0.014]),
};

const plain = new Color(1, 1, 1);

/** Turns the light of the hour into the light of the hour here. Only the walking changes it. */
export class PlaceLight {
  readonly sea = new Color(1, 1, 1);
  /** What the place adds to the light that each metre of its water takes. */
  readonly murk = new Vector3();
  private readonly part = new Color();

  private tint(colour: Color, towards: Color, weight: number): void {
    colour.multiply(this.part.lerpColors(plain, towards, weight));
  }

  apply(look: SkyLook, places: readonly Presence[], reaches: readonly Reach[] = []): void {
    this.sea.copy(plain);
    this.murk.set(0, 0, 0);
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
    for (const { place, weight } of reaches) {
      const own = waters[place];
      if (!own) continue;
      look.sea *= 1 + (own.depth - 1) * weight;
      this.tint(this.sea, own.sea, weight);
      this.murk.addScaledVector(own.murk, weight);
    }
  }
}
