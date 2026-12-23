import { Vector3 } from 'three';
import type { SkyService } from '../../contracts';
import { buildArchive } from './archive';
import { buildCourts } from './courts';
import type { CityServices } from './mason';
import { buildObservatory } from './observatory';
import { buildOuterCliffs } from './outer-cliffs';
import { buildPools } from './pools';
import { buildViaduct } from './viaduct';
import { buildWorks } from './works';

export { archiveSites } from './archive';
export { callPosts, collarStands, crestLift, wellLift } from './works';
export { cityWind } from './air';
export { quay, updrafts, well } from './plan';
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
  const level = new Vector3(0.86, 0.78, 0.9);
  const above = new Vector3(0.62, 0.6, 0.86);
  const dusk = new Vector3(0.07, 0.07, 0.16);
  return {
    works,
    /** Returns true on the frame that the ground rings. */
    update(dt: number, seconds: number, still: boolean, sky?: SkyService): boolean {
      const { uniforms } = pools.material;
      const daylight = sky?.daylight ?? 1;
      if (uniforms['seconds'] && !still) uniforms['seconds'].value = seconds;
      if (uniforms['calm']) uniforms['calm'].value = still ? 1 : 0;
      if (uniforms['level'])
        (uniforms['level'].value as Vector3).lerpVectors(dusk, level, daylight);
      if (uniforms['above'])
        (uniforms['above'].value as Vector3).lerpVectors(dusk, above, daylight);
      return works.update(dt, seconds, still, sky);
    },
    dispose() {
      works.dispose();
      pools.dispose();
      for (const release of parts.reverse()) release();
    },
  };
}
export type City = ReturnType<typeof mountCity>;
