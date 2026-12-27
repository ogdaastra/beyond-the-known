import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pictureName } from '../core';
import { MemoryPictures, packPictures, sweepPictures, unpackPictures } from './pictures';

const HOUR = 3600 * 1000;
const saveOf = (...names: string[]) =>
  JSON.stringify({
    sections: { photos: { version: 1, data: { photos: names.map((picture) => ({ picture })) } } },
  });
const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' });

/** The part of the browser's own that a picture is turned into text with. */
class Reader {
  result = '';
  onload: () => void = () => undefined;
  readAsDataURL(blob: Blob): void {
    void blob.arrayBuffer().then((raw) => {
      const letters = String.fromCharCode(...new Uint8Array(raw));
      this.result = `data:${blob.type};base64,${btoa(letters)}`;
      this.onload();
    });
  }
}
beforeEach(() => {
  vi.stubGlobal('FileReader', Reader);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('throws away only old pictures that no save speaks of', async () => {
  const store = new MemoryPictures();
  const now = Date.UTC(2026, 11, 27);
  const [kept, lost, fresh] = [
    pictureName(now - 50 * HOUR, 0.1),
    pictureName(now - 50 * HOUR, 0.2),
    pictureName(now - HOUR, 0.3),
  ];
  for (const name of [kept, lost, fresh]) await store.write(name, jpeg(name));
  // A save from before there were photos says nothing about them.
  expect(await sweepPictures(store, ['{"sections":{}}', saveOf(kept)], now)).toBe(1);
  expect(await store.names()).toEqual([kept, fresh]);
});

it('takes the pictures along in a save that goes to a file, and out of it again', async () => {
  const [here, there] = [new MemoryPictures(), new MemoryPictures()];
  await here.write('one', jpeg('sea'));
  await here.write('other', jpeg('of another save'));
  const packed = JSON.parse(await packPictures(here, saveOf('one', 'gone'))) as {
    pictures: Record<string, string>;
  };
  expect(Object.keys(packed.pictures)).toEqual(['one']);

  packed.pictures['strange'] = packed.pictures['one'] ?? '';
  expect(await unpackPictures(there, packed)).toEqual(JSON.parse(saveOf('one', 'gone')));
  expect(await there.names()).toEqual(['one']);
  const back = await there.read('one');
  expect(back?.type).toBe('image/jpeg');
  expect(await back?.text()).toBe('sea');
});

it('takes nothing out of a file that is no picture', async () => {
  const store = new MemoryPictures();
  const save = JSON.parse(saveOf('one')) as object;
  for (const text of ['data:text/html;base64,PGI+', 'https://example.com/a.png', 'x'])
    await unpackPictures(store, { ...save, pictures: { one: text } });
  expect(await store.names()).toEqual([]);
  const plain = saveOf('one');
  expect(await packPictures(store, plain)).toBe(plain);
});

it('takes what was heard with them along beside the pictures', async () => {
  const [pictures, sounds] = [new MemoryPictures(), new MemoryPictures()];
  await pictures.write('one', jpeg('sea'));
  await sounds.write('one', new Blob(['surf'], { type: 'audio/ogg' }));
  const whole = await packPictures(sounds, await packPictures(pictures, saveOf('one')), 'sounds');
  const packed = JSON.parse(whole) as Record<string, Record<string, string>>;
  expect(Object.keys(packed['pictures'] ?? {})).toEqual(Object.keys(packed['sounds'] ?? {}));

  const there = new MemoryPictures();
  const rest = await unpackPictures(there, packed, 'sounds');
  expect(rest).not.toHaveProperty('sounds');
  expect(rest).toHaveProperty('pictures');
  expect(await (await there.read('one'))?.text()).toBe('surf');
  // A picture is no sound.
  const none = new MemoryPictures();
  await unpackPictures(none, { ...packed, sounds: packed['pictures'] }, 'sounds');
  expect(await none.names()).toEqual([]);
});
