import { Vector3 } from 'three';
import { audioCueId, type SkyService, type Vec3 } from '../../contracts';
import { buildArchive } from './archive';
import { buildCourts } from './courts';
import type { CityServices } from './mason';
import { buildObservatory } from './observatory';
import { buildOuterCliffs } from './outer-cliffs';
import { buildPlants } from './plants';
import { poolCourt } from './plan';
import { buildPools } from './pools';
import { buildViaduct } from './viaduct';
import { buildWorks } from './works';

export { archiveSites } from './archive';
export { callPosts, collarStands, crestLift, wellLift } from './works';
export { cityWind } from './air';
export { builtOver, fins, poolCourt, pools, quay, roofFins, updrafts, well } from './plan';
export { cupPlaces } from './plants';
export { crestSites } from './observatory';
export { BEAT } from './pools';

/** The city on the eastern high ground, and the bridge that leads to it. */
export function mountCity(services: CityServices) {
  const parts = [
    buildViaduct(services),
    buildCourts(services),
    buildArchive(services),
    buildObservatory(services),
    buildOuterCliffs(services),
  ];
  const pools = buildPools(services);
  const works = buildWorks(services);
  const plants = buildPlants(services);
  const level = new Vector3(0.86, 0.78, 0.9);
  const above = new Vector3(0.62, 0.6, 0.86);
  const dusk = new Vector3(0.07, 0.07, 0.16);
  let told = false;
  /** Everything here rings at once. It comes from the floor of the pools, and then from all round. */
  const ring = ([x, y, z]: Vec3) => {
    const [px, pz] = [196.8, 81];
    const away = Math.max(1, Math.hypot(px - x, pz - z));
    if (x < 128 || away > 190) return;
    const near = Math.min(away, 14) / away;
    services.bus.emit('audio:cue', {
      cue: audioCueId(told ? 'city_beat_on' : 'city_beat'),
      position: [x + (px - x) * near, Math.min(y, poolCourt.floor), z + (pz - z) * near],
    });
    told = true;
  };
  return {
    works,
    update(dt: number, seconds: number, still: boolean, eye: Vec3, sky?: SkyService): void {
      plants.update(dt, seconds, still, eye, sky);
      const { uniforms } = pools.material;
      const daylight = sky?.daylight ?? 1;
      if (uniforms['seconds'] && !still) uniforms['seconds'].value = seconds;
      if (uniforms['calm']) uniforms['calm'].value = still ? 1 : 0;
      if (uniforms['level'])
        (uniforms['level'].value as Vector3).lerpVectors(dusk, level, daylight);
      if (uniforms['above'])
        (uniforms['above'].value as Vector3).lerpVectors(dusk, above, daylight);
      if (works.update(dt, seconds, still, sky)) ring(eye);
    },
    dispose() {
      plants.dispose();
      works.dispose();
      pools.dispose();
      for (const release of parts.reverse()) release();
    },
  };
}
export type City = ReturnType<typeof mountCity>;
