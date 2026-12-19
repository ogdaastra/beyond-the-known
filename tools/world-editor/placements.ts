import { z } from 'zod';
import { stableIdSchema } from '../../src/contracts';
import type { Point } from './survey';

export interface Marker {
  position: Point;
  kind: 'landmark' | 'structure';
  id: string;
  yaw: string;
}

const placement = z.object({
  id: stableIdSchema,
  kind: z.enum(['landmark', 'structure']),
  position: z.tuple([z.number(), z.number(), z.number()]),
  yawDegrees: z.number().min(0).lt(360),
});

export function exportPlacements(region: string, markers: readonly Marker[], spawn: Marker) {
  const regionId = stableIdSchema.parse(region.trim());
  const used = new Set([regionId]);
  if (!markers.includes(spawn)) throw new Error('Choose a spawn marker.');
  const placements = markers.map(({ id, kind, position, yaw }, i) => {
    const result = placement.safeParse({
      id: id.trim(),
      kind,
      position,
      yawDegrees: yaw.trim() ? Number(yaw) : NaN,
    });
    if (!result.success)
      throw new Error(
        'Marker ' + String(i + 1) + ': use a lowercase snake_case ID and yaw from 0 to under 360°.',
      );
    if (used.has(result.data.id)) throw new Error('Duplicate ID: ' + result.data.id);
    used.add(result.data.id);
    return result.data;
  });
  return { version: 1, region: regionId, spawn: spawn.id.trim(), placements };
}
