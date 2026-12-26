import { InstancedMesh, Matrix4, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import {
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
  recipes: [],
  vehicles: [],
  salvage: [],
};
const sites = load(
  import.meta.glob<unknown[]>('../../content/deposits/*.json', { eager: true, import: 'default' }),
).map((entry) => depositDefinitionSchema.parse(entry));
const clam = sites.find(({ id }) => id === 'dep_tide_pearl');
const DT = 1 / 60;
const BED = -5;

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

/** One clam, or something else, on a flat bed, and somebody who swims in front of it. */
function play(kit?: unknown, site = clam) {
  if (!site) throw new Error('Nothing there');
  const bundle = { ...every, deposits: [{ ...site, sites: [[0, 0, 1]] }] } as never;
  const bus = new TypedEventBus();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  const clock = { elapsed: 0, frame: 0, paused: false, setPaused: () => undefined };
  const camera = new PerspectiveCamera();
  camera.position.set(0, BED + 1, 1.4);
  const held = new Set<InputAction>();
  const shapes = new Set<Object3D>();
  const services = {
    ...{ bus, clock, content: { bundle } },
    audio: {
      play: (cue: string) => {
        cues.push(cue);
        return { stop: () => undefined };
      },
    },
    physics: { addCollider: () => ({}), removeCollider: () => undefined },
    input: { isDown: (action: InputAction) => held.has(action), bindings: () => page },
    render: {
      ...{ camera, quality: { preset: 'low' } },
      add: (shape: Object3D) => shapes.add(shape),
      remove: (shape: Object3D) => shapes.delete(shape),
    },
    world: {
      ...{ heightAt: () => BED, groundAt: () => BED },
      sampleWater: ([, y]: number[]) => ({ submerged: (y ?? 0) < 0, depth: 5, surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const expedition = new Expedition(bundle, bus, () => clock.elapsed);
  const section = expedition.saveProvider();
  if (kit) section.restore(section.parse(kit));
  const offers = new Map<EntityId, () => { readonly text: string; readonly blocked?: boolean }>();
  const targets = {
    register: (id: EntityId, _verb: unknown, _site: unknown, label?: () => { text: string }) => {
      if (label) offers.set(id, label);
      return () => offers.delete(id);
    },
    relabel: () => undefined,
  };
  const deposits = new Deposits(targets, expedition);
  deposits.init(services);
  const run = (seconds: number, keys: InputAction[] = [], until = () => false) => {
    for (const key of keys) held.add(key);
    let gone = 0;
    for (; gone < seconds && !until(); gone += DT) {
      clock.elapsed += DT;
      const [target] = offers.keys();
      bus.emit('interaction:focus-changed', { target: target ?? null } as never);
      deposits.update(DT);
    }
    held.clear();
    return gone;
  };
  const drawn = () => {
    for (const shape of shapes) {
      if (!(shape instanceof InstancedMesh) || !shape.count) continue;
      const mesh = shape as InstancedMesh;
      if (mesh.geometry.hasAttribute('pose1')) return mesh;
    }
    return null;
  };
  return {
    ...{ bus, cues, deposits, expedition, run },
    /** 0 for shut and 1 for wide open. */
    open: () => drawn()?.instanceColor?.getX(0) ?? NaN,
    size: () => {
      const pose = new Matrix4();
      drawn()?.getMatrixAt(0, pose);
      return new Vector3().setFromMatrixScale(pose);
    },
    words: () => [...offers.values()].map((label) => label().text),
    pearls: () => expedition.pack.count('itm_tide_pearl'),
    save: () => JSON.parse(JSON.stringify(section.capture())) as Record<string, unknown>,
  };
}

/** Wait until it has just opened, and take the pearl. */
function harvest(game: ReturnType<typeof play>) {
  game.run(12, [], () => game.open() < 0.01);
  game.run(12, [], () => game.open() > 0.99);
  game.run(3, ['interact'], () => game.pearls() > 0);
  expect(game.pearls()).toBe(1);
}

it('slams shut behind the hand that empties it, and lies there as large as before', () => {
  const game = play();
  harvest(game);
  game.cues.length = 0;
  game.run(0.2);
  expect(game.open()).toBeGreaterThan(0.95);
  expect(game.run(1, [], () => game.open() < 0.01)).toBeLessThan(0.4);
  expect(game.cues.filter((cue) => cue === 'shell_clap')).toHaveLength(1);
  for (let round = 0; round < 40; round++) {
    game.run(0.5);
    expect(game.open()).toBeLessThan(0.01);
  }
  expect(
    game
      .size()
      .toArray()
      .every((side) => Math.abs(side - 1) < 1e-5),
  ).toBe(true);
  expect(game.words()).toEqual(['Shut tight']);
  expect(game.cues).not.toContain('shell_part');
  expect(game.pearls()).toBe(1);
});

it('opens again once there is another pearl in it', () => {
  const game = play();
  harvest(game);
  game.run(5);
  const long = clam?.regrowSeconds ?? 0;
  for (const key of game.expedition.resting.keys()) game.expedition.resting.set(key, 20);
  expect(long).toBeGreaterThan(20);
  game.run(30, [], () => game.open() > 0.99);
  expect(game.open()).toBeGreaterThan(0.99);
  expect(game.words()).toEqual(['Harvest']);
  game.expedition.surveyed.add('dep_tide_pearl');
  expect(game.words()).toEqual(['Harvest Fingertrap clam']);
});

it('is found shut after a reload, without a sound', () => {
  const before = play();
  harvest(before);
  const game = play(before.save());
  game.bus.emit('save:loaded', { slot: 'main_slot_1' } as never);
  game.run(3);
  expect(game.open()).toBeLessThan(0.01);
  expect(game.words()).toEqual(['Shut tight']);
  expect(game.cues).toEqual([]);
});

it(
  'is heard at work with every tool, and a cutter burns through all that is hard',
  { timeout: 20_000 },
  () => {
    const save = play().save();
    for (const [tool, tier] of [
      ['itm_survey_pick', 1],
      ['itm_garnet_cutter', 3],
    ] as const)
      for (const site of sites) {
        if (site.toolTier > tier || site.needs || site.opens || site.rhythm) continue;
        const kit = { ...save, worn: { hand: tool } };
        const game = play(kit, site);
        game.run(site.seconds / 2, ['interact']);
        const heard = game.cues.filter((cue) => /^(gather|break|harvest|cut)_/.test(cue));
        expect(heard, `${tool} on ${site.id}`).not.toHaveLength(0);
        const soft = heard.includes('gather_plant') || heard.includes('harvest_snip');
        expect(heard.includes('cut_flame'), `${tool} on ${site.id}`).toBe(tier > 1 && !soft);
        game.deposits.dispose();
      }
  },
);
