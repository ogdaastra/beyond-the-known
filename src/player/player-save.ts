import { z } from 'zod';
import type { MovementMode, SaveMigration } from '../contracts';

export const PITCH_LIMIT = Math.PI / 2 - 0.01;

// An imported JSON number can be finite in JS but overflow the physics engine's floats.
const coordinate = z.number().refine((n) => Number.isFinite(Math.fround(n)));
export const feetPosition = z.tuple([coordinate, coordinate, coordinate]);
export const playerSaveV1 = z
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
  })
  .refine(({ mode, crouched }) =>
    mode === 'crouching' ? crouched : !crouched || (mode !== 'walking' && mode !== 'running'),
  );

export type PlayerSaveV1 = z.infer<typeof playerSaveV1>;

// The first persisted version is v1. Append one from -> from + 1 step per future version.
export const playerMigrations: readonly SaveMigration[] = [];
