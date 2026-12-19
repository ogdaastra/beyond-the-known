import {
  regionId,
  type RegionId,
  type Vec3,
  type WaterSample,
  type WorldService,
} from '../contracts';

const RANGE: RegionId = regionId('mock_test_range');
const POOL: RegionId = regionId('mock_test_pool');
const POOL_MIN_X = 200;
const POOL_FLOOR = -10;
const WATER_SURFACE = 0;

/**
 * Stand-in WorldService matching content/_mock regions: flat ground, plus a 10 m deep pool
 * for x >= 200 so swimming and diving can be built before Agent 2's terrain exists.
 */
export function createTestWorld(stream?: Pick<WorldService, 'setFocus'>): WorldService {
  const heightAt = (x: number, _z: number): number => (x >= POOL_MIN_X ? POOL_FLOOR : 0);
  return {
    heightAt,
    sampleWater(position: Vec3): WaterSample {
      const inPool = position[0] >= POOL_MIN_X && position[1] < WATER_SURFACE;
      return {
        submerged: inPool,
        depth: inPool ? WATER_SURFACE - position[1] : 0,
        surfaceY: position[0] >= POOL_MIN_X ? WATER_SURFACE : null,
        current: null,
      };
    },
    regionAt(position: Vec3) {
      return position[0] >= POOL_MIN_X ? POOL : RANGE;
    },
    setFocus(position: Vec3) {
      stream?.setFocus(position);
    },
    spawnPoint(): Vec3 {
      return [0, 0, 12];
    },
  };
}
