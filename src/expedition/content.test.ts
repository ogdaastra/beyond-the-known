import { expect, it } from 'vitest';
import type {
  DepositDefinition,
  DiscoveryDefinition,
  ItemDefinition,
  ModuleDefinition,
  RecipeDefinition,
  SalvageDefinition,
  VehicleDefinition,
} from '../contracts';
import { depositModel } from './deposit-models';
import { iconNames } from './icons';

const files = import.meta.glob<unknown[]>(
  '../../content/{items,recipes,deposits,salvage,discoveries,modules,vehicles}/*.json',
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
const modules = load<ModuleDefinition>('modules');
const vehicles = load<VehicleDefinition>('vehicles');

it('draws every item and every kind of site', () => {
  for (const { id, icon } of [...items, ...modules, ...vehicles])
    expect(iconNames, id).toContain(icon);
  for (const { id, model } of deposits) {
    const geometry = depositModel(model).geometry();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    expect(box && box.max.y - box.min.y, id).toBeGreaterThan(0.1);
    geometry.dispose();
  }
});

it('can make everything from an empty pack, without a missable step', () => {
  const held = new Set<string>();
  const plates = new Set<string>();
  const found = (recipe: string) =>
    sleds.filter(({ id, parts }) =>
      parts.some(({ part, blueprint }) => blueprint === recipe && plates.has(`${id}:${part}`)),
    ).length;
  let tier = 0;
  for (let grew = true; grew;) {
    grew = false;
    const gain = (item: string) => {
      if (held.has(item)) return;
      held.add(item);
      tier = Math.max(tier, items.find(({ id }) => id === item)?.equipment?.effects.toolTier ?? 0);
      grew = true;
    };
    for (const deposit of deposits)
      if (deposit.toolTier <= tier) for (const { item } of deposit.yields) gain(item);
    for (const { id, parts } of sleds)
      for (const { part, toolTier = 0, yields = [], blueprint } of parts) {
        if (toolTier > tier) continue;
        for (const { item } of yields) gain(item);
        if (blueprint && !plates.has(`${id}:${part}`)) {
          plates.add(`${id}:${part}`);
          grew = true;
        }
      }
    // A bed gives what nothing outside does, once somebody can build it.
    for (const { ingredients, grows } of modules)
      if (grows && ingredients.every(({ item }) => held.has(item)))
        for (const { item } of grows.yields) gain(item);
    for (const recipe of recipes)
      if (
        (recipe.unlock !== 'blueprint' || found(recipe.id) >= (recipe.fragments ?? 1)) &&
        recipe.ingredients.every(({ item }) => held.has(item))
      )
        gain(recipe.result.item);
  }
  const needed = new Set(recipes.flatMap(({ ingredients }) => ingredients.map(({ item }) => item)));
  for (const recipe of recipes) needed.add(recipe.result.item);
  // A home can be built, and gives back something nobody has to go and find again.
  expect(modules.length).toBeGreaterThan(15);
  for (const { ingredients, grows } of modules)
    for (const { item } of [...ingredients, ...(grows?.yields ?? [])]) needed.add(item);
  for (const { ingredients } of vehicles) for (const { item } of ingredients) needed.add(item);
  // Every blueprint has more plates than it takes, or can be read right at the start.
  for (const { id, unlock, fragments = 1 } of [...recipes, ...vehicles])
    if (unlock === 'blueprint') expect(found(id), id).toBeGreaterThanOrEqual(fragments);
  expect([...needed].filter((item) => !held.has(item))).toEqual([]);
  // One spent site is never the last of its kind.
  for (const { id, sites, regrowSeconds } of deposits) {
    expect(sites.length, id).toBeGreaterThan(5);
    expect(regrowSeconds, id).toBeGreaterThan(0);
  }
});

it('gives every vehicle module a vehicle to fit and something to weigh up', () => {
  const fits = items.flatMap((item) => (item.fits ? [{ ...item.fits, id: item.id }] : []));
  expect(fits.length).toBeGreaterThan(5);
  for (const { id, vehicle, effects } of fits) {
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

it('lands sleds clear of recorded places, sites and each other', () => {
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
      20,
    );
    expect(new Set(parts.map(({ part }) => part)).size, id).toBe(parts.length);
  }
});
