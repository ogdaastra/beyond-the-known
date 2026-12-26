import { expect, it } from 'vitest';
import type { ItemDefinition, RecipeDefinition, VehicleDefinition } from '../contracts';
import { DRAWER, shelve } from './recipe-shelves';
import { isSign } from './shelf-signs';

const files = import.meta.glob<unknown[]>('../../content/{items,recipes,vehicles}/*.json', {
  eager: true,
  import: 'default',
});
const read = <T extends { readonly deprecated?: boolean | undefined }>(kind: string) =>
  Object.entries(files)
    .flatMap(([path, entries]) => (path.includes(`/content/${kind}/`) ? (entries as T[]) : []))
    .filter(({ deprecated }) => !deprecated);
const items = new Map(read<ItemDefinition>('items').map((item) => [item.id, item]));
const recipes = read<RecipeDefinition>('recipes');
const crafts = read<VehicleDefinition>('vehicles');

const stations = new Set(recipes.map(({ station }) => station));

it.each([...stations])(
  'puts everything made at %s into one drawer that shows it all',
  (station) => {
    const known = recipes.filter((recipe) => recipe.station === station);
    const shelves = shelve(known, items, crafts, isSign);
    const ways = shelves.flatMap(({ goods }) => goods.flatMap(({ ways }) => ways));
    expect(ways.map(({ id }) => id).sort()).toEqual(known.map(({ id }) => id).sort());
    const goods = shelves.flatMap(({ goods }) => goods.map(({ item }) => item.id));
    expect(new Set(goods).size).toBe(goods.length);
    for (const { name, goods } of shelves) {
      expect(goods.length, name).toBeGreaterThan(0);
      expect(goods.length, name).toBeLessThanOrEqual(DRAWER);
    }
    expect(new Set(shelves.map(({ sign }) => sign)).size).toBe(shelves.length);
  },
);

it('leaves out drawers with nothing in them', () => {
  const [one] = recipes;
  if (!one) throw new Error('No recipes');
  expect(shelve([one], items, crafts, isSign)).toHaveLength(1);
  expect(shelve([], items, crafts, isSign)).toEqual([]);
});

it('offers what only works on this planet first, and the habitat builder next to it', () => {
  const start = recipes.filter(({ unlock, station }) => unlock === 'start' && !station);
  const [first] = shelve(start, items, crafts, isSign);
  expect(first?.goods.map(({ item }) => item.id)).toEqual([
    'itm_squeezebox',
    'itm_assembler',
    'itm_survey_pick',
  ]);
});
