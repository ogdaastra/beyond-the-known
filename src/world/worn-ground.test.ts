import { describe, expect, it } from 'vitest';
import { KEPT, MOST, pack, paved, SIDE, unpack, WornGround } from './worn-ground';

/** Walk along x, over and over, never quite in the same steps. */
function walk(ground: WornGround, times: number, metres = 30, z = 0): void {
  for (let n = 0; n < times; n++) {
    const off = z + 0.3 * Math.sin(n * 2.4);
    for (let x = 0; x < metres; x += 0.4) {
      const [px, pz] = ground.drawn(x, off, 1, 0);
      ground.press(px, pz, 0.75, 0.055, 0);
    }
  }
}
const across = (ground: WornGround, x = 15) =>
  Math.max(...[-0.5, -0.25, 0, 0.25, 0.5].map((z) => ground.at(x, z)));

describe('worn ground', () => {
  it('keeps a trace of one walk, and is a clear path after about ten', () => {
    const ground = new WornGround();
    walk(ground, 1);
    expect(across(ground)).toBeGreaterThan(0.05);
    expect(paved(across(ground))).toBe(0);
    walk(ground, 4);
    const half = paved(across(ground));
    expect(half).toBeGreaterThan(0.1);
    expect(half).toBeLessThan(0.75);
    walk(ground, 7);
    expect(paved(across(ground))).toBeGreaterThan(0.85);
    // Two metres to the side nobody has been.
    expect(ground.at(15, 2)).toBe(0);
  });

  it('is the same on both sides of zero and between two squares', () => {
    const ground = new WornGround();
    ground.press(0, 0, 0.75, 0.5, 0);
    expect(ground.squares.size).toBe(4);
    for (const [x, z] of [
      [0.3, 0.1],
      [0.1, 0.4],
    ] as const) {
      expect(ground.at(x, z)).toBeCloseTo(ground.at(-x, z), 6);
      expect(ground.at(x, z)).toBeCloseTo(ground.at(x, -z), 6);
    }
  });

  it('grows over when nobody comes, the traces first and a good path much later', () => {
    const ground = new WornGround();
    walk(ground, 1, 6, 8.2);
    walk(ground, 30, 6);
    const rest = (hours: number) => {
      for (let n = 0; n < 40; n++) ground.regrow(hours * 3600);
    };
    rest(2);
    expect(ground.at(3, 8.2)).toBe(0);
    expect(paved(across(ground, 3))).toBeGreaterThan(0.9);
    rest(20);
    expect(ground.squares.size).toBe(0);
  });

  it('has a way in it that can be followed, bends and all', () => {
    const ground = new WornGround();
    for (let n = 0; n < 12; n++)
      for (let x = 0; x < 30; x += 0.3) ground.press(x, 3 * Math.sin(x * 0.2), 0.75, 0.055, 0);
    const way = ground.way(15, 3 * Math.sin(3), 40, 0.5);
    const along = way.map(([x]) => x).sort((a, b) => a - b);
    expect(along[0]).toBeLessThan(2);
    expect(along.at(-1)).toBeGreaterThan(28);
    for (const [x, z] of way) expect(Math.abs(z - 3 * Math.sin(x * 0.2))).toBeLessThan(0.8);
    expect(ground.way(15, 20, 40)).toEqual([]);
  });

  it('is written as short text and read again', () => {
    const cells = new Float32Array(SIDE * SIDE);
    cells[0] = MOST;
    cells[300] = 0.6;
    cells[SIDE * SIDE - 1] = 0.3;
    const text = pack(cells);
    expect(text.length).toBeLessThan(50);
    const again = unpack(text);
    for (const [n, worn] of cells.entries())
      expect(Math.abs((again[n] ?? 0) - worn)).toBeLessThan(MOST / 60);
    expect(pack(new Float32Array(SIDE * SIDE))).toBe('');
  });

  it('can always be saved, however far somebody has walked', () => {
    const ground = new WornGround();
    // Every other cell of every square it can hold, which is the longest that the text can get.
    for (let n = 0; n < KEPT + 30; n++) ground.press((n - 60) * 16 + 8, 8, 0.75, 5, 0);
    expect(ground.squares.size).toBe(KEPT);
    for (const { cells } of ground.squares.values())
      for (let n = 0; n < cells.length; n++) cells[n] = n % 2 ? MOST : 0;
    const provider = ground.saveProvider();
    const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
    expect(saved.squares).toHaveLength(KEPT);
    const later = new WornGround();
    let told = 0;
    later.renewed = () => {
      told++;
    };
    later.saveProvider().restore(saved);
    expect(told).toBe(1);
    expect(later.saveProvider().capture()).toEqual(saved);
    later.saveProvider().reset?.();
    expect(later.squares.size).toBe(0);
  });
});
