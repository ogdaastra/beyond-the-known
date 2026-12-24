import { z } from 'zod';
import type {
  GameServices,
  InputAction,
  InputService,
  SaveSectionProvider,
  Vec2,
} from '../contracts';

const preferences = z.object({
  sensitivity: z.number().min(0.1).max(3),
  invertY: z.boolean(),
  preset: z.enum(['low', 'medium', 'high']).default('medium'),
  fov: z.number().int().min(50).max(100),
  reducedMotion: z.boolean(),
  brightNights: z.boolean().default(false),
  textScale: z.number().int().min(100).max(150),
  music: z.number().int().min(0).max(100).default(65),
  volume: z.number().int().min(0).max(100),
  /** Any text the game adds to the view while it is played: captions, notices and story cards. */
  commentary: z.boolean().default(false),
  /** A line at the top of the view about each thing that is scanned or found out. */
  notices: z.boolean().default(true),
  controlHints: z.boolean().default(false),
  showGoal: z.boolean().default(false),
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
  controlHints: false,
  showGoal: false,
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
    next['build'] = [['KeyR', 'KeyN', 'KeyU', 'KeyY'].find(free) ?? 'KeyR'];
  if (only('inventory', 'KeyI') && free('KeyV')) next['inventory'] = ['KeyV', 'KeyI'];
  return { ...rest, bindings: next };
};

export function defaultPreferences(reducedMotion: boolean, diagnostics = false): Preferences {
  return {
    sensitivity: 1,
    invertY: false,
    preset: 'medium',
    fov: 70,
    reducedMotion,
    brightNights: false,
    textScale: 100,
    volume: 80,
    music: 65,
    commentary: diagnostics,
    notices: true,
    controlHints: false,
    showGoal: diagnostics,
  };
}

/** Keep the service's physical key codes and pointer lock ownership intact. */
export class Settings {
  readonly actions: InputAction[];
  readonly defaults: Preferences;
  readonly input: InputService;
  private readonly initial: ReturnType<InputService['bindings']>;
  values: Preferences;
  private appliedPreset?: Preferences['preset'];

  constructor(
    input: InputService,
    reducedMotion: boolean,
    private readonly musicLevel?: (value: number) => void,
    initialPreset: Preferences['preset'] = 'medium',
    diagnostics = false,
  ) {
    this.initial = structuredClone(input.bindings());
    this.actions = Object.keys(this.initial) as InputAction[];
    this.defaults = { ...defaultPreferences(reducedMotion, diagnostics), preset: initialPreset };
    this.values = { ...this.defaults };
    this.input = {
      isDown: (action) => input.isDown(action),
      wasPressed: (action) => input.wasPressed(action),
      get pointerLocked() {
        return input.pointerLocked;
      },
      requestPointerLock: () => {
        input.requestPointerLock();
      },
      bindings: () => input.bindings(),
      rebind: (action, codes) => {
        input.rebind(action, codes);
      },
      lookDelta: (): Vec2 => {
        const delta = input.lookDelta();
        const { sensitivity, invertY } = this.values;
        if (sensitivity === 1 && !invertY) return delta;
        return [delta[0] * sensitivity, delta[1] * sensitivity * (invertY ? -1 : 1)];
      },
    };
  }

  resetBindings(): void {
    for (const action of this.actions) this.input.rebind(action, this.initial[action]);
  }

  provider(onRestore: () => void): SaveSectionProvider<SettingsSave> {
    return {
      key: 'settings',
      version: 4,
      migrations: [
        { from: 1, migrate: quieten },
        { from: 2, migrate: quieten },
        { from: 3, migrate: makeRoom },
      ],
      capture: () => ({ ...this.values, bindings: structuredClone(this.input.bindings()) }),
      parse: (data) => section.parse(data),
      restore: ({ bindings, ...values }) => {
        this.values = values;
        for (const action of this.actions)
          this.input.rebind(action, bindings[action] ?? this.initial[action]);
        onRestore();
      },
    };
  }

  apply({ render, audio }: Pick<GameServices, 'render' | 'audio'>, root: HTMLElement): void {
    const { fov, volume, reducedMotion, textScale } = this.values;
    const { preset } = this.values;
    if (preset !== this.appliedPreset) {
      if (render.quality.preset !== preset) render.setQuality(preset);
      this.appliedPreset = preset;
    }
    if (render.camera.fov !== fov) {
      render.camera.fov = fov;
      render.camera.updateProjectionMatrix();
    }
    audio.setMasterVolume(volume / 100);
    this.musicLevel?.(this.values.music / 100);
    root.style.setProperty('--text-scale', String(textScale / 100));
    root.dataset['commentary'] = this.values.commentary ? 'on' : 'off';
    root.dataset['notices'] = this.values.notices ? 'on' : 'off';
    root.dataset['directions'] = this.values.showGoal ? 'on' : 'off';
    root.dataset['motion'] = reducedMotion ? 'reduced' : 'full';
  }
}
