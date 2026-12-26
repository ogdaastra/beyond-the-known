import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CreatureDefinition, DiscoveryDefinition } from '../../src/contracts';
import { kinds, pageOf } from '../../src/scenery/kinds';
import { smallLife } from '../../src/scenery/stir';
import { MIDGES } from '../../src/wildlife/city-life';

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
  if (page.type !== 'organism') return `${id} is about something else`;
  return page.prerequisites.length ? `${id} cannot be scanned the first time` : null;
};
const without = (all: readonly (readonly [name: string, page: string | null | undefined])[]) =>
  all.flatMap(([name, page]) => {
    const what = missing(page);
    return what ? [`${name}: ${what}`] : [];
  });

it('has a page for every plant that grows anywhere', () => {
  const alive = kinds.filter(({ stone }) => !stone);
  expect(alive.length).toBeGreaterThan(100);
  expect(without(alive.map((kind) => [kind.name, pageOf(kind)]))).toEqual([]);
});

it('has a page for every animal, the small ones as well', () => {
  const creatures = read<CreatureDefinition>('creatures').filter((one) => !one.deprecated);
  expect(creatures.length).toBeGreaterThan(40);
  expect(
    without([
      ...creatures.map((one) => [one.id, one.scanDiscovery] as const),
      ...Object.entries(smallLife),
      ['midges', MIDGES],
    ]),
  ).toEqual([]);
});

it('has no page for a plant or small animal that is not there', () => {
  const used = new Set([...kinds.map(pageOf), ...Object.values(smallLife), MIDGES]);
  const idle = [...pages.keys()].filter((id) => /^(plant|small)_/.test(id) && !used.has(id));
  expect(idle).toEqual([]);
});
