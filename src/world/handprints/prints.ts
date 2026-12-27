import { z } from 'zod';
import type { SaveSectionProvider, Vec3 } from '../../contracts';
import { BEND } from './shape';

const { atan2, cos, hypot, max, min, PI, round, sin } = Math;

/** One hand on one wall, and nothing about when that was. */
export interface Print {
  readonly at: Vec3;
  /** Which way the rock faces there, and which way the fingers point along it. */
  readonly normal: Vec3;
  readonly up: Vec3;
  readonly side: -1 | 1;
  readonly bends: readonly [number, number, number, number];
  /** How long it lay there, from 0 to 1. */
  readonly warm: number;
}

/** So many are kept. Past that, one of the two that are closest together makes room. */
export const MOST = 240;
/** Bytes that one of them takes, and letters. */
const BYTES = 15;
const LETTERS = 20;
/** Half of the map and more, in centimetres, and how far down the lowest rock is. */
const HALF = 100000;
const DEEP = 100000;

/** Where `up` would be with the fingers straight up a wall that faces that way, and beside that. */
function frame([x, y, z]: Vec3): readonly [Vec3, Vec3] {
  const flat = hypot(x, z) || 1;
  const rise: Vec3 = [(-x * y) / flat, flat, (-z * y) / flat];
  return [rise, [z / flat, 0, -x / flat]];
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const whole = (v: number, most: number) => max(0, min(most, round(v)));
const turned = (angle: number, steps: number) =>
  ((round((angle / (2 * PI)) * steps) % steps) + steps) % steps;

export function pack({ at, normal, up, side, bends, warm }: Print): string {
  const bytes = new Uint8Array(BYTES);
  for (const [i, v] of [at[0] * 100 + HALF, at[1] * 100 + DEEP, at[2] * 100 + HALF].entries()) {
    const n = whole(v, 0xffffff);
    bytes.set([n >> 16, (n >> 8) & 255, n & 255], i * 3);
  }
  const [rise, aside] = frame(normal);
  bytes[9] = turned(atan2(normal[2], normal[0]), 256);
  bytes[10] = whole((normal[1] + 1) * 127.5, 255);
  bytes[11] = turned(atan2(dot(up, aside), dot(up, rise)), 256);
  const bent = bends.map((b) => whole(((b - BEND.least) / (BEND.most - BEND.least)) * 15, 15));
  bytes[12] = ((bent[0] ?? 0) << 4) | (bent[1] ?? 0);
  bytes[13] = ((bent[2] ?? 0) << 4) | (bent[3] ?? 0);
  bytes[14] = (side > 0 ? 128 : 0) | whole(warm * 127, 127);
  return btoa(String.fromCharCode(...bytes));
}

export function unpack(text: string): Print {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const b = (i: number) => bytes[i] ?? 0;
  const far = (i: number) => (b(i) << 16) | (b(i + 1) << 8) | b(i + 2);
  const y = b(10) / 127.5 - 1;
  const flat = Math.sqrt(max(0, 1 - y * y));
  const a = (b(9) / 256) * 2 * PI;
  const normal: Vec3 = [flat * cos(a), y, flat * sin(a)];
  const [rise, aside] = frame(normal);
  const turn = (b(11) / 256) * 2 * PI;
  const [c, s] = [cos(turn), sin(turn)];
  const bend = (n: number) => BEND.least + (n / 15) * (BEND.most - BEND.least);
  return {
    at: [(far(0) - HALF) / 100, (far(3) - DEEP) / 100, (far(6) - HALF) / 100],
    normal,
    up: [rise[0] * c + aside[0] * s, rise[1] * c + aside[1] * s, rise[2] * c + aside[2] * s],
    side: b(14) & 128 ? 1 : -1,
    bends: [bend(b(12) >> 4), bend(b(12) & 15), bend(b(13) >> 4), bend(b(13) & 15)],
    warm: (b(14) & 127) / 127,
  };
}

const section = z.object({
  hands: z.array(z.string().regex(new RegExp(`^[A-Za-z0-9+/]{${String(LETTERS)}}$`))).max(MOST),
});

/** Every hand that is still on a wall somewhere, the oldest first. */
export class Prints {
  readonly list: Print[] = [];
  /** It goes up whenever they are others than before. */
  version = 0;

  add(print: Print): void {
    this.list.push(print);
    if (this.list.length > MOST) this.list.splice(this.crowded(), 1);
    this.version++;
  }
  /** The older one of the two that are closest together, so that no place is forgotten. */
  private crowded(): number {
    const { list } = this;
    let [least, found] = [Infinity, 0];
    for (const [i, { at: a }] of list.entries())
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]?.at ?? a;
        const far = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (far < least) [least, found] = [far, i];
      }
    return found;
  }

  saveProvider(): SaveSectionProvider<z.infer<typeof section>> {
    return {
      key: 'handprints',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({ hands: this.list.map(pack) }),
      restore: ({ hands }) => {
        this.put(hands.map(unpack));
      },
      reset: () => {
        this.put([]);
      },
    };
  }
  private put(hands: readonly Print[]): void {
    this.list.splice(0, this.list.length, ...hands);
    this.version++;
  }
}
