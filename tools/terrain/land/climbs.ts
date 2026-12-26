import { blocks, clamp, mix, noise, roll, rough, smooth } from '../noise';
import { boulder, face, smax, smin, type Paint, type Piece, type Step } from '../shapes';

/**
 * Ways that the land has by itself: a heap of what came off a wall, a bed that stands out of a cliff,
 * a dry gully. Somebody can walk along each, and nothing about them says that they were made for it.
 *
 * Only the middle line and its levels are written down. How wide it is, how the banks lie and what has
 * rolled down over it all follow from the rock on either side of it, and no two metres are the same.
 */

/** What a way is like beside one point of its middle line. */
interface Side {
  /** Metres from the middle that are still level. */
  wide: number;
  /** Metres that the bank has slid back at its foot, where there is rock beside it. */
  slump: number;
  /** Metres across for each metre down, where there is air beside it. */
  run: number;
  /** How far down it goes there. */
  drop: number;
  /** How far up the rock goes. */
  wall: number;
  /** Metres from the middle to where it leans on a wall, if there is one near. */
  lean: number;
}
interface Mark {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly half: number;
  readonly sides: readonly [Side, Side];
}

/** A line through every point without corners, in steps of about `pace` metres. */
function eased(points: readonly Step[], pace: number): Step[] {
  const out: Step[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const b = points[i],
      c = points[i + 1];
    if (!b || !c) continue;
    const a = points[i - 1] ?? b,
      e = points[i + 2] ?? c;
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[2] - b[2]) / pace));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const bend = (j: 0 | 2) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3);
      out.push([bend(0), mix(b[1], c[1], t), bend(2), mix(b[3], c[3], t)]);
    }
  }
  const last = points[points.length - 1];
  if (last) out.push([last[0], last[1], last[2], last[3]]);
  return out;
}

export interface Lie {
  /** Metres that the walls beside it lean back for a metre up. */
  readonly lean?: number;
  /** Metres that it runs out for a metre down, where the drop beside it is a deep one. */
  readonly run?: number;
  readonly wild?: number;
  /** Nothing over this is cut away. */
  readonly top?: number;
  /** How many stones lie on it, for every ten metres. */
  readonly stones?: number;
  /** How much wider than drawn it gets in places. */
  readonly loose?: number;
  /** The gap between it and the wall on this hand has been filled up: 1 where east is, going south. */
  readonly heaped?: 1 | -1;
  readonly paint?: Paint;
}

/** Metres from the middle line, and everything that goes with the nearest point of it. */
interface Near {
  readonly off: number;
  readonly floor: number;
  readonly wide: number;
  readonly slump: number;
  readonly run: number;
  readonly drop: number;
  readonly wall: number;
  readonly lean: number;
  /** Metres past either end of it. */
  readonly past: number;
}

/** `list` is all that has been made so far. Every way is fitted to what it finds there. */
export function climber(height: (x: number, z: number) => number, list: readonly Piece[]) {
  /** Below zero in rock, as the land is before this way goes through it. */
  const solid = (x: number, y: number, z: number): number => {
    let d = y - height(x, z);
    for (const { add, k, box, d: shape } of list) {
      if (x < box[0] || y < box[1] || z < box[2] || x > box[3] || y > box[4] || z > box[5])
        continue;
      const s = shape(x, y, z);
      d = add ? smin(d, s, k) : smax(d, -s, k);
    }
    return d;
  };

  function survey(points: readonly Step[], { run: given, loose = 1, heaped }: Lie): Mark[] {
    const line = eased(points, 1.6);
    // Where a face was asked for there is one, however low.
    const [run, sheer] = [given ?? 0.35, given !== undefined];
    const foot = Math.min(...points.map(([, y]) => y));
    const marks = line.map(([x, y, z, half], i): Mark => {
      // What slides down a slope spreads out at the bottom of it.
      const fan = 1 + 1.1 * loose * (1 - smooth(y - foot, 0, 5));
      const a = line[i - 1] ?? line[i] ?? [x, y, z, half],
        b = line[i + 1] ?? line[i] ?? [x, y, z, half];
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const [nx, nz] = [(b[2] - a[2]) / long, -(b[0] - a[0]) / long];
      const sides = ([1, -1] as const).map((hand): Side => {
        const [px, pz] = [x + hand * nx * (half + 2.2), z + hand * nz * (half + 2.2)];
        let [drop, wall] = [0, 0];
        if (solid(px, y + 0.6, pz) < 0)
          while (wall < 12 && solid(px, y + 1.1 + wall, pz) < 0) wall += 0.5;
        else while (drop < 30 && solid(px, y - drop, pz) > 0) drop += 0.5;
        // A gap between the way and the wall beside it has filled up with what came off that wall.
        let lean = 0;
        for (let out = half + 2.2; heaped === hand && !lean && out < half + 21; out += 0.8)
          if (solid(x + hand * nx * out, y + 2, z + hand * nz * out) < 0) lean = out + 1.5;
        // Broad where a bay of the wall has come down, narrow round every corner that has not.
        const bay = clamp(0.5 + 0.8 * noise(x / 10.5, 61 + 3 * hand, z / 10.5));
        const bite = noise(x / 4.3, 71 + 3 * hand, z / 4.3);
        const room = drop > 9 || wall > 6 ? 0.85 : 1.5;
        const wide = half * (0.78 + loose * room * bay * bay + 0.16 * bite) * (wall ? 1 : fan);
        // A deep drop is a face with beds in it. A small one is a heap that has slid.
        const heap = 1.15 + 0.5 * noise(x / 8, 81, z / 8) + 0.9 * (1 - smooth(drop, 1, 5));
        const cliff = run * (1 + 0.8 * noise(x / 12, 83, z / 12));
        return {
          wide: Math.max(0.95, wide),
          slump: wall < 3.5 ? 1.7 * wall + 0.6 : 0.5 + 1.8 * bay * bay,
          run: mix(heap, Math.max(0.05, cliff), smooth(drop, sheer ? 3 : 7, sheer ? 8 : 14)),
          drop: lean ? Math.min(drop, 4) : drop,
          wall,
          lean,
        };
      }) as [Side, Side];
      return { x, y, z, half, sides };
    });
    // Nothing changes from one step to the next.
    const even = (i: number, hand: 0 | 1, of: keyof Side) => {
      let [sum, much] = [0, 0];
      for (let k = -3; k <= 3; k++) {
        const side = marks[i + k]?.sides[hand];
        if (!side) continue;
        const share = 4 - Math.abs(k);
        sum += share * side[of];
        much += share;
      }
      return sum / much;
    };
    return marks.map((mark, i) => ({
      ...mark,
      sides: ([0, 1] as const).map((hand) => ({
        wide: even(i, hand, 'wide'),
        slump: even(i, hand, 'slump'),
        run: even(i, hand, 'run'),
        drop: even(i, hand, 'drop'),
        wall: even(i, hand, 'wall'),
        lean: even(i, hand, 'lean'),
      })) as [Side, Side],
    }));
  }

  function finder(marks: readonly Mark[]) {
    const find = (x: number, z: number): Near => {
      let least = Infinity,
        at = 0,
        t = 0,
        cross = 0,
        past = 0;
      for (let i = 0; i + 1 < marks.length; i++) {
        const a = marks[i],
          b = marks[i + 1];
        if (!a || !b) continue;
        const dx = b.x - a.x,
          dz = b.z - a.z;
        const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
        const u = clamp(along);
        const [ox, oz] = [x - a.x - u * dx, z - a.z - u * dz];
        const far = ox * ox + oz * oz;
        if (far >= least) continue;
        [least, at, t] = [far, i, u];
        const long = Math.hypot(dx, dz) || 1;
        // Which hand it lies to, from -1 to 1 so that the two sides run into each other.
        cross = ((x - a.x) * dz - (z - a.z) * dx) / long;
        past =
          i === 0 && along < 0
            ? -along * long
            : i === marks.length - 2 && along > 1
              ? (along - 1) * long
              : 0;
      }
      const a = marks[at],
        b = marks[at + 1];
      const off = Math.sqrt(least);
      const hand = smooth(cross, -0.9, 0.9);
      const of = (what: keyof Side) =>
        mix(
          mix(a?.sides[1][what] ?? 0, a?.sides[0][what] ?? 0, hand),
          mix(b?.sides[1][what] ?? 0, b?.sides[0][what] ?? 0, hand),
          t,
        );
      return {
        off,
        floor: mix(a?.y ?? 0, b?.y ?? 0, t),
        wide: of('wide'),
        slump: of('slump'),
        run: of('run'),
        drop: of('drop'),
        wall: of('wall'),
        lean: of('lean'),
        past,
      };
    };
    // The land asks for the same columns over and over, one layer after the other.
    const known = new Map<number, Near>();
    return (x: number, z: number): Near => {
      if (!Number.isInteger(x) || !Number.isInteger(z)) return find(x, z);
      const key = (x + 4096) * 8192 + z + 4096;
      let near = known.get(key);
      if (!near) known.set(key, (near = find(x, z)));
      return near;
    };
  }

  function bounds(marks: readonly Mark[], reach: number) {
    const xs = marks.map(({ x }) => x),
      zs = marks.map(({ z }) => z),
      ys = marks.map(({ y }) => y);
    return {
      x0: Math.min(...xs) - reach,
      x1: Math.max(...xs) + reach,
      z0: Math.min(...zs) - reach,
      z1: Math.max(...zs) + reach,
      low: Math.min(...ys),
      high: Math.max(...ys),
    };
  }

  /** Something that can be walked up or along, as [x, level, z, half its width]. */
  function climb(points: readonly Step[], lie: Lie = {}): Piece[] {
    const { lean = 0.3, wild = 0.7, top = 60, stones = 1, paint } = lie;
    const marks = survey(points, lie);
    const near = finder(marks);
    const most = Math.max(
      ...marks.flatMap(({ sides }) => sides.map(({ wide, lean }) => Math.max(wide, lean))),
    );
    const out = Math.max(
      ...marks.flatMap(({ sides }) => sides.map(({ run, drop }) => run * Math.min(drop, 30))),
    );
    /** It is never quite level. */
    const uneven = (x: number, z: number) =>
      0.2 * noise(x / 4.7, 4, z / 4.7) + 0.09 * noise(x / 1.9, 5, z / 1.9);
    /** The beds that it goes up over make steps in it: low ones in the middle, whole ones at its edge. */
    const stepped = (x: number, y: number, z: number, out: number) => {
      const high = 1.15;
      const part = (y + 0.7 * noise(x / 13, 7, z / 13)) / high;
      const much = 0.34 + 0.5 * smooth(out, 0.45, 1.1);
      const broken = smooth(out, 0.35, 1);
      return (
        y -
        ((much * high) / 6.283) * Math.sin(6.283 * part) +
        broken * (0.3 * rough(x / 2.9, 6, z / 2.9) + 0.55 * (0.5 - blocks(x / 3.4, 0.5, z / 2.7)))
      );
    };
    const heap = bounds(marks, most + out + 12);
    const cut = bounds(marks, most + 8 + Math.max(0, lean) * 26);
    const pieces: Piece[] = [
      {
        add: true,
        k: 1.8,
        box: [heap.x0, heap.low - 34, heap.z0, heap.x1, heap.high + 2, heap.z1],
        ...(paint && { paint }),
        d(x, y, z) {
          const { off, floor, wide, run, drop, lean: against, past } = near(x, z);
          const u = off - Math.max(wide, against);
          const level =
            stepped(x, floor, z, off / wide) +
            uneven(x, z) -
            0.32 * past +
            // It goes up a little towards a wall, and down a little towards the open.
            (against > wide ? 0.16 : -0.1) * Math.max(0, off - 0.6 * wide);
          const down = Math.max(0, level - y);
          const cliff = smooth(drop, 6, 13);
          let side = (u - 0.3 - run * down) / Math.sqrt(1 + run * run);
          if (Math.abs(side) < 6)
            side +=
              cliff *
                smooth(down, 0.2, 2.4) *
                (wild * face(x, y, z) + 1.5 * noise(x / 9, y / 15, z / 9)) +
              (1 - cliff) * 0.7 * rough(x / 4.4, y / 4.4, z / 4.4);
          // It ends where the ground was found, and does not follow a slope down for ever.
          side += 1.4 * Math.max(0, u - run * drop - 3);
          return Math.max(smax(side, y - level, 1.7), floor - 32 - y);
        },
      },
      {
        add: false,
        k: 1.1,
        box: [cut.x0, cut.low - 2, cut.z0, cut.x1, top, cut.z1],
        ...(paint && { paint }),
        d(x, y, z) {
          const { off, floor, wide, slump, past } = near(x, z);
          const level = stepped(x, floor, z, off / wide) + uneven(x, z) + 0.24 * past;
          const up = Math.max(0, y - level);
          const u = off - wide;
          // What came down lies at the foot of the wall, steep over the middle and flat at the edge.
          const back = slump * (1 - Math.exp(-up / 1.3)) + lean * up;
          let wall = (u - back) / Math.sqrt(1 + (lean + 0.5) ** 2);
          if (Math.abs(wall) < 6)
            wall +=
              wild * smooth(up, 0.6, 3) * face(x, y, z) + 0.45 * rough(x / 4.1, y / 4.1, z / 4.1);
          return smax(wall, level - y, 1.4);
        },
      },
    ];
    // Stones have come to rest together, below the places that they came from.
    marks.forEach(({ x, y, z }, i) => {
      const heaped = smooth(noise(x / 9, 91, z / 9), -0.05, 0.4);
      if (i < 2 || i > marks.length - 3 || roll(i, Math.round(7 * x), 3) > 0.6 * stones * heaped)
        return;
      const hand = roll(i, Math.round(5 * z), 4) < 0.5 ? 0 : 1;
      const { wide = 0, run = 1, drop = 0 } = marks[i]?.sides[hand] ?? {};
      const before = marks[i - 1] ?? { x, z },
        after = marks[i + 1] ?? { x, z };
      const long = Math.hypot(after.x - before.x, after.z - before.z) || 1;
      const sign = hand ? -1 : 1;
      const size = 0.8 + 1.7 * roll(i, Math.round(3 * x), 5) ** 2.4;
      // Never in the way, and not on the edge of a deep drop, where it would have gone over.
      if (drop > 6 && run < 0.8) return;
      const far = wide + 0.35 * size + 1.4 * roll(i, Math.round(z), 6);
      const down = Math.max(0, far - wide - 0.3) / Math.max(0.6, run);
      pieces.push(
        boulder(
          [
            x + (sign * far * (after.z - before.z)) / long,
            y + 0.12 * size - (drop > 0.5 ? down : 0),
            z - (sign * far * (after.x - before.x)) / long,
          ],
          size,
          Math.round(13 * x + 7 * z),
        ),
      );
    });
    return pieces;
  }
  return climb;
}
