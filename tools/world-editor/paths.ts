import { stableIdSchema } from '../../src/contracts';
import { exportPlacements, type Marker } from './placements';

export interface Path {
  id: string;
  stops: Marker[];
}

export function pathLength({ stops }: Path) {
  let length = 0;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]?.position,
      b = stops[i]?.position;
    if (a && b) length += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return length;
}

// The editing model holds references so renaming a point also updates
// every path through it. Serialize only stable IDs at the export boundary.
export function exportSurvey(
  region: string,
  markers: Marker[],
  spawn: Marker,
  paths: Path[],
  points: Set<Marker>,
) {
  const data = exportPlacements(region, markers, spawn);
  const ids = new Set([data.region, ...data.placements.map((p) => p.id)]);
  const reference = (marker: Marker) => {
    if (!markers.includes(marker)) throw new Error('Unknown survey point.');
    return marker.id.trim();
  };
  const routes = paths.map(({ id, stops }) => {
    const key = stableIdSchema.safeParse(id.trim());
    if (!key.success || ids.has(key.data)) throw new Error('Use a unique snake_case path ID.');
    ids.add(key.data);
    if (stops.length < 2) throw new Error(key.data + ' needs at least two stops.');
    if (stops.some((p, i) => p === stops[i - 1])) throw new Error('Consecutive stops must differ.');
    return { id: key.data, stops: stops.map(reference) };
  });
  return { ...data, version: 2, pointsOfInterest: Array.from(points, reference), paths: routes };
}

type Stop = readonly [id: string, x: number, z: number, poi?: boolean];
const examples: Record<string, readonly Stop[]> = {
  arrival_basin: [
    ['survey_start', 16, 80],
    ['survey_gap', 8, 48, true],
    ['survey_fork', -8, 28, true],
    ['survey_beach', -20, 12, true],
    ['survey_shallows', -16, -8],
    ['survey_outlook', -4, -24, true],
  ],
  submerged_ruins: [
    ['north_crossing', -60, -130],
    ['north_turn', -32, -152],
    ['north_upper', 0, -176, true],
    ['north_slope', 0, -206, true],
    ['north_lower', 0, -224, true],
  ],
};

// Sample the active lattice instead of duplicating heights in the editor.
// These are authoring routes, independent of content and runtime IDs.
export function example(region: string, sample: (x: number, z: number) => number | null) {
  const route = examples[region];
  if (!route) throw new Error('Unknown example.');
  const points = new Set<Marker>();
  const markers = route.map(([id, x, z, poi]) => {
    const y = sample(x, z);
    if (y === null) throw new Error('The example needs the full terrain survey.');
    const marker: Marker = { id, position: [x, y, z], kind: 'landmark', yaw: '0' };
    if (poi) points.add(marker);
    return marker;
  });
  return { markers, points, path: { id: region + '_route', stops: [...markers] } };
}
