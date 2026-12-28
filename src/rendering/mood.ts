import { MathUtils } from 'three';

const { clamp, lerp, smoothstep } = MathUtils;

/** Where the eyes are, and in what light. All of it from 0 to 1, but for the depth. */
export interface Scenery {
  /** How far the sun is down. */
  readonly night: number;
  /** 1 with the sun on the horizon. */
  readonly low: number;
  readonly mist: number;
  readonly rain: number;
  readonly gloom: number;
  /** How closed in it is: 1 in a cave. */
  readonly closed: number;
  /** In a room with lamps. */
  readonly lit: boolean;
  readonly wet: boolean;
  /** Metres of water over it. */
  readonly depth: number;
  /** How much of it belongs to the rooms under the sea. */
  readonly under: number;
  /** How far they are dazzled. */
  readonly dazed: number;
}

/** What the last pass does with the light of the picture. */
export interface Mood {
  /** How much whatever is lighter or darker than what is round it stands out. */
  readonly relief: number;
  /** How far bright things light up the air or the water round them. */
  readonly glow: number;
  /** How bright on the screen something has to be for that. */
  readonly from: number;
  /** How much of that light goes a long way, as it does in water and mist. */
  readonly far: number;
  readonly colour: number;
  /** How much deeper the dark ends are. */
  readonly depth: number;
}

/** Light as it was before any of this, for whoever does not want it. */
export const PLAIN: Mood = { relief: 0, glow: 0, from: 1, far: 0, colour: 1, depth: 0 };

/**
 * What the light does to a picture taken here and now. Clear air is crisp, and mist is not. Water
 * spreads the light of whatever shines in it, the more the darker it is round it. Bright shallow
 * water is nearly left alone, because there is no dark in it that light could stand out from.
 */
export function moodOf(at: Scenery): Mood {
  if (at.lit) return { relief: 0.3, glow: 0.2, from: 0.55, far: 0.3, colour: 1.03, depth: 0.05 };
  const dim = Math.max(at.night, at.closed, 0.7 * at.gloom);
  const daze = 1 + 1.6 * at.dazed;
  if (at.wet) {
    // How much of the day is gone: none of it at the surface by day, all of it at 45 m.
    const dark = clamp(Math.max(smoothstep(at.depth, 6, 45), at.night, at.closed), 0, 1);
    return {
      relief: lerp(0.4, 0.5, dark),
      glow: lerp(0.2, 0.7, dark) * daze,
      from: lerp(0.6, 0.16, dark),
      far: lerp(0.3, 1, dark),
      colour: lerp(1.06, 1.02, dark),
      depth: lerp(0.1, 0.05, Math.max(dark, at.under)),
    };
  }
  // Air that is full of water has no crisp edges in it, but every light has a wide glow.
  const thick = clamp(Math.max(at.mist, 0.6 * at.rain), 0, 1);
  return {
    relief: lerp(0.72, 0.3, thick),
    glow: (lerp(0.24, 0.8, dim) + 0.14 * at.low + 0.12 * thick) * daze,
    from: lerp(0.6, 0.2, dim),
    far: lerp(0.3, 0.9, Math.max(thick, 0.7 * dim)),
    colour: lerp(1.1, 1.02, Math.max(dim, thick)),
    depth: lerp(0.14, 0.04, Math.max(thick, dim)),
  };
}

/** Somewhere between two of them. The light of a place never jumps. */
export function towards(from: Mood, to: Mood, part: number): Mood {
  return {
    relief: lerp(from.relief, to.relief, part),
    glow: lerp(from.glow, to.glow, part),
    from: lerp(from.from, to.from, part),
    far: lerp(from.far, to.far, part),
    colour: lerp(from.colour, to.colour, part),
    depth: lerp(from.depth, to.depth, part),
  };
}

/**
 * How strong the rays of a sun are that stands there in the picture (-1 to 1 each way). `ahead` is the
 * cosine between it and the middle of the view. They fade before it is far outside, so none goes out.
 */
export function raysOf(x: number, y: number, ahead: number, beam: number): number {
  if (ahead <= 0 || beam <= 0) return 0;
  const past = Math.max(Math.abs(x), Math.abs(y));
  return beam * smoothstep(ahead, 0.15, 0.5) * (1 - smoothstep(past, 1.05, 1.7));
}
