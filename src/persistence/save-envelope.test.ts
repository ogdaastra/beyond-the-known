import { describe, expect, it } from 'vitest';
import { saveSlotId, type GameEventMap, type SaveSectionProvider } from '../contracts';
import { SimulationClock, TypedEventBus } from '../core';
import { MemoryPersistence } from './memory-persistence';
import { migrateSection, parseEnvelope } from './save-envelope';

interface PlayerV2 {
  position: [number, number, number];
  name: string;
}

function playerProvider(state: { value: PlayerV2 }): SaveSectionProvider<PlayerV2> {
  return {
    key: 'player',
    version: 2,
    migrations: [
      // v1 stored { x, y, z }; v2 stores a position tuple and a name.
      {
        from: 1,
        migrate: (data) => {
          const old = data as { x: number; y: number; z: number };
          return { position: [old.x, old.y, old.z], name: 'explorer' };
        },
      },
    ],
    capture: () => state.value,
    restore: (data) => {
      state.value = data;
    },
    parse: (data) => {
      const d = data as PlayerV2;
      if (!Array.isArray(d.position) || typeof d.name !== 'string')
        throw new Error('bad player data');
      return d;
    },
  };
}

const slot = saveSlotId('slot_1');

describe('save envelope', () => {
  it('migrates old sections step by step', () => {
    const provider = playerProvider({ value: { position: [0, 0, 0], name: '' } });
    expect(migrateSection(provider, { version: 1, data: { x: 1, y: 2, z: 3 } })).toEqual({
      position: [1, 2, 3],
      name: 'explorer',
    });
  });

  it('rejects sections from a newer game version', () => {
    const provider = playerProvider({ value: { position: [0, 0, 0], name: '' } });
    expect(() => migrateSection(provider, { version: 3, data: {} })).toThrow(/newer/);
  });

  it('round-trips through save, export, import and load', async () => {
    const bus = new TypedEventBus<GameEventMap>();
    const events: string[] = [];
    bus.on('save:completed', (e) => events.push(`saved:${e.slot}`));
    bus.on('save:loaded', (e) => events.push(`loaded:${e.slot}`));
    const state: { value: PlayerV2 } = { value: { position: [4, 5, 6], name: 'a' } };
    const persistence = new MemoryPersistence({
      bus,
      clock: new SimulationClock(),
      gameVersion: 'test',
    });
    persistence.register(playerProvider(state));

    await persistence.save(slot, 'manual');
    const exported = await persistence.exportSlot(slot);
    state.value = { position: [0, 0, 0], name: 'changed' };

    const other = new MemoryPersistence({ bus, clock: new SimulationClock(), gameVersion: 'test' });
    other.register(playerProvider(state));
    await other.importSave(exported);
    expect(await other.load(slot)).toBe(true);
    expect(state.value).toEqual({ position: [4, 5, 6], name: 'a' });
    expect(events).toEqual(['saved:slot_1', 'loaded:slot_1']);
  });

  it('rejects files that are not saves', () => {
    expect(() => parseEnvelope({ format: 'something-else' })).toThrow();
  });
});
