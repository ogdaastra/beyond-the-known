import { MathUtils } from 'three';

const { clamp, smoothstep } = MathUtils;

/** What an eye finds round itself in one frame. All of it from 0 to 1. */
export interface Surroundings {
  /** The daylight over it at this hour and in this weather. */
  readonly day: number;
  /** How far the sun is down. The night is lit for the player's sake, so `day` alone cannot tell. */
  readonly night: number;
  /** How much of the sky can be seen from here. */
  readonly open: number;
  /** Metres of water over it. */
  readonly depth: number;
  /** How much of what is here belongs to the rooms under the sea, which have a light of their own. */
  readonly under: number;
  /** It is in a room with lamps. */
  readonly lit: boolean;
}

export interface Feeling {
  /** How afraid somebody is. */
  readonly fear: number;
  /** They want the dark ends of the day raised. */
  readonly bright: boolean;
  /** Nothing may move or flash by itself. */
  readonly still: boolean;
}

/** Seconds in which most of the way to the dark is gone, and back into the light. */
const [DARKENS, BRIGHTENS] = [5, 1.9];
/** Fear opens the eyes: with something after them, they are used to the dark this much sooner. */
const ALARM = 3;
/** The part of the light in a cave that stays for an eye that comes out of the sun. */
const LEFT = 0.1;
const LEFT_BRIGHT = 0.5;
/** How much more light an eye lets in that is used to a cave. */
const WIDE = 1.3;
/** How much too bright everything is on the way out, at worst. */
const BLINDING = 2.6;

/** How closed in a place is. Under a tree is not a cave. */
export const closedAt = (open: number): number => 1 - smoothstep(open, 0.02, 0.4);

/**
 * How the eyes of the explorer take the light. A cave is no darker than it was: whoever comes out of
 * the day into one finds almost nothing there, until their eyes have opened. Only what no daylight
 * reaches is dark to them. The way out, their lamp and whatever shines by itself are as bright as
 * ever, so nobody loses their way. Coming out again, they are dazzled for a moment.
 */
export function createEye() {
  /** How much light they are used to, and how far open they are. */
  let used = 1;
  let gape = 1;
  let rods = 0;
  let tuned = 0;
  let dazed = 0;
  let known = false;
  return {
    /** How much more light than by day they let in. */
    get gape() {
      return gape;
    },
    /** The part of the light in a cave that they can make out, up to 1. */
    seen: 1,
    /** How far they are dazzled by coming out, from 0 to 1. */
    get dazed() {
      return dazed;
    },
    /** How much they see without colours, from 0 to 1. That is only so for whatever is dark. */
    get rods() {
      return rods;
    },
    /** How used to the dark they are, from 0 to 1. A cave is dark even under the sun. */
    get tuned() {
      return tuned;
    },
    /** The next light that they see is the one that they are used to. */
    forget() {
      known = false;
    },
    look(
      dt: number,
      { day, night, open, depth, under, lit }: Surroundings,
      { fear, bright, still }: Feeling,
    ): void {
      const full = Math.min(1, day);
      const closed = closedAt(open);
      // The deeper, the less of the day there is to be used to.
      const outside = full * Math.exp(-0.022 * depth) * (1 - under);
      // An eye goes by shares, not by amounts: the blue of 30 m is nearly as much to it as the beach,
      // and only at night is there nothing to lose.
      const here = outside ** 0.3 * smoothstep(outside, 0, 0.15) * (1 - closed);
      const wide = 1 + WIDE * closed * full * (1 - under);
      // What there is to see by, with a floor for what the rooms down there give off.
      const light = lit ? 1 : Math.max(outside * (1 - 0.8 * closed), under);
      const dim = 1 - smoothstep(light, 0.03, 0.16);
      const gloom = lit ? 0 : Math.max(dim, Math.max(closed, night) * (1 - under));
      if (!known) {
        known = true;
        [used, gape, rods, tuned] = [here, wide, dim, gloom];
      }
      const dark = DARKENS / (1 + ALARM * clamp(fear, 0, 1));
      used += (here - used) * (1 - Math.exp(-dt / (here < used ? dark : BRIGHTENS)));
      gape += (wide - gape) * (1 - Math.exp(-dt * (wide > gape ? 1.5 / dark : 1.1)));
      rods += (dim - rods) * (1 - Math.exp(-dt / (dim > rods ? dark : 0.8)));
      tuned += (gloom - tuned) * (1 - Math.exp(-dt / (gloom > tuned ? dark : 0.8)));
      const blind = still ? 0 : smoothstep(used - here, 0, 0.72);
      this.seen = 1 - (1 - (bright ? LEFT_BRIGHT : LEFT)) * blind;
      dazed = still ? 0 : smoothstep(here - used, 0.03, 0.5);
    },
    /** What the picture has to be multiplied by. `glare` is how much of the sun is in it. */
    exposure(glare: number): number {
      return gape * (1 - 0.26 * glare) * (1 + BLINDING * dazed);
    },
  };
}
export type Eye = ReturnType<typeof createEye>;
