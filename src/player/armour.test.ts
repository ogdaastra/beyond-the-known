import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { suitLook } from '../contracts';
import { armShape } from './arm-model';

const items = Object.values(
  import.meta.glob<{ id: string }[]>('../../content/items/*.json', {
    eager: true,
    import: 'default',
  }),
).flat();
const suits = items
  .filter(({ id }) => id.endsWith('_suit'))
  .map(({ id }) => ({ id, look: suitLook(id) }));
const plain = suitLook(null);

/** The furthest out that it goes for every 2 cm of the arm, on one side of it. */
function reach(shape: BufferGeometry, inside: boolean): Map<number, number> {
  const at = shape.getAttribute('position');
  const point = new Vector3();
  const far = new Map<number, number>();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    // The palm of the left hand faces +X.
    if (point.x > 0 !== inside) continue;
    const slice = Math.round(point.z / 0.02);
    far.set(slice, Math.max(far.get(slice) ?? 0, Math.hypot(point.x, point.y)));
  }
  return far;
}

it('gives every suit that goes deeper a look of its own', () => {
  expect(suits).toHaveLength(6);
  const seen = [plain, ...suits.map(({ look }) => look)];
  for (const part of ['shell', 'neoprene', 'armour'] as const)
    expect(new Set(seen.map((look) => look[part])).size).toBe(seen.length);
  // What goes under a suit or over it does not change the suit.
  for (const worn of ['itm_thermal_lining', 'itm_hush_wrap', 'itm_crest_coat', undefined])
    expect(suitLook(worn)).toBe(plain);
});

/** How far one goes past another there, or past the nearest corners that the other one has. */
const past = (far: number, slice: number, other: Map<number, number>) =>
  far - Math.max(...[-2, -1, 0, 1, 2].map((off) => other.get(slice + off) ?? 0));

describe.each(suits)('$id', ({ look }) => {
  const shape = armShape(-1, look);

  it('moves with the joints of the arm', () => {
    const [at, shares, bones] = ['position', 'skinWeight', 'skinIndex'].map((name) =>
      shape.getAttribute(name),
    );
    if (!at || !shares || !bones) throw new Error('No skin');
    for (let i = 0; i < at.count; i++) {
      const all = [shares.getX(i), shares.getY(i), shares.getZ(i), shares.getW(i)];
      expect(all.reduce((sum, one) => sum + one)).toBeCloseTo(1, 4);
      expect(Number.isFinite(at.getX(i) + at.getY(i) + at.getZ(i))).toBe(true);
    }
    expect((shape.index?.count ?? 0) / 3).toBeLessThan(18000);
  });

  it('stays close to the arm, and leaves the inside of the hand free for a grip', () => {
    const [bare, dressed] = [armShape(-1, plain), shape];
    const outside = reach(bare, false);
    for (const [slice, far] of reach(dressed, false))
      expect(past(far, slice, outside)).toBeLessThan(0.014);
    const palm = reach(bare, true);
    for (const [slice, far] of reach(dressed, true))
      if (slice * 0.02 < 0.05) expect(past(far, slice, palm)).toBeLessThan(0.005);
  });
});
