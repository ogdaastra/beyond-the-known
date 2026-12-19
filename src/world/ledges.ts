import type { Vec3 } from '../contracts';

export interface Ledge {
  readonly id: `climb_${string}`;
  readonly position: Vec3;
  readonly halfExtents: Vec3;
}

// Base at 6.75 m, buried below the slope. Two 4 m landings with a common edge.
export const basinLedges: readonly Ledge[] = [
  { id: 'climb_basin_lower', position: [26, 8.25, 68], halfExtents: [2, 1.5, 2] },
  { id: 'climb_basin_upper', position: [27, 9.25, 64], halfExtents: [2, 2.5, 2] },
];
