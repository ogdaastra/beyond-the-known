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
  settings.values.captions = false;
  const saved = provider.capture();
  settings.resetBindings();
  expect(settings.input.bindings().move_forward).toEqual(['KeyW', 'ArrowUp']);
  expect(() => provider.parse({ ...saved, fov: 180 })).toThrow();
  expect(() => provider.parse({ ...saved, bindings: { pause: [] } })).toThrow();
  expect(applied).not.toHaveBeenCalled();
  settings.values.captions = true;
  provider.restore(provider.parse(saved));
  expect(applied).toHaveBeenCalledOnce();
  expect(settings.values.captions).toBe(false);
  expect(settings.input.bindings().move_forward).toEqual(['KeyY', 'ArrowUp']);
});

it('keeps the field clear on older slots and preserves opt-in overlays on new saves', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  const old = {
    ...provider.capture(),
    controlHints: undefined,
    preset: undefined,
    brightNights: undefined,
  };
  settings.values.controlHints = true;
  settings.values.showGoal = true;
  settings.values.captions = true;
  const enabled = provider.capture();
  provider.restore(provider.parse(old));
  expect(settings.values.controlHints).toBe(false);
  expect(settings.values.brightNights).toBe(false);
  expect(settings.values.preset).toBe('medium');
  const migrate = provider.migrations.find((m) => m.from === 1);
  provider.restore(provider.parse(migrate?.migrate(enabled)));
  expect(settings.values).toMatchObject({
    controlHints: false,
    captions: false,
    showGoal: false,
    subtitles: true,
  });
  provider.restore(provider.parse(enabled));
  expect(settings.values).toMatchObject({ controlHints: true, captions: true, showGoal: true });
});
