import type {
  ContentBundle,
  DepositDefinition,
  ItemDefinition,
  SalvageDefinition,
} from '../contracts';
import { missingTool } from './deposits';
import type { Expedition } from './expedition';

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

/** A plant or an animal by both of its names. */
export interface Living {
  readonly name: string;
  readonly species: string | undefined;
}

/** What is known of where things come from, over the whole of the content. */
export class MaterialGuide {
  private readonly deposits = new Map<string, DepositDefinition>();
  /** What an animal can spare, and which animal. */
  private readonly samples = new Map<string, Living>();
  private readonly wrecks: readonly SalvageDefinition[];
  private readonly natural: readonly ItemDefinition[];

  constructor(
    private readonly kit: Expedition,
    { deposits = [], creatures, discoveries, salvage = [] }: ContentBundle,
  ) {
    for (const deposit of deposits) {
      const item = deposit.yields[0]?.item;
      if (item && !deposit.deprecated && !this.deposits.has(item)) this.deposits.set(item, deposit);
    }
    const species = new Map(discoveries.map((find) => [find.id, find.species]));
    for (const { sample, name, scanDiscovery = '' } of creatures)
      if (sample) this.samples.set(sample.item, { name, species: species.get(scanDiscovery) });
    this.wrecks = salvage.filter(({ deprecated }) => !deprecated);
    this.natural = [...kit.items.values()].filter(
      ({ id, category }) => this.deposits.has(id) || this.samples.has(id) || category === 'salvage',
    );
  }

  /** Held at some time, or surveyed where it lies. */
  found(item: string): boolean {
    const { kit } = this;
    return kit.handled.has(item) || kit.surveyed.has(this.deposits.get(item)?.id ?? '');
  }

  /** The plant or animal that it comes from, if it does. */
  living(item: string): Living | null {
    const from = this.samples.get(item) ?? this.deposits.get(item);
    return from?.species ? { name: from.name, species: from.species } : null;
  }

  /** How it is taken, once that is known. */
  origin(item: string): string[] {
    const from = this.samples.get(item);
    if (from) return [`Sampled from the ${from.name}. It comes to no harm.`];
    const deposit = this.deposits.get(item);
    const way = deposit && this.kit.surveyed.has(deposit.id) && how(this.kit, deposit);
    return way ? [way] : [];
  }

  /** What is still out there, without a word about what it is. */
  left(): string[] {
    const { kit } = this;
    const lines: string[] = [];
    const unseen = this.natural.filter(({ id }) => !this.found(id)).length;
    if (unseen)
      lines.push(
        `${String(unseen)} ${unseen === 1 ? 'material' : 'materials'} in these regions not recorded yet.`,
      );
    for (const [name, some] of [
      ['Equipment sleds', this.wrecks.filter(({ model }) => model === 'sled')],
      ['Other wrecks', this.wrecks.filter(({ model }) => model !== 'sled')],
    ] as const) {
      const closed = ({ id, parts }: SalvageDefinition) =>
        parts.filter(({ part }) => !kit.opened.has(`${id}:${part}`)).length;
      const reached = some.filter((wreck) => closed(wreck) < wreck.parts.length);
      if (!reached.length) continue;
      const done = reached.filter((wreck) => !closed(wreck)).length;
      lines.push(
        `${name} reached: ${String(reached.length)} of ${String(some.length)}. ${String(done)} fully searched.`,
      );
    }
    return lines;
  }
}
