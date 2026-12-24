import type { Object3D } from 'three';
import { audioCueId, type Vec3 } from '../../contracts';
import { Mason, stone, type CityServices } from '../city/mason';
import { glowing } from '../glow';
import { heart } from '../hollow/plan';
import { SWELL } from '../hollow/realm';
import { buildCarrier, buildParted } from './carrier';
import { mountGravel } from './gravel';
import { carrier, lamps, landed, level, mooring, parted, slung, stranger, waiting } from './plan';
import { buildLamps, buildLanded, buildMooring, buildSlung, buildWaiting } from './small';
import { mountStranger } from './stranger';

interface Place {
  readonly name: string;
  readonly at: Vec3;
  /** Metres from which it is drawn. The water hides it before that. */
  readonly seen: number;
  readonly build: (m: Mason, lights: Mason) => void;
  /** Light of its own, for the depth that it is at. */
  readonly emissive?: number;
}
const deep = 0x101a20;
const places: readonly Place[] = [
  { name: 'carrier', at: carrier.at, seen: 190, build: buildCarrier, emissive: deep },
  { name: 'parted-hull', at: parted.halves[0].at, seen: 170, build: buildParted, emissive: deep },
  { name: 'landed-boats', at: landed[1]?.at ?? [0, 0, 0], seen: 110, build: buildLanded },
  { name: 'waiting-boat', at: waiting.at, seen: 90, build: buildWaiting, emissive: 0x201b12 },
  { name: 'slung-block', at: slung.at, seen: 110, build: buildSlung },
  { name: 'mooring-stone', at: mooring.at, seen: 100, build: buildMooring },
  { name: 'lamp-rows', at: lamps.at, seen: 80, build: buildLamps, emissive: 0x201b12 },
];
const answer = audioCueId('late_answer');
/** Seconds between the beat and what comes back, and metres from which it can be heard. */
const LATE = 4,
  HEARD = 42;

const away = ([x, y, z]: Vec3, [a, b, c]: Vec3) => Math.hypot(x - a, y - b, z - c);

/** What was laid up on the sea bed, and a few other things that nobody points to. */
export function mountWrecks(services: CityServices) {
  const off: (() => void)[] = [];
  const shown: { readonly at: Vec3; readonly seen: number; readonly parts: readonly Object3D[] }[] =
    [];
  for (const { name, at, seen, build, emissive } of places) {
    const parts: Object3D[] = [];
    const render: CityServices['render'] = {
      add(object, layer) {
        parts.push(object);
        services.render.add(object, layer);
      },
      remove(object) {
        services.render.remove(object);
      },
    };
    const [m, lights] = [new Mason(), new Mason()];
    build(m, lights);
    off.push(
      m.build(name, { ...services, render }, stone(emissive)),
      lights.build(`${name}-lights`, { ...services, render }, glowing()),
    );
    shown.push({ at, seen, parts });
  }
  const gravel = mountGravel(services);
  const other = mountStranger(services);
  shown.push(
    { at: level.at, seen: 110, parts: gravel.parts },
    { at: stranger.at, seen: 90, parts: other.parts },
  );
  const voice: Vec3 = [stranger.at[0], stranger.at[1] + 2, stranger.at[2]];
  const lag = away(voice, heart) / 46 + LATE;
  let beat: number | null = null;
  return {
    update(seconds: number, still: boolean, eye: Vec3) {
      for (const { at, seen, parts } of shown) {
        const near = away(at, eye) < seen;
        for (const part of parts) part.visible = near;
      }
      gravel.update(seconds, still);
      const now = Math.floor((seconds - lag) / SWELL);
      if (beat !== null && now === beat + 1 && away(voice, eye) < HEARD)
        services.bus.emit('audio:cue', { cue: answer, position: voice });
      beat = now;
    },
    dispose() {
      gravel.dispose();
      other.dispose();
      for (const release of off.reverse()) release();
    },
  };
}
