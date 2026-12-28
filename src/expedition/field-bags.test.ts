import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import type { Expedition } from './expedition';
import { FieldBags } from './field-bags';
import { Inventory } from './inventory';
import { Survival } from './survival';

it('can still be saved by somebody who falls again and again and fetches none of it', () => {
  const survival = new Survival(() => ({ insulation: 1, ratedMetres: 0, shielding: 0 }));
  const pack = new Inventory(40, () => 10);
  const finds = Array.from({ length: 40 }, (_, i) => `itm_find_${String(i)}`);
  const items = new Map(finds.map((id) => [id, { id, category: 'mineral' } as ItemDefinition]));
  const kit = { survival, pack, items } as unknown as Expedition;
  const bags = new FieldBags(kit, { register: () => () => undefined }, () => true);
  const falls = 30;
  for (let n = 0; n < falls; n++) {
    pack.add(finds.map((item) => ({ item, count: 10 })));
    expect(bags.drop([n, 0, 0])).toBe(finds.length);
  }
  const provider = survival.saveProvider();
  expect(() => provider.parse(provider.capture())).not.toThrow();
  const left = survival.bags.flatMap((bag) => bag.items);
  expect(left.reduce((sum, { count }) => sum + count, 0)).toBe(falls * finds.length * 10);
});
