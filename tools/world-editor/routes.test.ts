import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { fieldSurvey } from './routes';
import { exportSurvey } from './paths';
import { survey } from './survey';
import layout from '../../public/streamed/world.json';

function json(path: string): unknown {
  return JSON.parse(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'));
}
const position = z.tuple([z.number(), z.number(), z.number()]);
const places = z.array(z.object({ location: z.object({ position }).optional() }));
const anchors = z.array(z.object({ position: position.optional() }));
const { sample } = survey(
  layout.tiles.map((t) => ({
    ...t,
    heights: new Float32Array(
      Uint8Array.from(readFileSync(new URL('../../public/streamed/' + t.file, import.meta.url)))
        .buffer,
    ),
  })),
);
for (const [id, file] of [
  ['arrival_basin', 'basin'],
  ['submerged_ruins', 'north'],
] as const) {
  it('matches the editor download to every grounded position in ' + file, () => {
    const { markers, points, paths } = fieldSurvey(id, sample);
    const first = markers[0];
    if (!first) throw new Error('Missing start');
    const data = exportSurvey(id, markers, first, paths, points);
    expect(json('tools/world-editor/surveys/' + file + '.json')).toEqual(data);
    const visited = new Set(paths.flatMap((path) => path.stops));
    expect(visited.size).toBe(markers.length);
    const locations = places
      .parse(json('content/discoveries/' + id + '.json'))
      .flatMap((p) => (p.location ? [p.location.position] : []));
    const structures = anchors
      .parse(json('content/structures/' + id + '.json'))
      .flatMap((p) => (p.position ? [p.position] : []));
    for (const [x, y, z] of [...locations, ...structures]) {
      const found = Array.from(points).filter(({ position: [u, , v] }) => x === u && z === v);
      expect(found).toHaveLength(1);
      expect(found[0]?.position[1]).toBeCloseTo(y, 3);
    }
    expect(locations.length).toBeGreaterThanOrEqual(points.size);
  });
}
