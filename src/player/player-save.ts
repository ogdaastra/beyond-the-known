import { z } from 'zod';
import type { MovementMode, SaveMigration } from '../contracts';

export const PITCH_LIMIT = Math.PI / 2 - 0.01;

// An imported JSON number can be finite in JS but overflow the physics engine's floats.
const coordinate = z.number().refine((n) => Number.isFinite(Math.fround(n)));
export const feetPosition = z.tuple([coordinate, coordinate, coordinate]);
/**
 * Which land the feet above stand on. Add one when the ground changes shape, so that a save from
 * before it is moved onto solid ground, with everything that was built there.
 */
export const LAND = 2;

export const playerSave = z
  .object({
    position: feetPosition,
    yaw: z
      .number()
      .min(-2 * Math.PI)
      .max(2 * Math.PI),
    pitch: z.number().min(-PITCH_LIMIT).max(PITCH_LIMIT),
    mode: z.enum([
      'walking',
      'running',
      'crouching',
      'airborne',
      'swimming',
      'diving',
      'climbing',
      'piloting',
    ] satisfies MovementMode[]),
    // Mode alone cannot distinguish a crouched jump from a standing one.
    crouched: z.boolean(),
    land: z.number().int().min(1),
  })
  .refine(({ mode, crouched }) =>
    mode === 'crouching' ? crouched : !crouched || (mode !== 'walking' && mode !== 'running'),
  );

export type PlayerSave = z.infer<typeof playerSave>;

/** Append one from -> from + 1 step per version. */
export const playerMigrations: readonly SaveMigration[] = [
  // Nothing written before this said which land it was for, because there had only been one.
  { from: 1, migrate: (data) => ({ ...(data as object), land: 1 }) },
];
