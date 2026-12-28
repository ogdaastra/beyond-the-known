import { Box3, Group, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { CreatureDefinition } from '../contracts';
import { drawable, likeness } from './likeness';

const creatures = Object.values(
  import.meta.glob<CreatureDefinition>('../../content/creatures/*.json', {
    eager: true,
    import: 'default',
  }),
).filter(({ deprecated }) => !deprecated);

it('makes a small moving likeness of nearly every animal, that fits over a table', () => {
  const shown = creatures.filter(drawable);
  expect(shown.length).toBeGreaterThan(creatures.length * 0.8);
  for (const one of shown) {
    const made = likeness(one);
    if (!made) throw new Error(one.id);
    const holder = new Group().add(made.object);
    made.update(1.5, 1);
    holder.updateMatrixWorld(true);
    const box = new Box3().setFromObject(holder);
    const size = box.getSize(new Vector3());
    // Somebody has to get past the table. A long body is laid round by its shader, and is straight here.
    const long = ['calls_round', 'goes_looking'].includes(one.habit ?? '');
    expect(Math.max(size.x, size.z), one.id).toBeLessThan(long ? 1.7 : 1.2);
    expect(Math.max(size.x, size.y, size.z), one.id).toBeGreaterThan(0.2);
    expect(made.metres, one.id).toBeGreaterThan(0);
    let triangles = 0;
    holder.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const geometry = part.geometry as {
        index: { count: number } | null;
        attributes: { position: { count: number } };
      };
      triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    });
    expect(triangles, one.id).toBeLessThan(60_000);
    made.dispose();
  }
}, 30_000);

it('has none of what nobody could draw', () => {
  expect(drawable({ habit: undefined })).toBe(false);
  expect(likeness({ habit: undefined })).toBeNull();
});
