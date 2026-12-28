import { z } from 'zod';
import type { SaveSectionProvider } from '../../contracts';
import type { BellSave, DivingBell } from './diving-bell';

const count = z.number().int().min(0).max(1e6);
const schema = z.object({ met: count, taken: count, inside: z.boolean() }).strict();

/** Whoever saves in there wakes up on the float. The ball does not hang about down there for them. */
export const bellSave = (bell: DivingBell): SaveSectionProvider<BellSave> => ({
  key: 'bell',
  version: 1,
  migrations: [],
  parse: (data) => schema.parse(data),
  capture: () => bell.save(),
  restore: (saved) => {
    bell.load(saved);
  },
  reset: () => {
    bell.load(null);
  },
});
