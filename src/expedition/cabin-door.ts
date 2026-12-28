import type { BufferGeometry } from 'three';
import { grip, paints } from './cabin-bits';
import { framed, nut, padding, plate } from './cabin-walls';
import { DOOR_HALF, DOOR_HEIGHT } from './habitat-shapes';
import { Joiner } from './joinery';

const { PI } = Math;
/** Half as thick as it is, and as wide. */
const [THICK, HALF] = [0.034, DOOR_HALF / 2];

/**
 * One leaf of an airlock door, alike on both sides. It hangs from its outer edge, slides towards it,
 * and meets the other one at -Z.
 */
export function doorLeaf(): BufferGeometry {
  const j = new Joiner();
  const { cream, orange, grey, steel, rubber, navy } = paints;
  const high = DOOR_HEIGHT - 0.012;
  j.block({ ...rubber, dim: 0.7 }, [0.022, high, DOOR_HALF - 0.004], {
    at: [0, high / 2 + 0.002, -HALF],
    edge: 0,
  });
  j.block(rubber, [0.05, high, 0.02], { at: [0, high / 2 + 0.002, 0.011 - DOOR_HALF], edge: 0 });
  for (const side of [-1, 1]) {
    // Seen from its own side: which way the other leaf is.
    const met = side > 0 ? 1 : -1;
    j.group({ at: [0, 0, -HALF], turn: [0, side > 0 ? PI / 2 : -PI / 2, 0] }, () => {
      const on = (x: number, y: number, deep: number) => [x, y, THICK - deep] as const;
      const [a, b] = met > 0 ? [-HALF + 0.004, HALF - 0.062] : [-HALF + 0.062, HALF - 0.004];
      padding(
        j,
        { ...navy, tint: 0x3a5566 },
        [a, b, 0.014, 0.83],
        (x, y, deep) => on(x, y, deep / 2),
        0.12,
      );
      j.block(orange, [b - a, 0.055, 0.02], {
        at: [(a + b) / 2, 0.862, THICK - 0.007],
        edge: 0.008,
        bare: '-z',
      });
      plate(j, cream, [a, b, 0.894, high - 0.004], [(a + b) / 2], on, 0.03);
      // The edge that meets the other leaf, and the seal in it.
      j.block(orange, [0.052, high - 0.01, 0.022], {
        at: [met * (HALF - 0.031), high / 2 + 0.002, THICK - 0.009],
        edge: 0.007,
        bare: '-z',
      });
      // A tall pane with round corners, in a frame that is bolted on.
      const [wide, tall] = [0.128, 0.36];
      const pane = { at: [(a + b) / 2, 1.46, THICK] as const };
      framed(
        j,
        grey,
        [
          [wide + 0.05, tall + 0.05, 0.1, -0.002],
          [wide + 0.05, tall + 0.05, 0.1, 0.01],
          [wide + 0.044, tall + 0.044, 0.095, 0.016],
          [wide + 0.012, tall + 0.012, 0.066, 0.018],
          [wide + 0.004, tall + 0.004, 0.058, 0.012],
          [wide, tall, 0.054, 0.002],
        ],
        { ...pane, steps: 4 },
      );
      j.sheet(
        {
          tint: (_x, y) =>
            y > 1.62 ? 0x9fd9e2 : y > 1.44 ? 0x74b9c6 : y > 1.26 ? 0x4b8d9e : 0x2f6677,
          gloss: 0.7,
        },
        (u, v) => [pane.at[0] + (u * 2 - 1) * wide, 1.46 + (v * 2 - 1) * tall, THICK + 0.003],
        1,
        5,
      );
      for (const y of [-0.26, 0, 0.26])
        for (const x of [-1, 1])
          nut(j, steel, {
            at: [pane.at[0] + x * (wide + 0.029), 1.46 + y, THICK + 0.016],
            turn: [PI / 2, 0, 0],
          });
    });
    // The bar that one pulls it by.
    grip(j, steel, 0.3, 0.032, 0.013, {
      at: [side * THICK, 1.02, 0.18 - DOOR_HALF],
      turn: [0, side > 0 ? 0 : PI, 0],
    });
  }
  // Its own light, a little less towards the floor, because it is not the same in every home.
  return j.bake([], { over: 0xe9e2d4, under: 0xa49b8d, near: 0.02 });
}
