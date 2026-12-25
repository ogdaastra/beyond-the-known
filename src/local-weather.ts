import { blown, DustVoice, type WebAudio } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import type { Sky } from './world/sky';

interface Around {
  /** In a room that somebody has built, or in a craft. */
  readonly walls: (at: Vec3) => boolean;
  /** Somebody who asked for less movement. */
  readonly still: () => boolean;
}

const points = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west'];
const bearing = ([x, z]: readonly [number, number]) =>
  points[Math.round((Math.atan2(x, -z) / (2 * Math.PI)) * 8 + 8) % 8] ?? 'north-west';

/** What is said about it in the open air, and in the water. */
const words = {
  dust: [
    (from: string) => `Red dust is rising in the ${from}.`,
    'The light overhead is turning red.',
  ],
  swell: [
    (from: string) => `Long waves are coming in from the ${from}.`,
    'The whole sea is beginning to move.',
  ],
  breath: [() => 'Mist is lifting off the lake.', 'The lake is stirring.'],
} as const;

/** Joins the weather of one region to the sea it moves, to the ear, and to the words for it. */
export function localWeather(
  sky: Sky,
  audio: WebAudio,
  { world, render, bus }: GameServices,
  { walls, still }: Around,
): GameSystem {
  const eye: [number, number, number] = [0, 0, 0];
  let depth = 0;
  sky.where = () => {
    render.camera.position.toArray(eye);
    const water = world.sampleWater(eye);
    // From a dry room in the sea, everything past the glass is in the water still.
    depth = water.around ?? (water.submerged ? water.depth : 0);
    return { at: eye, depth, places: world.presenceAt?.(eye) ?? [], still: still() };
  };
  const calm = world.addWaterMover?.((at, out) => {
    if (depth <= 0) return false;
    return sky.flowAt(at, Math.max(0, depth + eye[1] - at[1]), still(), out);
  });
  const told = bus.on('weather:local', ({ kind, from }) => {
    if (depth > 60) return;
    const [open, under] = words[kind];
    bus.emit('ui:notification', {
      kind: 'system',
      text: depth > 0 ? under : open(from ? bearing(from) : ''),
    });
  });
  const dust = new DustVoice(() => blown(depth > 0 ? undefined : sky, walls(eye)));
  audio.attach(dust);
  let lookIn = 0;
  return {
    id: 'local-weather',
    order: SYSTEM_ORDER.audio + 6,
    update(dt) {
      lookIn -= dt;
      if (lookIn > 0) return;
      lookIn = 0.2;
      dust.update();
    },
    dispose() {
      calm?.();
      told();
      sky.where = undefined;
    },
  };
}
