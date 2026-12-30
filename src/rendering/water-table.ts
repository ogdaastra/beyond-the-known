import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Vector3,
} from 'three';
import { between, ROOMS_FROM, type Stop } from './deep-rooms';

/**
 * What the open sea does to light at each depth, worked out once. Every surface in the water asks for
 * all of it at every point of the picture, and reading it here takes a fraction of the time.
 *
 * Its columns are depths, close together near the surface, where a hand's breadth makes a difference.
 */
const WIDE = 1024;
const DEEPEST = ROOMS_FROM;
const { smoothstep } = MathUtils;

type Four = readonly [number, number, number, number];
/** What each row holds for a depth in metres. */
const rows = (hues: readonly Stop[]): readonly ((depth: number) => Four)[] => {
  const hue = new Vector3();
  return [
    // The colour of a great thickness of it, on the screen.
    (depth) => [...between(hues, depth, hue).toArray(), 1],
    // How much is left of daylight, red first, and of the sun's own beam.
    (depth) => [
      Math.exp(-0.125 * depth),
      Math.exp(-0.046 * depth),
      Math.exp(-0.038 * depth),
      smoothstep(depth, 0, 0.5) * Math.exp(-0.05 * depth),
    ],
    // Light that the water spreads. Then what an eye makes out far down, the warm light of the
    // floor, and what an eye makes out in a cave.
    (depth) => [
      (1 - Math.exp(-0.5 * depth)) * Math.exp(-0.052 * depth),
      smoothstep(depth, 26, 74),
      smoothstep(depth, 170, 315),
      smoothstep(depth, 3, 14) * (1 - smoothstep(depth, 46, 64)),
    ],
  ];
};
const ROWS = ['hue', 'left', 'spread'] as const;

export function waterTable(hues: readonly Stop[]): DataTexture {
  const all = rows(hues);
  const data = new Uint16Array(WIDE * all.length * 4);
  all.forEach((row, j) => {
    for (let i = 0; i < WIDE; i++)
      row(DEEPEST * (i / (WIDE - 1)) ** 2).forEach((value, channel) => {
        data[(j * WIDE + i) * 4 + channel] = DataUtils.toHalfFloat(value);
      });
  });
  const table = new DataTexture(data, WIDE, all.length);
  table.name = 'water-by-depth';
  table.type = HalfFloatType;
  table.wrapS = table.wrapT = ClampToEdgeWrapping;
  table.minFilter = table.magFilter = LinearFilter;
  table.needsUpdate = true;
  return table;
}

/** `seaColumn` is where a depth stands in the table, and `seaRow` reads one of the rows there. */
export const readWaterTable = `
  uniform highp sampler2D seaTable;
  float seaColumn(float depth) {
    return sqrt(max(0.0, depth) * ${(1 / DEEPEST).toFixed(8)}) * ${((WIDE - 1) / WIDE).toFixed(8)} + ${(0.5 / WIDE).toFixed(8)};
  }
  ${ROWS.map((name, i) => `#define SEA_ROW_${name.toUpperCase()} ${((i + 0.5) / ROWS.length).toFixed(6)}`).join('\n  ')}
  vec4 seaRow(float column, float row) {
    return textureLod(seaTable, vec2(column, row), 0.0);
  }
`;
