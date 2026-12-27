import { afterEach, expect, it, vi } from 'vitest';
import { audioCueId } from '../contracts';
import { roomVoice, voices } from './engine-voice';
import { Library, recordings } from './library';
import { loops } from './machine-voices';
import { early, recorded } from './recorded';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Downloads that are answered by hand. */
function shelf(names: readonly string[]) {
  const asked: string[] = [];
  const answers = new Map<string, (ok: boolean) => void>();
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(url);
    return new Promise((done) => {
      answers.set(url, (ok) => {
        done({ ok, arrayBuffer: () => Promise.resolve(url) });
      });
    });
  });
  const context = { decodeAudioData: (data: unknown) => Promise.resolve({ from: data }) };
  const abort = new AbortController();
  const library = new Library(
    context as unknown as BaseAudioContext,
    abort.signal,
    new Map(names.map((name) => [name, name])),
  );
  return { library, asked, answer: (name: string, ok = true) => answers.get(name)?.(ok), abort };
}

it('downloads a few at a time, and what is wanted now before what was only prepared', async () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const { library, asked, answer } = shelf(names);
  library.prepare(names);
  expect(asked).toEqual(['a', 'b', 'c', 'd']);
  expect(library.get('f')).toBeNull();
  const loaded = library.load('f');
  answer('b');
  await vi.waitFor(() => {
    expect(asked).toEqual(['a', 'b', 'c', 'd', 'f']);
  });
  answer('f');
  expect(await loaded).toEqual({ from: 'f' });
  expect(library.get('f')).toEqual({ from: 'f' });
  expect(asked.filter((name) => name === 'f')).toHaveLength(1);
  library.release('f');
  expect(library.get('f')).toBeNull();
});

it('stocks up when there is nothing else to do, and unpacks only what is wanted', async () => {
  const { library, asked, answer } = shelf(['a', 'b', 'c']);
  library.prepare(['a']);
  library.stock(['b', 'c']);
  expect(asked).toEqual(['a']);
  answer('a');
  await vi.waitFor(() => {
    expect(asked).toEqual(['a', 'b']);
  });
  answer('b');
  await vi.waitFor(() => {
    expect(asked).toEqual(['a', 'b', 'c']);
  });
  expect(await library.load('b')).toEqual({ from: 'b' });
  library.release('b');
  expect(await library.load('b')).toEqual({ from: 'b' });
  expect(asked).toHaveLength(3);
});

it('is silent about what it cannot have', async () => {
  const { library, answer, abort } = shelf(['a', 'b', 'c', 'd', 'e']);
  expect(await library.load('nothing')).toBeNull();
  const refused = library.load('a');
  answer('a', false);
  expect(await refused).toBeNull();
  library.prepare(['b', 'c', 'd', 'e']);
  const waiting = library.load('nowhere');
  abort.abort();
  expect(await waiting).toBeNull();
});

it('has a file for every take, and a gain that leaves room for the rest', () => {
  for (const [cue, { takes, gain }] of recorded) {
    expect(takes.length, cue).toBeGreaterThan(0);
    // The desk holds back what is louder than this for a moment, but it should not have to work hard.
    expect(gain, cue).toBeLessThanOrEqual(1.1);
    for (const take of takes) expect([...recordings.keys()], cue).toContain(take);
  }
  expect(new Set(early).size).toBe(early.length);
});

it('has a file for every motor and machine', () => {
  for (const { take } of [...Object.values(voices), roomVoice, ...Object.values(loops)])
    expect([...recordings.keys()]).toContain(take);
});

it('has a recording for everything that a cutter does', () => {
  for (const name of ['cut_strike', 'cut_strike_on', 'cut_flame', 'cut_arc', 'cut_boil'])
    for (const take of recorded.get(audioCueId(name))?.takes ?? ['nothing'])
      expect(recordings.has(take)).toBe(true);
});
