import { z } from 'zod';
import { onPad } from '../core';
import { EasyHands } from './easy-hands';
import type {
  GameServices,
  InputAction,
  InputService,
  SaveSectionProvider,
  Vec2,
} from '../contracts';

const preferences = z.object({
  sensitivity: z.number().min(0.1).max(3),
  /** How fast the stick of a controller turns the view. */
  stickSpeed: z.number().min(0.1).max(3).default(1),
  invertY: z.boolean(),
  /** The mouse without the acceleration of the system. */
  rawMouse: z.boolean().default(false),
  preset: z.enum(['low', 'medium', 'high']).default('medium'),
  fov: z.number().int().min(50).max(100),
  reducedMotion: z.boolean(),
  /** The world smears a little while the view turns fast. */
  motionBlur: z.boolean().default(false),
  /** Light that spreads, stands out and takes on the colours of a place. */
  richLight: z.boolean().default(true),
  /** What is behind the bracelet goes soft while they look at it. */
  focus: z.boolean().default(true),
  brightNights: z.boolean().default(false),
  textScale: z.number().int().min(100).max(150),
  music: z.number().int().min(0).max(100).default(65),
  volume: z.number().int().min(0).max(100),
  /** Any text the game adds to the view while it is played: notices, warnings and story cards. */
  commentary: z.boolean().default(false),
  /** What can be heard, in words. */
  captions: z.boolean().default(false),
  /** A roar and close thunder come in gently, and at less than half of their loudness. */
  softSounds: z.boolean().default(false),
  /** What the sound is made for: a place all round the head, or two sides of a room. */
  listening: z.enum(['inzone', 'headphones', 'speakers']).default('inzone'),
  /** Whose ears are heard through, the usual ones or those that a test has found for them. */
  ears: z.enum(['usual', 'tuned']).default('usual'),
  /** The name of the latter. Nobody has any before the test. */
  tuned: z.string().max(20).default(''),
  /** How the Manta is flown: by hand, by hand with the nose the other way round, or by the eyes. */
  flying: z.enum(['pull', 'push', 'look']).default('pull'),
  /** On a touch screen it goes where they look all the same, whatever the choice for the rest is. */
  easyTouch: z.boolean().default(true),
  /** Flown by hand, it comes level when the stick is let go. */
  levels: z.boolean().default(false),
  /** A line at the top of the view about each thing that is scanned or found out. */
  notices: z.boolean().default(true),
  controlHints: z.boolean().default(false),
  /** How long notices stay, in percent of the usual. */
  noticeTime: z.number().int().min(100).max(300).default(100),
  /** How much the view moves with the body that carries it, in percent. */
  headMotion: z.number().int().min(0).max(100).default(100),
  /** How hard the motors of a controller turn, in percent. */
  rumble: z.number().int().min(0).max(100).default(100),
  /** How far the view goes along with the pointer while a hologram is up, in percent. */
  pointerDrift: z.number().int().min(0).max(200).default(100),
  /** Pressed once instead of held, for each of the three. */
  toggleRun: z.boolean().default(false),
  toggleCrouch: z.boolean().default(false),
  toggleHold: z.boolean().default(false),
  /** Help for swimmers. The hard ways to play have neither, whatever is chosen here. */
  calmCurrents: z.boolean().default(false),
  easyAscent: z.boolean().default(false),
});
export type Preferences = z.infer<typeof preferences>;
const section = preferences.extend({
  bindings: z.record(
    z.string(),
    z
      .array(z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,39}$/))
      .min(1)
      .max(8)
      .readonly(),
  ),
});
type SettingsSave = z.infer<typeof section>;

/** Older versions put text in the view of every journey. All of them start again with none. */
const quieten = (data: unknown) => ({
  ...(data as object),
  commentary: false,
  captions: false,
  controlHints: false,
});

/** Captions were a part of the commentary. Whoever had that on goes on with both. */
const caption = (data: unknown) => ({
  ...(data as object),
  captions: (data as { commentary?: boolean }).commentary ?? false,
});

/** The pack took over the key that building had. Whoever chose keys of their own keeps those. */
const makeRoom = (data: unknown) => {
  const { bindings, ...rest } = data as { bindings?: Record<string, readonly string[]> };
  if (!bindings) return data;
  const only = (action: string, code: string) =>
    bindings[action]?.length === 1 && bindings[action][0] === code;
  const next = { ...bindings };
  const free = (code: string) => !Object.values(next).flat().includes(code);
  if (only('build', 'KeyV'))
    next['build'] = [['KeyN', 'KeyU', 'KeyY', 'KeyO'].find(free) ?? 'KeyN'];
  if (only('inventory', 'KeyI') && free('KeyV')) next['inventory'] = ['KeyV', 'KeyI'];
  return { ...rest, bindings: next };
};

export function defaultPreferences(reducedMotion: boolean, diagnostics = false): Preferences {
  return {
    sensitivity: 1,
    stickSpeed: 1,
    invertY: false,
    rawMouse: false,
    preset: 'medium',
    fov: 70,
    reducedMotion,
    motionBlur: false,
    richLight: true,
    focus: true,
    brightNights: false,
    textScale: 100,
    volume: 80,
    music: 65,
    commentary: diagnostics,
    captions: diagnostics,
    softSounds: false,
    listening: 'inzone',
    ears: 'usual',
    tuned: '',
    flying: 'pull',
    easyTouch: true,
    levels: false,
    notices: true,
    controlHints: false,
    noticeTime: 100,
    headMotion: 100,
    rumble: 100,
    pointerDrift: 100,
    toggleRun: false,
    toggleCrouch: false,
    toggleHold: false,
    calmCurrents: false,
    easyAscent: false,
  };
}

/** Keep the service's physical key codes and pointer lock ownership intact. */
export class Settings {
  readonly actions: InputAction[];
  readonly defaults: Preferences;
  readonly input: InputService;
  /** It has to run with the systems of the game. */
  readonly hands: EasyHands;
  private readonly initial: ReturnType<InputService['bindings']>;
  values: Preferences;
  /** Chosen on the title, before there was a journey to keep it in. No save takes it back. */
  early: Preferences | null = null;
  private appliedPreset?: Preferences['preset'];

  constructor(
    private readonly source: InputService,
    reducedMotion: boolean,
    private readonly musicLevel?: (value: number) => void,
    initialPreset: Preferences['preset'] = 'medium',
    diagnostics = false,
  ) {
    const input = source;
    this.initial = structuredClone(input.bindings());
    this.actions = Object.keys(this.initial) as InputAction[];
    this.defaults = { ...defaultPreferences(reducedMotion, diagnostics), preset: initialPreset };
    this.values = { ...this.defaults };
    const easy = () => this.values;
    const hands = (this.hands = new EasyHands(input, easy));
    this.input = {
      isDown: (action) => hands.keeps(action) || input.isDown(action),
      amount: (action) => (hands.keeps(action) ? 1 : input.amount(action)),
      wasPressed: (action) => input.wasPressed(action),
      get pointerLocked() {
        return input.pointerLocked;
      },
      requestPointerLock: () => {
        input.requestPointerLock();
      },
      bindings: () => input.bindings(),
      inUse: () => input.inUse?.() ?? input.bindings(),
      arrange: (flying) => {
        input.arrange?.(flying);
      },
      get flying() {
        return !!input.flying;
      },
      rebind: (action, codes) => {
        input.rebind(action, codes);
      },
      lookDelta: (): Vec2 => {
        const delta = input.lookDelta();
        const stick = input.stickDelta();
        const { sensitivity, stickSpeed, invertY } = this.values;
        const x = delta[0] * sensitivity + (stick[0] + hands.turn[0]) * stickSpeed;
        const y = delta[1] * sensitivity + (stick[1] + hands.turn[1]) * stickSpeed;
        return [x, invertY ? -y : y];
      },
      stickDelta: () => input.stickDelta(),
      shake: (low, high, pull = 0) => {
        const much = this.values.rumble / 100;
        input.shake?.(low * much, high * much, pull * much);
      },
      get device() {
        return input.device;
      },
      get once() {
        return easy().toggleHold;
      },
    };
  }

  /** How the Manta is flown right now, with whatever is in their hands. */
  get steering(): Preferences['flying'] {
    const { easyTouch, flying } = this.values;
    return easyTouch && this.input.device === 'touch' ? 'look' : flying;
  }

  /** Everything as it was at first, except the ears that a test found for them and what they hear with. */
  reset(): void {
    const { ears, tuned, listening } = this.values;
    this.values = { ...this.defaults, ears, tuned, listening };
  }

  resetBindings(): void {
    for (const action of this.actions) this.input.rebind(action, this.initial[action]);
  }

  /** Saves from before there were controllers have no buttons in them. */
  private readonly addPad = (data: unknown) => {
    const { bindings, ...rest } = data as { bindings?: Record<string, readonly string[]> };
    if (!bindings) return data;
    const next = { ...bindings };
    for (const action of this.actions) {
      const codes = next[action];
      const pad = this.initial[action].filter(onPad);
      if (codes && !codes.some(onPad)) next[action] = [...codes.slice(0, 8 - pad.length), ...pad];
    }
    return { ...rest, bindings: next };
  };

  /** Everything that changes the picture or the sound, as it was in another game. */
  adopt(others: unknown): void {
    const read = preferences.safeParse(others);
    // The view is turned by the test, and has to turn as far for everybody.
    if (read.success) this.values = { ...read.data, sensitivity: 1, invertY: false };
  }

  provider(onRestore: () => void): SaveSectionProvider<SettingsSave> {
    return {
      key: 'settings',
      version: 6,
      migrations: [
        { from: 1, migrate: quieten },
        { from: 2, migrate: quieten },
        { from: 3, migrate: makeRoom },
        { from: 4, migrate: this.addPad },
        { from: 5, migrate: caption },
      ],
      capture: () => ({ ...this.values, bindings: structuredClone(this.input.bindings()) }),
      parse: (data) => section.parse(data),
      restore: ({ bindings, ...values }) => {
        this.values = this.early ? { ...this.early } : values;
        for (const action of this.actions)
          this.input.rebind(action, bindings[action] ?? this.initial[action]);
        onRestore();
      },
    };
  }

  apply({ render, audio }: Pick<GameServices, 'render' | 'audio'>, root: HTMLElement): void {
    const { fov, volume } = this.values;
    const { preset } = this.values;
    if (preset !== this.appliedPreset) {
      if (render.quality.preset !== preset) render.setQuality(preset);
      this.appliedPreset = preset;
    }
    if (render.camera.fov !== fov) {
      render.camera.fov = fov;
      render.camera.updateProjectionMatrix();
    }
    this.source.rawMouse?.(this.values.rawMouse);
    audio.setMasterVolume(volume / 100);
    audio.soften?.(this.values.softSounds);
    audio.listenOn?.(this.values.listening);
    const { ears, tuned } = this.values;
    audio.wear?.(ears === 'tuned' && tuned ? tuned : 'usual');
    this.musicLevel?.(this.values.music / 100);
    this.dress(root);
  }

  /** What the settings change on the page, which is all there is of them while there is no game. */
  dress(root: HTMLElement): void {
    const { preset, reducedMotion, textScale } = this.values;
    root.style.setProperty('--text-scale', String(textScale / 100));
    root.dataset['commentary'] = this.values.commentary ? 'on' : 'off';
    root.dataset['captions'] = this.values.captions ? 'on' : 'off';
    root.style.setProperty('--linger', String(this.values.noticeTime / 100));
    root.dataset['notices'] = this.values.notices ? 'on' : 'off';
    root.dataset['motion'] = reducedMotion ? 'reduced' : 'full';
    // What is behind the glass is only out of focus where the graphics have time for it.
    root.dataset['glass'] = preset === 'low' ? 'plain' : 'frosted';
  }
}
