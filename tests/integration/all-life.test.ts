import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CreatureDefinition, DiscoveryDefinition } from '../../src/contracts';
import { kinds, pageOf } from '../../src/scenery/kinds';
import { smallLife } from '../../src/scenery/stir';

const read = <T>(folder: string): T[] =>
  readdirSync(`content/${folder}`)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => JSON.parse(readFileSync(`content/${folder}/${name}`, 'utf8')) as T | T[]);

const pages = new Map<string, DiscoveryDefinition>(
  read<DiscoveryDefinition>('discoveries').map((one) => [one.id, one]),
);
/** What is missing before somebody can scan it and read about it. */
const missing = (id: string | null | undefined) => {
  const page = pages.get(id ?? '');
  if (!page) return `has no page ${id}`;
  if (page.deprecated) return `${id} is no longer in use`;
  if (page.type !== 'organism') return `${id} is about something else`;
  return page.prerequisites.length ? `${id} cannot be scanned the first time` : null;
};
const without = (all: readonly (readonly [name: string, page: string | null | undefined])[]) =>
  all.flatMap(([name, page]) => {
    const what = missing(page);
    return what ? [`${name}: ${what}`] : [];
  });

/** Whatever grows taller than this is not ground cover. */
const TALL = 3.1;

it('has a page for every plant that somebody would stop to look at', () => {
  const alive = kinds.filter(({ stone }) => !stone);
  const paged = alive.filter((kind) => pageOf(kind));
  expect(paged.length).toBeGreaterThan(60);
  expect(without(paged.map((kind) => [kind.name, pageOf(kind)]))).toEqual([]);
  // Grass and tiny plants say `page: null`. Nothing large may.
  const unread = alive.filter((kind) => !pageOf(kind));
  expect(unread.filter(({ size }) => size[1] > TALL).map(({ name }) => name)).toEqual([]);
});

it('has a page for every animal, down to the shells that run for cover', () => {
  const creatures = read<CreatureDefinition>('creatures').filter((one) => !one.deprecated);
  expect(creatures.length).toBeGreaterThan(40);
  expect(
    without([
      ...creatures.map((one) => [one.id, one.scanDiscovery] as const),
      ...Object.entries(smallLife),
    ]),
  ).toEqual([]);
});

it('has no page for a plant or small animal that is not there', () => {
  const used = new Set([...kinds.map(pageOf), ...Object.values(smallLife)]);
  const idle = [...pages.values()].filter(
    ({ id, deprecated }) => /^(plant|small)_/.test(id) && !deprecated && !used.has(id),
  );
  expect(idle).toEqual([]);
});
