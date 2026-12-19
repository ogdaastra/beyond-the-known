import { expect, it } from 'vitest';
import { saveSlotId, type GameEventMap, type SaveSectionProvider } from '../contracts';
import { SimulationClock, TypedEventBus } from '../core';
import { MemoryPersistence } from './memory-persistence';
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
