import type { ItemDefinition, RecipeDefinition } from '../contracts';
import type { ShelfSign } from './shelf-signs';

/** A group of things that can be made, and the drawer that they lie in. */
export interface RecipeShelf {
  readonly key: string;
  readonly name: string;
  readonly sign: ShelfSign;
  /** One entry for each thing, with every way to make it. The usual way comes first. */
  readonly goods: readonly Goods[];
}
export interface Goods {
  readonly item: ItemDefinition;
  readonly ways: readonly RecipeDefinition[];
}

/** As many as lie in a drawer without anybody having to scroll. */
export const DRAWER = 16;

const drawers = [
  ['tools', 'Tools and lamps'],
  ['suits', 'Suits'],
  ['gear', 'Fins, packs and motors'],
  ['supplies', 'Supplies'],
  ['components', 'Components'],
  ['machine', 'Machine parts'],
] as const satisfies readonly (readonly [ShelfSign, string])[];
type Drawer = (typeof drawers)[number][0];

function drawerOf({ category, equipment, use }: ItemDefinition): Drawer {
  if (equipment) {
    const { slot } = equipment;
    if (slot === 'hand' || slot === 'belt') return 'tools';
    return slot === 'body' ? 'suits' : 'gear';
  }
  // It is stood somewhere and picked up again, so it is a tool to whoever looks for it.
  if (use?.bellows || use?.camera) return 'tools';
  if (category === 'supply') return 'supplies';
  return category === 'component' ? 'components' : 'machine';
}

/** What somebody chooses one of them by, and in which order those stand. */
const measures = [
  'buildMetres',
  'toolTier',
  'sampling',
  'containment',
  'lampMetres',
  'airCapacity',
  'swimSpeed',
  'runSpeed',
  'packSlots',
  'glideSpeed',
  'driveSpeed',
  'insulation',
  'quiet',
  'ratedMetres',
] as const;
const moduleMeasures = [
  'depthMetres',
  'wear',
  'cell',
  'spaces',
  'lightMetres',
  'noise',
  'sonarMetres',
  'scans',
  'speed',
] as const;

/** Things of one kind lie together, the plainest first. */
function rank({ equipment, fits, use }: ItemDefinition): readonly [number, number] {
  // The first thing that anybody is offered is the one that only works on this planet.
  if (use?.bellows) return [-1, 0];
  // Next to the lamps, because it lights things up as well.
  if (use?.camera) return [measures.indexOf('lampMetres') + 0.5, 0];
  const values: Readonly<Record<string, unknown>> = equipment?.effects ?? fits?.effects ?? {};
  const order: readonly string[] = fits ? moduleMeasures : measures;
  const kind = order.findLastIndex((name) => values[name] !== undefined);
  // The first one that a module has says what it is. A suit is told by the last.
  const at = fits ? order.findIndex((name) => values[name] !== undefined) : kind;
  if (at < 0) return [order.length, 0];
  return [at, Number(values[order[at] ?? ''])];
}

/** Everything in `recipes`, sorted into drawers. Drawers with nothing in them are left out. */
export function shelve(
  recipes: readonly RecipeDefinition[],
  items: ReadonlyMap<string, ItemDefinition>,
  crafts: readonly { readonly craft: string; readonly name: string }[],
  isSign: (name: string) => name is ShelfSign,
): RecipeShelf[] {
  const goods = new Map<string, { item: ItemDefinition; ways: RecipeDefinition[] }>();
  for (const recipe of recipes) {
    const item = items.get(recipe.result.item);
    if (!item) continue;
    const one = goods.get(item.id) ?? { item, ways: [] };
    one.ways.push(recipe);
    goods.set(item.id, one);
  }
  const all = [...goods.values()];
  for (const { ways } of all)
    ways.sort((a, b) => Number(a.group === 'reworking') - Number(b.group === 'reworking'));
  const own = all.filter(({ item }) => !item.fits);
  const shelves: RecipeShelf[] = drawers.map(([key, name]) => {
    const some = own.filter(({ item }) => drawerOf(item) === key);
    return {
      key,
      name,
      sign: key,
      goods: some.some(({ item }) => item.equipment) ? sorted(some) : some,
    };
  });
  const vehicles = new Set(all.flatMap(({ item }) => (item.fits ? [item.fits.vehicle] : [])));
  const known = crafts.map(({ craft }) => craft).filter((craft) => vehicles.has(craft));
  for (const craft of new Set([...known, ...vehicles]))
    shelves.push({
      key: `for-${craft}`,
      name: crafts.find((one) => one.craft === craft)?.name ?? 'Vehicles',
      sign: isSign(craft) ? craft : 'vehicle',
      goods: sorted(all.filter(({ item }) => item.fits?.vehicle === craft)),
    });
  return shelves.filter(({ goods }) => goods.length > 0);
}

const sorted = (goods: readonly Goods[]): Goods[] =>
  [...goods].sort((a, b) => {
    const [[kind, value], [other, rest]] = [rank(a.item), rank(b.item)];
    return kind - other || value - rest;
  });
