import { Vector3 } from 'three';
import {
  chances,
  Dread,
  seaHours,
  SPEECHLESS,
  underWaves,
  Waters,
  type Space,
  type Surrounds,
  type WebAudio,
} from './audio';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Looming,
  type Vec3,
} from './contracts';
import { shares } from './sounding-voice';
import { within as inHollow } from './world/hollow';
import { within as inSounding } from './world/sounding';
import { hourAt } from './world/sky';

const { atan2, cos, max, min, PI, random, sin } = Math;

/** Any part of the sea that has something large in it. */
export interface Stretch {
  readonly looming: readonly Looming[];
  readonly dens?: readonly Vec3[];
}

export interface Whereabouts {
  readonly stretches: readonly (Stretch | undefined)[];
  /** In a room that somebody has built, or in a craft. */
  walls(at: Vec3): Surrounds['walls'];
  /** How much of a song they hear where they are, from 0 to 1. */
  song?(): number;
  /** How far the whole sea has stopped, from 0 to 1. */
  stands?(): number;
  /** What their body remembers of where they are, from 0 to 1. */
  remembered?(at: Vec3): number;
  /** Metres to the one whose call is a story of its own. */
  caller(): number;
}

/** Metres from which nothing is made up beside a call that means something. */
const CALLS = 210;
/** How far the light goes in the middle of a day before anybody falls silent, and before all of them have. */
const DUSK = [0.36, 0.94] as const;
/** What comes through a hull. */
const THROUGH = 0.4;

/** How quiet it gets for a song. There is nothing to be afraid of. */
const HARKS = 0.6;

/**
 * What the sea sounds like, and when it stops. Every region has a water of its own, and a voice in it
 * now and then. When something large comes near all of that draws back, until it opens its mouth.
 */
export function quietSea(
  audio: WebAudio,
  { render, clock, world, sky, bus }: GameServices,
  space: Space,
  about: Whereabouts,
): { readonly dread: Dread; readonly systems: readonly GameSystem[] } {
  const eye = (): Vec3 => render.camera.position.toArray();
  const dread = new Dread(audio, {
    looming: () => about.stretches.flatMap((each) => each?.looming ?? []),
    dens: () => about.stretches.flatMap((each) => each?.dens ?? []),
    surrounds(at) {
      const water = world.sampleWater(at);
      return {
        depth: water.around ?? water.depth,
        dark: min(1, max(0, (1 - (sky?.daylight ?? 1) - 0.45) / 0.41)),
        closed: space.closed,
        walls: about.walls(at),
      };
    },
    awed(at) {
      const song = max(HARKS * (about.song?.() ?? 0), about.stands?.() ?? 0);
      const gone = sky?.eclipse ?? 0;
      if (gone < DUSK[0] || inHollow([...at])) return song;
      // Less and less of it, the further down. Below that nobody has ever known an hour.
      const deep = (world.sampleWater(at).depth - 14) / 50;
      const lit = min(1, max(0, (gone - DUSK[0]) / (DUSK[1] - DUSK[0])));
      return max(song, 0.86 * lit * lit * (3 - 2 * lit) * (1 - min(1, max(0, deep))));
    },
    remembered: (at) => about.remembered?.(at) ?? 0,
    spoken(at) {
      const water = world.sampleWater(at);
      if (!water.submerged && water.around === undefined) return !inHollow([...at]);
      return inSounding([...at]) && (shares(at).still > 0.3 || about.caller() < CALLS);
    },
  });

  const waters = new Waters(() => {
    const at = eye();
    const { submerged, depth } = world.sampleWater(at);
    const none = { level: 0, depth: 0, places: [] };
    if (clock.paused || !submerged || inSounding([...at])) return none;
    const level = underWaves(depth) * (about.walls(at) === 'none' ? 1 : THROUGH);
    const { swell = 0, heave = 0, silt = 0 } = sky?.local ?? {};
    const { rain = 0, omen = 0 } = sky ?? {};
    const places = world.presenceAt?.(at) ?? [];
    // Nobody sings on the way into a storm. Far down they hardly notice one.
    const calm = 1 - 0.75 * omen * max(0, 1 - depth / 42);
    const hours = sky && seaHours(sky.sun[1], hourAt(sky.seconds) < 12);
    return { level, depth, places, swell, heave, silt, rain, calm, ...(hours && { hours }) };
  });
  audio.attach(waters);

  const spot = new Vector3();
  /** Said in words the first time. After that it is only the sea. */
  const said = new Set<string>();
  let lookIn = 0;
  let next = 14;
  return {
    dread,
    systems: [
      dread,
      {
        id: 'waters',
        order: SYSTEM_ORDER.audio + 5,
        update(dt) {
          lookIn -= dt;
          if (lookIn > 0) return;
          lookIn = 0.2;
          waters.update();
          if (clock.paused) return;
          next -= 0.2;
          if (next > 0) return;
          const at = eye();
          const chance = chances[world.regionAt(at) ?? ''];
          next = 6;
          if (!chance || about.song?.() || !world.sampleWater(at).submerged || inSounding([...at]))
            return;
          const [cue, least, most] = chance;
          next = least + random() * (most - least);
          // Where nobody is looking, more often than not.
          render.camera.getWorldDirection(spot);
          const turn = atan2(spot.x, spot.z) + PI + (random() - 0.5) * 4.4;
          const far = 13 + 20 * random();
          const drop = at[1] + (random() - 0.45) * 9;
          const [dx, dz] = [far * sin(turn), far * cos(turn)];
          const position: Vec3 = [at[0] + dx, min(-0.5, drop), at[2] + dz];
          // Something large on that side has shut it up.
          if (audio.quietAt(position) > SPEECHLESS) return;
          bus.emit('audio:cue', {
            cue: audioCueId(said.has(cue) ? `${cue}_on` : cue),
            position,
          });
          said.add(cue);
        },
      },
    ],
  };
}
