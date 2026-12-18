export type QualityPreset = 'low' | 'medium' | 'high';

export interface QualitySettings {
  readonly preset: QualityPreset;
  readonly targetFps: 30 | 60;
  /** Multiplier applied to the device pixel ratio (capped by the renderer). */
  readonly resolutionScale: number;
  readonly shadowDistance: number;
  readonly viewDistance: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityPreset, QualitySettings>> = {
  low: {
    preset: 'low',
    targetFps: 30,
    resolutionScale: 0.75,
    shadowDistance: 0,
    viewDistance: 600,
  },
  medium: {
    preset: 'medium',
    targetFps: 60,
    resolutionScale: 1,
    shadowDistance: 40,
    viewDistance: 1500,
  },
  high: {
    preset: 'high',
    targetFps: 60,
    resolutionScale: 1,
    shadowDistance: 80,
    viewDistance: 3000,
  },
};
