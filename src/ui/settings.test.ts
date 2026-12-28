import { expect, it, vi } from 'vitest';
import type { InputAction, InputDevice, InputService } from '../contracts';
import { Settings } from './settings';

const stick: [number, number] = [0, 0];

function setup(device: () => InputDevice = () => 'keys') {
  const bindings = { move_forward: ['KeyW', 'ArrowUp'], pause: ['Escape', 'PadMenu'] } as Partial<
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
    stickDelta: () => stick,
    amount: () => 0,
    get device() {
      return device();
    },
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
  stick.splice(0, 2, 10, 20);
  settings.values.stickSpeed = 2;
  expect(settings.input.lookDelta()).toEqual([26, -37]);
  stick.fill(0);
});

it('flies by hand in a game from before there was a choice, and keeps the choice after it', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  const { flying, ...older } = provider.capture();
  expect(flying).toBe('pull');
  expect(older.levels).toBe(false);
  expect(provider.parse(older).flying).toBe('pull');
  expect(provider.parse({ ...older, flying: 'look' }).flying).toBe('look');
});

it('has the Manta follow the eyes on a touch screen, unless they want to fly it there too', () => {
  let device: InputDevice = 'keys';
  const settings = setup(() => device);
  const provider = settings.provider(() => {});
  const { easyTouch, ...older } = provider.capture();
  expect(easyTouch).toBe(true);
  provider.restore(provider.parse(older));
  expect(settings.steering).toBe('pull');
  device = 'touch';
  expect(settings.steering).toBe('look');
  settings.values.easyTouch = false;
  expect(settings.steering).toBe('pull');
  settings.values.easyTouch = true;
  device = 'pad';
  expect(settings.steering).toBe('pull');
});

it('gives the buttons of a controller to the keys of an older save', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  const { bindings, ...rest } = provider.capture();
  const [step] = provider.migrations.filter(({ from }) => from === 4);
  const old = { ...rest, stickSpeed: undefined, bindings: { ...bindings, pause: ['KeyP'] } };
  const now = provider.parse(step?.migrate(old));
  expect(now.stickSpeed).toBe(1);
  expect(now.bindings).toMatchObject({
    pause: ['KeyP', 'PadMenu'],
    move_forward: ['KeyW', 'ArrowUp'],
  });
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
  const first = {
    ...second,
    controlHints: undefined,
    preset: undefined,
    brightNights: undefined,
    motionBlur: undefined,
    richLight: undefined,
    focus: undefined,
  };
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
      motionBlur: false,
      richLight: true,
      focus: true,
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
    build: ['KeyN'],
    inventory: ['KeyV', 'KeyI'],
  });
  // A key that somebody chose for either is left alone.
  expect(after({ build: ['KeyK'], inventory: ['KeyO'] })).toMatchObject({
    build: ['KeyK'],
    inventory: ['KeyO'],
  });
  // N may have been given away before it had this use.
  expect(after({ build: ['KeyV'], inventory: ['KeyI'], scan: ['KeyN'] }).build).not.toContain(
    'KeyN',
  );
});

it('keeps the captions of whoever had the commentary on, and what was chosen on the title', () => {
  const settings = setup();
  const provider = settings.provider(() => {});
  const [step] = provider.migrations.filter(({ from }) => from === 5);
  const { captions, ...old } = provider.capture();
  expect(captions).toBe(false);
  for (const commentary of [true, false])
    expect(provider.parse(step?.migrate({ ...old, commentary })).captions).toBe(commentary);
  settings.early = { ...settings.values, textScale: 150 };
  provider.restore(provider.parse(provider.capture()));
  expect(settings.values.textScale).toBe(150);
  expect(settings.values).not.toBe(settings.early);
});

it('keeps the ears that a test found for them when everything else goes back', () => {
  const settings = setup();
  settings.values = {
    ...settings.values,
    fov: 90,
    rawMouse: true,
    ears: 'tuned',
    tuned: 'h_40',
    listening: 'headphones',
  };
  settings.reset();
  expect(settings.values).toEqual({
    ...settings.defaults,
    ears: 'tuned',
    tuned: 'h_40',
    listening: 'headphones',
  });
});
