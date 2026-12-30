import { Color, DataUtils } from 'three';
import { expect, it } from 'vitest';
import { HUES, seaHue } from './sea-optics';
import { readWaterTable, waterTable } from './water-table';

/** Reads the table as the shader does. */
function reader() {
  const { data, width, height } = waterTable(HUES).image as {
    data: Uint16Array;
    width: number;
    height: number;
  };
  const [scale, wide, start] =
    /sqrt\(max\(0\.0, depth\) \* ([\d.]+)\) \* ([\d.]+) \+ ([\d.]+)/
      .exec(readWaterTable)
      ?.slice(1)
      .map(Number) ?? [];
  return (row: number, depth: number, channel: number) => {
    expect(row).toBeLessThan(height);
    const column = Math.sqrt(depth * (scale ?? 0)) * (wide ?? 0) + (start ?? 0);
    const x = Math.min(width - 1, column * width - 0.5);
    const at = (i: number) =>
      DataUtils.fromHalfFloat(data[(row * width + Math.min(i, width - 1)) * 4 + channel] ?? 0);
    const i = Math.floor(x);
    return at(i) + (at(i + 1) - at(i)) * (x - i);
  };
}

it('knows the colour and the light of every depth as well as the sums do', () => {
  const read = reader();
  const hue = new Color();
  for (let depth = 0; depth < 330; depth += 0.37) {
    seaHue(Math.min(depth, 326), hue).convertLinearToSRGB();
    [hue.r, hue.g, hue.b].forEach((value, channel) => {
      // Less than a quarter of a step of any colour on the screen.
      expect(Math.abs(read(0, depth, channel) - value)).toBeLessThan(0.001);
    });
    [0.125, 0.046, 0.038].forEach((loss, channel) => {
      expect(Math.abs(read(1, depth, channel) - Math.exp(-loss * depth))).toBeLessThan(0.0006);
    });
    const spread = (1 - Math.exp(-0.5 * depth)) * Math.exp(-0.052 * depth);
    expect(Math.abs(read(2, depth, 0) - spread)).toBeLessThan(0.0006);
  }
});
