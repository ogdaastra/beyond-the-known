import type { Vec3 } from '../../contracts';

/**
 * Gas under the roofs of the caves below the slopes: middle and the level it goes down to, how far
 * it is to the sides, and the top. The land is cut by these numbers, and the game puts the air there.
 */
export interface Pocket {
  readonly id: string;
  readonly at: Vec3;
  readonly r: number;
  readonly top: number;
}
export const pockets: readonly Pocket[] = [
  // Under the north.
  { id: 'rift_end', at: [-296, -240, -418], r: 7, top: -231 },
  { id: 'rift_wall', at: [-140, -236, -356], r: 7, top: -226 },
  { id: 'rift_far', at: [142, -250, -582], r: 7, top: -241 },
  { id: 'side_hall', at: [-336, -220, -526], r: 5, top: -212 },
  // Under the west.
  { id: 'west_first', at: [-540, -208, -414], r: 6, top: -199 },
  { id: 'west_wells', at: [-598, -205, -272], r: 7, top: -195 },
  { id: 'west_high', at: [-586, -149, -172], r: 6, top: -140 },
  { id: 'west_low', at: [-556, -208, 44], r: 7, top: -198 },
  { id: 'west_south', at: [-642, -189, 176], r: 6, top: -181 },
  { id: 'west_last', at: [-606, -131, 262], r: 6, top: -122 },
  // Under the south-east.
  { id: 'crack_foot', at: [254, -217, 508], r: 6, top: -208 },
  { id: 'crack_hall', at: [314, -170, 606], r: 6, top: -161 },
  { id: 'crack_low', at: [306, -213, 702], r: 7, top: -203 },
  // Under the shelf.
  { id: 'shelf_near', at: [-326, -60, -296], r: 4, top: -54 },
  { id: 'shelf_east', at: [576, -50, -96], r: 5, top: -43 },
  { id: 'shelf_north', at: [326, -61, -570], r: 5, top: -53 },
  { id: 'shelf_west', at: [-624, -63, -566], r: 5, top: -55 },
  { id: 'shelf_south', at: [-600, -65, 616], r: 5, top: -57 },
  // Along the old river, each to one side of where the water runs.
  { id: 'river_first', at: [-1, -31, 51], r: 5, top: -24.5 },
  { id: 'river_middle', at: [13, -31, 203], r: 5, top: -23.5 },
  { id: 'river_last', at: [22, -31, 337], r: 5, top: -24.5 },
];
