import type { Vec2, Vec3 } from '../contracts';
import { HOARD } from '../core/hoard';
import { drowned, ledges, ribs, seat } from './basin/plan';
import { standing } from './descent/plan';
import { duct, pylons, splinters, vault } from './expanse/plan';
import * as red from './fracture/plan';
import * as under from './hollow/plan';
import { fallen, plumes, posts, streams } from './passages/plan';
import * as works from './shelf/plan';
import { LIP, mouth, outlet, post, rise, ways } from './sounding/plan';
import { footprints as passed } from './wayside/plan';
import { footprints } from './wrecks/plan';

/** Somewhere that has to stay clear. Its level counts, because there is land under the land. */
interface Clear {
  readonly at: Vec2;
  readonly y: number;
  readonly radius: number;
}
const { dish } = drowned;
const round = ([x, y, z]: Vec3, radius: number): Clear => ({ at: [x, z], y, radius });

/** Narrow ways that one large plant would close. */
function along(line: readonly Vec3[], radius: number): Clear[] {
  return line.flatMap((b, i) => {
    const a = line[i - 1];
    if (!a) return [round(b, radius)];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / (radius * 1.2)));
    return Array.from({ length: steps }, (_, k) => {
      const t = (k + 1) / steps;
      return round(
        [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
        radius,
      );
    });
  });
}

/** What was built in the bay and in the last three regions, the ways that lead to it, and what was laid up at sea. */
export const farPlaces: readonly Clear[] = [
  // Where the ribs in the bay come out of the sand, and as far as a table coral reaches.
  ...ribs.map(({ along: on, side, bed }) =>
    round([drowned.at[0] + side * 5.4, bed, drowned.at[2] + on], 2.1),
  ),
  round(seat.at, 2.2),
  // The two ends of the ledges beside the dish.
  ...[ledges.from - 0.05, ledges.to + 0.05].map((turn) =>
    round([dish[0] + 5.4 * Math.cos(turn), dish[1], dish[2] + 5.4 * Math.sin(turn)], 1.1),
  ),
  // The lower works: along the runners, round the pipes and the dish, before the shutter, and at the
  // feet of the blades.
  ...works.runners.flatMap(({ x, end }) =>
    along(
      [
        [x, -12, -171],
        [x, -12, -182],
        [x, -14, end],
      ],
      1.3,
    ),
  ),
  ...[-0.45, -0.15, 0.15, 0.45].map((turn) => {
    const [x, y, z] = works.pile.at;
    const far = works.pile.r + 0.4;
    return round([x + far * Math.cos(turn), y, z + far * Math.sin(turn)], 2);
  }),
  round(works.ladle, 6.2),
  ...[-6.5, -3.5, 0, 3.5, 6.5].map((on) =>
    round([works.gate[0] + on ** 2 / 19 + 0.6, works.gate[1], works.gate[2] + on], 2.2),
  ),
  ...works.blades.flatMap(({ x }) =>
    [-7, -4.5, 4.5, 7].map((on) => round([x, works.hollow.foot, works.hollow.at[2] + on], 1.6)),
  ),
  round(red.lip.at, 12.6),
  round(red.niche.at, 3.4),
  round(red.terrace.at, 8.4),
  round(red.landing.at, 5),
  round(red.antechamber.at, red.antechamber.r + 1),
  round(red.door.at, 4),
  round(red.tablets.runaway.at, 2.6),
  ...along(
    [
      [-246, 43, 432],
      [-226, 35, 444],
      [-204, 26, 454],
      [-176, 17, 455],
      [-148, 9.4, 459],
      [-124, 5, 462],
      [-104, 4.4, 460],
    ],
    1.9,
  ),
  ...along(
    [
      [-92, 4.4, 462],
      [-84, 2.4, 464],
      [-74, 0.4, 462],
      [-64, -1.6, 464],
    ],
    1.6,
  ),
  ...along(
    [
      [-92, 11, 512],
      [-104, 14.6, 520],
      [-122, 19, 526],
      [-140, 23, 522],
      [-158, 16, 527],
      [-174, 8, 527],
      [-190, 1.4, 524],
    ],
    1.8,
  ),
  ...along(
    [
      [48, 46, 452],
      [44, 44, 464],
      [44, 42.6, 480],
      [48, 42, 496],
    ],
    2,
  ),
  ...pylons.map(({ x, z, r }) => round([x, -300, z], r * 1.9)),
  round(vault.at, vault.long),
  round(duct.at, 5),
  ...splinters.map(([x, y, z, size]) => round([x, y, z], size * 1.3)),
  round(under.ring.at, under.ring.r + 1.5),
  round([under.balcony.at[0], under.balcony.at[1], under.balcony.at[2] - 3], 5),
  ...along(under.descent, 2.4),
  ...under.causeways.flatMap((line) => along(line, 2.6)),
  ...Object.values(under.gallery).map(({ at }) => round(at, 3)),
  // The two holes in the floor of the trench, and the ways between the rooms under it.
  round([mouth.x, LIP, mouth.z], mouth.lip + 4),
  round([outlet.x, LIP, outlet.z], outlet.r + 3),
  ...ways.flatMap((way) => way.map(([x, y, z, half]) => round([x, y, z], half))),
  ...rise.flatMap((pipe) => pipe.map(([x, y, z, r]) => round([x, y - r, z], r))),
  round(post.at, 7),
  // What was lost and has been put in order.
  round([HOARD.at[0], HOARD.y, HOARD.at[1]], HOARD.radius + 1.2),
  // The river under the land, with the hole that it goes in by, and what else leads on through the sea.
  ...streams.flatMap(({ line, under: covered }) =>
    covered
      ? along(
          line.map(([x, y, z, r]) => [x, y - r, z]),
          3.4,
        )
      : [],
  ),
  ...plumes.map(({ at, r }) => round(at, 1.4 * r + 1)),
  ...posts.map(({ at }) => round(at, 2.6)),
  ...fallen.flatMap(({ from, to }) => along([from, to], 1.6)),
  ...footprints,
  ...passed,
  ...standing,
];
