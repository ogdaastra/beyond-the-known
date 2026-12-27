import { expect, it } from 'vitest';
import { Outing, WORTH } from './outing';

it('writes a trip down once they are back, and leaves short ones out', () => {
  const outing = new Outing();
  outing.step(5, 10, 10, 0, false);
  expect(outing.arrive()).toBeNull();
  outing.step(WORTH - 1, 100, 80, 6, false);
  expect(outing.arrive()).toBeNull();
  expect(outing.log).toEqual([]);

  outing.step(WORTH, 300, 90, 12, true);
  expect(outing.arrive()).toMatchObject({ number: 1, metres: 300, deepest: 12, piloted: 300 });
  expect(outing.trip).toMatchObject({ number: 2, seconds: 0 });
  expect(outing.started).toBe(false);
});

it('still reads a save from when a trip had an aim', () => {
  const outing = new Outing();
  const provider = outing.saveProvider();
  const old = {
    trip: { number: 3, aim: 'hull', seconds: 40, farthest: 60 },
    log: [{ number: 2, aim: 'hand', seconds: 900, farthest: 300 }],
  };
  provider.restore(provider.parse(old));
  expect(outing.trip).toMatchObject({ number: 3, seconds: 40 });
  expect(outing.log).toHaveLength(1);
  expect(provider.capture().trip).not.toHaveProperty('aim');
});
