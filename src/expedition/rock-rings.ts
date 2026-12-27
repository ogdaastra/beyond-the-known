import { audioCueId, type AudioCueId, type Vec3 } from '../contracts';

export type Voice = 'crystal' | 'ore' | 'metal' | 'cave';
/** Something that rings by itself after a beat. */
export interface Answerer {
  /** It rings the same way every time, and not quite like any other. */
  readonly key: string;
  readonly voice: Voice;
  readonly at: Vec3;
  /** 1 rings as high as the recording. */
  readonly pitch: number;
  /** A share of how loud that voice is. */
  readonly soft?: number;
}

/**
 * How each kind of rock sounds: what it is struck like, how high it rings, how it gives way, and
 * whether it answers the beat of the deep. A kind that is not here is soft, and has no ring.
 */
export interface RockRing {
  /** Null for what is only ever lifted with a tool. */
  readonly strike: 'column' | 'slate' | 'ore' | 'spar' | 'bell' | 'nut' | 'earth' | null;
  /** How fast its recording is played, so that no two kinds ring alike. */
  readonly pitch: number;
  /** What runs through it just before it breaks. Metal bends, and earth crumbles. */
  readonly cracks?: 'rock' | 'spar';
  /** The voice in which it rings by itself after a beat. */
  readonly answers?: Exclude<Voice, 'cave'>;
}

const rings: Readonly<Record<string, RockRing>> = {
  slate_stack: { strike: 'slate', pitch: 1, cracks: 'rock' },
  indigo_slate: { strike: 'slate', pitch: 0.84, cracks: 'rock' },
  basalt_outcrop: { strike: 'column', pitch: 1, cracks: 'rock' },
  ballast_split: { strike: 'column', pitch: 1.16, cracks: 'rock' },
  weight_columns: { strike: 'column', pitch: 0.8, cracks: 'rock' },
  nodule_bed: { strike: 'nut', pitch: 1, cracks: 'rock', answers: 'ore' },
  fathom_stone: { strike: 'nut', pitch: 0.8, cracks: 'rock' },
  ember_ochre: { strike: 'earth', pitch: 1 },
  bloom_crust: { strike: 'ore', pitch: 1.25, cracks: 'rock', answers: 'ore' },
  peacock_ore: { strike: 'ore', pitch: 1.1, cracks: 'rock', answers: 'ore' },
  tin_seam: { strike: 'ore', pitch: 0.95, cracks: 'rock', answers: 'ore' },
  trench_iron: { strike: 'ore', pitch: 0.8, cracks: 'rock', answers: 'ore' },
  old_offcut: { strike: 'ore', pitch: 1.42, answers: 'metal' },
  keel_rings: { strike: 'ore', pitch: 0.6, cracks: 'rock', answers: 'ore' },
  ring_stone: { strike: 'bell', pitch: 1, cracks: 'rock', answers: 'ore' },
  storm_tube: { strike: 'spar', pitch: 1.3, cracks: 'spar', answers: 'crystal' },
  charge_spar: { strike: 'spar', pitch: 1.14, cracks: 'spar', answers: 'crystal' },
  clear_spar: { strike: 'spar', pitch: 1, cracks: 'spar', answers: 'crystal' },
  lilac_seam: { strike: 'spar', pitch: 0.92, cracks: 'spar', answers: 'crystal' },
  citron_spar: { strike: 'spar', pitch: 0.84, cracks: 'spar', answers: 'crystal' },
  veil_quartz: { strike: 'spar', pitch: 0.75, cracks: 'spar', answers: 'crystal' },
  leaning_spar: { strike: 'spar', pitch: 0.67, cracks: 'spar', answers: 'crystal' },
  night_blades: { strike: 'spar', pitch: 0.6, cracks: 'spar', answers: 'crystal' },
  fire_ice: { strike: null, pitch: 1.2, answers: 'crystal' },
  brine_rose: { strike: null, pitch: 0.88, answers: 'crystal' },
};

export const rockRing = (model: string): RockRing | undefined => rings[model];
export const rockRingNames = Object.keys(rings);

/** Seconds from the crack until it gives way. Under water the crack takes nearly all of them. */
export const WARNS = 0.55;
/** The share of the work after which it cracks, if all of it takes this many seconds. */
export const cracksAt = (seconds: number): number => Math.max(0.5, 1 - WARNS / seconds);
/** A stone that has been struck for a while rings lower, because it is no longer whole. */
const DULLS = 0.13;

export interface Blow {
  readonly cue: AudioCueId;
  readonly pace: number;
}
export const strike = (
  { strike: voice, pitch }: RockRing,
  worked: number,
  /** A small piece rings higher than a large one of its kind. */
  size = 1,
): Blow | null =>
  voice && {
    cue: audioCueId(`rock_${voice}`),
    pace: (pitch * (1 - DULLS * Math.min(1, worked))) / Math.min(1.25, Math.max(0.8, size)) ** 0.4,
  };
/** What a crack and a fall are played at. They follow the ring of the stone only half of the way. */
const half = (pitch: number) => Math.sqrt(pitch);
export const crack = ({ cracks, pitch }: RockRing): Blow | null =>
  cracks ? { cue: audioCueId(`crack_${cracks}`), pace: half(pitch) } : null;
export const parts = ({ strike: voice, pitch }: RockRing): Blow => ({
  cue: audioCueId(voice === 'spar' ? 'spar_parts' : 'rock_fall'),
  pace: half(pitch),
});
