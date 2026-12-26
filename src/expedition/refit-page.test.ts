import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import { itemDefinitionSchema, vehicleDefinitionSchema, type ItemAmount } from '../contracts';
import { Expedition } from './expedition';
import type { Vessel } from './fleet';
import { pieces } from './horizon-decor';
import { spots } from './horizon-plan';
import type { KitPage, PageHost } from './kit-parts';
import { FurnishPage, RefitPage } from './refit-page';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const items = load(
  import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
).map((entry) => itemDefinitionSchema.parse(entry));
const vehicles = load(
  import.meta.glob<unknown[]>('../../content/vehicles/*.json', { eager: true, import: 'default' }),
).map((entry) => vehicleDefinitionSchema.parse(entry));

/** As much of an element as the pages ask for. */
class Leaf {
  children: (Leaf | string)[] = [];
  readonly dataset: Record<string, string> = {};
  readonly marks = new Map<string, string>();
  readonly classList = { add: () => undefined };
  readonly style = { setProperty: () => undefined };
  className = '';
  onclick: (() => void) | null = null;
  append(...nodes: (Leaf | string)[]): void {
    this.children.push(...nodes);
  }
  setAttribute(name: string, value: string): void {
    this.marks.set(name, value);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) this.marks.set(name, '');
    else this.marks.delete(name);
  }
  getContext(): null {
    return null;
  }
  get text(): string {
    return this.children.map((one) => (typeof one === 'string' ? one : one.text)).join(' ');
  }
  find(key: string): Leaf | null {
    if (this.dataset['key'] === key) return this;
    for (const one of this.children) {
      const found = typeof one === 'string' ? null : one.find(key);
      if (found) return found;
    }
    return null;
  }
}
beforeAll(() => {
  const createElement = () => new Leaf();
  vi.stubGlobal('document', { createElement, createElementNS: createElement });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

let kit: Expedition;
let vessel: Vessel;
let said: string[];
let left: number;
beforeEach(() => {
  kit = new Expedition({ items, recipes: [], vehicles }, { emit: vi.fn() }, () => 0);
  const definition = vehicles.find(({ id }) => id === 'veh_horizon');
  if (!definition) throw new Error('No Horizon');
  vessel = kit.fleet.launch({ definition, at: [0, 0, 0], heading: 0, problem: null });
  [said, left] = [[], 0];
});
const host: PageHost = {
  ...{ eye: [0, 0, 0], yaw: 0, redraw: () => undefined },
  press: () => 'E',
  say: (text) => said.push(text),
  leave: (action) => {
    left++;
    action();
  },
};
/** The page drawn anew, and what is written on it. */
const draw = (page: KitPage) => {
  const all = new Leaf();
  all.append(...(page.nodes(host) as unknown as Leaf[]));
  return all;
};
const press = (page: KitPage, key: string) => {
  const found = draw(page).find(key);
  if (!found?.onclick) throw new Error(`No ${key} here`);
  found.onclick();
  return found;
};
const stage = (n: number): readonly ItemAmount[] =>
  vessel.definition.stages?.[n - 1]?.ingredients ?? [];
const piece = (key: string) => {
  const found = pieces.find((one) => one.key === key);
  if (!found) throw new Error(key);
  return found;
};

it('takes what a stage needs from the pack and the hold, and orders it once', () => {
  const order = vi.fn();
  const page = new RefitPage(kit, vessel, order);
  expect(draw(page).text).toContain('Missing parts');
  expect(press(page, 'build').marks.get('aria-disabled')).toBe('true');
  expect([order.mock.calls.length, left, said.length]).toEqual([0, 0, 1]);

  const [first, ...rest] = stage(1);
  if (!first) throw new Error('Nothing to pay');
  expect(kit.pack.add([first])).toBe(true);
  expect(vessel.storage.add(rest)).toBe(true);
  expect(draw(page).find('stage-1')?.marks.has('data-ready')).toBe(true);
  expect(press(page, 'build').marks.get('aria-disabled')).toBe('false');
  expect([order.mock.calls.length, left]).toEqual([1, 1]);
  expect([kit.pack.used, vessel.storage.used]).toEqual([0, 0]);
});

it('builds one stage after the other, and never two at once', () => {
  const order = vi.fn();
  const page = new RefitPage(kit, vessel, order);
  for (const n of [1, 2, 3]) expect(vessel.storage.add(stage(n))).toBe(true);
  // It can be looked at before its time, and that is all.
  press(page, 'stage-3');
  expect(draw(page).text).toContain('What comes before it has to stand first.');
  press(page, 'build');
  press(page, 'stage-1');
  vessel.rising = 0.4;
  expect(draw(page).text).toContain('Going up');
  press(page, 'build');
  expect(order).not.toHaveBeenCalled();
  vessel.rising = 0;
  vessel.stage = 2;
  // What stands already has nothing to press.
  expect(draw(page).find('build')).toBeNull();
  press(page, 'stage-2');
  press(page, 'build');
  expect(order).toHaveBeenCalledTimes(1);
  vessel.stage = 4;
  const done = draw(new RefitPage(kit, vessel, order));
  expect(done.text).toContain('The Horizon is finished.');
  expect(done.find('build')).toBeNull();
});

it('puts something up, changes it for another and takes it away again', () => {
  const changed = vi.fn();
  const spot = spots.findIndex(({ stand }) => stand === 'floor');
  const [chair, plant] = [piece('armchair'), piece('plant')];
  const page = new FurnishPage(kit, vessel, spot, changed);
  // Only what is made for such a place is on the list.
  const list = draw(page);
  for (const { key, stand } of pieces)
    expect(list.find(`piece-${key}`) !== null, key).toBe(stand === 'floor');

  press(page, 'piece-armchair');
  press(page, 'furnish');
  expect(vessel.decor[spot] ?? null).toBeNull();
  expect(changed).not.toHaveBeenCalled();

  vessel.storage.add([...chair.ingredients, ...plant.ingredients]);
  press(page, 'furnish');
  expect(vessel.decor[spot]).toBe('armchair');
  for (const { item } of chair.ingredients)
    if (!plant.ingredients.some((other) => other.item === item))
      expect(vessel.storage.count(item)).toBe(0);

  press(page, 'piece-plant');
  press(page, 'furnish');
  expect(vessel.decor[spot]).toBe('plant');
  expect(changed).toHaveBeenCalledTimes(2);
  press(page, 'furnish');
  expect(vessel.decor[spot]).toBeNull();
  expect(changed).toHaveBeenCalledTimes(3);
  // Nothing is lost by changing one's mind.
  for (const { item, count } of [...chair.ingredients, ...plant.ingredients])
    expect(kit.pack.count(item) + vessel.storage.count(item), item).toBeGreaterThanOrEqual(count);
});

it('leaves a thing where it is when there is no room for its parts', () => {
  const spot = spots.findIndex(({ stand }) => stand === 'wall');
  const changed = vi.fn();
  vessel.decor[spot] = 'clock';
  for (const store of [kit.pack, vessel.storage])
    while (store.add([{ item: 'itm_silent_screws', count: 1 }]));
  press(new FurnishPage(kit, vessel, spot, changed), 'furnish');
  expect(vessel.decor[spot]).toBe('clock');
  expect(changed).not.toHaveBeenCalled();
  expect(said.join()).toContain('No room');
});
