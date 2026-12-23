import { basinMarkers } from '../../src/world/basin-sites';
import type { Marker } from './placements';
import type { Path } from './paths';

type Site = readonly [id: string, x: number, z: number, kind?: Marker['kind'], yaw?: number];
const basin: Site[] = basinMarkers.placements.map(
  ({ id, position: [x, , z], kind, yawDegrees }) => [id, x, z, kind, yawDegrees],
);
basin.push(
  ['basin_site_14', -46, -14, 'structure'],
  ['basin_site_15', -50, -22],
  ['basin_site_16', -68, -44, 'structure'],
);
basin.push(['basin_site_17', 58, 0], ['basin_site_18', 44, -64], ['basin_site_19', -44, 72]);
// Signs of animals.
basin.push(['basin_site_20', 4, 80], ['basin_site_21', -14, 56], ['basin_site_22', -4, -20]);
const north: Site[] = [
  ['north_upper', 0, -176, 'structure'],
  ['north_east', 18, -184, 'structure'],
  ['north_west', -16, -192],
  ['north_slope', 0, -206],
  ['north_lower', 0, -224, 'structure'],
  ['north_lower_east', 14, -218],
  ['north_lower_west', -18, -224, 'structure'],
  ['north_west_exit', -32, -194],
  ['north_east_exit', 24, -214],
  ['north_edge', 0, -236],
];
type Route = readonly [id: string, ...indices: number[]];
const walks: Route[] = [
  ['basin_entry', 0, 1, 0, 3, 4, 5, 6, 7],
  ['basin_overlook', 0, 2, 17, 18, 7],
  ['basin_shore', 19, 4, 8, 9, 10, 11, 12, 13],
  ['basin_swim', 9, 14, 15, 16],
  ['basin_signs', 0, 20, 21, 4, 22, 8],
];
const swims: Route[] = [
  ['north_descent', 0, 3, 4, 9],
  ['north_upper_loop', 0, 1, 3, 2, 7, 2, 0],
  ['north_lower_loop', 3, 5, 8, 5, 4, 6, 3],
];

// These are survey traverses, not instructions for player navigation.
// Use the same placement references in every path through a junction.
export function fieldSurvey(region: string, sample: (x: number, z: number) => number | null) {
  if (region !== 'arrival_basin' && region !== 'submerged_ruins')
    throw new Error('No field survey.');
  const start = region === 'arrival_basin';
  const sites = start ? basin : north;
  const markers = sites.map(([id, x, z, kind = 'landmark', yaw = 0]): Marker => {
    const y = sample(x, z);
    if (y === null) throw new Error('Missing ground at ' + id);
    return { id, position: [x, y, z], kind, yaw: String(yaw) };
  });
  const paths = (start ? walks : swims).map(([id, ...indices]): Path => ({
    id,
    stops: indices.map((i) => {
      const marker = markers[i];
      if (!marker) throw new Error('Unknown stop on ' + id);
      return marker;
    }),
  }));
  return { markers, points: new Set(markers.slice(start ? 1 : 0)), paths };
}
