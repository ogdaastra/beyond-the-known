import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import layout from '../../public/streamed/world.json';
import { example, exportSurvey, pathLength } from './paths';
import { survey } from './survey';

const { sample } = survey(
  layout.tiles.map((t) => ({
    ...t,
    heights: new Float32Array(
      Uint8Array.from(readFileSync(new URL('../../public/streamed/' + t.file, import.meta.url)))
        .buffer,
    ),
  })),
);
it('exports grounded points and ordered paths for both shipped regions', () => {
  for (const id of ['arrival_basin', 'submerged_ruins']) {
    const { markers, points, path } = example(id, sample);
    const first = markers[0];
    if (!first) throw new Error('No first stop');
    const result = exportSurvey(id, markers, first, [path], points);
    expect(result.version).toBe(2);
    expect(result.paths[0]?.stops).toEqual(markers.map((p) => p.id));
    expect(result.pointsOfInterest.length).toBeGreaterThanOrEqual(3);
    expect(pathLength(path)).toBeGreaterThan(80);
    for (const {
      position: [x, y, z],
    } of result.placements) {
      expect(sample(x, z)).toBe(y);
      expect(z < -128).toBe(id === 'submerged_ruins');
    }
  }
});
it('tracks renamed stops, allows a return loop and rejects broken references', () => {
  const { markers, points, path } = example('arrival_basin', sample);
  const a = markers[0],
    b = markers[1];
  if (!a || !b) throw new Error('Missing markers');
  const track = { id: 'walk', stops: [a, b, a] };
  const write = () => exportSurvey('arrival_basin', markers, a, [track], points);
  b.id = 'renamed';
  const copy = write();
  expect(copy.paths[0]?.stops).toEqual([a.id, 'renamed', a.id]);
  expect(copy.pointsOfInterest).toContain('renamed');
  expect(pathLength(track)).toBeCloseTo(2 * Math.hypot(8, 2, 32));
  track.stops.pop();
  expect(copy.paths[0]?.stops).toHaveLength(3);
  for (const id of [a.id, 'wrong id', 'arrival_basin']) {
    track.id = id;
    expect(write).toThrow(/unique/);
  }
  track.id = 'walk';
  expect(() => exportSurvey('arrival_basin', markers, a, [path, path], points)).toThrow(/unique/);
  track.stops = [a];
  expect(write).toThrow(/two stops/);
  track.stops = [a, a];
  expect(write).toThrow(/differ/);
  track.stops = [a, { ...b }];
  expect(write).toThrow(/Unknown/);
  expect(() => example('submerged_ruins', () => null)).toThrow(/full terrain/);
});
