import { gust, Passers, push, type WebAudio } from './audio';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type GroundSample,
  type Vec3,
} from './contracts';
import { within as inSounding } from './world/sounding';

const { cos, max, min, PI, random, sin, sqrt } = Math;

/** Seconds between two things of a kind, from the least to the most. */
type Rest = readonly [least: number, most: number];
const rest = ([least, most]: Rest) => least + random() * (most - least);

/** Small sounds with nobody behind them, and how far off and how loud they are. */
interface Speck {
  readonly cues: readonly string[];
  readonly rest: Rest;
  readonly far: Rest;
  readonly volume: Rest;
  /** Metres above and below the ear. */
  readonly lift: Rest;
}
const sea = (cue: string, least: number, most: number): Speck => ({
  cues: [cue],
  rest: [least, most],
  far: [16, 46],
  volume: [0.25, 0.6],
  lift: [-14, 12],
});
/** Each of these is heard close by now and then as well: see `chances` of the waters. */
const seas: Readonly<Record<string, Speck>> = {
  arrival_basin: sea('sea_grunts_on', 4, 11),
  submerged_ruins: sea('sea_toll_on', 8, 22),
  silent_city: sea('sea_pipes_on', 9, 24),
  the_fracture: sea('sea_cracks_on', 8, 20),
  the_hollow: sea('sea_drops_on', 3, 9),
};
const cave: Speck = {
  cues: ['cave_drop'],
  rest: [0.7, 3.4],
  far: [3, 16],
  volume: [0.25, 1],
  lift: [-2, 1],
};
const rocks: Speck = {
  cues: ['stones_run'],
  rest: [16, 45],
  far: [10, 28],
  volume: [0.4, 1],
  lift: [-3, 9],
};
const leaves: Speck = {
  cues: ['leaves_stir'],
  rest: [2, 7],
  far: [4, 15],
  volume: [0.3, 1],
  lift: [-1.6, -0.6],
};
const green: ReadonlySet<GroundSample['kind']> = new Set(['soil', 'moss']);
const bare: ReadonlySet<GroundSample['kind']> = new Set(['rock', 'gravel']);

/** So quiet, and none of it dares to go on. */
const UNEASY = 0.3;

export interface Listener {
  /** In a room that somebody has built, or in a craft. */
  readonly walls: (at: Vec3) => boolean;
  /** How far everything has gone quiet, from 0 to 1. */
  readonly quiet: () => number;
}

/**
 * What goes on round the explorer with no part in anything: gusts and pushes of water that go by,
 * leaves after a gust, drops in a cave, stones on a slope. It comes from every side, and it is the
 * first to stop when something large is near, on that side before any other.
 */
export function allRound(
  audio: WebAudio,
  { render, clock, world, sky }: GameServices,
  { walls, quiet }: Listener,
): GameSystem {
  const passers = new Passers();
  audio.attach(passers);
  let lookIn = 0;
  let passIn = 4;
  let speckIn = 3;

  const speck = ({ cues, far, volume, lift }: Speck, [x, y, z]: Vec3) => {
    const cue = cues[Math.floor(random() * cues.length)];
    if (!cue) return;
    const [turn, away] = [random() * 2 * PI, rest(far)];
    const position: Vec3 = [x + away * sin(turn), y + rest(lift), z + away * cos(turn)];
    if (audio.quietAt(position) <= UNEASY)
      audio.play(audioCueId(cue), { position, volume: rest(volume) });
  };

  /** Past one side of them, and under water also over or under them. */
  const pass = ([x, y, z]: Vec3, wet: boolean, along: number, loud: number) => {
    const heading: Vec3 = [sin(along), 0, -cos(along)];
    const aside = (random() < 0.5 ? -1 : 1) * (2 + 5 * random());
    const above = wet ? 10 * random() - 5 : 1 + 4 * random();
    const middle: Vec3 = [x + aside * cos(along), y + above, z + aside * sin(along)];
    // None of them comes from where it has gone quiet, or goes there.
    const quiet = [-1, 0, 1].some((on) => {
      const run = on * (wet ? push : gust).run;
      const [mx, my, mz] = middle;
      return audio.quietAt([mx + run * heading[0], my, mz + run * heading[2]]) > UNEASY;
    });
    if (quiet) return false;
    return passers.go(wet ? push : gust, middle, heading, loud);
  };

  return {
    id: 'all-round',
    order: SYSTEM_ORDER.audio + 6,
    update(dt) {
      if (clock.paused) return;
      lookIn -= dt;
      if (lookIn > 0) return;
      lookIn = 0.2;
      const at = render.camera.position.toArray();
      // The rooms of the deep have voices of their own, and one of them has none.
      if (quiet() > UNEASY || walls(at) || inSounding([...at])) {
        passIn = max(passIn, 3);
        speckIn = max(speckIn, 2);
        return;
      }
      const water = world.sampleWater(at);
      const wet = water.submerged;
      const ground = wet ? null : world.groundAt?.(at[0], at[2], at[1]);
      const open = ground?.open ?? 1;
      const inCave = !wet && (ground?.kind === 'cave' || open < 0.22);
      const wind = sky?.wind ?? 0.2;

      passIn -= 0.2;
      if (passIn <= 0 && !inCave) {
        const drift = sky?.drift;
        const along = wet || !drift ? random() * 2 * PI : Math.atan2(drift[0], -drift[1]);
        const loud = wet
          ? 0.45 + 0.4 * random()
          : min(1.4, (0.25 + 1.1 * wind) * sqrt(open)) * (0.6 + 0.6 * random());
        const went = pass(at, wet, along + (wet ? 0 : 0.7 * (random() - 0.5)), loud);
        passIn = went ? rest(wet ? [6, 17] : [max(3.5, 11 - 9 * wind), 22 - 14 * wind]) : 1;
      }

      speckIn -= 0.2;
      if (speckIn > 0) return;
      const { kind } = ground ?? {};
      const here = wet
        ? seas[world.regionAt(at) ?? '']
        : inCave
          ? cave
          : kind && green.has(kind)
            ? leaves
            : kind && bare.has(kind)
              ? rocks
              : undefined;
      speckIn = here ? rest(here.rest) : 3;
      if (here) speck(here, at);
    },
  };
}
