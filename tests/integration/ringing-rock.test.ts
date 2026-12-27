import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  depositDefinitionSchema,
  itemDefinitionSchema,
  type EntityId,
  type GameServices,
  type InputAction,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { depositModel } from '../../src/expedition/deposit-models';
import { Deposits } from '../../src/expedition/deposits';
import { Expedition } from '../../src/expedition/expedition';
import { cracksAt, rockRing, rockRingNames, strike } from '../../src/expedition/rock-rings';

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
const BED = -5;
/** One site on a flat bed, which bare hands can work, and somebody who works it. */
function play(id: string) {
  const site = sites.find((each) => each.id === id);
  if (!site) throw new Error(`No site ${id}`);
  const bundle = { ...every, deposits: [{ ...site, toolTier: 0, sites: [[0, 0, 1]] }] } as never;
  const bus = new TypedEventBus();
  const heard: { cue: string; pace: number; at: number }[] = [];
  const clock = { elapsed: 0, frame: 0, paused: false };
  bus.on('audio:cue', ({ cue, pace = 1 }) => heard.push({ cue, pace, at: clock.elapsed }));
  const camera = new PerspectiveCamera();
  camera.position.set(0, BED + 1, 1.4);
  const down = new Set<InputAction>();
  const nothing = () => undefined;
  const services = {
    ...{ bus, clock, content: { bundle }, audio: { play: nothing } },
    physics: { addCollider: () => ({}), removeCollider: nothing },
    input: { isDown: (action: InputAction) => down.has(action), bindings: () => page },
    render: { camera, quality: { preset: 'low' }, add: nothing, remove: nothing },
    world: {
      ...{ heightAt: () => BED, groundAt: () => BED },
      sampleWater: () => ({ submerged: true, depth: 5, surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const kit = new Expedition(bundle, bus, () => clock.elapsed);
  let target: EntityId | null = null;
  const register = (id: EntityId) => {
    target = id;
    return () => {
      target = null;
    };
  };
  const deposits = new Deposits({ register, relabel: nothing }, kit, () => true);
  deposits.init(services);
  return {
    ...{ heard, seconds: site.seconds },
    ringing: () => [...deposits.answering([0, BED, 5], 40)],
    /** Holds the key until this much has gone by, or something is heard. */
    work: (seconds: number, until = '') => {
      down.add('interact');
      for (let gone = 0; gone < seconds; gone += DT) {
        clock.elapsed += DT;
        bus.emit('interaction:focus-changed', { target } as never);
        deposits.update(DT);
        if (until && heard.some(({ cue }) => cue === until)) break;
      }
      down.clear();
    },
  };
}

describe('the ring of each kind of rock', () => {
  it('is there for everything hard that is broken, cut or knocked off', () => {
    const soft = new Set(['glass_sponge', 'ember_vent', 'shed_bells', 'lamp_tallow']);
    for (const name of ['kiln_hair', 'slow_pearl', 'heart_resin']) soft.add(name);
    const hard = sites
      .map(({ model }) => model)
      .filter((model) => ['stone', 'crystal'].includes(depositModel(model).material));
    expect(new Set(hard.filter((model) => !soft.has(model)))).toEqual(new Set(rockRingNames));
  });

  it('is never the same for two kinds', () => {
    const rung = rockRingNames.flatMap((name) => {
      const ring = rockRing(name);
      const blow = ring && strike(ring, 0);
      return blow ? [`${blow.cue} ${blow.pace.toFixed(2)}`] : [];
    });
    expect(new Set(rung).size).toBe(rung.length);
  });
});

it('rings lower with every blow, cracks once, and only then comes apart', () => {
  const game = play('dep_grey_basalt');
  game.work(4, 'rock_fall');
  const names = game.heard.map(({ cue }) => cue);
  const blows = game.heard.filter(({ cue }) => cue === 'rock_column');
  expect(blows.length).toBeGreaterThan(2);
  expect(blows.at(-1)?.pace).toBeLessThan((blows[0]?.pace ?? 0) * 0.95);
  expect(names.filter((name) => name === 'crack_rock')).toHaveLength(1);
  const [cracked, fell] = ['crack_rock', 'rock_fall'].map(
    (name) => game.heard.find(({ cue }) => cue === name)?.at ?? NaN,
  );
  const early = (fell ?? NaN) - (cracked ?? NaN);
  expect(early).toBeGreaterThan(0.35);
  expect(early).toBeLessThan(0.8);
  expect(names).not.toContain('break_rock');
});

it('does not crack for somebody who lets go before', () => {
  const game = play('dep_clear_spar');
  game.work(game.seconds * cracksAt(game.seconds) - 0.1);
  const names = game.heard.map(({ cue }) => cue);
  expect(names).toContain('rock_spar');
  expect(names).not.toContain('crack_spar');
});

it('answers the beat for as long as there is something to be had', () => {
  const game = play('dep_clear_spar');
  game.work(0.1);
  expect(game.ringing()).toMatchObject([{ voice: 'crystal', pitch: 1 }]);
  game.work(4, 'spar_parts');
  game.work(0.1);
  expect(game.ringing()).toEqual([]);
});

it('leaves plain stone silent after a beat', () => {
  const game = play('dep_grey_basalt');
  game.work(0.1);
  expect(game.ringing()).toEqual([]);
});
