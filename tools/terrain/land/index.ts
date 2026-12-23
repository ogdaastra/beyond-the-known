import { drape } from '../ground';
import { mix, smooth } from '../noise';
import type { Land } from '../world';
import * as basin from './basin';
import * as city from './city';
import * as shelf from './shelf';

const surveyed = drape([...basin.lines, ...shelf.lines], [-512, -320, 192, 448]);
const open = (x: number, z: number) => {
  const y = surveyed(x, z);
  return shelf.settle(x, z, y + basin.detail(x, z, y));
};
function height(x: number, z: number): number {
  const across = z < -128 ? 0 : smooth(x, 146, 158);
  if (across >= 1) return city.height(x, z);
  const y = shelf.floor(x, z, open(x, z));
  return across > 0 ? mix(y, city.height(x, z), across) : y;
}

const tiles: Land['tiles'][number][] = [];
const lay = (x: number, z: number, low: number, high: number) => {
  tiles.push({ x, z, low, high });
};
for (let x = -4; x <= 0; x++) {
  // Nobody sees far down there, so its rock can be drawn more simply.
  tiles.push({ x, z: -3, low: -340, high: 44, loose: 0.45 });
  lay(x, -2, -104, 44);
  for (let z = -1; z <= 2; z++) lay(x, z, -40, 84);
}
lay(1, -2, -48, 24);
for (let x = 1; x <= 3; x++) for (let z = -1; z <= 2; z++) lay(x, z, -40, 130);

export const land: Land = {
  tiles,
  height,
  bare: (x, z) => (x > 140 ? city.bare(x, z) : 0),
  pieces: [...shelf.pieces(open), ...basin.pieces(height), ...city.pieces()],
  cover: basin.cover,
  water: [
    { min: [-172, 276], max: [-126, 330], surfaceY: 14.1 },
    { min: [-3200, -3200], max: [3200, 26], surfaceY: 0, current: [0, 0, -0.16] },
    { min: [-3200, 26], max: [3200, 3200], surfaceY: 0 },
  ],
};
