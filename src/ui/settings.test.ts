import { expect, it, vi } from 'vitest';
import type { InputAction, InputService } from '../contracts';
import { Settings } from './settings';

function setup() {
  const bindings = { move_forward: ['KeyW', 'ArrowUp'], pause: ['Escape'] } as Partial<
    Record<InputAction, readonly string[]>
  >;
  const source: InputService = {
    bindings: () => bindings as ReturnType<InputService['bindings']>,
    rebind: (action, codes) => {
      bindings[action] = codes;
    },
    isDown: () => false,
    wasPressed: () => false,
    lookDelta: () => [4, -2],
    pointerLocked: false,
    requestPointerLock: vi.fn(),
  };
  return new Settings(source, true);
}

it('honours the OS preference and applies sensitivity and inversion to mouse look', () => {
  const settings = setup();
  expect(settings.values.reducedMotion).toBe(true);
  expect(settings.input.lookDelta()).toEqual([4, -2]);
  settings.values.sensitivity = 1.5;
  settings.values.invertY = true;
  expect(settings.input.lookDelta()).toEqual([6, 3]);
});

it('captures independent bindings and preferences and validates imports before applying', () => {
  const settings = setup();
  const applied = vi.fn();
  const provider = settings.provider(applied);
  settings.input.rebind('move_forward', ['KeyY', 'ArrowUp']);
  settings.values.commentary = false;
  const saved = provider.capture();
  settings.resetBindings();
  expect(settings.input.bindings().move_forward).toEqual(['KeyW', 'ArrowUp']);
  expect(() => provider.parse({ ...saved, fov: 180 })).toThrow();
  expect(() => provider.parse({ ...saved, bindings: { pause: [] } })).toThrow();
  expect(applied).not.toHaveBeenCalled();
  settings.values.commentary = true;
  provider.restore(provider.parse(saved));
  expect(applied).toHaveBeenCalledOnce();
  expect(settings.values.commentary).toBe(false);
  expect(settings.input.bindings().move_forward).toEqual(['KeyY', 'ArrowUp']);
});

it('puts no words in the view of any older journey, and keeps the choice of a new one', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  expect(settings.values).toMatchObject({
    commentary: false,
    controlHints: false,
  });
  Object.assign(settings.values, { commentary: true, controlHints: true });
  const chosen = provider.capture();
  // What earlier versions wrote. The first ones had fewer preferences.
  const second = { ...chosen, commentary: undefined, subtitles: true, captions: true };
  const first = { ...second, controlHints: undefined, preset: undefined, brightNights: undefined };
  for (const [from, old] of [
    [1, first],
    [2, second],
  ] as const) {
    settings.values.commentary = true;
    let data: unknown = old;
    for (const step of provider.migrations) if (step.from >= from) data = step.migrate(data);
    provider.restore(provider.parse(data));
    expect(settings.values).toMatchObject({
      commentary: false,
      controlHints: false,
      preset: 'medium',
      brightNights: false,
    });
    expect(settings.values).not.toHaveProperty('subtitles');
  }
  provider.restore(provider.parse(chosen));
  expect(settings.values).toMatchObject({ commentary: true, controlHints: true });
});

it('frees V for the pack in the keys of an older save', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  const { bindings, ...rest } = provider.capture();
  const [step] = provider.migrations.filter(({ from }) => from === 3);
  const after = (keys: object) =>
    provider.parse(step?.migrate({ ...rest, bindings: { ...bindings, ...keys } })).bindings;
  // Where V built things, it opens the pack, and I still does.
  expect(after({ build: ['KeyV'], inventory: ['KeyI'] })).toMatchObject({
    build: ['KeyR'],
    inventory: ['KeyV', 'KeyI'],
  });
  // A key that somebody chose for either is left alone.
  expect(after({ build: ['KeyK'], inventory: ['KeyO'] })).toMatchObject({
    build: ['KeyK'],
    inventory: ['KeyO'],
  });
  // R may have been given away before it had this use.
  expect(after({ build: ['KeyV'], inventory: ['KeyI'], scan: ['KeyR'] }).build).not.toContain(
    'KeyR',
  );
});
