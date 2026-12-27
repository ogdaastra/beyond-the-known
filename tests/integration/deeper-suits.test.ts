import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core';
import { SUIT_METRES } from '../../src/expedition/survival';
import { levels } from '../../src/world/sounding/plan';
import type { Ground } from '../../src/world/terrain/ground';
import { isFree } from '../../tools/terrain/scatter/settled';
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
/** How much of a material lies between the surface and this many metres down, where nothing guards it. */
const within = (item: string, metres: number) =>
  deposits
    .flatMap(({ id, yields, sites: all }) => {
      const sites = all.filter((_, i) => isFree(id, i));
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
    ['itm_draught_suit', 'itm_fathom_suit'],
    ['itm_kiln_suit', 'itm_draught_suit'],
    ['itm_still_suit', 'itm_kiln_suit'],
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

  // The parts of the last ones lie in rooms, so the floor that counts is the one they stand on.
  it.each([
    ['itm_draught_suit', 'fall', 'wood'],
    ['itm_kiln_suit', 'wood', 'kilns'],
    ['itm_still_suit', 'kilns', 'still'],
  ])('makes %s in the %s, for the %s', (suit, from, to) => {
    const [here, next] = [from, to].map((id) => levels.find((level) => level.id === id));
    if (!here || !next) throw new Error('No such level');
    const recipe = recipes.find(({ result }) => result.item === suit);
    const local = recipe?.ingredients.filter(({ item }) =>
      deposits.some(
        ({ yields, sites }) =>
          yields.some((one) => one.item === item) &&
          sites.every(([x, z, , below]) => {
            const y = ground.heightAt(x, z, below) ?? 0;
            return y < here.roof + 40 && y > here.foot;
          }),
      ),
    );
    expect(local?.length).toBeGreaterThan(0);
    // All the way down to the lowest floor of the next room, with some to spare.
    expect(reach(suit)).toBeGreaterThan(5 - next.floor);
  });

  it('has a frame of each hull for each of the two steps', () => {
    const metres = (id: string) =>
      items.find((one) => one.id === id)?.fits?.effects.depthMetres ?? 0;
    for (const hull of ['frame', 'brace']) {
      expect(metres(`itm_draught_${hull}`)).toBeGreaterThan(0);
      expect(metres(`itm_still_${hull}`)).toBeGreaterThan(metres(`itm_draught_${hull}`));
    }
  });

  it('keeps the first of each room within the suit that somebody comes in', () => {
    for (const [material, suit] of [
      ['itm_leaning_spar', 'itm_fathom_suit'],
      ['itm_bladder_skin', 'itm_draught_suit'],
      ['itm_hangwood', 'itm_draught_suit'],
      ['itm_kiln_hair', 'itm_draught_suit'],
      ['itm_peacock_ore', 'itm_kiln_suit'],
      ['itm_brine_rose', 'itm_kiln_suit'],
      ['itm_slow_pearl', 'itm_still_suit'],
    ] as const)
      expect(within(material, reach(suit)), material).toBeGreaterThan(0);
  });
});
