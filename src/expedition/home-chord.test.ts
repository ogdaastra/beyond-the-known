import { expect, it } from 'vitest';
import { moduleDefinitionSchema } from '../contracts';
import { bareAt } from './furnishing';
import { machinesOf } from './habitat-machines';
import { Habitats, Home, type Piece } from './habitats';
import { chordOf } from './home-chord';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

const piece = (id: number, module: string, x = 0, host: number | null = null): Piece => ({
  ...{ id, module, x, y: 0, z: 0, turn: 0, host, depth: 0 },
  bay: host === null ? null : id % 4,
});
function homeOf(...pieces: Piece[]) {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const home = new Home(
    1,
    [0, 0, 0],
    0,
    () => 10,
    () => 0,
  );
  home.pieces = pieces;
  habitats.homes.push(home);
  return habitats;
}
const hums = (habitats: Habitats, lit = true) =>
  machinesOf(habitats, () => lit).filter(({ kind }) => kind === 'room' || kind === 'works');

it('changes the chord with every room, even for somebody who hears only the one they are in', () => {
  for (const home of [1, 2, 3])
    for (let rooms = 1; rooms < 30; rooms++) {
      const [before, after] = [chordOf(home, rooms), chordOf(home, rooms + 1)];
      expect([after.rooms[0], after.works[0]]).not.toEqual([before.rooms[0], before.works[0]]);
      expect(before.works.length).toBeGreaterThan(1);
    }
});

it('never leaves the five notes of the music', () => {
  const five = [98, 110, 123.47, 146.83, 164.81];
  for (let rooms = 1; rooms <= 12; rooms++)
    for (const note of chordOf(1, rooms).all) {
      const off = five.map((other) => {
        const octaves = Math.log2(note / other);
        return Math.abs(octaves - Math.round(octaves)) * 1200;
      });
      expect(Math.min(...off)).toBeLessThan(2);
    }
});

it('gives every room and every machine its note, and none without power', () => {
  const habitats = homeOf(
    piece(1, 'hab_room'),
    piece(2, 'hab_room', 6),
    piece(3, 'hab_fabricator', 0, 1),
  );
  const chord = chordOf(1, 2);
  expect(hums(habitats).map(({ notes }) => notes?.[0])).toEqual([
    chord.rooms[0],
    chord.rooms[1],
    chord.works[0],
  ]);
  expect(hums(habitats, false).every(({ level }) => level === 0)).toBe(true);
});

it('hears a room as furnished with a rug and two chairs in it', () => {
  const things = [
    piece(3, 'hab_rug', 0, 1),
    piece(4, 'hab_armchair', 1, 1),
    piece(5, 'hab_armchair', -1, 1),
  ];
  const bare = [0, 1, 2, 3].map((count) =>
    bareAt(
      {
        habitats: homeOf(
          piece(1, 'hab_room'),
          piece(2, 'hab_corridor', 5),
          ...things.slice(0, count),
        ),
      },
      [0, 1.6, 0],
    ),
  );
  expect(bare[0]).toBe(1);
  expect(bare).toEqual([...bare].sort((a, b) => b - a));
  expect(bare[3]).toBeLessThan(0.1);
  // Nobody can put a chair in a corridor.
  const passage = { habitats: homeOf(piece(1, 'hab_corridor')) };
  expect(bareAt(passage, [0, 1.6, 0])).toBe(0);
});
