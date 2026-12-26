/**
 * Draws the whole land from above, with everything that is placed on it, without starting the game.
 *
 *   npx tsx tools/terrain/map.ts                          the whole land
 *   npx tsx tools/terrain/map.ts --box -64,0,64,128       only x -64 to 64, z 0 to 128, drawn larger
 *   … --below 20                                          the highest ground under 20 m: caves, interiors
 *   … --only discoveries,structures                       only those kinds of marks
 *   … --cut 32                                            a section along z = 32, to see roofs and floors
 *   … --faults                                            only what audit.ts found wrong
 *   npx tsx tools/terrain/map.ts --at 16,80               the ground at one point, and what is near it
 *
 * Writes map.png and map.json to node_modules/.cache/map. North (-z) is up. The numbers on the
 * picture are the numbers of the marks in map.json, which also names the file to edit for each.
 * The pictures are of the land and the marks alone: buildings made in `src/world` are not drawn, nor
 * are the vehicles and scenery that the game puts out for itself.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { Kind } from '../../src/world/terrain/tile-file';
import { readFaces } from './faces';
import { land as plan } from './land';
import { readLand, spotAt } from './scatter/survey';
import { TILE } from './world';

type Rgb = readonly [number, number, number];
interface Mark {
  readonly group: string;
  readonly id: string;
  readonly file: string;
  readonly x: number;
  readonly z: number;
  /** Written down for some, and otherwise the level of the ground there. */
  readonly y: number | null;
}

const content = join(import.meta.dirname, '../../content');
const out = join(process.cwd(), 'node_modules/.cache/map');

function option(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? null : (process.argv[i + 1] ?? null);
}
function numbers(name: string, count: number): number[] | null {
  const text = option(name);
  if (text === null) return null;
  const list = text.split(',').map(Number);
  if (list.length !== count || list.some((n) => !Number.isFinite(n)))
    throw new Error(`--${name} takes ${count} number(s) with commas between them`);
  return list;
}

const land = await readLand();
const below = numbers('below', 1)?.[0] ?? Infinity;

/** Everything in the content that has a place in the world. */
function placed(): Mark[] {
  const marks: Mark[] = [];
  const each = (group: string, read: (entry: never, add: (at: number[]) => void) => void) => {
    for (const name of readdirSync(join(content, group)).filter((f) => f.endsWith('.json'))) {
      const data: unknown = JSON.parse(readFileSync(join(content, group, name), 'utf8'));
      for (const entry of (Array.isArray(data) ? data : [data]) as { id: string }[])
        read(entry as never, (at) => {
          const flat = at.length === 2;
          const x = at[0] ?? 0,
            z = at[flat ? 1 : 2] ?? 0;
          const y = flat ? land.heightAt(x, z) : (at[1] ?? null);
          marks.push({ group, id: entry.id, file: `content/${group}/${name}`, x, z, y });
        });
    }
  };
  each('structures', ({ position }: { position?: number[] }, add) => {
    if (position) add(position);
  });
  each('discoveries', ({ location }: { location?: { position: number[] } }, add) => {
    if (location) add(location.position);
  });
  each('salvage', ({ at }: { at?: number[] }, add) => {
    if (at) add(at);
  });
  each('fragments', ({ pieces }: { pieces?: { at: number[] }[] }, add) => {
    if (pieces?.[0]) add(pieces[0].at);
  });
  each('creatures', ({ grounds }: { grounds?: { at?: number[] }[] }, add) => {
    for (const { at } of grounds ?? []) if (at) add(at);
  });
  each('deposits', ({ sites }: { sites?: number[][] }, add) => {
    for (const [x = 0, z = 0] of sites ?? []) add([x, z]);
  });
  return marks;
}
const only = option('only')?.split(',');
/** What `audit.ts` found, as marks. */
function faults(): Mark[] {
  const list = JSON.parse(readFileSync(join(out, 'audit.json'), 'utf8')) as {
    kind: string;
    what: string;
    x: number;
    y: number;
    z: number;
  }[];
  return list.map(({ kind, what, x, y, z }) => ({ group: kind, id: what, file: '', x, y, z }));
}
const wrong = process.argv.includes('--faults');
const marks = (wrong ? faults() : placed()).filter(({ group }) => !only || only.includes(group));

const at = numbers('at', 2);
if (at) {
  const [x = 0, z = 0] = at;
  const near = marks
    .map((mark) => ({ ...mark, away: Math.round(Math.hypot(mark.x - x, mark.z - z) * 10) / 10 }))
    .filter(({ away }) => away <= 40)
    .sort((a, b) => a.away - b.away);
  console.log(JSON.stringify({ ground: spotAt(land, x, z, below), near }, null, 2));
  process.exit(0);
}

/** A picture that knows how to write itself down as a PNG. */
class Picture {
  private readonly data: Uint8Array;
  constructor(
    readonly wide: number,
    readonly tall: number,
  ) {
    this.data = new Uint8Array(wide * tall * 3).fill(24);
  }
  dot(x: number, y: number, [r, g, b]: Rgb, alpha = 1): void {
    if (x < 0 || y < 0 || x >= this.wide || y >= this.tall) return;
    const i = 3 * (y * this.wide + x);
    [r, g, b].forEach((v, k) => {
      this.data[i + k] = (this.data[i + k] ?? 0) * (1 - alpha) + v * alpha;
    });
  }
  block(x: number, y: number, w: number, h: number, colour: Rgb, alpha = 1): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, colour, alpha);
  }
  /** Digits three dots wide and five tall, drawn at twice that, on a dark ground. */
  number(value: number, x: number, y: number, colour: Rgb): void {
    const text = String(Math.round(value));
    this.block(x - 2, y - 2, text.length * 8 + 2, 14, [0, 0, 0], 0.65);
    text.split('').forEach((char, n) => {
      const rows = DIGITS[char] ?? '';
      rows.split('').forEach((bit, i) => {
        if (bit === '1')
          this.block(x + n * 8 + (i % 3) * 2, y + Math.floor(i / 3) * 2, 2, 2, colour);
      });
    });
  }
  png(): Buffer {
    const rows = Buffer.alloc(this.tall * (this.wide * 3 + 1));
    for (let y = 0; y < this.tall; y++)
      rows.set(
        this.data.subarray(y * this.wide * 3, (y + 1) * this.wide * 3),
        y * (this.wide * 3 + 1) + 1,
      );
    const head = Buffer.alloc(13);
    head.writeUInt32BE(this.wide, 0);
    head.writeUInt32BE(this.tall, 4);
    head.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(rows)),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}
const DIGITS: Readonly<Record<string, string>> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001001001001',
  '8': '111101111101111',
  '9': '111101111001111',
  '-': '000000111000000',
};
function chunk(name: string, body: Buffer): Buffer {
  const named = Buffer.concat([Buffer.from(name, 'latin1'), body]);
  let crc = ~0;
  for (const byte of named) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  const size = Buffer.alloc(4),
    check = Buffer.alloc(4);
  size.writeUInt32BE(body.length);
  check.writeUInt32BE(~crc >>> 0);
  return Buffer.concat([size, named, check]);
}

const GROUND: Readonly<Record<Kind, Rgb>> = {
  rock: [150, 138, 130],
  sand: [218, 198, 155],
  gravel: [160, 150, 140],
  soil: [160, 128, 92],
  moss: [112, 138, 84],
  salt: [238, 230, 214],
  ash: [116, 112, 118],
  mud: [112, 90, 74],
  cave: [96, 80, 74],
  cut: [92, 56, 58],
};
const INK: Readonly<Record<string, Rgb>> = {
  structures: [255, 90, 90],
  discoveries: [255, 225, 60],
  salvage: [90, 230, 255],
  fragments: [255, 165, 60],
  creatures: [255, 140, 255],
  deposits: [255, 255, 255],
  hole: [255, 0, 0],
  open: [255, 0, 0],
  thin: [255, 60, 160],
  ledge: [255, 90, 90],
  paint: [255, 225, 60],
  floats: [90, 230, 255],
  buried: [255, 140, 255],
  pokes: [150, 255, 120],
  overlaps: [255, 255, 255],
};

const xs = plan.tiles.map(({ x }) => x * TILE),
  zs = plan.tiles.map(({ z }) => z * TILE);
const whole = [Math.min(...xs), Math.min(...zs), Math.max(...xs) + TILE, Math.max(...zs) + TILE];
const [west = 0, north = 0, east = 0, south = 0] = numbers('box', 4) ?? whole;
const cut = numbers('cut', 1)?.[0];
/** Dots to a metre, for a picture about 1500 dots wide. */
const scale = Math.max(0.5, Math.min(12, 1536 / (east - west)));
const wide = Math.round((east - west) * scale);
mkdirSync(out, { recursive: true });
const step = [8, 16, 32, 64, 128].find((s) => s * scale >= 90) ?? 128;
const first = (from: number) => Math.ceil(from / step) * step;

if (cut !== undefined) {
  // The deepest ground there is, and a little rock under it.
  const here = plan.tiles.filter(
    ({ x, z }) =>
      (x + 1) * TILE > west && x * TILE < east && (z + 1) * TILE > cut && z * TILE <= cut,
  );
  const LOW = Math.min(-336, ...here.map(({ low }) => low)),
    HIGH = 128;
  const picture = new Picture(wide, Math.round((HIGH - LOW) * scale));
  const row = (y: number) => Math.round((HIGH - y) * scale);
  picture.block(0, row(0), wide, picture.tall, [40, 80, 110]);
  const rock = await readFaces();
  for (let i = 0; i < wide; i++) {
    const x = west + (i + 0.5) / scale;
    // Rock is what lies under a face that looks up, down to one that looks down.
    const levels = rock.column(x, cut);
    levels.forEach(({ y, up }, n) => {
      const kind = up ? land.groundAt(x, cut, y + 0.01)?.kind : undefined;
      if (up) {
        const foot = Math.min(picture.tall, row(levels[n + 1]?.y ?? LOW));
        picture.block(i, row(y), 1, Math.max(1, foot - row(y)), [92, 82, 78]);
      }
      picture.block(i, row(y) - 1, 1, 3, up ? GROUND[kind ?? 'rock'] : [235, 95, 60]);
    });
  }
  for (let y = LOW + 16; y < HIGH; y += 16) {
    picture.block(0, row(y), wide, 1, [255, 255, 255], 0.2);
    picture.number(y, 4, row(y) + 4, [255, 255, 255]);
  }
  for (let x = first(west); x < east; x += step) {
    const i = Math.round((x - west) * scale);
    picture.block(i, 0, 1, picture.tall, [255, 255, 255], 0.2);
    picture.number(x, i + 4, 4, [255, 255, 255]);
  }
  writeFileSync(join(out, 'cut.png'), picture.png());
  console.log(`${join(out, 'cut.png')}: x ${west} to ${east} along z ${cut}`);
  process.exit(0);
}

const tall = Math.round((south - north) * scale);
const picture = new Picture(wide, tall);
const heights = new Float32Array(wide * tall).fill(NaN);
const kinds: (Kind | null)[] = new Array<Kind | null>(wide * tall).fill(null);
for (let j = 0; j < tall; j++)
  for (let i = 0; i < wide; i++) {
    const here = land.groundAt(west + (i + 0.5) / scale, north + (j + 0.5) / scale, below);
    if (!here) continue;
    heights[j * wide + i] = here.y;
    kinds[j * wide + i] = here.kind;
  }
for (let j = 0; j < tall; j++)
  for (let i = 0; i < wide; i++) {
    const n = j * wide + i;
    const kind = kinds[n],
      y = heights[n] ?? NaN;
    if (!kind) continue;
    const level = (dx: number, dz: number) => {
      const next = i + dx < wide && j + dz < tall ? (heights[n + dx + dz * wide] ?? NaN) : NaN;
      return Number.isNaN(next) ? y : next;
    };
    // Lit from the north-west, with a line every 8 metres up.
    const right = level(1, 0),
      down = level(0, 1);
    const lit = Math.max(0.35, Math.min(1.4, 0.95 + 0.28 * scale * (right - y + down - y)));
    const line = [right, down].some((v) => Math.floor(v / 8) !== Math.floor(y / 8)) ? 0.7 : 1;
    const base = GROUND[kind];
    picture.dot(i, j, base.map((v) => Math.min(255, v * lit * line)) as unknown as Rgb);
    if (y < 0) picture.dot(i, j, [30, 80, 130], Math.min(0.85, 0.45 - y * 0.012));
  }
for (let x = first(west); x < east; x += step) {
  const i = Math.round((x - west) * scale);
  picture.block(i, 0, 1, tall, [255, 255, 255], 0.22);
  picture.number(x, i + 4, 4, [255, 255, 255]);
}
for (let z = first(north); z < south; z += step) {
  const j = Math.round((z - north) * scale);
  picture.block(0, j, wide, 1, [255, 255, 255], 0.22);
  picture.number(z, 4, j + 4, [255, 255, 255]);
}
const shown = marks
  .filter(({ x, z }) => x >= west && x < east && z >= north && z < south)
  .map((mark, n) => ({ n, ...mark }));
// There are hundreds of deposits, so those only get numbers where there is room to read them.
for (const { n, group, x, z } of [...shown].reverse()) {
  const i = Math.round((x - west) * scale),
    j = Math.round((z - north) * scale);
  const small = (wrong || group === 'deposits') && scale < 5;
  const r = small ? 1 : 4;
  picture.block(i - r - 1, j - r - 1, 2 * r + 3, 2 * r + 3, [0, 0, 0]);
  picture.block(i - r, j - r, 2 * r + 1, 2 * r + 1, INK[group] ?? [255, 255, 255]);
  if (!small) picture.number(n, i + 8, j - 5, INK[group] ?? [255, 255, 255]);
}
writeFileSync(join(out, 'map.png'), picture.png());
writeFileSync(join(out, 'map.json'), JSON.stringify(shown, null, 1) + '\n');
console.log(
  `${join(out, 'map.png')}: x ${west} to ${east}, z ${north} to ${south}, ${shown.length} marks\n` +
    `Grid every ${step} m, contours every 8 m, sea level at 0.\n` +
    Object.entries(INK)
      .filter(([group]) => shown.some((mark) => mark.group === group))
      .map(([group]) => `${group} ${shown.filter((mark) => mark.group === group).length}`)
      .join(', '),
);
