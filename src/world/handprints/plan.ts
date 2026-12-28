import type { Vec3, WorldService } from '../../contracts';
import { halls, type Room } from '../deep/halls';
import { crack, seam } from '../hollow/plan';
import { toTrail } from '../shallows/plan';
import { levelAt, within as sounded } from '../sounding/plan';
import { lot } from './shape';

const { abs, cos, hypot, PI, sin } = Math;

const rooms = halls.flatMap(({ rooms }): readonly Room[] => rooms);

/**
 * Whether the rock there keeps a hand. What grows on it as a thin film makes its own light wherever
 * something warm has lain, and it only lives where other things do that need no sun: in the caves
 * between the places near the shore and in the slope below them, in the halls under the slopes, in the hanging forest, and in
 * the damp crack that leads down to the great hall.
 */
export function keeps([x, y, z]: Vec3, world: Pick<WorldService, 'groundAt'>): boolean {
  if (inCrack([x, y, z])) return true;
  if (sounded([x, y, z])) return levelAt(y)?.id === 'wood';
  if (
    rooms.some(
      ([hx, hz, r, floor, roof]) => hypot(x - hx, z - hz) < r + 3 && y > floor - 1 && y < roof + 2,
    )
  )
    return true;
  if (y > -8 || y < -66 || toTrail(x, z) > 9) return false;
  const ground = world.groundAt?.(x, z, y);
  return !!ground && ground.open < 0.4 && y - ground.y < 9;
}

/** The last level stretch of it, from the foot of the path out to the light. */
const last = { x: seam.foot[0], from: 307, to: seam.foot[2] + 8, y: seam.foot[1] } as const;
function inCrack([x, y, z]: Vec3): boolean {
  if (abs(x - last.x) < 9 && z > last.from && z < last.to && abs(y - last.y) < 9) return true;
  if (y > seam.head[1] - 2 || y < seam.foot[1] - 2) return false;
  const [off, past] = crack(x, y, z);
  return abs(off) < 9 && past < 6;
}

/**
 * A hand of those who went down here long ago, as somebody would have put it out: from where, and
 * which way. The rock says where it came to lie.
 */
export interface Old {
  readonly from: Vec3;
  readonly way: Vec3;
  readonly shape: number;
  /** Radians that the fingers lean along the wall. */
  readonly lean: number;
  /** What is left of it, from 0 to 1. */
  readonly left: number;
}

/** Where the path in the crack turns back. The tool that cuts it goes by the same numbers. */
const TURNS = 6;
const turnAt = (i: number): Vec3 => {
  const { head, foot, half } = seam;
  const t = i / TURNS;
  const side = i === 0 || i === TURNS ? 0 : i % 2 ? 1 : -1;
  return [
    head[0] + (foot[0] - head[0]) * t + side * (half - 7),
    head[1] + (foot[1] - head[1]) * t,
    head[2] + (foot[2] - head[2]) * t + 3.4,
  ];
};
/** Metres from one of their steps with that hand to the next. */
const PACE = 1.94;
/**
 * Where the wall has stayed damp enough: on which flight, how far down it, and how many steps long.
 * They went in single file and in the same prints, and put their hands in the same places too, so
 * a thousand of them look like one.
 */
const damp = [
  [1, 34, 6],
  [2, 41, 9],
  [4, 22, 5],
  [4, 58, 7],
  [5, 17, 11],
] as const;
/** How high their hands were over the path. */
const HIGH = 1.74;

function walked(): Old[] {
  return damp.flatMap(([flight, start, steps], n) => {
    const [a, b] = [turnAt(flight - 1), turnAt(flight)];
    const long = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ahead = Math.sign(b[0] - a[0]);
    return Array.from({ length: steps }, (_, i): Old => {
      const t = (start + i * PACE) / long;
      const salt = n * 40 + i;
      // It dries out towards either end.
      const edge = sin((PI * (i + 0.7)) / (steps + 0.4));
      return {
        from: [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t + HIGH + 0.05 * (lot(salt, 5) - 0.5),
          a[2] + (b[2] - a[2]) * t,
        ],
        way: [0, 0, 1],
        shape: salt,
        // Fingers lie ahead on a wall that somebody walks along.
        lean: -ahead * (0.42 + 0.16 * (lot(salt, 6) - 0.5)),
        left: 0.22 + 0.42 * edge * lot(salt, 7) + 0.2 * edge,
      };
    });
  });
}

/**
 * At the foot of it the path turns to the light, and there the wall is right before whoever comes
 * down. Everybody put a hand on it once more.
 */
function parted(): Old[] {
  const { foot } = seam;
  const hands: { u: number; v: number }[] = [];
  const all: Old[] = [];
  for (let n = 0; n < 900 && all.length < 104; n++) {
    // Thickest where they came to it, and thinning out along the wall and up and down.
    const spread = (salt: number) => lot(n, salt) + lot(n, salt + 1) + lot(n, salt + 2) - 1.5;
    const u = 2 * spread(11);
    const v = 0.58 * spread(17);
    // Nobody could see a hand under another one, and they left each other room.
    if (hands.some((one) => hypot((one.u - u) / 0.115, (one.v - v) / 0.15) < 1)) continue;
    hands.push({ u, v });
    all.push({
      from: [foot[0], foot[1] + 1.8 + v, foot[2] + 3.4 + u],
      way: [-1, 0, 0],
      shape: 300 + n,
      lean: 0.5 * spread(23),
      left: 0.16 + 0.8 * lot(n, 29) ** 2.2,
    });
  }
  return all;
}

export const old: readonly Old[] = [...walked(), ...parted()];
/** The middle of all that, and how far any of it is from there. */
export const around = { at: [seam.foot[0], -96, 366] as Vec3, r: 130 } as const;
export const leaned = (rise: Vec3, aside: Vec3, lean: number): Vec3 =>
  [0, 1, 2].map((i) => (rise[i] ?? 0) * cos(lean) + (aside[i] ?? 0) * sin(lean)) as unknown as Vec3;
