import type { BufferGeometry } from 'three';
import { Forge } from './forge';
import { lids, plateAt } from './sled-model';

const slate = 0x4a4660;
const pale = 0x8b8398;
const alloy = 0xb98d63;
const bright = 0xe5bd8b;
const felt = 0x2c2840;

/**
 * A stone chest for instruments, as long as a sled and hinged in the same places, so that the
 * same hands open both. A tablet stands at its end.
 */
export function caseBody(): BufferGeometry {
  const f = new Forge(0.42);
  f.panel(slate, [3.05, 0.16, 1.42], { at: [-0.12, 0.08, 0], tip: pale, grain: 0.05 }, 0.03);
  for (const x of [-1.3, 1.1])
    f.panel(alloy, [0.16, 0.14, 1.3], { at: [x, 0.22, 0], grain: 0.03 }, 0.02);
  f.panel(slate, [2.86, 0.1, 1.26], { at: [-0.12, 0.34, 0], grain: 0.04 }, 0.02);
  for (const side of [-1, 1]) {
    f.panel(slate, [2.86, 0.58, 0.1], { at: [-0.12, 0.64, side * 0.6], tip: pale }, 0.03);
    f.panel(alloy, [2.88, 0.05, 0.11], { at: [-0.12, 0.89, side * 0.604], grain: 0.03 }, 0.015);
    // The same three bars as on the plinths outside.
    for (const [i, long] of [0.2, 0.3, 0.4].entries())
      f.box(bright, [long, 0.03, 0.012], { at: [-1.05 + long / 2, 0.52 + i * 0.09, side * 0.655] });
    f.panel(pale, [0.9, 0.3, 0.03], { at: [0.6, 0.62, side * 0.652], grain: 0.04 }, 0.01);
  }
  for (const x of [-1.42, -0.27, 0.97, 1.3])
    f.panel(slate, [0.1, 0.58, 1.2], { at: [x, 0.64, 0], tip: pale, grain: 0.04 }, 0.03);
  f.panel(pale, [0.42, 0.06, 1.24], { at: [1.14, 0.92, 0], tip: 0xa9a0b2, grain: 0.05 }, 0.02);
  // Trays cut to the shape of what they held.
  for (const [x, w] of [
    [-0.84, 1.02],
    [0.34, 1.12],
  ] as const) {
    f.box(felt, [w, 0.02, 1.1], { at: [x, 0.5, 0], grain: 0.03 });
    f.tube(0x191627, 0.13, 0.13, 0.02, 14, { at: [x - w * 0.26, 0.515, -0.24], grain: 0 });
    f.tube(0x191627, 0.2, 0.2, 0.02, 14, { at: [x - w * 0.2, 0.515, 0.2], grain: 0 });
    for (let i = 0; i < 4; i++)
      f.box(0x191627, [0.035, 0.02, 0.5 + i * 0.1], { at: [x + w * (0.08 + i * 0.1), 0.515, 0] });
  }
  // The tablet.
  f.panel(slate, [0.26, 0.62, 0.9], { at: [-1.62, 0.5, 0.06], tip: pale, grain: 0.05 }, 0.03);
  f.panel(slate, [0.12, 0.36, 0.14], { at: [-1.54, 0.92, -0.18], grain: 0 }, 0.02);
  f.panel(alloy, [0.08, 0.44, 0.58], { at: plateAt, turn: [0, 0, 0.42], grain: 0.03 }, 0.02);
  f.panel(0x1d1a2c, [0.02, 0.34, 0.48], { at: [-1.645, 1.14, -0.18], turn: [0, 0, 0.42] }, 0.01);
  for (let i = 0; i < 5; i++)
    f.box(i % 2 ? bright : 0xcdb6ff, [0.012, 0.014, 0.12 + 0.07 * ((i * 2) % 5)], {
      at: [-1.625 - i * 0.021, 1.25 - i * 0.05, -0.18],
      turn: [0, 0, 0.42],
      grain: 0,
    });
  // A thin post for the light.
  f.tube(alloy, 0.018, 0.026, 1.12, 6, { at: [-1.5, 1.42, 0.42], grain: 0.02 });
  f.tube(slate, 0.05, 0.05, 0.05, 8, { at: [-1.5, 1.95, 0.42], grain: 0 });
  return f.buildSmooth(0.5, 0.5);
}

/** A dust cover on a hinge. The latched one is metal all over. */
export function caseLid(sealed: boolean): BufferGeometry {
  const f = new Forge(0);
  const { half } = sealed ? lids.bay : lids.locker;
  const [w, , d] = half;
  f.panel(
    sealed ? alloy : pale,
    [w * 2, 0.07, d * 2],
    { at: [0, 0.035, d], tip: sealed ? bright : 0xb8afc0, grain: 0.05 },
    0.03,
  );
  f.box(felt, [w * 1.8, 0.012, d * 1.8], { at: [0, -0.004, d], grain: 0.03 });
  for (const x of [-0.7, 0.7]) f.panel(slate, [0.12, 0.05, 0.1], { at: [x * w, 0.05, 0.03] }, 0.01);
  if (sealed) {
    f.hoop(bright, 0.3, 0.02, 20, { at: [0, 0.075, d], turn: [1.571, 0, 0], grain: 0 });
    f.box(slate, [w * 1.7, 0.02, 0.05], { at: [0, 0.075, d], grain: 0 });
  } else {
    f.box(alloy, [w * 1.8, 0.014, 0.03], { at: [0, 0.074, d * 0.5], grain: 0 });
    f.panel(alloy, [0.34, 0.05, 0.06], { at: [0, 0.09, 2 * d - 0.14], grain: 0 }, 0.012);
  }
  return f.buildSmooth(0, 0.5);
}
