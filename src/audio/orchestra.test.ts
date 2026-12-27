import { expect, it } from 'vitest';
import { recordings } from './library';
import { compose, type Mood } from './music-moods';
import { needs } from './music-render';
import { everyNote, nearest, Orchestra, type Part } from './orchestra';
import { hertzOf } from './recorded/music';

it('has a recording of every note, and no recording that nobody plays', () => {
  const played = everyNote();
  for (const file of played) expect(recordings.has(file), file).toBe(true);
  expect([...recordings.keys()].filter((name) => name.startsWith('music/')).sort()).toEqual(
    [...played].sort(),
  );
});

it('never bends a recording so far that it sounds like a toy', () => {
  const far = (part: Part, hertz: number) =>
    Math.abs(12 * Math.log2(hertz / hertzOf(nearest(part, hertz).note)));
  for (let note = 28; note < 48; note++) expect(far('basses', hertzOf(note))).toBeLessThan(3);
  for (let note = 36; note < 89; note++) expect(far('strings', hertzOf(note))).toBeLessThan(3);
  for (let note = 40; note < 105; note++) expect(far('glass', hertzOf(note))).toBeLessThan(3);
});

it('changes the take where the same note comes again', () => {
  const takes = [0, 1, 2].map((take) => nearest('bassbow', hertzOf(31), take).file);
  expect(takes[1]).not.toBe(takes[0]);
  expect(takes[2]).toBe(takes[0]);
});

it('knows what a piece is played on before it begins', () => {
  const moods: Mood[] = ['discovery', 'insight', 'wonder', 'isolation', 'relief', 'major'];
  for (const mood of [...moods, 'majesty', 'rest'] as const) {
    const files = needs(compose(mood, 5, 'silent_city', 'way'));
    expect(files.length).toBeGreaterThan(0);
    // All of it is unpacked at once, which takes about 2 MB for each of them.
    expect(files.length).toBeLessThan(40);
    for (const file of files) expect(recordings.has(file), file).toBe(true);
  }
});

it('keeps a recording for as long as anybody plays from it', async () => {
  const released: string[] = [];
  const orchestra = new Orchestra({
    load: (name) => Promise.resolve({ name } as unknown as AudioBuffer),
    release: (name) => {
      released.push(name);
    },
  });
  const { file } = nearest('glass', 440);
  const one = await orchestra.stand([file]).ready();
  const two = await orchestra.stand([file, file]).ready();
  expect(one.note('glass', 440)?.rate).toBeCloseTo(440 / hertzOf(nearest('glass', 440).note));
  one.leave();
  one.leave();
  expect(released).toEqual([]);
  expect(one.note('glass', 440)).toBeNull();
  expect(two.note('glass', 440)).not.toBeNull();
  two.leave();
  expect(released).toEqual([file]);
  // Whoever leaves before it has come leaves nothing behind.
  const late = orchestra.stand([file]);
  late.leave();
  await late.ready();
  await Promise.resolve();
  expect(released.length).toBeGreaterThan(1);
});
