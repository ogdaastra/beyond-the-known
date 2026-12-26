import { expect, it } from 'vitest';
import type { SalvageDefinition } from '../contracts';
import { source, type Sight } from './aims';

it('leads to a wreck by its own name, and only to one that can be opened now', () => {
  const wreck = (id: string, name: string, x: number, needs?: 'cutting') =>
    ({
      ...{ id, name, at: [x, 0] },
      parts: [{ part: 'hold', toolTier: 0, needs, yields: [{ item: 'itm_part', count: 1 }] }],
    }) as unknown as SalvageDefinition;
  const kit = {
    opened: new Set<string>(),
    canWork: (tier: number, need?: string) => tier === 0 && !need,
    owns: (tier: number, need?: string) => tier === 0 && !need,
  };
  const sight = {
    kit,
    content: { salvage: [wreck('near', 'Carrier motor', 5, 'cutting'), wreck('far', 'Rover', 50)] },
    at: [0, 0, 0],
    now: 0,
  } as unknown as Sight;
  const short = { gather: [{ item: 'itm_part', count: 1 }], make: [] };
  expect(source(sight, short)?.name).toBe('Rover');
  kit.opened.add('far:hold');
  expect(source(sight, short)).toBeNull();
});
