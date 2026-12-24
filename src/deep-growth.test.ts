import { expect, it } from 'vitest';
import type { Vec3 } from './contracts';
import { deepGrowth, DEEP_HALLS } from './deep-growth';
import { kinds } from './scenery/kinds';
import { gasIn, halls } from './world/deep/halls';
import { pockets } from './world/deep/pockets';

const rooms = halls.flatMap(({ id, rooms: all }) => all.map((room) => ({ id, room })));

it('grows in every hall, and only while somebody is in it', () => {
  let eye: Vec3 = [0, 2, 0];
  const grown = deepGrowth(() => eye);
  expect(grown.filter((one) => one.inside())).toEqual([]);
  for (const { id, room } of rooms) {
    const [x, z, , floor] = room;
    eye = [x, floor + 3, z];
    const here = grown.filter((one) => one.inside());
    expect(here, id).toHaveLength(1);
    expect(here[0]?.covers?.(x, z), id).toBe(true);
    expect(here[0]?.top, id).toBeGreaterThan(floor);
    // On the open bed over it somebody sees what grows there.
    eye = [x, -10, z];
    expect(
      grown.some((one) => one.inside()),
      id,
    ).toBe(false);
  }
  expect(kinds.filter(({ home }) => home?.includes(DEEP_HALLS)).length).toBeGreaterThan(5);
});

it('keeps the air under the roofs clear, and has a hall round every pocket of it', () => {
  const found = halls.flatMap((each) => gasIn(each).map(({ id }) => id));
  expect([...found].sort()).toEqual(pockets.map(({ id }) => id).sort());
  const free = deepGrowth(() => [0, 0, 0]).flatMap((one) => one.free ?? []);
  for (const { at, r } of pockets)
    expect(
      free.some(([x, y, z, far]) => far > r && x === at[0] && y === at[1] && z === at[2]),
    ).toBe(true);
});
