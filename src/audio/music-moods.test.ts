import { expect, it } from 'vitest';
import { compose } from './music-moods';

const moods = ['majesty', 'wonder', 'major', 'rest', 'relief'] as const;
const piece = (mood: (typeof moods)[number], seed = 3) => compose(mood, seed, 'silent_city', 'way');

it('writes the same piece for the same moment, and ends every note with the piece', () => {
  for (const mood of moods) {
    expect(piece(mood)).toEqual(piece(mood));
    for (const seed of [1, 2, 3, 4])
      for (const { at, seconds } of piece(mood, seed).notes)
        // What is left after that is the hall.
        expect(at + seconds).toBeLessThan(piece(mood, seed).seconds + 3.2);
  }
});

it('makes great places the widest music there is, and home the smallest', () => {
  const width = (mood: (typeof moods)[number]) => {
    const pitches = piece(mood).notes.flatMap(({ voice, hertz }) =>
      voice === 'glass' ? [] : [hertz],
    );
    return Math.max(...pitches) / Math.min(...pitches);
  };
  expect(piece('majesty').seconds).toBeGreaterThan(piece('major').seconds);
  expect(width('majesty')).toBeGreaterThan(width('rest'));
  expect(piece('majesty').notes.some(({ voice }) => voice === 'choir')).toBe(true);
  expect(piece('rest').notes.some(({ voice }) => voice === 'drum')).toBe(false);
  expect(piece('rest').peak).toBeLessThan(piece('relief').peak);
  // Nothing great is louder than the moments that change everything.
  expect(piece('majesty').peak).toBeLessThanOrEqual(piece('major').peak);
});
