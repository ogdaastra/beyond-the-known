import { drape } from '../ground';
import type { Land } from '../world';
import * as basin from './basin';

const open = drape(basin.lines, [-448, -192, 192, 448]);
const height = (x: number, z: number) => {
  const y = open(x, z);
  return y + basin.detail(x, z, y);
};
const tiles: Land['tiles'][number][] = [];
for (let x = -3; x <= 0; x++) for (let z = -1; z <= 2; z++) tiles.push({ x, z, low: -40, high: 84 });

export const land: Land = {
  tiles,
  height,
  pieces: basin.pieces(height),
  cover: basin.cover,
  water: [
    { min: [-172, 276], max: [-126, 330], surfaceY: 14.1 },
    { min: [-3200, -3200], max: [3200, 26], surfaceY: 0, current: [0, 0, -0.16] },
    { min: [-3200, 26], max: [3200, 3200], surfaceY: 0 },
  ],
};
