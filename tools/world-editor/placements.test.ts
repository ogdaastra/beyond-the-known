import { expect, it } from 'vitest';
import { exportPlacements, type Marker } from './placements';

const a: Marker = { kind: 'landmark', id: 'survey_peak', position: [-16, 7.125, 4], yaw: '0' };
const b: Marker = { kind: 'structure', id: 'survey_bay', position: [32, -2, -8], yaw: '270.5' };
it('exports both kinds at full precision with stable IDs across reordering', () => {
  const data = exportPlacements('test_region', [b, a], a);
  expect(data).toEqual({
    version: 1,
    region: 'test_region',
    spawn: 'survey_peak',
    placements: [
      { kind: 'structure', id: 'survey_bay', position: [32, -2, -8], yawDegrees: 270.5 },
      { kind: 'landmark', id: 'survey_peak', position: [-16, 7.125, 4], yawDegrees: 0 },
    ],
  });
  a.position[0] = -18;
  expect(data.placements[1]?.position[0]).toBe(-16);
  a.position[0] = -16;
});
it('refuses ambiguous IDs, invalid orientations and stale spawn selections', () => {
  for (const edit of [
    { id: a.id },
    { id: 'invalid id' },
    { id: 'test_region' },
    { yaw: '' },
    { yaw: '360' },
    { yaw: '-1' },
    { yaw: 'NaN' },
  ])
    expect(() => exportPlacements('test_region', [a, { ...b, ...edit }], a)).toThrow();
  expect(() => exportPlacements('test_region', [b], a)).toThrow();
  expect(() => exportPlacements('bad id', [a], a)).toThrow();
});
