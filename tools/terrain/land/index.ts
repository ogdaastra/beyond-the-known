import { drape } from '../ground';
import { mix, noise, smooth } from '../noise';
import type { Piece } from '../shapes';
import { TILE, type Land, type Tile } from '../world';
import * as basin from './basin';
import { caves } from './caves';
import * as city from './city';
import { bare } from './city-stone';
import * as expanse from './expanse';
import { beyond } from './deep';
import { far, near } from './far';
import * as flue from './flue';
import * as fracture from './fracture';
import * as hollow from './hollow';
import { eaten, open as shows } from './ledges';
import { grained, slopes } from './links';
import * as shelf from './shelf';
import { burrows, reefs } from './shallows';
import * as sounding from './sounding';
import { lieOf } from './sunk';
import { faces as cuts } from './parted';
import { blocks, ledges, tilted } from './tilted';
import { yard } from './yard';

const surveyed = drape([...basin.lines, ...shelf.lines], [-512, -320, 192, 448]);
const open = (x: number, z: number) => {
  const y = surveyed(x, z);
  return shelf.settle(x, z, y + basin.detail(x, z, y));
};
/** The first regions, as they were before anything was found round them. */
function middle(x: number, z: number): number {
  // They meet along a line that wanders wherever there is only sea.
  const sea = 1 - smooth(z, -100, -30);
  const bend = sea * (26 * noise(x / 53, 43, z / 53) + 9 * noise(x / 19, 44, z / 19) - 10);
  const across =
    smooth(x + bend, 146 - 26 * sea, 158 + 12 * sea) *
    smooth(z + 14 * noise(x / 37, 41, z / 37) + 5 * noise(x / 13, 42, z / 13), -158, -112);
  if (across >= 1) return city.height(x, z);
  const y = open(x, z);
  return across > 0 ? mix(y, city.height(x, z), across) : y;
}
const floor = (x: number, z: number) => far(x, z, middle(x, z));
const height = (x: number, z: number) => yard(x, z, tilted(x, z, floor(x, z)));

const above: readonly Piece[] = [
  ...shelf.pieces(height),
  ...basin.pieces(height),
  ...city.pieces(),
  ...reefs(height),
  ...burrows(height),
  ...caves(height),
  ...slopes(height),
  ...expanse.pieces(height),
  ...fracture.pieces(height),
  ...ledges(floor),
  ...blocks(height),
];
const below = [...hollow.pieces(), ...sounding.pieces(), ...flue.pieces()];

/** Every square of the chart, from the north-west. Where there is a gap, the sea carries people back. */
const chart = [
  '...#######..',
  '.##########.',
  '###########.',
  '############',
  '############',
  '############',
  '############',
  '############',
  '############',
  '############',
  '############',
  '.##########.',
];
/** Rock that a tile has to reach down to, or up to, whatever its open ground does. */
function reachOf(x: number, z: number): [low: number, high: number] {
  let low = Infinity,
    high = -Infinity;
  for (let k = 0; k <= TILE; k += 4)
    for (let i = 0; i <= TILE; i += 4) {
      const y = height(x * TILE + i, z * TILE + k);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  return [low, high];
}
/** Below this the first regions have nothing, and what lies under them is another tile. */
const UNDER = -40;
/** Nobody goes deeper than this, and nothing stands higher. */
const HIGHEST = 130;

const tiles: Tile[] = [];
chart.forEach((row, k) => {
  Array.from(row).forEach((mark, i) => {
    if (mark !== '#') return;
    const x = i - 6,
      z = k - 6;
    const [x0, z0, x1, z1] = [x * TILE, z * TILE, (x + 1) * TILE, (z + 1) * TILE];
    let [low, high] = reachOf(x, z);
    // Under the first regions the hollow has tiles of its own. Past them, one goes all the way down.
    for (const { add, box } of z > 2 ? [...above, ...below] : above) {
      if (box[3] < x0 || box[0] > x1 || box[5] < z0 || box[2] > z1) continue;
      if (add) high = Math.max(high, Math.min(HIGHEST, box[4]));
      else if (box[1] > -330) low = Math.min(low, box[1]);
    }
    // The far country is worn into deep beds, and those need rock under them too.
    const first = x >= -4 && x < 4 && z >= -3 && z < 3;
    low = Math.floor(low - (first ? 8 : 24));
    high = Math.min(HIGHEST, Math.ceil(high + 8));
    const deep = low < -140;
    const beneath = hollow.touches(x0, z0, x1, z1);
    // One tile does for both where the way down goes from the one to the other.
    const whole = beneath && low < UNDER - 70;
    if (beneath && !whole) {
      low = Math.max(low, -110);
      tiles.push({ x, z, low: -334, high: low + 1, under: true, loose: 0.12 });
    } else if (whole) low = Math.min(low, -334);
    const crack = flue.footOf(x0, z0);
    if (crack !== null) low = Math.min(low, flue.CUT);
    const foot = sounding.footOf(x0, z0, x1, z1) ?? crack;
    if (foot !== null)
      tiles.push({
        ...{ x, z, low: foot, high: low + 1, under: true },
        loose: crack === null ? 0.2 : flue.LOOSE,
      });
    // Nobody sees far down there, so its rock can be drawn a little more simply.
    tiles.push({
      ...{ x, z, low, high },
      ...(deep && { loose: crack === null ? 0.12 : flue.LOOSE }),
    });
  });
});

export const land: Land = {
  tiles,
  height,
  bare: (x, z) => (x > 140 && near(x, z) > 0.5 ? bare(x, z) : 0),
  // What sank has been worn smooth.
  worn: (x, z) =>
    Math.max(
      0.9 * Math.max(1 - near(x, z), smooth(beyond(x, z), -4, 8)) * (1 - lieOf(x, z).share),
      shows(x, z),
    ),
  grain: grained,
  hollow: eaten,
  pieces: [...above, ...below],
  adrift: fracture.adrift,
  cover: [...basin.cover, ...cuts],
  water: [
    { min: [-172, 276], max: [-126, 330], surfaceY: 14.1 },
    { min: [-4000, -4000], max: [4000, 26], surfaceY: 0, current: [0, 0, -0.16] },
    { min: [-4000, 26], max: [4000, 4000], surfaceY: 0 },
  ],
};
