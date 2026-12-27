import { WetVoice, type Lands, type WebAudio, type WetPane } from './audio';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type GroundSample,
  type Vec3,
} from './contracts';
import type { Pane } from './core/panes';

const { cos, exp, hypot, max, min, PI, random, sin, sqrt } = Math;

/** A roof on dry land, and a place under its edge: -1 and 1 are its two ends, one way and the other. */
export interface Roof {
  readonly at: Vec3;
  readonly under: (a: number, b: number) => Vec3;
}

export interface Wets {
  /** A hull, a room that somebody has built, or nothing. */
  readonly walls: (at: Vec3) => 'none' | 'hull' | 'home';
  readonly underRock: () => boolean;
  /** The windows of the room that they are in, where those have weather behind them. */
  readonly panes: () => readonly Pane[];
  readonly roofs: () => readonly Roof[];
}

/** Seconds for everything to get wet, and to dry. After four minutes the last drop has fallen. */
const SOAKS = 14;
const DRIES = 80;
/** How wet it has to be for anything to drip. */
const DRY = 0.05;

/** How wet the world is after so many more seconds of so much rain. */
export function wetter(wet: number, rain: number, seconds: number): number {
  return rain + (wet - rain) * exp(-max(0, seconds) / (rain > wet ? SOAKS : DRIES));
}

/** One place that drips. It keeps its time and its pitch, and gets slower as it dries. */
interface Spot {
  readonly at: Vec3;
  readonly lands: Lands;
  readonly every: number;
  readonly pitch: number;
  wait: number;
}

/** Seconds between two drops of one place, `every` being what it takes where everything is soaked. */
export const pause = (every: number, wet: number) => min(16, every / max(DRY, wet) ** 0.9);

/** Metres round somebody in which anything drips, and how many places do. */
const NEAR = 11;
const MOST = 9;
/** Places over the head in a room. */
const OVERHEAD = 3;
/** Metres in which plants are close enough to hear the rain on them. */
const ROUND = [2.5, 6] as const;

const DRIPS: Readonly<Record<Lands, string>> = {
  leaf: 'Drops fall on wet leaves.',
  eaves: 'Water drips from the edge of the roof.',
  rock: 'Water drips off the rock.',
  roof: 'Late drops tap on the roof.',
};

const green: ReadonlySet<GroundSample['kind']> = new Set(['soil', 'moss']);

/** How much rain reaches a window: little on the lee side, and all of it where a strong wind blows. */
function facing({ out }: Pane, [dx, dz]: readonly [number, number], wind: number): number {
  return 0.35 + 0.65 * min(1, max(0, -(out[0] * dx + out[1] * dz)) * 2 * wind);
}

export function wetPane(
  pane: Pane,
  ear: Vec3,
  drift: readonly [number, number],
  wind: number,
): WetPane {
  const { at, out, half } = pane;
  return {
    middle: [at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]],
    across: [-out[1] * half[0], 0, out[0] * half[0]],
    up: [0, half[1], 0],
    share: facing(pane, drift, wind),
  };
}

/**
 * What the rain falls on, as somebody hears it who stands in the middle of it, and what goes on
 * dripping for some minutes after the last of it.
 */
export function wetWeather(
  audio: Pick<WebAudio, 'attach'>,
  { render, clock, world, sky, physics }: GameServices,
  { walls, underRock, panes, roofs }: Wets,
): GameSystem {
  const voice = new WetVoice();
  audio.attach(voice);
  let wet = sky?.rain ?? 0;
  let seconds = sky?.seconds ?? 0;
  let leaves = 0;
  let lookIn = 0;
  let within: 'none' | 'home' = 'none';
  let spots: Spot[] = [];
  /** What has been said in words since it last rained. */
  const said = new Set<string>();
  const say = (text: string) => {
    if (!said.has(text)) voice.say(text);
    said.add(text);
  };

  /** Dry ground there, on the level that they are on. */
  const landAt = (x: number, y: number, z: number) => {
    const ground = world.groundAt?.(x, z, y + 2);
    if (!ground || Math.abs(ground.y - y) > 9) return null;
    return world.sampleWater([x, ground.y + 0.1, z]).submerged ? null : ground;
  };

  /** How much of what is round them grows. */
  const planted = ([x, y, z]: Vec3) => {
    let some = 0;
    for (const far of ROUND)
      for (let i = 0; i < 6; i++) {
        const turn = (i / 6) * 2 * PI + far;
        const ground = landAt(x + far * sin(turn), y, z + far * cos(turn));
        if (ground && green.has(ground.kind)) some++;
      }
    return some / (6 * ROUND.length);
  };

  /** Somewhere near that would still be dripping, if there is anything at a random place. */
  const find = ([x, y, z]: Vec3): Pick<Spot, 'at' | 'lands'> | null => {
    if (within === 'home') {
      const [turn, far] = [2 * PI * random(), 2.4 * sqrt(random())];
      return { at: [x + far * sin(turn), y + 1.4, z + far * cos(turn)], lands: 'roof' };
    }
    const roof = roofs().find(({ at }) => hypot(at[0] - x, at[2] - z) < NEAR + 3);
    if (roof && random() < 0.5) {
      const [side, along] = [random() < 0.5 ? -1 : 1, 2 * random() - 1];
      const [a, b] = random() < 0.5 ? [side, along] : [along, side];
      const [px, py, pz] = roof.under(a, b);
      const ground = landAt(px, py, pz);
      if (!ground) return null;
      return { at: [px, ground.y, pz], lands: green.has(ground.kind) ? 'leaf' : 'eaves' };
    }
    const [turn, far] = [2 * PI * random(), 1.6 + (NEAR - 2) * sqrt(random())];
    const [px, pz] = [x + far * sin(turn), z + far * cos(turn)];
    const ground = landAt(px, y, pz);
    if (!ground) return null;
    if (green.has(ground.kind)) return { at: [px, ground.y + 0.2, pz], lands: 'leaf' };
    // Bare rock only drips where something hangs over it, and the rain can still get at that.
    const from: Vec3 = [px, ground.y + 0.4, pz];
    if (ground.open < 0.12 || !physics.raycast(from, [0, 1, 0], 9, ['terrain'])) return null;
    return { at: [px, ground.y, pz], lands: 'rock' };
  };

  const drip = (dt: number, [x, y, z]: Vec3, rain: number) => {
    for (const spot of spots) {
      spot.wait -= dt;
      if (spot.wait > 0) continue;
      spot.wait = pause(spot.every, wet) * (0.94 + 0.12 * random());
      const { at, lands, pitch } = spot;
      // On a roof it only counts once the rain has stopped drumming there.
      if (lands === 'roof' && rain > 0.06) continue;
      voice.drip(lands, [at[0] - x, at[1] - y, at[2] - z], pitch);
      if (rain > 0.06) continue;
      say(DRIPS[lands]);
    }
  };

  return {
    id: 'wet-weather',
    order: SYSTEM_ORDER.audio + 7,
    update(dt) {
      if (!sky || clock.paused) return;
      const { rain } = sky;
      // Time that was slept away has dried things too.
      wet = wetter(wet, rain, sky.seconds - seconds);
      seconds = sky.seconds;
      if (wet < DRY && !spots.length) {
        if (said.size) said.clear();
        return;
      }
      const at = render.camera.position.toArray();
      drip(dt, at, rain);
      lookIn -= dt;
      if (lookIn > 0) return;
      lookIn = 0.25;

      const inside = walls(at);
      const now = inside === 'home' ? 'home' : 'none';
      if (now !== within) spots = [];
      within = now;
      const drowned = world.sampleWater(at).submerged;
      if (inside === 'hull' || drowned || wet < DRY) {
        spots = [];
        return;
      }
      spots = spots.filter((spot) => hypot(spot.at[0] - at[0], spot.at[2] - at[2]) < NEAR + 4);
      if (spots.length < (within === 'home' ? OVERHEAD : MOST)) {
        const found = find(at);
        // Some are quick and some are slow, and a slow one falls from a larger drop.
        const every = 0.7 + 2.1 * random();
        const pitch = 1.16 - 0.12 * every + 0.16 * random();
        if (found) spots.push({ ...found, every, pitch, wait: pause(every, wet) * random() });
      }
      if (rain < 0.02) return;
      if (within === 'home') {
        const [drift, wind] = [sky.drift, sky.wind];
        const glass = panes().map((pane) => wetPane(pane, at, drift, wind));
        voice.set({ hood: 0, leaves: 0, glass: rain, panes: glass });
        if (glass.length && rain > 0.2) say('Rain taps on the glass.');
        return;
      }
      const open = world.groundAt?.(at[0], at[2], at[1])?.open ?? 1;
      const under = underRock();
      leaves += 0.2 * (planted(at) - leaves);
      const hood = under ? 0 : rain * min(1, open / 0.6);
      voice.set({ hood, leaves: rain * leaves * (under ? 0.4 : 1), glass: 0, panes: [] });
    },
  };
}
