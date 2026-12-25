import { expect, it } from 'vitest';
import type {
  CreatureDefinition,
  DepositDefinition,
  DiscoveryDefinition,
  ExperimentDefinition,
  FragmentSiteDefinition,
  ItemAmount,
  ItemDefinition,
  ModuleDefinition,
  RecipeDefinition,
  SalvageDefinition,
  ToolNeed,
  VehicleDefinition,
} from '../contracts';
import { depositModel } from './deposit-models';
import { iconNames } from './icons';
import { SUIT_METRES } from './survival';
import { wreckModel } from './wreck-models';

const files = import.meta.glob<unknown[]>(
  '../../content/{items,recipes,deposits,salvage,fragments,discoveries,experiments,modules,vehicles}/*.json',
  {
    eager: true,
    import: 'default',
  },
);
function load<T>(kind: string): T[] {
  return Object.entries(files).flatMap(([path, entries]) =>
    path.includes(`/content/${kind}/`) ? (entries as T[]) : [],
  );
}

const items = load<ItemDefinition>('items');
const recipes = load<RecipeDefinition>('recipes');
const deposits = load<DepositDefinition>('deposits');
const sleds = load<SalvageDefinition>('salvage');
const broken = load<FragmentSiteDefinition>('fragments');
const modules = load<ModuleDefinition>('modules');
const experiments = load<ExperimentDefinition>('experiments');
const vehicles = load<VehicleDefinition>('vehicles');
/** Everything a vehicle is made of, down to the last of its stages. */
const whole = ({ ingredients, stages = [] }: VehicleDefinition) => [
  ...ingredients,
  ...stages.flatMap((stage) => stage.ingredients),
];
const creatures = Object.values(
  import.meta.glob<CreatureDefinition>('../../content/creatures/*.json', {
    eager: true,
    import: 'default',
  }),
);

it('draws every item and every kind of site', () => {
  for (const { id, icon } of [...items, ...modules, ...vehicles])
    expect(iconNames, id).toContain(icon);
  for (const { id, model, pieces = 0, opens, rhythm } of deposits) {
    const { geometry: whole, looks = [], opens: shape, skin } = depositModel(model);
    for (const make of [whole, ...looks]) {
      const geometry = make();
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      // The last of a seam is a slot in the rock, and hardly stands up at all.
      expect(box && box.max.y - box.min.y, id).toBeGreaterThan(0.04);
      geometry.dispose();
    }
    // Something that breaks up or opens has to be seen doing it.
    if (pieces) expect(looks.length, id).toBeGreaterThanOrEqual(pieces);
    if (opens || rhythm) expect(shape ?? skin, id).toBeDefined();
  }
});

it('models every part of every wreck', () => {
  for (const { id, model, parts } of sleds) {
    const { fixings } = wreckModel(model);
    for (const { part, after } of parts) {
      expect(Object.keys(fixings), id).toContain(part);
      if (after)
        expect(
          parts.map((one) => one.part),
          id,
        ).toContain(after);
    }
  }
});

it('has over thirty materials, each with somewhere to find it and a use', () => {
  const sampled = creatures.flatMap(({ sample }) => (sample ? [sample.item] : []));
  const salvaged = sleds.flatMap(({ parts }) =>
    parts.flatMap(({ yields = [] }) => yields.map(({ item }) => item)),
  );
  const found = new Set([
    ...deposits.flatMap(({ yields }) => yields.map(({ item }) => item)),
    ...sampled,
    ...salvaged,
    ...modules.flatMap(({ grows }) => grows?.yields.map(({ item }) => item) ?? []),
  ]);
  const used = new Set(
    [
      ...[...recipes, ...modules].flatMap(({ ingredients }) => ingredients),
      ...vehicles.flatMap(whole),
    ].map(({ item }) => item),
  );
  const materials = items.filter(({ source }) => source);
  expect(materials.length).toBeGreaterThanOrEqual(30);
  for (const { id } of materials) {
    expect(found, id).toContain(id);
    expect(used, id).toContain(id);
  }
});

it('can make everything from an empty pack, without a missable step', () => {
  const held = new Set<string>();
  // A suit takes somebody this far down, and vehicles are never needed for it.
  let metres = SUIT_METRES;
  const found = (plan: string, deep = metres) =>
    broken
      .flatMap(({ pieces }) => pieces)
      .filter(({ blueprint, at }) => blueprint === plan && -at[1] <= deep).length;
  let tier = 0;
  const needs = new Set<ToolNeed | undefined>([undefined]);
  for (let grew = true; grew;) {
    grew = false;
    const gain = (item: string) => {
      if (held.has(item)) return;
      held.add(item);
      const effects = items.find(({ id }) => id === item)?.equipment?.effects;
      tier = Math.max(tier, effects?.toolTier ?? 0);
      metres = Math.max(metres, SUIT_METRES + (effects?.ratedMetres ?? 0));
      if (effects?.sampling) needs.add('sampling');
      if (effects?.containment) needs.add('containment');
      grew = true;
    };
    for (const deposit of deposits)
      if (deposit.toolTier <= tier && needs.has(deposit.needs))
        for (const { item } of deposit.yields) gain(item);
    for (const { sample } of creatures) if (sample && needs.has('sampling')) gain(sample.item);
    for (const { parts } of sleds)
      for (const { toolTier = 0, needs: need, yields = [] } of parts)
        if (toolTier <= tier && needs.has(need)) for (const { item } of yields) gain(item);
    // A bed gives what nothing outside does, once somebody can build it.
    for (const { ingredients, grows } of modules)
      if (grows && ingredients.every(({ item }) => held.has(item)))
        for (const { item } of grows.yields) gain(item);
    for (const recipe of recipes)
      if (
        (recipe.unlock !== 'blueprint' || found(recipe.id) >= (recipe.fragments ?? 1)) &&
        // What an experiment teaches is known to whoever could run it.
        (recipe.unlock !== 'experiment' ||
          experiments.some(
            ({ teaches, needs }) =>
              teaches?.includes(recipe.id) && needs.every(({ item }) => held.has(item)),
          )) &&
        recipe.ingredients.every(({ item }) => held.has(item))
      )
        gain(recipe.result.item);
    // What no hand can cut is open to whoever has built something with the arms for it.
    for (const { id, unlock, fragments = 1, ingredients, craft } of vehicles)
      if (
        craft === 'atlas' &&
        !needs.has('cutting') &&
        (unlock !== 'blueprint' || found(id) >= fragments) &&
        ingredients.every(({ item }) => held.has(item))
      ) {
        needs.add('cutting');
        grew = true;
      }
  }
  const needed = new Set(recipes.flatMap(({ ingredients }) => ingredients.map(({ item }) => item)));
  for (const recipe of recipes) needed.add(recipe.result.item);
  // A home can be built, and gives back something nobody has to go and find again.
  expect(modules.length).toBeGreaterThan(15);
  for (const { ingredients, grows } of modules)
    for (const { item } of [...ingredients, ...(grows?.yields ?? [])]) needed.add(item);
  for (const { item } of vehicles.flatMap(whole)) needed.add(item);
  // There is always at least one piece more than it takes, so that nobody has to find them all.
  for (const { id, unlock, fragments = 1 } of [...recipes, ...vehicles])
    if (unlock === 'blueprint') expect(found(id, Infinity), id).toBeGreaterThan(fragments);
  expect([...needed].filter((item) => !held.has(item))).toEqual([]);
  // One spent site is never the last of its kind.
  for (const { id, sites, regrowSeconds } of deposits) {
    expect(sites.length, id).toBeGreaterThan(5);
    expect(regrowSeconds, id).toBeGreaterThan(0);
  }
});

it('never rests a vehicle or what fits it on something that only wrecks held', () => {
  // A wreck is emptied once. Whatever it gave can be used up on something else.
  const held = new Set(
    [...deposits, ...modules.flatMap(({ grows }) => grows ?? [])].flatMap(({ yields }) =>
      yields.map(({ item }) => item),
    ),
  );
  for (const { sample } of creatures) if (sample) held.add(sample.item);
  for (let before = -1; before < held.size;) {
    before = held.size;
    for (const { ingredients, result } of recipes)
      if (ingredients.every(({ item }) => held.has(item))) held.add(result.item);
  }
  const wanted = new Set(vehicles.flatMap(whole).map(({ item }) => item));
  for (const { id, fits } of items) if (fits) wanted.add(id);
  expect([...wanted].filter((item) => !held.has(item))).toEqual([]);
});

it('gives every vehicle module a vehicle to fit and something to weigh up', () => {
  const fits = items.flatMap((item) => (item.fits ? [{ ...item.fits, id: item.id }] : []));
  expect(fits.length).toBeGreaterThan(5);
  for (const { id, vehicle, effects } of fits) {
    // Every one of them is pieced together from broken ones, and none is given away at home.
    expect(
      recipes.filter(({ result }) => result.item === id).map(({ unlock }) => unlock),
      id,
    ).toEqual(['blueprint']);
    expect(
      vehicles.map(({ craft }) => craft),
      id,
    ).toContain(vehicle);
    expect(Object.keys(effects).length, id).toBeGreaterThan(1);
  }
});

it('keeps gathering clear of recorded places', () => {
  const places = load<DiscoveryDefinition>('discoveries').flatMap(({ location }) =>
    location ? [location.position] : [],
  );
  for (const { id, sites } of deposits)
    for (const [x, z] of sites)
      for (const [px, , pz] of places)
        expect(Math.hypot(px - x, pz - z), `${id} ${String(x)},${String(z)}`).toBeGreaterThan(3);
});

it('lands wrecks clear of recorded places, sites and each other', () => {
  const places = load<DiscoveryDefinition>('discoveries').flatMap(({ location }) =>
    location ? [[location.position[0], location.position[2]] as const] : [],
  );
  const sites = deposits.flatMap(({ sites }) => sites.map(([x, z]) => [x, z] as const));
  for (const { id, at, parts } of sleds) {
    const near = (list: readonly (readonly [number, number])[]) =>
      Math.min(...list.map(([x, z]) => Math.hypot(x - at[0], z - at[1])));
    expect(near(places), id).toBeGreaterThan(5);
    expect(near(sites), id).toBeGreaterThan(2.4);
    expect(near(sleds.filter((sled) => sled.id !== id).map((sled) => sled.at)), id).toBeGreaterThan(
      9,
    );
    expect(new Set(parts.map(({ part }) => part)).size, id).toBe(parts.length);
  }
});

it('keeps what only a suit can cut few, deep and far apart, and asks for little of it', () => {
  const great = deposits.filter(({ needs }) => needs === 'cutting');
  expect(great.length).toBeGreaterThan(1);
  const sites = great.flatMap(({ sites: at }) => at);
  expect(sites.length).toBeLessThan(16);
  for (const [i, [x, z]] of sites.entries())
    for (const [ox, oz] of sites.slice(i + 1))
      expect(Math.hypot(x - ox, z - oz)).toBeGreaterThan(25);
  const taken = new Set(great.flatMap(({ yields }) => yields.map(({ item }) => item)));
  for (const { yields, pieces = 1, sites: at } of great)
    for (const { item, count } of yields) {
      const asked = (from: readonly ItemAmount[]) =>
        from.reduce((sum, entry) => sum + (entry.item === item ? entry.count : 0), 0);
      const all = count * pieces * at.length;
      // One round of the seams makes everything there is to make of it, with some of it left over,
      // and the vessel that is mostly for takes about two thirds.
      const uses = [...recipes, ...modules].flatMap(({ ingredients }) => ingredients);
      const vessels = asked(vehicles.flatMap(whole));
      expect(asked(uses), item).toBeGreaterThan(0);
      expect(asked(uses) + vessels, item).toBeLessThan(all);
      expect(vessels / all, item).toBeGreaterThan(0.55);
      expect(vessels / all, item).toBeLessThan(0.75);
    }
  // Nothing that leads to a suit may itself need one.
  const atlas = vehicles.find(({ craft }) => craft === 'atlas');
  expect(atlas?.ingredients.some(({ item }) => taken.has(item))).toBe(false);
});

it('can be carried to the water, and leaves something for each later stage', () => {
  const horizon = vehicles.find(({ craft }) => craft === 'horizon');
  const slots = (from: readonly ItemAmount[] = []) =>
    from.reduce((sum, { item, count }) => {
      const { stack = 1 } = items.find(({ id }) => id === item) ?? {};
      return sum + Math.ceil(count / stack);
    }, 0);
  // Everything for the frame goes in one pack, with a habitat builder and room to spare.
  expect(slots(horizon?.ingredients)).toBeLessThan(16);
  expect(horizon?.stages).toHaveLength(3);
  for (const { ingredients, name } of horizon?.stages ?? [])
    expect(slots(ingredients), name).toBeLessThan(24);
});
