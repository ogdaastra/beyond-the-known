/**
 * Finds where the land is broken and where things float, sink or run through each other.
 *
 *   npx tsx tools/terrain/audit.ts --land                    the land alone, in seconds
 *   npm run dev -- --port 5199                               in another terminal, and then
 *   npx tsx tools/terrain/audit.ts --game http://localhost:5199   everything that stands on it too
 *   npx tsx tools/terrain/audit.ts --again                   the same things, without walking the game
 *
 * Writes audit.json to node_modules/.cache/map: every fault with its place, the worst
 * first. These are places to look at before anything is changed. `thin`, `open`, `floats`, `pokes` and
 * `overlaps` are measured. `ledge` and `paint` are only suspicions, and many of them look natural.
 * `map.ts --faults` draws them on the map.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { harvest, type Harvest, type Shape, type Stood } from './harvest';
import { Faces, readFaces, type Level } from './faces';
import { land as plan } from './land';

import { readLand } from './scatter/survey';
import { TILE } from './world';

export interface Fault {
  readonly kind:
    'hole' | 'open' | 'thin' | 'ledge' | 'paint' | 'floats' | 'buried' | 'pokes' | 'overlaps';
  readonly what: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Metres; square metres for `open` and `thin`; a share up to 1 for `buried` and `overlaps`. */
  readonly size: number;
}

const out = join(process.cwd(), 'node_modules/.cache/map');
const kept = join(out, 'harvest.json');
const flag = (name: string) => process.argv.includes(`--${name}`);
const land = await readLand();
const rock = await readFaces();
const faults: Fault[] = [];
const round = (n: number) => Math.round(n * 100) / 100;
const report = (
  kind: Fault['kind'],
  what: string,
  [x, y, z]: readonly number[],
  size: number,
): void => {
  faults.push({
    kind,
    what,
    x: round(x ?? 0),
    y: round(y ?? 0),
    z: round(z ?? 0),
    size: round(size),
  });
};
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** Straight edges. Nature makes none along a line of the map, so the tool that made it did. */
function landFaults(): void {
  const tiles = new Set(plan.tiles.map(({ x, z }) => `${String(x)},${String(z)}`));
  const charted = (x: number, z: number) =>
    tiles.has(`${String(Math.floor(x / TILE))},${String(Math.floor(z / TILE))}`);
  const xs = plan.tiles.map(({ x }) => x * TILE),
    zs = plan.tiles.map(({ z }) => z * TILE);
  const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  const wide = Math.max(...xs) + TILE - x0,
    deep = Math.max(...zs) + TILE - z0;
  const high = new Float32Array(wide * deep).fill(NaN);
  const made: string[] = new Array<string>(wide * deep).fill('');
  for (let k = 0; k < deep; k++)
    for (let i = 0; i < wide; i++) {
      const x = x0 + i + 0.5,
        z = z0 + k + 0.5;
      if (!charted(x, z)) continue;
      const here = land.groundAt(x, z);
      if (here) {
        high[k * wide + i] = here.y;
        made[k * wide + i] = here.kind;
      } else if ([-3, 3].every((d) => charted(x + d, z) && charted(x, z + d)))
        report('hole', 'no ground', [x, 0, z], 1);
    }
  // A roof or a wall-top like paper. Every rim is thin at its very edge, so it takes a few metres of it.
  const slight = new Set<number>(),
    torn = new Set<number>();
  for (let k = 0; k < deep; k++)
    for (let i = 0; i < wide; i++) {
      const levels = rock.column(x0 + i + 0.5, z0 + k + 0.5);
      // From the top down it is always a floor, then the roof under it, then a floor again.
      // Two alike in a row are a fold. Where they all but touch, simplifying made it and nobody sees it.
      if (
        levels.some(({ y, up }, n) => up === levels[n - 1]?.up && (levels[n - 1]?.y ?? y) - y > 0.3)
      )
        torn.add(k * wide + i);
      const under = (n: number) => levels[n + 1];
      if (
        levels.some(({ y, up }, n) => up && under(n)?.up === false && y - (under(n)?.y ?? 0) < 0.5)
      )
        slight.add(k * wide + i);
    }
  const patches = (cells: Set<number>, least: number, kind: Fault['kind'], what: string) => {
    for (const first of cells) {
      const patch = [first];
      cells.delete(first);
      for (const cell of patch)
        for (const next of [cell - 1, cell + 1, cell - wide, cell + wide])
          if (cells.delete(next)) patch.push(next);
      if (patch.length < least) continue;
      const n = patch[patch.length >> 1] ?? first;
      const [x, z] = [x0 + (n % wide) + 0.5, z0 + Math.floor(n / wide) + 0.5];
      report(kind, what, [x, rock.column(x, z)[0]?.y ?? 0, z], patch.length);
    }
  };
  patches(torn, 2, 'open', 'two floors or two roofs with nothing between them');
  patches(slight, 6, 'thin', 'rock under half a metre thick');
  /** In here the land was cut square on purpose, for what is built there. */
  const [west, north, east, south] = [150, -90, 512, 336];
  const city = (x: number, z: number) => x > west && x < east && z > north && z < south;
  const LONG = 24;
  for (const across of [true, false]) {
    const lines = across ? wide : deep,
      length = across ? deep : wide;
    const cell = (line: number, n: number) => (across ? n * wide + line : line * wide + n);
    for (let line = 3; line < lines - 3; line++)
      for (let from = 0; from + LONG <= length; from += LONG) {
        const steps: number[] = [],
          beside: number[] = [];
        for (let n = from; n < from + LONG; n++) {
          const y = (d: number) => high[cell(line + d, n)] ?? NaN;
          const step = y(0) - y(-1);
          if (Number.isNaN(step)) continue;
          steps.push(step);
          beside.push(Math.max(Math.abs(y(-1) - y(-3)), Math.abs(y(2) - y(0))) / 2);
        }
        if (steps.length < LONG * 0.8) continue;
        const n = from + LONG / 2;
        const [x, z] = across ? [x0 + line, z0 + n] : [x0 + n, z0 + line];
        const y = high[cell(line, n)] ?? 0;
        const drop = Math.abs(middle(steps));
        // A cliff climbs over some metres. A cut in the map is all in one, with calm ground beside it.
        const same = steps.filter((s) => Math.sign(s) === Math.sign(middle([...steps]))).length;
        if (!city(x, z) && drop > 0.6 && same > steps.length * 0.9 && drop > 4 * middle(beside))
          report(
            'ledge',
            across ? 'straight, north to south' : 'straight, west to east',
            [x, y, z],
            drop,
          );
      }
    const WINDOW = 48,
      BAND = 3;
    for (let from = 0; from + WINDOW <= length; from += WINDOW) {
      let best = 0,
        where = 0,
        kinds = '';
      for (let line = BAND + 1; line < lines - BAND - 1; line++) {
        const most = (d: number): [string, number] => {
          const count = new Map<string, number>();
          for (let n = from; n < from + WINDOW; n++) {
            const kind = made[cell(line + d, n)] ?? '';
            if (kind) count.set(kind, (count.get(kind) ?? 0) + 1);
          }
          return [...count].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        };
        const [[one, a], [other, b]] = [most(-BAND), most(BAND)];
        const much = Math.min(a, b) / WINDOW;
        if (one === other || much < 0.85) continue;
        if (much > best) [best, where, kinds] = [much, line, `${one} and ${other}`];
      }
      if (!best) continue;
      const n = from + WINDOW / 2;
      const [x, z] = across ? [x0 + where, z0 + n] : [x0 + n, z0 + where];
      if (city(x, z)) continue;
      report(
        'paint',
        `${kinds} meet in a straight line`,
        [x, high[cell(where, n)] ?? 0, z],
        WINDOW,
      );
    }
  }
}

/** Metres of rock over this point if it is inside, below zero for the air under it, and NaN off the map. */
function depth(x: number, y: number, z: number): number {
  const faces = rock.column(x, z);
  if (!faces.length) return NaN;
  let above: Level | null = null;
  for (const face of faces) {
    if (face.y <= y) return above?.up ? above.y - y : face.y - y;
    above = face;
  }
  return above?.up ? above.y - y : -Infinity;
}
/** There is rock within reach of here, to any side or overhead. */
const beside = (x: number, y: number, z: number, reach: number) =>
  SIDES.some(([dx, dy, dz]) => depth(x + dx * reach, y + dy * reach, z + dz * reach) > 0);
const CLINGS = /hang|wall|roof/;
const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
] as const;

const BIN = 2;
const bin = (x: number, z: number) =>
  (Math.floor(z / BIN) + 4096) * 16384 + Math.floor(x / BIN) + 4096;

function placed(
  m: readonly number[],
  points: readonly number[],
  n: number,
): [number, number, number] {
  const [x, y, z] = [points[3 * n] ?? 0, points[3 * n + 1] ?? 0, points[3 * n + 2] ?? 0];
  const row = (r: number) =>
    (m[r] ?? 0) * x + (m[4 + r] ?? 0) * y + (m[8 + r] ?? 0) * z + (m[12 + r] ?? 0);
  return [row(0), row(1), row(2)];
}

/** Up to `most` corners, spread over the shape, and always the lowest and the highest. */
const picks = new Map<string, number[]>();
function pick(shape: Shape, id: number, most: number): number[] {
  const key = `${String(id)}:${String(most)}`;
  const known = picks.get(key);
  if (known) return known;
  const used = [...new Set(shape.faces)];
  const by = [...used].sort(
    (a, b) => (shape.points[3 * a + 1] ?? 0) - (shape.points[3 * b + 1] ?? 0),
  );
  const step = Math.max(1, Math.floor(used.length / most));
  const list = [
    ...new Set([...by.slice(0, 12), ...by.slice(-3), ...used.filter((_, i) => i % step === 0)]),
  ];
  picks.set(key, list);
  return list;
}

/** What is on the wing, hangs in the air on purpose, or lies on the far side of the sky. */
const SKIP =
  /^stir-|^far-|^city-(roots|glass-weed|prism|needle|inlay)|inlays|^fracture-(stone|vane)-\d|^hollow-(heart|lattice|lens|leaf|hand|threads)|^expanse-gate-ring/;
/** Built in one piece over a whole place, so it is ground for other things and is not judged itself. */
const BUILT =
  /^(city-(viaduct|courts|archive|observatory|quay|posts|stands|collar|slider|well|crest|shutter)|collar|lower-gallery|lookout|conduit|shelf-|basin-(stones|mechanism|dish)|habitat|expanse-|fracture-|hollow-)/;

function thingFaults({ shapes, things }: Harvest): void {
  const built = new Faces();
  const big: { thing: Stood; id: number; name: string; box: number[]; back: number[] }[] = [];
  const near = new Map<number, number[]>();
  things.forEach((thing) => {
    const shape = shapes[thing.shape];
    if (!shape?.points.length) return;
    if (!BUILT.test(thing.name)) return;
    const { points, faces } = shape;
    const corner = (n: number) => placed(thing.pose, points, faces[n] ?? 0);
    for (let n = 0; n + 2 < faces.length; n += 3)
      built.add(corner(n), corner(n + 1), corner(n + 2));
  });
  // Several drawings make up one wreck. They are judged as one thing.
  const wholes = new Map<string, { thing: Stood; id: number }[]>();
  things.forEach((thing, id) => {
    if (BUILT.test(thing.name) || !shapes[thing.shape]?.points.length) return;
    const whole = /^slv_[^/]*/.exec(thing.name)?.[0] ?? `${thing.name}#${String(id)}`;
    const list = wholes.get(whole);
    if (list) list.push({ thing, id });
    else wholes.set(whole, [{ thing, id }]);
  });
  for (const parts of wholes.values()) {
    const first = parts[0];
    if (!first) continue;
    const { thing } = first;
    const scenery = thing.name.startsWith('scenery-');
    if (SKIP.test(thing.name)) continue;
    const name = /^slv_[^/]*/.exec(thing.name)?.[0] ?? thing.name.replace(/\/Mesh$/, '');
    const corners = parts.flatMap(({ thing: { pose, shape: id } }) => {
      const shape = shapes[id];
      return shape
        ? pick(shape, id, scenery ? 10 : 60).map((n) => placed(pose, shape.points, n))
        : [];
    });
    let [low, high, wide] = [Infinity, -Infinity, 0];
    const [ox, , oz] = [thing.pose[12] ?? 0, 0, thing.pose[14] ?? 0];
    for (const [x, y, z] of corners) {
      low = Math.min(low, y);
      high = Math.max(high, y);
      wide = Math.max(wide, Math.hypot(x - ox, z - oz));
    }
    const tall = high - low;
    // Blades and crumbs. Nobody will ever see one of these stand wrong.
    if (Math.max(tall, wide) < 0.45 || thing.stance === 'afloat') continue;
    const middleOf: [number, number, number] = [ox, (low + high) / 2, oz];
    let gap = Infinity,
      inside = 0,
      known = 0;
    for (const [x, y, z] of corners) {
      const d = depth(x, y, z);
      if (Number.isNaN(d)) continue;
      known++;
      if (d > 0) {
        inside++;
        gap = Math.min(gap, 0);
      } else gap = Math.min(gap, -d);
    }
    if (!known) continue;
    if (!scenery && inside / known > 0.9) report('buried', name, middleOf, inside / known);
    // What grows on a cliff has rock beside it and not under it.
    if (
      gap > 0.12 &&
      corners.some(([x, y, z]) => beside(x, y, z, CLINGS.test(thing.stance) ? 0.6 : 0.25))
    )
      gap = 0;
    if (gap > 0.12) {
      // Not on the land. It may stand on something that was built.
      for (const [x, y, z] of corners)
        for (const level of built.column(x, z)) gap = Math.min(gap, Math.abs(y - level.y));
      if (gap > 0.12) report('floats', name, [ox, low, oz], gap === Infinity ? 99 : gap);
    }
    // A floor or a wall that somebody built goes through the middle of it.
    const root = Math.min(
      ...corners.filter(([x, , z]) => Math.hypot(x - ox, z - oz) < 0.6).map(([, y]) => y),
      thing.pose[13] ?? 0,
    );
    const through = built
      .column(ox, oz)
      .map(({ y }) => y)
      .filter((y) => y > root + 0.15 && y < high - 0.1);
    if (through.length) report('pokes', name, middleOf, Math.max(...through) - root);
    if (tall > 0.7 || wide > 0.7 || !scenery) {
      const spot = big.length;
      big.push({
        thing,
        id: first.id,
        name,
        box: [ox - wide, low, oz - wide, ox + wide, high, oz + wide],
        back: [],
      });
      const key = bin(ox, oz);
      const list = near.get(key);
      if (list) list.push(spot);
      else near.set(key, [spot]);
    }
  }
  overlaps(shapes, big, near);
}

/** Solid things that share the same space. Leaves may cross, but stone, ore and wrecks may not. */
function overlaps(
  shapes: readonly Shape[],
  big: readonly { thing: Stood; name: string; box: number[] }[],
  near: ReadonlyMap<number, number[]>,
): void {
  const SOLID =
    /boulder|rubble|columns|ledges|log|tables|chimneys|spires|parasol|weeper|pipes|barrel|^deposit|^slv_/;
  const PLACED = /^deposit|^slv_/;
  const bounds = new Map<number, number[]>();
  const boundsOf = (id: number) => {
    const known = bounds.get(id);
    if (known) return known;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    shapes[id]?.points.forEach((v, i) => {
      b[i % 3] = Math.min(b[i % 3] ?? v, v);
      b[(i % 3) + 3] = Math.max(b[(i % 3) + 3] ?? v, v);
    });
    bounds.set(id, b);
    return b;
  };
  /** Share of the corners of one that lie well inside the middle of the other. */
  const shared = (a: Stood, b: Stood): number => {
    const shape = shapes[a.shape];
    if (!shape) return 0;
    const m = b.pose;
    const [p, q, r] = [0, 4, 8].map((c) => [m[c] ?? 0, m[c + 1] ?? 0, m[c + 2] ?? 0]);
    if (!p || !q || !r) return 0;
    const box = boundsOf(b.shape);
    const list = pick(shape, a.shape, 60);
    let within = 0;
    for (const n of list) {
      const [x, y, z] = placed(a.pose, shape.points, n);
      const d = [x - (m[12] ?? 0), y - (m[13] ?? 0), z - (m[14] ?? 0)];
      const own = [p, q, r].map(
        (axis) =>
          axis.reduce((sum, v, i) => sum + v * (d[i] ?? 0), 0) /
          (axis.reduce((sum, v) => sum + v * v, 0) || 1),
      );
      if (
        own.every((v, i) => {
          const [low, high] = [box[i] ?? 0, box[i + 3] ?? 0];
          return Math.abs(v - (low + high) / 2) < (high - low) * 0.36;
        })
      )
        within++;
    }
    return within / list.length;
  };
  /** Two drawings of one thing, such as a stem and its light. */
  const same = (a: Stood, b: Stood) =>
    [12, 13, 14].every((i) => Math.abs((a.pose[i] ?? 0) - (b.pose[i] ?? 0)) < 0.3);
  big.forEach((a, n) => {
    if (!PLACED.test(a.name)) return;
    const [x, , z] = a.box.slice(0, 3).map((v, i) => (v + (a.box[i + 3] ?? 0)) / 2) as [
      number,
      number,
      number,
    ];
    let worst = 0,
      by = '';
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++)
        for (const m of near.get(bin(x + dx * BIN, z + dz * BIN)) ?? []) {
          const b = big[m];
          if (!b || m === n || b.name === a.name || same(a.thing, b.thing) || !SOLID.test(b.name))
            continue;
          if (
            a.box
              .slice(0, 3)
              .some((v, i) => v > (b.box[i + 3] ?? 0) || (a.box[i + 3] ?? 0) < (b.box[i] ?? 0))
          )
            continue;
          const much = Math.max(shared(a.thing, b.thing), shared(b.thing, a.thing));
          if (much > worst) [worst, by] = [much, b.name];
        }
    if (worst > 0.25) report('overlaps', `${a.name} and ${by}`, [x, a.box[1] ?? 0, z], worst);
  });
}

mkdirSync(out, { recursive: true });
landFaults();
if (!flag('land')) {
  const i = process.argv.indexOf('--game');
  if (i < 0 && !(flag('again') && existsSync(kept)))
    throw new Error('Say --land, or --game and the address of a running game');
  if (i >= 0) {
    console.log('Walking the game…');
    writeFileSync(kept, JSON.stringify(await harvest(land, process.argv[i + 1] ?? '')));
  }
  const found = JSON.parse(readFileSync(kept, 'utf8')) as Harvest;
  console.log(`${String(found.things.length)} things stand in the game`);
  thingFaults(found);
}
// Many things are drawn in two parts, and one report of each is enough.
const told = new Set<string>();
const once = faults.filter(({ kind, what, x, z }) => {
  const key = [kind, what, Math.round(x), Math.round(z)].join();
  return !told.has(key) && told.add(key);
});
once.sort((a, b) => a.kind.localeCompare(b.kind) || b.size - a.size);
writeFileSync(join(out, 'audit.json'), `[\n${once.map((f) => JSON.stringify(f)).join(',\n')}\n]\n`);

const counts = new Map<string, number>();
for (const { kind } of once) counts.set(kind, (counts.get(kind) ?? 0) + 1);
console.log([...counts].map(([kind, n]) => `${kind} ${String(n)}`).join(', ') || 'Nothing wrong');
