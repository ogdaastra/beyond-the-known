import type { LandmarkKey } from './landmarks';
import { filigree } from './filigree';

const jade = 0x438984,
  dark = 0x112f40,
  gold = 0xe1a264,
  pearl = 0xd4dcb9;
const turn = Math.PI * 2;

/** Extra relief for the twelve surviving coastal anchors. Coordinates are
 * local metres on the placed, unscaled shells. Horizontal cuts are built
 * face up in the same workshop plane, then turned onto the tread. */
export function landmarkCuts(key: LandmarkKey) {
  const detail = filigree();
  let horizontal = false;
  function seal(x: number, y: number, z: number, r: number, teeth: number, face = 1) {
    detail.arc(x, y, z, r, r * 0.11, dark);
    detail.arc(x, y, z + face * 0.07 * r, 0.93 * r, 0.038 * r, gold);
    detail.arc(x, y, z, 0.69 * r, 0.044 * r, jade);
    detail.stud(x, y, z, r * 0.32, pearl, face);
    for (let i = 0; i < teeth; i++) {
      const a = (turn * i) / teeth;
      const u = Math.cos(a) * r,
        v = Math.sin(a) * r;
      const length = i % 3 === 0 ? 0.33 : 0.56;
      detail.sweep(
        [
          [x + u * length, y + v * length, z],
          [x + 0.92 * u, y + 0.92 * v, z + face * r * 0.06],
        ],
        0.032 * r,
        i % 3 === 0 ? pearl : gold,
        0.47,
      );
    }
  }
  switch (key) {
    case 'arc':
      for (const side of [-1, 1])
        for (const face of [-1, 1]) {
          const height = side < 0 ? 10.8 : 8.3;
          const x = side * 3.22;
          for (let i = -3; i <= 3; i++) {
            const dx = i * 0.138;
            const end = height - 1.2 - Math.abs(i) * 0.41;
            detail.sweep(
              [
                [x + dx, 1.31, face * 1.45],
                [x + dx + side * 0.18, 3.63, face * 1.35],
                [x + dx * 0.62 + side * 0.44, end, face * (1.1 + Math.abs(i) * 0.025)],
              ],
              i === 0 ? 0.106 : 0.068,
              i === 0 ? gold : i % 2 ? dark : jade,
              0.36,
              1.45,
            );
          }
          // A broken fan across the underside of each cantilever.
          for (let i = 0; i < 10; i++) {
            const x1 = side * (1.72 + 0.154 * i);
            detail.sweep(
              [
                [x1, 5.21, face * 0.85 - 0.35],
                [x1 - side * 1.03, 6.47, face * 0.67 - 0.35],
              ],
              0.053,
              i % 3 === 0 ? gold : dark,
              0.36,
            );
          }
          seal(x + side * 0.13, 3.24, face * 1.426, 0.46, 21, face);
          for (let i = 0; i < 3; i++) {
            const y = 0.34 + i * 0.24;
            detail.sweep(
              [
                [x - 0.9, y, face * 1.64],
                [x, y + 0.25, face * 1.64],
                [x + 0.9, y, face * 1.64],
              ],
              0.051,
              i === 1 ? gold : jade,
            );
          }
        }
      break;
    case 'cluster':
    case 'datum':
    case 'overlook': {
      // Follow the battered angle and the receding front of each blade.
      const pillars =
        key === 'cluster'
          ? ([
              [-1.3, 0, 0, 2.18, -0.32, 0.33, 0.74],
              [0, 0, -1.22, 3.23, 0, 0.33, 0.74],
              [1.3, 0, 0, 1.26, 0.32, 0.33, 0.74],
            ] as const)
          : key === 'datum'
            ? ([
                [-0.8, 1.26, 0, 7.84, -0.74, 0.77, 0.52],
                [0.73, 1.26, 0, 5.2, 0.32, 0.77, 0.65],
              ] as const)
            : ([
                [-3.72, 0.52, -0.3, 4.72, 0.87, 0.45, 0.38],
                [3.72, 0.52, -0.3, 3.06, -0.87, 0.45, 0.38],
              ] as const);
      for (const [x, y, z, h, lean, r, taper] of pillars)
        for (const sign of [-1, 1]) {
          const yaw =
            key === 'cluster' ? 0 : key === 'datum' ? (x < 0 ? 0.16 : -0.1) : Math.sign(x) * 0.22;
          const point = (t: number, across: number): [number, number, number] => {
            const size = r * (1 - t * (1 - taper));
            const u = lean * t + size * across;
            const d = sign * (size + 0.006);
            return [
              x + u * Math.cos(yaw) + d * Math.sin(yaw),
              y + h * t,
              z + d * Math.cos(yaw) - u * Math.sin(yaw),
            ];
          };
          for (let i = -2; i <= 2; i++)
            detail.sweep(
              [
                point(0.03, i * 0.21),
                point(0.48, i * 0.19),
                point(0.8 - 0.04 * Math.abs(i), i * 0.13),
              ],
              r * 0.09,
              i === 0 ? gold : i % 2 ? dark : jade,
              0.4,
            );
          for (let i = 0; i < 13; i++) {
            const s = 0.13 + 0.044 * i;
            detail.sweep(
              [point(s, -0.54), point(s + 0.055, 0), point(s, 0.54)],
              r * 0.029,
              i % 4 === 0 ? pearl : gold,
            );
          }
        }
      break;
    }
    case 'stalks':
      for (const x of [-0.42, 0.1, 0.45]) {
        const h = 0.9 + x * 0.58;
        for (let i = 0; i < 15; i++) {
          const a = (turn * i) / 15,
            r = 0.21 + 0.15 * Math.cos(3 * a);
          const y = h + 0.22 + 0.11 * Math.sin(2 * a);
          detail.sweep(
            [
              [x, h - 0.04, x * x],
              [x + Math.cos(a) * r, y, x * x + Math.sin(a) * r],
              [x + Math.cos(a) * 0.12, h + 0.39, x * x + Math.sin(a) * 0.12],
            ],
            0.018,
            i % 3 ? jade : pearl,
            0.27,
          );
        }
      }
      break;
    case 'steps':
      horizontal = true;
      for (let i = 0; i < 6; i++) {
        const y = 0.12 + i * 0.2,
          v = 2.125 - i * 0.85;
        for (let j = -2; j <= 2; j++)
          detail.sweep(
            [
              [-0.81, v + j * 0.11, y],
              [0, v + 0.08 + j * 0.11, y],
              [0.81, v + j * 0.11, y],
            ],
            0.018,
            j === 2 ? gold : dark,
          );
        for (const side of [-1, 1]) seal(side * 1.24, v, y + 0.36, 0.128, 9);
      }
      break;
    case 'pool':
    case 'vent': {
      horizontal = true;
      const r = key === 'vent' ? 0.72 : 2.6,
        y = key === 'vent' ? 0.17 : 0.37;
      const n = key === 'vent' ? 6 : 10;
      for (let i = 0; i < n; i++) {
        const a = (i * turn) / n;
        for (const sign of [-1, 1])
          detail.arc(
            0,
            0,
            y,
            r + sign * r * 0.087,
            0.02,
            sign < 0 ? gold : dark,
            a - 2.8 / n,
            a + 2.8 / n,
          );
        seal(r * Math.cos(a), r * Math.sin(a), y, 0.061 * r, 12);
      }
      break;
    }
    case 'inlay':
    case 'plinth':
    case 'slab':
    case 'shelf': {
      const height = { inlay: 1.14, plinth: 0.8, slab: 0.38, shelf: 0.62 }[key];
      const w = { inlay: 0.62, plinth: 0.62, slab: 1.3, shelf: 1.35 }[key];
      horizontal = true;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const x = side * (0.15 + 0.09 * i) * w;
          detail.sweep(
            [
              [x, -0.53 * w, height],
              [x, 0.21 * w, height],
              [x * 0.82, 0.51 * w, height],
            ],
            0.014,
            i % 3 ? dark : gold,
          );
        }
        seal(side * 0.61 * w, -0.14 * w, height + 0.012, 0.23 * w, 15);
      }
      break;
    }
    default:
      return;
  }
  const g = detail.build();
  if (horizontal) g.rotateX(-Math.PI / 2);
  return g;
}
