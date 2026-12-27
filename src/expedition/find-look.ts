import type { Find, ItemDefinition } from '../contracts';

/** What runs, and is kept in glass. */
const fluid = new Set(['drop', 'jar', 'funnel', 'tallow', 'lacquer', 'heart_drop', 'film']);
/** What is soft, whatever it is made of. */
const soft = new Set(['fibre', 'floss', 'silk', 'snarl', 'sponge', 'kiln_hair']);
/** What looks like a pebble or a crust, and not like a crystal. */
const plain = new Set(['ochre', 'fathom', 'ring', 'pearl', 'slow_pearl', 'shell']);

const made = new Set(['salvage', 'component', 'supply', 'equipment']);

/** How an item looks in the hand that has just picked it up. */
export function findLook({ icon, tint, category }: ItemDefinition): Find {
  const shape = (): Find['shape'] => {
    if (fluid.has(icon)) return 'vial';
    if (made.has(category) || icon === 'offcut') return 'part';
    if (soft.has(icon)) return 'soft';
    if (plain.has(icon)) return 'stone';
    if (category === 'keepsake') return icon === 'keep_plume' ? 'soft' : 'stone';
    if (category === 'mineral') return icon === 'crystal' ? 'crystal' : 'stone';
    return category === 'organic' ? 'soft' : 'crystal';
  };
  return { shape: shape(), tint };
}
