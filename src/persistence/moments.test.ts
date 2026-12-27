import { expect, it } from 'vitest';
import { saveSlotId, type GameEventMap, type SaveSectionProvider } from '../contracts';
import { SimulationClock, TypedEventBus } from '../core';
import { MemoryPersistence } from './memory-persistence';
import { momentKey, outdated, type MomentKey } from './moments';

const slot = saveSlotId('slot_1');
const number = (key: 'player' | 'settings', state: { value: number }) =>
  ({
    key,
    version: 1,
    migrations: [],
    capture: () => state.value,
    parse: (data) => {
      if (typeof data !== 'number') throw new Error('invalid');
      return data;
    },
    restore: (data) => {
      state.value = data;
    },
  }) satisfies SaveSectionProvider<number>;

function setup() {
  const clock = new SimulationClock();
  let day = 0;
  const service = new MemoryPersistence({
    bus: new TypedEventBus<GameEventMap>(),
    clock,
    gameVersion: 'test',
    now: () => new Date(Date.UTC(2026, 0, ++day)),
    restoreElapsed: (seconds) => {
      clock.restoreElapsed(seconds);
    },
  });
  const player = { value: 0 };
  const settings = { value: 0 };
  service.register(number('player', player));
  service.register(number('settings', settings));
  /** The player is where the clock is. */
  const play = async (seconds: number) => {
    for (let gone = 0; gone < seconds; gone += 15) {
      clock.advance(15);
      player.value = clock.elapsed;
      await service.remember(slot);
    }
  };
  const back = async (index: number) => {
    const to = (await service.moments(slot))[index];
    if (!to) throw new Error('No such moment');
    await service.rewind(slot, to);
    await service.load(slot);
  };
  const offered = async () =>
    (await service.moments(slot)).map(({ ago, undo }) => (undo ? 'undo' : ago));
  return { service, clock, player, settings, play, back, offered };
}

it('goes back a minute with everything but the settings, and can be undone', async () => {
  const { service, player, settings, play, back, offered } = setup();
  await service.save(slot, 'checkpoint');
  expect(await offered()).toEqual([]);
  await play(30);
  // Not a minute yet, but there is a start.
  expect(await offered()).toEqual([15]);
  await play(270);
  expect(await offered()).toEqual([60, 180]);
  settings.value = 7;
  await back(0);
  expect(player.value).toBe(240);
  expect(settings.value).toBe(7);
  await play(30);
  expect(await offered()).toEqual([60, 180, 'undo']);
  await back(2);
  expect(player.value).toBe(300);
  // The half minute after the rewind never happened.
  expect(await offered()).toEqual([60, 180]);
});

it('keeps a few for as long as twelve minutes, and always the same ones', () => {
  let keys: MomentKey[] = [];
  for (let now = 0; now <= 3600; now += 15) {
    keys.push(momentKey(slot, 'then', now));
    const gone = outdated(keys, 'then', now);
    keys = keys.filter((key) => !gone.includes(key));
    expect(keys.length).toBeLessThan(24);
    for (const step of [60, 180, 600]) {
      if (now < step) continue;
      const ages = keys.map((key) => now - key[2]).filter((age) => age >= step);
      expect(Math.min(...ages)).toBeLessThan(step + 60);
    }
  }
  expect(outdated(keys, 'another', 3600)).toHaveLength(keys.length);
});

it('passes over a moment that a bug has spoilt', async () => {
  const { service, player, play, back } = setup();
  await service.save(slot, 'checkpoint');
  await play(60);
  player.value = NaN;
  await service.remember(slot);
  await play(45);
  // The clock has moved 45 s since then, and the spoilt one was kept at 60.
  player.value = NaN;
  await play(15);
  await back(0);
  expect(player.value).toBe(45);
});

it('has nothing to go back to once the save is gone or another game has its slot', async () => {
  const { service, play, offered } = setup();
  await service.save(slot, 'checkpoint');
  await play(120);
  const [to] = await service.moments(slot);
  if (!to) throw new Error('No moment');
  // As at the end of a game with permanent death.
  const late = service.remember(slot);
  await service.remove(slot);
  await late;
  expect(await offered()).toEqual([]);
  await expect(service.rewind(slot, to)).rejects.toThrow('No save');
  await service.preview(slot);
  await service.startNew(slot);
  expect(await offered()).toEqual([]);
  await expect(service.rewind(slot, to)).rejects.toThrow('No moment');
});
