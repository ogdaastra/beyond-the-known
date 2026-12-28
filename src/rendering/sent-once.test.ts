import { Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { expect, it } from 'vitest';
import { overwrite } from './sent-once';

it('tells whether anything in a list is new, whatever it is a list of', () => {
  const lists: [unknown[] | Float32Array, number, () => void][] = [];
  const add = <T extends unknown[] | Float32Array>(
    list: T,
    each: number,
    change: (list: T) => void,
  ) =>
    lists.push([
      list,
      each,
      () => {
        change(list);
      },
    ]);
  add([1, 2, 3], 1, (list) => (list[2] = 4));
  add(new Float32Array([1, 2, 3]), 1, (list) => (list[0] = 9));
  add([new Vector2(1, 2), new Vector2(3, 4)], 2, ([, last]) => last?.setY(5));
  add([new Vector3(1, 2, 3), new Vector3(3, 4, 5)], 3, ([first]) => first?.setZ(8));
  add([new Vector4(1, 2, 3, 4)], 4, ([first]) => first?.setW(0));
  add([new Matrix4(), new Matrix4()], 16, ([, last]) => last?.setPosition(1, 0, 0));
  for (const [list, each, change] of lists) {
    const kept = new Float64Array(
      (typeof list[0] === 'number' ? list.length : list.length * each) || 1,
    ).fill(NaN);
    expect(overwrite(kept, list, each)).toBe(true);
    expect(overwrite(kept, list, each)).toBe(false);
    change();
    expect(overwrite(kept, list, each)).toBe(true);
    expect(overwrite(kept, list, each)).toBe(false);
  }
});

it('always sends what it does not know', () => {
  const kept = new Float64Array(4).fill(NaN);
  const list = [{ r: 1, g: 2 }, new Vector2()];
  expect(overwrite(kept, list, 2)).toBe(true);
  expect(overwrite(kept, list, 2)).toBe(true);
});
