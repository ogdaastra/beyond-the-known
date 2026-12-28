import { expect, it } from 'vitest';
import { saveSlotId, type GameEventMap, type SaveSectionProvider } from '../contracts';
import { SimulationClock, TypedEventBus } from '../core';
import { MemoryPersistence } from './memory-persistence';
import { MemoryMoments } from './moments';
import { Persistence } from './persistence';
import { parseEnvelope, restoreEnvelope } from './save-envelope';

const slot = saveSlotId('slot_1');
function setup() {
  const bus = new TypedEventBus<GameEventMap>();
  const clock = new SimulationClock();
  const service = new MemoryPersistence({
    bus,
    clock,
    gameVersion: 'test',
    restoreElapsed: (seconds) => {
      clock.restoreElapsed(seconds);
    },
  });
  let value = 1;
  const provider: SaveSectionProvider<number> = {
    key: 'player',
    version: 1,
    migrations: [],
    capture: () => value,
    parse: (data) => {
      if (typeof data !== 'number') throw new Error('invalid');
      return data;
    },
    restore: (data) => {
      value = data;
    },
  };
  service.register(provider);
  return { service, clock, bus, provider };
}

it('queues writes, restores playtime, lists summaries and removes the slot', async () => {
  const { service, clock } = setup();
  expect(await service.load(slot)).toBe(false);
  clock.advance(12);
  const saving = service.save(slot, 'auto');
  const listing = service.list();
  await saving;
  expect(await listing).toMatchObject([{ slot, playtimeSeconds: 12 }]);
  clock.advance(3);
  await service.load(slot);
  expect(clock.elapsed).toBe(12);
  await service.remove(slot);
  await expect(service.exportSlot(slot)).rejects.toThrow();
});

it('still lists every other save when one of them cannot be read', async () => {
  const { bus, clock, provider } = setup();
  const good = saveSlotId('main_slot_1');
  const slots = new Map([[saveSlotId('main_slot_2'), '{"torn":']]);
  const service = new Persistence(
    { bus, clock, gameVersion: 'test' },
    {
      read: (at) => Promise.resolve(slots.get(at)),
      all: () => Promise.resolve([...slots.values()]),
      remove: () => Promise.resolve(),
      write: (at, json) => {
        slots.set(at, json);
        return Promise.resolve();
      },
    },
    new MemoryMoments(),
  );
  service.register(provider);
  await service.save(good, 'manual');
  expect(await service.list()).toMatchObject([{ slot: good }]);
});

it('keeps the last good save through validation failures and resumes the queue', async () => {
  const { service, provider, bus } = setup();
  const events: string[] = [];
  bus.on('save:failed', () => events.push('failure'));
  bus.on('save:completed', () => events.push('success'));
  await service.save(slot, 'manual');
  const before = await service.exportSlot(slot);
  const envelope = parseEnvelope(JSON.parse(before));
  await expect(
    service.importSave(
      JSON.stringify({ ...envelope, sections: { player: { version: 2, data: 1 } } }),
    ),
  ).rejects.toThrow(/newer/);
  provider.capture = () => {
    throw new Error('cannot capture');
  };
  await expect(service.save(slot, 'auto')).rejects.toThrow();
  expect(await service.exportSlot(slot)).toBe(before);
  provider.capture = () => 2;
  await service.save(slot, 'auto');
  expect(events).toEqual(['success', 'failure', 'success']);
});

it('retains sections from absent providers and creation time', async () => {
  const { service } = setup();
  await service.save(slot, 'manual');
  const saved = parseEnvelope(JSON.parse(await service.exportSlot(slot)));
  const world = { version: 3, data: [1, 2] };
  await service.importSave(JSON.stringify({ ...saved, sections: { world } }));
  await service.save(slot, 'checkpoint');
  expect(parseEnvelope(JSON.parse(await service.exportSlot(slot)))).toMatchObject({
    createdAt: saved.createdAt,
    sections: { world, player: { data: 1 } },
  });
});

it('rolls back providers even when a restore throws after mutation', async () => {
  const { service, provider } = setup();
  await service.save(slot, 'manual');
  const saved = parseEnvelope(JSON.parse(await service.exportSlot(slot)));
  provider.restore(2);
  const other: SaveSectionProvider<number> = {
    ...provider,
    key: 'world',
    restore: (data) => {
      if (data === 3) throw new Error('bad restore');
    },
  };
  expect(() =>
    restoreEnvelope({ ...saved, sections: { ...saved.sections, world: { version: 1, data: 3 } } }, [
      provider,
      other,
    ]),
  ).toThrow();
  expect(provider.capture()).toBe(2);
});

it('prepares only on load and keeps the current state if ground is unavailable', async () => {
  const { bus, clock, provider } = setup();
  let unavailable = true;
  const events: string[] = [];
  const service = new MemoryPersistence({
    bus,
    clock,
    gameVersion: 'test',
    async withPlayerRestore(section, apply) {
      events.push('prepare');
      expect(section.data).toBe(1);
      await Promise.resolve();
      if (unavailable) throw new Error('No ground');
      apply();
      events.push('applied');
    },
  });
  bus.on('save:loaded', () => events.push('loaded'));
  service.register(provider);
  await service.save(slot, 'manual');
  provider.restore(2);
  await expect(service.load(slot)).rejects.toThrow('No ground');
  expect(provider.capture()).toBe(2);
  expect(events).toEqual(['prepare']);
  unavailable = false;
  await service.load(slot);
  expect(provider.capture()).toBe(1);
  expect(events).toEqual(['prepare', 'prepare', 'applied', 'loaded']);
});

it('restarts with fresh sections and refuses to overwrite a newer checkpoint', async () => {
  const { service, provider } = setup();
  await service.save(slot, 'manual');
  const old = await service.exportSlot(slot);
  await service.importSave(
    JSON.stringify({
      ...(JSON.parse(old) as object),
      sections: { world: { version: 1, data: 2 } },
    }),
  );
  await service.preview(slot);
  provider.restore(5);
  await service.startNew(slot);
  const saved = parseEnvelope(JSON.parse(await service.exportSlot(slot)));
  expect(saved.sections).toEqual({ player: { version: 1, data: 5 } });
  const store = new Map<string, string>([[slot, old]]);
  const { Persistence } = await import('./persistence');
  const { checkRevision } = await import('./slot-store');
  const { bus, clock } = setup();
  const shared = {
    read: (key: string) => Promise.resolve(store.get(key)),
    all: () => Promise.resolve([...store.values()]),
    remove: () => Promise.resolve(),
    write: (key: string, json: string, expected?: string) => {
      checkRevision(store.get(key), expected);
      store.set(key, json);
      return Promise.resolve();
    },
  };
  const tab = new Persistence({ bus, clock, gameVersion: 'test' }, shared);
  await tab.preview(slot);
  store.set(slot, JSON.stringify(saved));
  await expect(tab.startNew(slot)).rejects.toThrow(/another tab/);
  // The game that is loaded after the title knows of the same version as the title did.
  const game = new Persistence({ bus, clock, gameVersion: 'test' }, shared);
  game.pin(slot, tab.seen(slot));
  await expect(game.startNew(slot)).rejects.toThrow(/another tab/);
  await tab.preview(slot);
  game.pin(slot, tab.seen(slot));
  await game.startNew(slot);
});

it('copies the selected snapshot once, protects occupied destinations and deletes independently', async () => {
  const { service, clock } = setup();
  const second = saveSlotId('main_slot_2');
  clock.advance(17);
  await service.save(slot, 'manual');
  const original = await service.exportSlot(slot);
  await service.preview(slot, false);
  await service.copyToEmpty(slot, second);
  await expect(service.copyToEmpty(slot, second)).rejects.toThrow(/changed/);
  expect(parseEnvelope(JSON.parse(await service.exportSlot(second)))).toMatchObject({
    slot: second,
    playtimeSeconds: 17,
    sections: { player: { data: 1 } },
  });
  await service.remove(second);
  expect(await service.exportSlot(slot)).toBe(original);
});

it('tells a save with permanent death from every other one', async () => {
  const { service } = setup();
  await service.save(slot, 'auto');
  expect(await service.preview(slot)).toMatchObject({ oneLife: false });
  let data = {};
  service.register({
    key: 'survival',
    version: 1,
    migrations: [],
    capture: () => data,
    parse: () => data,
    restore: () => undefined,
  });
  await service.save(slot, 'auto');
  expect(await service.preview(slot)).toMatchObject({ oneLife: false });
  data = { oneLife: true };
  await service.save(slot, 'auto');
  expect(await service.preview(slot)).toMatchObject({ oneLife: true });
  expect(await service.list()).toMatchObject([{ oneLife: true }]);
});
