import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { CreatureDefinition, Vec3 } from '../../../src/contracts';
import { Round, type Point } from '../../../src/wildlife/round';
import { readTile } from '../../../src/world/terrain/decode';
import { Ground } from '../../../src/world/terrain/ground';

/**
 * Lays the longer rounds of the night bus, which it takes for somebody whose suit goes deeper. Each
 * begins with the waters that it swims through for everybody, and goes on past the richest places
 * that such a suit can reach. `npx tsx tools/terrain/scatter/voyages.ts`, then prettier.
 */

const root = join(import.meta.dirname, '../../..');
const { abs, cos, hypot, max, min, round, sin } = Math;

/** Metres to either side that the bed is looked at. */
const WIDE = 9;
/** What counts as the bed where the floor of the trench has fallen in. */
const HOLE = -340;
/** Metres that it goes up or down for each metre ahead. */
const STEEP = 0.72;
/** Metres that whoever is on its back is higher than its middle, and is left before their suit says anything. */
const SPARE = 10;
/** Metres between two marks. */
const EACH = 20;

/** `stop` is a place where it takes its time. Its height follows from the bed. */
/** `room` is how far its middle stays off the bed, in metres. */
type Way = readonly [x: number, z: number, stop?: 'stop'];
const out: readonly Way[] = [
  [-350, -170],
  [-392, -212],
];
const back: readonly Way[] = [
  [-150, -209],
  [-120, -212, 'stop'],
  [-99, -211],
  [-87, -197],
  [-68, -191],
];
/** Up out of the deep again, past what lies at the foot of the slope. */
const home: readonly Way[] = [
  [-150, -420, 'stop'],
  [-158, -384],
  [-108, -352],
  [-66, -320, 'stop'],
  [-98, -299],
  [-128, -286, 'stop'],
  [-164, -262],
  [-180, -232],
  ...back,
];
const voyages: readonly {
  readonly rated: number;
  readonly room: number;
  readonly ways: readonly Way[];
}[] = [
  {
    ...{ rated: 50, room: 5.2 },
    ways: [
      ...out,
      [-412, -250],
      [-392, -273, 'stop'],
      [-362, -283],
      [-337, -279, 'stop'],
      [-304, -275],
      [-278, -260, 'stop'],
      [-240, -243],
      [-208, -228, 'stop'],
      [-180, -214],
      ...back,
    ],
  },
  {
    ...{ rated: 140, room: 7.5 },
    ways: [
      ...out,
      [-412, -250],
      [-406, -300],
      [-430, -358, 'stop'],
      [-404, -390],
      [-352, -376, 'stop'],
      [-290, -372],
      [-230, -374],
      [-174, -376, 'stop'],
      [-132, -376],
      [-116, -402],
      ...home,
    ],
  },
  {
    ...{ rated: 330, room: 7.5 },
    ways: [
      ...out,
      [-412, -250],
      [-406, -300],
      [-422, -362],
      [-370, -396],
      [-300, -404],
      [-230, -401],
      [-172, -398],
      [-130, -389],
      [-64, -384, 'stop'],
      [-20, -390],
      [24, -397],
      [54, -411],
      [73, -438],
      [86, -470],
      [112, -500],
      [121, -556],
      [119, -606, 'stop'],
      [94, -668],
      [30, -694],
      [-24, -662, 'stop'],
      [-110, -668],
      [-200, -650],
      [-250, -606],
      [-256, -566, 'stop'],
      [-258, -510],
      [-206, -452],
      ...home,
    ],
  },
];

const ground = new Ground();
const tiles = join(root, 'public/streamed');
for (const file of readdirSync(tiles)) {
  const name = /^land_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
  if (!name) continue;
  const [i, k] = [
    Number(name[2]) * (name[1] === 'w' ? -1 : 1),
    Number(name[4]) * (name[3] === 'n' ? -1 : 1),
  ];
  ground.add(i, k, await readTile(gunzipSync(readFileSync(join(tiles, file))), false));
}
const bed = (x: number, z: number): number => {
  let high = ground.heightAt(x, z) ?? HOLE;
  for (let i = 0; i < 16; i++)
    for (const far of [WIDE, 0.5 * WIDE])
      high = max(
        high,
        ground.heightAt(x + far * sin(i * 0.3927), z + far * cos(i * 0.3927)) ?? HOLE,
      );
  return high;
};

const path = join(root, 'content/creatures/basin_strait_wanderer.json');
const kind = JSON.parse(readFileSync(path, 'utf8')) as Omit<CreatureDefinition, 'deeper'> & {
  deeper?: unknown;
};
const usual = kind.round ?? [];
/** The end of its usual round, and then the start of it. */
const shared: readonly Vec3[] = [...usual.slice(22), ...usual.slice(0, 11)];
const last = shared.length - 1;

kind.deeper = voyages.map(({ rated, room: clear, ways }) => {
  // Along the line of all these places, one mark every few metres.
  const line = new Round([
    ...shared.map(([x, , z]): Point => [x, 0, z]),
    ...ways.map(([x, z]): Point => [x, 0, z]),
  ]);
  const at: Point = [0, 0, 0];
  const many = round(line.length / 4);
  const spots = Array.from({ length: many }, (_, i) => {
    line.sample((i / many) * line.length, at);
    return { x: at[0], z: at[2] };
  });
  const near = (to: Vec3 | undefined) => {
    let [best, least] = [0, Infinity];
    spots.forEach(({ x, z }, i) => {
      const far = hypot(x - (to?.[0] ?? 0), z - (to?.[2] ?? 0));
      if (far < least) [best, least] = [i, far];
    });
    return best;
  };
  const until = near(shared[last]);
  const need = spots.map(({ x, z }, i) =>
    i <= until ? null : min(-3.4, max(-(rated - SPARE), bed(x, z) + clear)),
  );
  // Where everybody rides it stays as it is.
  const heights = shared.map(([, y], n) => [near(shared[n]), y] as const);
  for (let i = 0; i <= until; i++) {
    const n = max(
      0,
      heights.findIndex(([j]) => j >= i),
    );
    const [b, to] = heights[n] ?? [0, -5];
    const [a, from] = heights[max(0, n - 1)] ?? [0, to];
    need[i] = b > a ? from + ((to - from) * (i - a)) / (b - a) : to;
  }
  const step = line.length / many;
  const high = need.map((_, i) => {
    let most = -Infinity;
    for (let j = 0; j < many; j++) {
      const off = min(abs(i - j), many - abs(i - j)) * step;
      most = max(most, (need[j] ?? -5) - STEEP * max(0, off - 12));
    }
    return most;
  });
  const soft = high.map((y, i) => {
    if (i <= until) return y;
    let sum = 0;
    for (let k = -5; k <= 5; k++) sum += high[(i + k + many) % many] ?? y;
    return max(sum / 11, y - 1);
  });
  const skip = round(EACH / step);
  const marks: Vec3[] = [...shared];
  for (let i = until + skip; i < many - skip / 2; i += skip) {
    const { x, z } = spots[i] ?? { x: 0, z: 0 };
    marks.push([round(x), round(10 * (soft[i] ?? 0)) / 10, round(z)]);
  }
  const way = new Round(marks);
  let [tight, low, steep, was] = [Infinity, 0, 0, 0];
  let where = '';
  for (let s = 0; s < way.length; s += 2) {
    way.sample(s, at);
    const room = at[1] - bed(at[0], at[2]);
    if (room < tight && s > 330) {
      tight = room;
      where = at.map(round).join();
    }
    low = min(low, at[1]);
    if (s) steep = max(steep, abs(at[1] - was) / 2);
    was = at[1];
  }
  console.log(
    `${String(rated)}: ${way.length.toFixed(0)} m, down to ${low.toFixed(0)}, ${tight.toFixed(1)} m to spare at ${where}, slopes ${steep.toFixed(2)}`,
  );
  const stops = ways
    .filter(([, , stop]) => stop)
    .map(([x, z]): Vec3 => {
      const i = near([x, 0, z]);
      const y = soft[i] ?? 0;
      console.log(
        `  stop ${String(x)},${String(z)} at ${y.toFixed(0)}, bed ${(ground.heightAt(x, z) ?? HOLE).toFixed(0)}`,
      );
      return [x, round(y), z];
    });
  return { rated, round: marks, stops };
});
writeFileSync(path, `${JSON.stringify(kind, null, 2)}\n`);
