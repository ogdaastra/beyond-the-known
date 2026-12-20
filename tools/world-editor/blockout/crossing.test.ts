import { it, expect } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';
const { sample } = survey(
  [-1, -2].map((z) => ({
    x: -1,
    z,
    file: 'route.bin',
    heights: new Float32Array(bake(-1, z).buffer),
  })),
);
it('connects the last landing to the next region on one unobstructed bearing', () => {
  for (let z = -46; z >= -132; z -= 2) {
    const x = 2 * Math.round((-68 - ((z + 44) * 8) / 86) / 2);
    for (const offset of [-4, -2, 0, 2, 4])
      expect(sample(x + offset, z), [x + offset, z].join(',')).toBeLessThan(-6);
  }
});
it('keeps a sequence of paired crests visible from the waterline', () => {
  const fins = [
    [-76, -62],
    [-54, -62],
    [-54, -80],
    [-74, -86],
    [-70, -108],
    [-52, -112],
  ] as const;
  for (const [x, z] of fins) expect(sample(x, z), [x, z].join(',')).toBeGreaterThan(2);
  for (const [x, z] of [
    [-68, -44],
    [-66, -66],
    [-64, -88],
    [-62, -110],
  ] as const) {
    // The opposite back wall is above the sea. Preserve the view to the
    // first headland of the next region between the successive pairs.
    for (let i = z; i >= -136; i -= 2) {
      const u = 2 * Math.round((x + ((-64 - x) * (i - z)) / (-144 - z)) / 2);
      expect(sample(u, i)).toBeLessThan(0);
    }
  }
});
