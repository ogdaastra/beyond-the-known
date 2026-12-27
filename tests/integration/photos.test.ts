import { expect, it } from 'vitest';
import { MemoryPictures } from '../../src/persistence/pictures';
import { Darkroom } from '../../src/expedition/darkroom';
import {
  frameOf,
  HUNG,
  Photos,
  PRINTS,
  ROLL,
  taken,
  type Photo,
} from '../../src/expedition/photos';

const moment = { day: 2, hour: 9.55, depth: 12.4 };
const shot = () => new Blob(['sea'], { type: 'image/webp' });
const roll = (much = 0) => {
  const store = new MemoryPictures();
  const photos = new Photos(store, new MemoryPictures());
  for (let i = 0; i < much; i++) photos.add(moment, shot());
  return { store, photos };
};
const place = { home: 1, at: [1, 1.5, 0], out: [-1, 0, 0] } as const;
const hung = () => ({ ...place, at: [...place.at], out: [...place.out] }) as Photo['hung'] & object;

it('has a roll that fills up, and room on it again for each that is printed', () => {
  const { photos } = roll(ROLL);
  expect(photos.left).toBe(0);
  expect(photos.add(moment, shot())).toBeNull();
  const [first] = photos.film;
  expect(photos.print(first?.id ?? 0)).toBe(true);
  expect(photos.left).toBe(1);
  expect(photos.sleeve).toHaveLength(1);
});

it('hangs only prints, and only as many as a home has walls for', () => {
  const { photos } = roll();
  const print = () => {
    const { id } = photos.add(moment, shot()) ?? { id: 0 };
    return photos.print(id) ? id : 0;
  };
  const film = photos.add(moment, shot());
  expect(photos.hang(film?.id ?? 0, hung())).toBe(false);
  for (let i = 0; i < HUNG; i++) expect(photos.hang(print(), hung())).toBe(true);
  const more = print();
  expect(photos.hang(more, hung())).toBe(false);
  expect(photos.hang(more, { ...hung(), home: 2 })).toBe(true);
  photos.takeDown(more);
  expect(photos.sleeve.map(({ id }) => id)).toEqual([more]);
  while (photos.room) print();
  expect(photos.all.filter(({ printed }) => printed)).toHaveLength(PRINTS);
  expect(photos.print(film?.id ?? 0)).toBe(false);
});

it('has what was heard with a photo once it is known, and nothing for those from before', async () => {
  const sounds = new MemoryPictures();
  const photos = new Photos(new MemoryPictures(), sounds);
  const [old, one] = [photos.add(moment, shot()), photos.add(moment, shot())];
  if (!old || !one) throw new Error('No photo');
  await photos.hear(old, Promise.resolve(null));
  await photos.hear(one, Promise.resolve(new Blob(['surf'], { type: 'audio/ogg' })));
  expect(await photos.sound(old)).toBeNull();
  expect(await (await photos.sound(one))?.text()).toBe('surf');
  expect(await sounds.names()).toEqual([one.picture]);
  // Without room for it, it is there until the game is closed.
  sounds.write = () => Promise.reject(new Error('Full'));
  await photos.hear(old, Promise.resolve(new Blob(['wind'])));
  expect(await (await photos.sound(old))?.text()).toBe('wind');
});

it('is the same after a save, with every picture still where it was', async () => {
  const { photos, store } = roll(3);
  const [a, b] = photos.all;
  photos.print(a?.id ?? 0);
  photos.hang(a?.id ?? 0, hung());
  photos.remove(b?.id ?? 0);
  // Whoever loads the save from before that still has it.
  expect(await store.names()).toHaveLength(3);
  const saved: unknown = JSON.parse(JSON.stringify(photos.saveProvider().capture()));

  const next = new Photos(store, new MemoryPictures());
  const provider = next.saveProvider();
  provider.restore(provider.parse(saved));
  expect(next.all).toEqual(photos.all);
  expect(next.on(1).map(({ id }) => id)).toEqual([a?.id]);
  expect(await (await next.picture(next.all[0] ?? { picture: '' }))?.text()).toBe('sea');
  // A number is never used twice, or two prints would lean alike.
  expect(next.add(moment, shot())?.id).toBe(4);
  provider.reset?.();
  expect(next.all).toEqual([]);
});

it('says when and how deep, and nothing about depth above water', () => {
  expect(taken(moment)).toBe('Day 2, 09:33, 12 m down');
  expect(taken({ day: 1, hour: 23.999, depth: 0 })).toBe('Day 1, 23:59, above water');
});

it('has every photo on the film for sale at a bodger, by the name of what is in it', () => {
  const { photos } = roll(1);
  photos.add({ ...moment, find: 'fnd_a' }, shot());
  const made: number[] = [];
  const darkroom = new Darkroom(
    photos,
    (find) => (find === 'fnd_a' ? 'Snipefish' : null),
    ({ id }) => made.push(id),
  );
  const [newest = '', oldest = ''] = darkroom.waiting;
  expect(darkroom.item(newest)?.name).toBe('Snipefish');
  expect(darkroom.item(oldest)?.name).toBe('Day 2, 09:33');
  expect(darkroom.recipe(newest)?.ingredients).toEqual([{ item: 'itm_horn_fibre', count: 1 }]);
  expect(darkroom.item('itm_horn_fibre')).toBeNull();
  expect(darkroom.print(newest)).toBe(true);
  expect(darkroom.print(newest)).toBe(false);
  expect(made).toEqual([2]);
  expect(darkroom.waiting).toEqual([oldest]);
});

it('knows right from left on a wall, also on one that leans', () => {
  // Somebody who looks along -Z at a wall that faces them has +X to the right.
  const straight = frameOf([0, 0, 1]);
  expect([...straight.right, ...straight.up].map((n) => n + 0)).toEqual([1, 0, 0, 0, 1, 0]);
  const lean = Math.SQRT1_2;
  const { right, up } = frameOf([0, -lean, lean]);
  expect(right[0]).toBeCloseTo(1);
  expect(up[1]).toBeCloseTo(lean);
  expect(up[2]).toBeCloseTo(lean);
});
