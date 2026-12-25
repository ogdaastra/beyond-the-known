import type { ItemAmount, RecipeDefinition } from '../contracts';
import type { Expedition } from './expedition';

/** What is missing for a job, taken back to what has to be picked up off the ground. */
export interface Shortfall {
  /** Things with no recipe: minerals, plants, salvage. */
  readonly gather: readonly ItemAmount[];
  /** Parts to make on the way, in an order that works. */
  readonly make: readonly ItemAmount[];
}

type Kit = Pick<
  Expedition,
  'pack' | 'craft' | 'habitats' | 'fleet' | 'recipes' | 'items' | 'knows'
>;

/** Everything the explorer owns, wherever they left it. */
export function owned({ pack, craft, habitats, fleet }: Kit): Map<string, number> {
  const all = new Map<string, number>();
  for (const store of [
    pack,
    craft.storage,
    ...habitats.homes.map(({ storage }) => storage),
    ...fleet.vessels.map(({ cargo }) => cargo),
  ])
    for (const slot of store.contents())
      if (slot) all.set(slot.item, (all.get(slot.item) ?? 0) + slot.count);
  return all;
}

/** Work out what a list of ingredients still needs, using up what is already owned. */
export function shortfall(kit: Kit, wanted: readonly ItemAmount[]): Shortfall {
  const stock = owned(kit);
  const gather = new Map<string, number>();
  const make = new Map<string, number>();
  const recipes = [...kit.recipes.values()].filter(({ deprecated }) => !deprecated);
  const add = (list: Map<string, number>, item: string, count: number) => {
    list.set(item, (list.get(item) ?? 0) + count);
  };
  const take = (item: string, count: number): number => {
    const held = stock.get(item) ?? 0;
    const used = Math.min(held, count);
    if (used) stock.set(item, held - used);
    return count - used;
  };
  const craft = (recipe: RecipeDefinition, times: number, depth: number) => {
    for (const part of recipe.ingredients) need(part.item, part.count * times, depth + 1);
    const { item, count } = recipe.result;
    add(make, item, count * times);
    add(stock, item, count * times);
  };
  const need = (item: string, count: number, depth = 0): void => {
    let left = take(item, count);
    if (!left) return;
    const ways = recipes.filter(({ result }) => result.item === item);
    // Salvage first: a loom in the locker is wire that nobody has to dig for.
    for (const recipe of ways) {
      const [scrap] = recipe.ingredients;
      if (recipe.group !== 'reworking' || !scrap) continue;
      while (left > 0 && (stock.get(scrap.item) ?? 0) >= scrap.count) {
        craft(recipe, 1, depth);
        left = take(item, left);
      }
    }
    if (left <= 0) return;
    const recipe = ways.find(
      (one) =>
        one.group !== 'reworking' &&
        ((one.unlock !== 'blueprint' && one.unlock !== 'experiment') || kit.knows(one)),
    );
    // Something that can only be found, or that nobody has worked out how to make yet.
    if (!recipe || depth > 6) {
      add(gather, item, left);
      return;
    }
    craft(recipe, Math.ceil(left / recipe.result.count), depth);
    take(item, left);
  };
  for (const { item, count } of wanted) need(item, count);
  const list = (from: Map<string, number>): ItemAmount[] =>
    [...from].map(([item, count]) => ({ item, count }));
  return { gather: list(gather), make: list(make) };
}
