import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera, type Object3D } from 'three';
import type { CreatureDefinition, GameServices, Speaker, Vec3 } from '../../src/contracts';
import type { Structure } from '../../src/core/walls';
import { chunkIndex } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';
import { Strata } from '../../src/world/strata';
import { soundingLife } from '../../src/sounding-life';
import { DAY, daylightAt, weatherAt } from '../../src/world/sky';
import {
  Dealings,
  GiantLife,
  LivingSea,
  Mimics,
  NightLife,
  OpenLife,
  SlopeLife,
} from '../../src/wildlife';
import { Flock } from '../../src/wildlife/kite';
import type { Land } from '../../src/wildlife/land';
import type { Lamp } from '../../src/wildlife/sea';

export const creatures = readdirSync('content/creatures')
  .filter((name) => name.endsWith('.json'))
  .map(
    (name) => JSON.parse(readFileSync(`content/creatures/${name}`, 'utf8')) as CreatureDefinition,
  );
const tiles = join(import.meta.dirname, '../../public/streamed');
const ground = new Ground();
const laid = new Set<string>();

/** How high the bed is there, or null where there is none. */
export const bedAt = (x: number, z: number) => ground.heightAt(x, z);

/** The real bed round there, once. */
export async function lay([x, , z]: Vec3, reach: number): Promise<void> {
  const [w, e] = [chunkIndex(x - reach), chunkIndex(x + reach)];
  const [n, s] = [chunkIndex(z - reach), chunkIndex(z + reach)];
  for (let i = w; i <= e; i++)
    for (let j = n; j <= s; j++) {
      const name = `land_${i < 0 ? 'w' : 'e'}${String(Math.abs(i))}_${j < 0 ? 'n' : 's'}${String(Math.abs(j))}.bin`;
      if (laid.has(name)) continue;
      laid.add(name);
      try {
        ground.add(i, j, await readTile(gunzipSync(readFileSync(join(tiles, name))), false));
      } catch (error) {
        // There is no tile over the edge of the world.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
}

/**
 * Every animal of the open sea on the real bed, with nothing drawn and somebody at `eye`. The sky is
 * clear and calm all the time, unless `weather` is wanted as well.
 */
export async function stage(
  eye: Vec3,
  hour: number,
  reach = 230,
  structures: () => readonly Structure[] = () => [],
  weather = false,
) {
  await lay(eye, reach);
  (globalThis as { window?: unknown }).window ??= { innerHeight: 720 };
  const camera = new PerspectiveCamera();
  camera.position.set(...eye);
  const heard: { readonly name: string; readonly at: Vec3; readonly voice?: Speaker }[] = [];
  const sky = { seconds: hour, daylight: 1, sun: [0, 1, 0], wind: 0.2, rain: 0, front: 0 };
  const clock = { elapsed: 0, paused: false };
  const listeners = new Map<string, ((news: never) => void)[]>();
  const drawn = new Set<Object3D>();
  const services = {
    render: {
      camera,
      quality: { resolutionScale: 1 },
      add: (one: Object3D) => drawn.add(one),
      remove: (one: Object3D) => drawn.delete(one),
    },
    content: { bundle: { creatures } },
    world: {
      heightAt: (x: number, z: number, below?: number) => ground.heightAt(x, z, below),
      sampleWater: () => ({ submerged: true }),
      addWaterMover: () => () => undefined,
    },
    physics: { raycast: () => null },
    discovery: { isRecorded: () => false },
    bus: {
      on: (name: string, heed: (news: never) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), heed]);
        return () => undefined;
      },
      emit: (name: string, news: never) => {
        const { cue, position, voice } = news as {
          cue?: string;
          position?: Vec3;
          voice?: Speaker;
        };
        if (name === 'audio:cue' && cue)
          heard.push({ name: cue, at: position ?? [0, 0, 0], ...(voice && { voice }) });
        for (const heed of listeners.get(name) ?? []) heed(news);
      },
    },
    audio: {
      play: (cue: string, { position = [0, 0, 0] as Vec3 } = {}) => {
        heard.push({ name: cue, at: position });
        return { stop: () => undefined };
      },
    },
    ...{ sky, clock },
  } as unknown as GameServices;
  /** Whatever is lit. Nothing is, until somebody lights a lamp. */
  const lamps: Lamp[] = [];
  const strata = new Strata((x, z) => ground.heightAt(x, z));
  const senses = {
    strata,
    ...{ craft: () => null, lamps: () => lamps, structures, still: () => false },
    ...{ hulls: () => [], lures: () => [], cover: () => 0, quiet: () => 1 },
    ...{ struck: () => undefined, gnawed: () => undefined, watch: () => () => undefined },
  };
  const living = new LivingSea(senses);
  const open = new OpenLife(senses, living);
  const giants = new GiantLife(senses, living);
  const slopes = new SlopeLife(senses, living);
  const soars = creatures.find(({ habit }) => habit === 'soars');
  const flock = new Flock(soars?.grounds ?? [], []);
  const air = {
    ...{
      visitor: living.sea.visitor,
      around: living.sea.around,
      lamps: [],
      dark: 0,
      gale: 0,
      omen: 0,
    },
    ...{ wind: [1, 0, 0], time: 0, still: false },
    floor: (x: number, z: number) => ground.heightAt(x, z),
  } as unknown as Land;
  const night = new NightLife(senses, living);
  const mimics = new Mimics(senses, living.sea);
  const dealings = new Dealings(senses, living, open, giants, slopes, { flock });
  const deep = soundingLife(senses, living.sea);
  const systems = [living, open, giants, slopes, night, mimics, dealings, deep];
  for (const one of systems) one.init(services);
  return {
    ...{ living, open, giants, slopes, night, mimics, dealings, deep, flock },
    ...{ heard, camera, drawn, services, lamps, strata },
    get hour() {
      return sky.seconds;
    },
    step(dt: number) {
      sky.seconds += dt;
      clock.elapsed += dt;
      sky.daylight = Math.min(
        1,
        Math.max(0, 0.5 + 1.4 * Math.sin((sky.seconds / DAY) * 2 * Math.PI)),
      );
      Object.assign(air, { dark: 1 - sky.daylight });
      if (weather) {
        const now = weatherAt(sky.seconds);
        const clearlight = daylightAt(sky.seconds, { cloud: 0, gloom: 0 });
        Object.assign(sky, now, { clearlight, daylight: daylightAt(sky.seconds, now) });
        Object.assign(air, { dark: 1 - clearlight, omen: now.omen, gale: now.wind });
      }
      living.update(dt);
      flock.update(air, dt, []);
      for (const one of systems.slice(1)) one.update(dt);
    },
  };
}
