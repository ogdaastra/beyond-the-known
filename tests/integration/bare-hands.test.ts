import { PerspectiveCamera } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { recorded } from '../../src/audio/recorded';
import {
  audioCueId,
  depositDefinitionSchema,
  itemDefinitionSchema,
  type EntityId,
  type GameServices,
  type InputAction,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { Deposits } from '../../src/expedition/deposits';
import { Expedition } from '../../src/expedition/expedition';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const every = {
  items: load(
    import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
  ).map((entry) => itemDefinitionSchema.parse(entry)),
  ...{ recipes: [], vehicles: [], salvage: [] },
};
const sites = load(
  import.meta.glob<unknown[]>('../../content/deposits/*.json', { eager: true, import: 'default' }),
).map((entry) => depositDefinitionSchema.parse(entry));

/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});
beforeEach(() => {
  vi.stubGlobal('document', page);
});

const DT = 1 / 60;
/** One place on a flat bed at that height, and somebody before it with nothing in their hands. */
function play(id: string, bed: number) {
  const site = sites.find((each) => each.id === id);
  if (!site) throw new Error(`No site ${id}`);
  const bundle = { ...every, deposits: [{ ...site, sites: [[0, 0, 1]] }] } as never;
  const bus = new TypedEventBus();
  const heard: string[] = [];
  const found: string[] = [];
  const clock = { elapsed: 0, frame: 0, paused: false };
  bus.on('audio:cue', ({ cue }) => heard.push(cue));
  bus.on('inventory:changed', ({ item, delta }) => {
    if (delta > 0) found.push(item);
  });
  const camera = new PerspectiveCamera();
  camera.position.set(0, bed + 0.8, 0.5);
  camera.lookAt(0, bed, 0);
  const down = new Set<InputAction>();
  const nothing = () => undefined;
  const services = {
    ...{ bus, clock, content: { bundle }, audio: { play: nothing } },
    physics: { addCollider: () => ({}), removeCollider: nothing },
    input: { isDown: (action: InputAction) => down.has(action), bindings: () => page },
    render: { camera, quality: { preset: 'low' }, add: nothing, remove: nothing },
    world: {
      ...{ heightAt: () => bed, groundAt: () => bed },
      sampleWater: () => ({ submerged: bed < 0, depth: Math.max(0, -bed), surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const kit = new Expedition(bundle, bus, () => clock.elapsed);
  let target: EntityId | null = null;
  const register = (each: EntityId) => {
    target = each;
    return () => {
      target = null;
    };
  };
  const deposits = new Deposits({ register, relabel: nothing }, kit, () => true);
  deposits.init(services);
  const work = (seconds: number, key = true) => {
    if (key) down.add('interact');
    for (let gone = 0; gone < seconds && !found.length; gone += DT) {
      clock.elapsed += DT;
      bus.emit('interaction:focus-changed', { target } as never);
      deposits.update(DT);
    }
    down.clear();
  };
  return { heard, found, deposits, work };
}

it.each([
  ['dep_glass_sand', 'scoop', 'sand_scoop', 2],
  ['dep_tide_salt', 'smash', 'salt_smash', 3],
  ['dep_rust_clay', 'stomp', 'clay_stomp', 3],
] as const)('takes %s with a %s, on land and under water', (id, by, cue, times) => {
  for (const bed of [3, -6]) {
    const { heard, found, deposits, work } = play(id, bed);
    work(0.2);
    expect(deposits.groundwork).toMatchObject({ by, wet: bed < 0 });
    expect(deposits.groundForm).not.toBeNull();
    work(4);
    expect(found).toHaveLength(1);
    expect(heard.filter((each) => each === cue)).toHaveLength(times);
    expect(heard.filter((each) => each.startsWith('gather_'))).toEqual([]);
    expect(deposits.groundwork).toBeNull();
    deposits.dispose();
  }
});

it('gives nothing to somebody who lets go before, and starts afresh', () => {
  const { heard, found, deposits, work } = play('dep_tide_salt', 3);
  work(0.8);
  expect(heard).toContain('salt_smash');
  work(0.1, false);
  expect(deposits.groundwork).toBeNull();
  work(0.8);
  expect(found).toEqual([]);
  work(2);
  expect(found).toHaveLength(1);
  deposits.dispose();
});

it('does not begin before they are there', () => {
  const { heard, deposits, work } = play('dep_glass_sand', 3);
  work(0.05);
  const now = deposits.groundwork;
  if (!now) throw new Error('Nobody is at it');
  now.waits = true;
  work(1.5);
  expect(heard).not.toContain('sand_scoop');
  now.waits = false;
  work(2);
  expect(heard).toContain('sand_scoop');
  deposits.dispose();
});

it('has several real recordings of each of them', () => {
  for (const cue of ['sand_scoop', 'sand_pour', 'salt_smash', 'clay_stomp'])
    expect(recorded.get(audioCueId(cue))?.takes.length, cue).toBeGreaterThan(1);
});
