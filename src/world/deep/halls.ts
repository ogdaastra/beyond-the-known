import type { Vec3 } from '../../contracts';
import { pockets, type Pocket } from './pockets';

/**
 * The halls under the slopes of the deep: middle, how far the walls are, the floor and the top of
 * the roof. The land is cut by these numbers, and the game grows by them whatever lives down there.
 */
export type Room = readonly [x: number, z: number, r: number, floor: number, roof: number];

export interface Halls {
  readonly id: string;
  /** Rooms in one list run into each other. */
  readonly rooms: readonly Room[];
  /** What everything in them has grown towards: where the water comes in. */
  readonly heart: Vec3;
}
export const halls = [
  {
    id: 'rift',
    heart: [24, -250, -400],
    rooms: [
      [-290, -402, 40, -317, -222],
      [-122, -384, 52, -318, -200],
      [-62, -392, 42, -318, -205],
      [24, -386, 47, -318, -205],
      [90, -466, 68, -318, -222],
      [122, -566, 47, -318, -228],
      [116, -616, 38, -318, -236],
    ],
  },
  { id: 'side', heart: [-322, -236, -516], rooms: [[-326, -534, 25, -244, -208]] },
  { id: 'west_first', heart: [-552, -226, -420], rooms: [[-548, -404, 34, -244, -196]] },
  {
    id: 'west_wells',
    heart: [-634, -200, -306],
    rooms: [
      [-618, -300, 39, -238, -180],
      [-600, -268, 24, -236, -196],
    ],
  },
  { id: 'west_high', heart: [-610, -140, -150], rooms: [[-606, -156, 33, -178, -134]] },
  {
    id: 'west_low',
    heart: [-594, -190, 40],
    rooms: [
      [-578, 20, 42, -243, -176],
      [-556, 44, 28, -244, -196],
    ],
  },
  {
    id: 'west_south',
    heart: [-678, -170, 142],
    rooms: [
      [-664, 150, 40, -216, -160],
      [-640, 176, 24, -214, -178],
    ],
  },
  { id: 'west_last', heart: [-590, -138, 268], rooms: [[-606, 262, 27, -152, -120]] },
  { id: 'crack_foot', heart: [268, -214, 530], rooms: [[266, 518, 26, -243, -204]] },
  {
    id: 'crack_hall',
    heart: [292, -170, 610],
    rooms: [
      [306, 600, 30, -190, -158],
      [278, 622, 24, -190, -162],
    ],
  },
  { id: 'crack_low', heart: [294, -214, 670], rooms: [[298, 690, 35, -244, -200]] },
  {
    // Rooms on the way of the old river, under the land.
    id: 'river',
    heart: [-14, -40, 172],
    rooms: [
      [-14, 44, 20, -47, -25],
      [-2, 196, 22, -48, -24],
      [8, 344, 21, -47, -25],
    ],
  },
  { id: 'shelf_first', heart: [-332, -36, -247], rooms: [[-340, -236, 17, -45, -32]] },
  { id: 'shelf_near', heart: [-324, -58, -278], rooms: [[-324, -294, 17, -68, -53]] },
  { id: 'shelf_mouth', heart: [524, -42, -126], rooms: [[544, -118, 17, -50, -35]] },
  { id: 'shelf_east', heart: [592, -48, -78], rooms: [[582, -86, 21, -63, -44]] },
  { id: 'shelf_north', heart: [336, -60, -568], rooms: [[326, -566, 17, -74, -52]] },
  { id: 'shelf_west', heart: [-630, -60, -580], rooms: [[-618, -564, 18, -79, -54]] },
  { id: 'shelf_south', heart: [-620, -62, 640], rooms: [[-604, 618, 19, -77, -56]] },
] as const satisfies readonly Halls[];
export type HallsId = (typeof halls)[number]['id'];

export function hallsAt(id: HallsId): Halls {
  const found = halls.find((each) => each.id === id);
  if (!found) throw new Error(`No halls ${id}`);
  return found;
}
/** The gas under the roofs of these. */
export const gasIn = ({ rooms }: Halls): readonly Pocket[] =>
  pockets.filter(({ at: [x, , z] }) =>
    rooms.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r + 4),
  );
