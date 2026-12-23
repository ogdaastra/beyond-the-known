import type { ContentBundle, DepositDefinition, ItemDefinition } from '../contracts';
import { missingTool } from './deposits';
import { el } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';

const headings = [
  ['mineral', 'Stone and ore'],
  ['crystal', 'Crystal'],
  ['organic', 'Plants and living things'],
  ['extreme', 'Too hot or too cold to touch'],
  ['rare', 'Rare'],
  ['salvage', 'From wrecks'],
] as const;

interface Entry {
  readonly item: ItemDefinition;
  readonly deposit: DepositDefinition | null;
  /** The animal it comes from. */
  readonly from: string | null;
}

/** How a site is worked, in a sentence. Null for one that only has to be picked up. */
function how(kit: Expedition, deposit: DepositDefinition): string | null {
  const { method, pieces, opens, rhythm, toolTier, needs } = deposit;
  const parts: string[] = [];
  const ways = {
    gather: '',
    break: 'Breaks away',
    cut: 'Has to be cut out',
    harvest: 'Harvested by hand',
    extract: 'Has to be lifted out',
  } as const;
  const way = method ? ways[method] : '';
  if (way) parts.push(`${way}${pieces ? ` in ${String(pieces)} pieces` : ''}`);
  if (toolTier || needs) parts.push(`needs ${missingTool(kit.items.values(), toolTier, needs)}`);
  if (opens) parts.push(opens === 'dark' ? 'opens after dark' : 'opens in the rain');
  if (rhythm) parts.push(rhythm.harm ? 'blows from time to time' : 'opens and shuts');
  const [first, ...rest] = parts;
  if (!first) return null;
  return `${[first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(', ')}.`;
}

/** Everything that can be found, under what kind of thing it is, as far as it is known. */
export function materialGuide(kit: Expedition, content: ContentBundle): HTMLElement {
  const list = el('div', 'kit-guide');
  const deposits = (content.deposits ?? []).filter(({ deprecated }) => !deprecated);
  const samples = new Map(
    content.creatures.flatMap(({ sample, name }) => (sample ? [[sample.item, name] as const] : [])),
  );
  const entries = [...kit.items.values()].flatMap((item): Entry[] => {
    const deposit = deposits.find(({ yields }) => yields[0]?.item === item.id) ?? null;
    const from = samples.get(item.id) ?? null;
    return deposit || from || item.category === 'salvage' ? [{ item, deposit, from }] : [];
  });
  let unseen = 0;
  for (const [category, heading] of headings) {
    const group = entries.filter(({ item }) => item.category === category);
    const known = group.filter(
      ({ item, deposit }) =>
        kit.handled.has(item.id) || (deposit !== null && kit.surveyed.has(deposit.id)),
    );
    unseen += group.length - known.length;
    if (!known.length) continue;
    list.append(
      el('h3', 'kit-kind', `${heading} · ${String(known.length)} of ${String(group.length)}`),
    );
    for (const { item, deposit, from } of known) {
      const uses = [...kit.known(), ...kit.known('galley')]
        .filter((recipe) => recipe.ingredients.some((part) => part.item === item.id))
        .map((recipe) => kit.name(recipe.result.item));
      // Salvage and samples are known on sight. There is no site to survey.
      const placed = !deposit || kit.surveyed.has(deposit.id);
      const way = from
        ? `Sampled from the ${from}. It comes to no harm.`
        : deposit && how(kit, deposit);
      list.append(
        el(
          'article',
          '',
          icon(item.icon, item.tint),
          el(
            'div',
            '',
            el('h3', '', item.name),
            el('p', '', item.description),
            el(
              'p',
              'kit-source',
              placed ? item.source : 'Hold the scan key at a site to learn where it occurs.',
            ),
            placed && !!way && el('p', 'kit-source', way),
            uses.length > 0 && el('p', 'kit-uses', `Used in ${[...new Set(uses)].join(', ')}.`),
          ),
        ),
      );
    }
  }
  if (unseen)
    list.append(
      el(
        'p',
        'kit-hint',
        `${String(unseen)} ${unseen === 1 ? 'material' : 'materials'} in these regions not recorded yet.`,
      ),
    );
  const wrecks = (content.salvage ?? []).filter(({ deprecated }) => !deprecated);
  for (const [name, some] of [
    ['Equipment sleds', wrecks.filter(({ model }) => model === 'sled')],
    ['Other wrecks', wrecks.filter(({ model }) => model !== 'sled')],
  ] as const) {
    const left = (parts: (typeof some)[number]['parts'], id: string) =>
      parts.filter(({ part }) => !kit.opened.has(`${id}:${part}`)).length;
    const reached = some.filter(({ id, parts }) => left(parts, id) < parts.length);
    if (!reached.length) continue;
    const done = reached.filter(({ id, parts }) => !left(parts, id)).length;
    list.append(
      el(
        'p',
        'kit-hint',
        `${name} reached: ${String(reached.length)} of ${String(some.length)}. ${String(done)} fully searched.`,
      ),
    );
  }
  return list;
}
