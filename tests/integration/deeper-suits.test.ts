import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core';
import { SUIT_METRES } from '../../src/expedition/survival';
import type { Ground } from '../../src/world/terrain/ground';
import { readLand } from '../../tools/terrain/scatter/survey';

const content = join(import.meta.dirname, '../../content');
const {
  bundle: { items = [], deposits = [], recipes = [] },
} = parseContent(
  readdirSync(content, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.json'))
    .map((path): ContentFile => ({
      path: `content/${path}`,
      data: JSON.parse(readFileSync(join(content, path), 'utf8')) as unknown,
    })),
  'main',
);
let ground: Ground;
beforeAll(async () => {
  ground = await readLand();
}, 30_000);

const reach = (suit: string | null) =>
  SUIT_METRES + (items.find(({ id }) => id === suit)?.equipment?.effects.ratedMetres ?? 0);
/** How much of a material lies between the surface and this many metres down. */
const within = (item: string, metres: number) =>
  deposits
    .flatMap(({ yields, sites }) => {
      const each = yields.find((one) => one.item === item)?.count ?? 0;
      return sites.map(([x, z, , below]) => ({ each, y: ground.heightAt(x, z, below) ?? 0 }));
    })
    .filter(({ y }) => y < 0 && y >= -metres)
    .reduce((sum, { each }) => sum + each, 0);

describe('the way down', () => {
  // Each suit is what lets somebody fetch the parts of the next one.
  it.each([
    ['itm_trench_suit', 'itm_pressure_suit'],
    ['itm_fathom_suit', 'itm_trench_suit'],
  ])('leads to %s by the sea alone, in %s', (suit, before) => {
    const recipe = recipes.find(({ result }) => result.item === suit);
    const raw = recipe?.ingredients.filter(({ item }) =>
      deposits.some(({ yields }) => yields.some((one) => one.item === item)),
    );
    expect(raw?.length).toBeGreaterThanOrEqual(3);
    for (const { item, count } of raw ?? [])
      expect(within(item, reach(before)), item).toBeGreaterThanOrEqual(count);
    expect(reach(suit)).toBeGreaterThan(reach(before));
  });
});
