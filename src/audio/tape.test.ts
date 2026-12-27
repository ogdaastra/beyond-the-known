import { expect, it } from 'vitest';
import { oggOf } from './ogg';
import { liftOf } from './tape';

const RATE = 48_000;
/** Seconds of a tone, a quarter of a second to a stretch. */
const tone = (seconds: number, level: (second: number) => number, hertz = 1000) =>
  Array.from({ length: seconds * 4 }, (_, i) => {
    const from = (i * RATE) / 4;
    const side = Float32Array.from({ length: RATE / 4 }, (_, n) => {
      const t = (from + n) / RATE;
      return level(t) * Math.sin(2 * Math.PI * hertz * t);
    });
    return { from, sides: [side, side.slice()] as const };
  });

it('keeps what is quiet quieter than the rest, and never lets a wave go over the top', async () => {
  expect(
    await liftOf(
      tone(2, () => 0),
      RATE,
    ),
  ).toBeNull();
  const loud =
    (await liftOf(
      tone(2, () => 0.5),
      RATE,
    )) ?? 0;
  const soft =
    (await liftOf(
      tone(2, () => 0.004),
      RATE,
    )) ?? 0;
  expect(0.5 * loud).toBeGreaterThan(5 * 0.004 * soft);
  expect(soft).toBeGreaterThan(1);
  // One roar in it decides how loud all of it is.
  expect(
    await liftOf(
      tone(2, (t) => (t > 1 ? 0.5 : 0.01)),
      RATE,
    ),
  ).toBeCloseTo(loud, 1);
  // What is too low to be heard on anything small does not count, but it still has to fit.
  const deep =
    (await liftOf(
      tone(2, () => 1.8, 25),
      RATE,
    )) ?? 0;
  expect(deep).toBeGreaterThan(loud);
  expect(1.8 * deep).toBeLessThan(0.9);
});

it('writes a file with every packet in it, in pages that know how long they are', async () => {
  const head = new Uint8Array(19);
  head[10] = 0x38;
  head[11] = 1;
  const packets = Array.from({ length: 70 }, (_, i) => ({
    bytes: new Uint8Array(i % 3 ? 400 : 510).fill(i),
    frames: 960,
  }));
  const file = oggOf(head, packets, 66_000);
  expect(file.type).toBe('audio/ogg');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const pages: { kind: number; until: number; packets: number[] }[] = [];
  for (let at = 0; at < bytes.length;) {
    expect(String.fromCharCode(...bytes.slice(at, at + 4))).toBe('OggS');
    const pieces = [...bytes.slice(at + 27, at + 27 + (bytes[at + 26] ?? 0))];
    const sizes: number[] = [0];
    for (const piece of pieces) {
      sizes.push((sizes.pop() ?? 0) + piece);
      if (piece < 255) sizes.push(0);
    }
    expect(sizes.pop()).toBe(0);
    const until = Number(view.getBigUint64(at + 6, true));
    pages.push({ kind: bytes[at + 5] ?? 0, until, packets: sizes });
    at += 27 + pieces.length + pieces.reduce((sum, piece) => sum + piece, 0);
  }
  expect(pages.map(({ kind }) => kind)).toEqual([2, 0, 0, 4]);
  // The run-up of 312 frames comes on top of what is heard.
  expect(pages.map(({ until }) => until)).toEqual([0, 0, 48_000, 66_312]);
  expect(pages.slice(2).flatMap((page) => page.packets)).toEqual(
    packets.map((packet) => packet.bytes.length),
  );
});
