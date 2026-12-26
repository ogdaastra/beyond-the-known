import { expect, it, vi } from 'vitest';
import {
  moduleDefinitionSchema,
  type ExperimentDefinition,
  type ItemDefinition,
  type RecipeDefinition,
} from '../contracts';
import { Expedition } from './expedition';
import { trialsFor } from './home-benches';
import { shownBy } from './home-figures';
import { homeSchema } from './habitats';

const files = import.meta.glob<unknown[]>(
  '../../content/{items,modules,experiments,recipes}/*.json',
  {
    eager: true,
    import: 'default',
  },
);
const load = <T>(kind: string): [T, ...T[]] =>
  Object.entries(files).flatMap(([path, entries]) =>
    path.includes(`/content/${kind}/`) ? (entries as T[]) : [],
  ) as [T, ...T[]];
const experiments = load<ExperimentDefinition>('experiments');
const items = load<ItemDefinition>('items');
const recipes = load<RecipeDefinition>('recipes');
const [plan, ...plans] = load('modules').map((entry) => moduleDefinitionSchema.parse(entry));
if (!plan) throw new Error('No modules');
const modules: [typeof plan, ...(typeof plan)[]] = [plan, ...plans];

let now = 0;
const setup = () =>
  new Expedition(
    { items, recipes, fragments: [] as never, modules, experiments },
    { emit: vi.fn() },
    () => now,
  );
const room = (extra: object = {}) =>
  homeSchema.parse({
    id: 1,
    origin: [0, -10, 0],
    heading: 0,
    charge: 20,
    storage: [null],
    pieces: [
      { id: 1, module: 'hab_room', x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 12 },
      ...[
        { id: 2, module: 'hab_lab', x: 0, y: 0, z: 0, turn: 0, host: 1, bay: 0, depth: 12 },
        { id: 3, module: 'hab_battery', x: 0, y: 0, z: 0, turn: 0, host: 1, bay: 1, depth: 12 },
      ].map((piece) => ({ ...piece, ...(piece.id === 2 && extra) })),
    ],
  });

it('makes every experiment worth coming home for, and none of them a must', () => {
  for (const { id, needs, seconds, effects, teaches = [] } of experiments) {
    expect(needs.length, id).toBeGreaterThan(0);
    // Long enough for a dive, and never for a whole evening.
    expect(seconds, id).toBeGreaterThanOrEqual(180);
    expect(seconds, id).toBeLessThanOrEqual(1800);
    // One small thing for good, or something new to make. Never both, and never nothing.
    expect(Object.keys(effects), id).toHaveLength(teaches.length ? 0 : 1);
  }
  const kit = setup();
  const before = { ...kit.loadout };
  for (const { id } of experiments) kit.conclude(id);
  expect(kit.loadout.airCapacity / before.airCapacity).toBeGreaterThan(1.05);
  expect(kit.loadout.airCapacity / before.airCapacity).toBeLessThan(1.6);
  expect(kit.loadout.swimSpeed / before.swimSpeed).toBeLessThan(1.4);
  // How deep the suit goes is still a matter of the suit.
  expect(kit.loadout.ratedMetres).toBe(before.ratedMetres);
});

it('keeps what was learned in a save, and opens one from before there was anything to learn', () => {
  const kit = setup();
  const plain = kit.loadout.airCapacity;
  const provider = kit.saveProvider();
  const older = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  expect(older).not.toHaveProperty('tested');
  kit.conclude('exp_scrubbed_air');
  const learned = kit.loadout.airCapacity;
  expect(learned).toBeGreaterThan(plain);
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  kit.reset();
  expect(kit.loadout.airCapacity).toBeCloseTo(plain);
  // One that the game no longer has does no harm.
  provider.restore({ ...saved, tested: [...(saved.tested ?? []), 'exp_gone'] });
  expect(kit.loadout.airCapacity).toBeCloseTo(learned);
  expect([...kit.tested]).toEqual(['exp_scrubbed_air']);
  provider.restore(older);
  expect(kit.loadout.airCapacity).toBeCloseTo(plain);
});

it('teaches a line of equipment that nothing else does, and never forgets it', () => {
  const lessons = experiments.filter(({ teaches }) => teaches?.length);
  expect(lessons.length).toBeGreaterThan(4);
  const kit = setup();
  const provider = kit.saveProvider();
  const recipe = (id: string) => {
    const found = recipes.find((one) => one.id === id);
    if (!found) throw new Error(id);
    return found;
  };
  for (const { teaches = [], needs } of lessons)
    for (const id of teaches) {
      // To have handled everything in it is not enough to know how.
      const { ingredients } = recipe(id);
      for (const { item } of [...needs, ...ingredients]) kit.handled.add(item);
      expect(kit.knows(recipe(id)), id).toBe(false);
    }
  for (const { id } of lessons) kit.conclude(id);
  const taught = lessons.flatMap(({ teaches = [] }) => teaches);
  for (const id of taught) expect(kit.knows(recipe(id)), id).toBe(true);
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  kit.reset();
  for (const id of taught) expect(kit.knows(recipe(id)), id).toBe(false);
  // Even when a later version teaches more than the one that ran the experiment did.
  provider.restore({ ...saved, learned: [] });
  for (const id of taught) expect(kit.knows(recipe(id)), id).toBe(true);
});

it('no longer offers what broken pieces teach now, but keeps its word to whoever had begun it', () => {
  const [retired] = experiments.filter(({ deprecated }) => deprecated);
  const [recipe] = recipes.filter(({ id }) => retired?.teaches?.includes(id));
  if (!retired || !recipe) throw new Error('Missing');
  expect(recipe.unlock).toBe('blueprint');
  const kit = setup();
  for (const { item } of retired.needs) kit.handled.add(item);
  kit.habitats.restore([room()]);
  const offered = (running: string | null) => trialsFor(kit, running).map(({ id }) => id);
  expect(offered(null)).not.toContain(retired.id);
  kit.habitats.restore([room({ trial: retired.id })]);
  expect(offered(retired.id)).toContain(retired.id);
  kit.conclude(retired.id);
  expect(kit.knows(recipe)).toBe(true);
  // A save from before the change has it among what was learned.
  const provider = kit.saveProvider();
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  kit.reset();
  expect(kit.knows(recipe)).toBe(false);
  provider.restore(saved);
  expect(kit.knows(recipe)).toBe(true);
});

it('makes cells hold more and gardens grow sooner, in homes that already stand', () => {
  const cells = experiments.find(({ effects }) => effects.cells);
  const growth = experiments.find(({ effects }) => effects.growth);
  if (!cells || !growth) throw new Error('Missing');
  const kit = setup();
  kit.habitats.restore([room()]);
  const [home] = kit.habitats.homes;
  const before = home?.power.capacity ?? 0;
  expect(before).toBeGreaterThan(0);
  kit.conclude(cells.id);
  expect(home?.power.capacity).toBe(Math.round(before * (cells.effects.cells ?? 1)));
  const slow = kit.ripening([], 600);
  kit.conclude(growth.id);
  expect(kit.ripening([], 600)).toBeLessThan(slow);
});

it('remembers what is under way and what is on show, and keeps that laboratory standing', () => {
  now = 50;
  const kit = setup();
  kit.habitats.restore([room({ trial: 'exp_scrubbed_air', figure: 'basin_lampfish' })]);
  const [home] = kit.habitats.homes;
  const lab = home?.pieces.find(({ id }) => id === 2);
  if (!home || !lab) throw new Error('Missing');
  expect(kit.habitats.hold(home, lab, [0, -10, 0])).toBe('See its experiment through first.');
  const [again] = homeSchema.array().parse(JSON.parse(JSON.stringify(kit.habitats.capture())));
  expect(again?.pieces[1]).toMatchObject({ trial: 'exp_scrubbed_air', figure: 'basin_lampfish' });
  expect(room().pieces[1]).not.toHaveProperty('trial');
});

it('shows the animal that was chosen, and otherwise whatever was scanned last', () => {
  const known = ['a', 'b', 'c'].map((id) => ({
    id,
    name: id,
    note: '',
    region: { id: 'sea', name: 'Sea' },
  }));
  const menagerie = { known: () => known, figure: () => null };
  expect(shownBy(menagerie, { figure: 'a' })?.id).toBe('a');
  expect(shownBy(menagerie, {})?.id).toBe('c');
  expect(shownBy(menagerie, { figure: 'gone' })?.id).toBe('c');
  expect(shownBy({ ...menagerie, known: () => [] }, {})).toBeNull();
  expect(shownBy(null, {})).toBeNull();
});

it('opens a save that knew and tracked a recipe that is gone', () => {
  const gone = 'rcp_flatten_panel';
  expect(recipes.map(({ id }) => id)).not.toContain(gone);
  const kit = setup();
  kit.pack.add([{ item: 'itm_hull_panel', count: 2 }]);
  const provider = kit.saveProvider();
  const saved = JSON.parse(JSON.stringify(provider.capture())) as object;
  provider.restore(provider.parse({ ...saved, learned: [gone], tracked: gone }));
  expect(kit.tracked).toBeNull();
  expect(kit.pack.count('itm_hull_panel')).toBe(2);
});
