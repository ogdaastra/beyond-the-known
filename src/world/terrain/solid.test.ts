import { expect, it } from 'vitest';
import { facesOf, patchOf } from './solid';

it('takes a tile apart without losing or moving a face', () => {
  const corners = 300;
  const positions = Float32Array.from({ length: corners * 3 }, (_, i) => Math.sin(i) * 50);
  const square = (faces: number, from: number) =>
    Uint16Array.from({ length: faces * 3 }, (_, i) => (from + i * 7) % corners);
  const squares = [square(2300, 1), square(0, 0), square(5, 40)];
  const lists = facesOf({ levels: [{ stray: 0, squares }] });
  expect(lists.map(({ length }) => length / 3)).toEqual([1000, 1000, 300, 5]);

  const point = (from: Float32Array, corner = 0) => [...from.subarray(3 * corner, 3 * corner + 3)];
  const before = squares.flatMap((list) => [...list].map((corner) => point(positions, corner)));
  const after = lists.flatMap((faces) => {
    const { vertices, indices } = patchOf(positions, faces);
    expect(vertices.length / 3).toBe(new Set(faces).size);
    return [...indices].map((corner) => point(vertices, corner));
  });
  expect(after).toEqual(before);
});
