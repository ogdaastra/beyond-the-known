/**
 * What a hand leaves where it lay. Only what pressed on the rock is in it: the pads of the fingers
 * with gaps at the joints, the ball, the heel, and next to nothing in the hollow of the palm.
 *
 * Millimetres from the middle of the palm: `u` towards the thumb and `v` along the fingers.
 */
export interface Pad {
  readonly from: readonly [u: number, v: number];
  readonly to: readonly [u: number, v: number];
  /** Half of its width, at either end. */
  readonly wide: readonly [number, number];
  /** How hard it pressed, from 0 to 1. */
  readonly press: number;
}
/** A finger of whoever plays, as their glove is built. */
export interface Digit {
  readonly at: readonly [x: number, y: number, z: number];
  readonly long: readonly [number, number, number];
  readonly stout: number;
  readonly fan: number;
}

/** Points of one picture, and the metres of rock that it covers. `rise` is how far up its middle is. */
export const TILE = { across: 64, up: 80, wide: 0.25, tall: 0.3125, rise: 0.055 } as const;

/** Millimetres round a hand that its warmth goes. */
const WARM = 18;

const { ceil, cos, max, min, sin, sqrt } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * One finger, from its first joint on. `bones` are their lengths as seen from in front, and `each`
 * says how wide and how hard every one of them lies there. The creases between them touch less.
 */
function along(
  u: number,
  v: number,
  turn: number,
  bones: readonly number[],
  each: (i: number) => readonly [wide: number, press: number],
): Pad[] {
  const [s, c] = [sin(turn), cos(turn)];
  let far = 0;
  return bones.flatMap((long, i) => {
    const [wide, press] = each(i);
    const last = i === bones.length - 1;
    const at = (t: number) => [u + s * (far + long * t), v + c * (far + long * t)] as const;
    const pads: Pad[] = [
      { from: at(i ? 0 : 0.3), to: at(last ? 0.76 : 1), wide: [wide, wide], press: 0.78 * press },
      {
        from: at(i ? 0.3 : 0.5),
        to: at(last ? 0.68 : 0.72),
        wide: [wide * 1.1, wide * 1.12],
        press: 0.86 * press,
      },
    ];
    far += long;
    return pads;
  });
}

/** How much a finger of the glove may bend for its shape to be kept, as the hands count it. */
export const BEND = { least: -0.05, most: 0.34 } as const;

/** The hand of whoever plays, with each finger as far bent as the rock under it asked for. */
export function ownPads(digits: readonly Digit[], bends: readonly number[]): Pad[] {
  const pads: Pad[] = digits.flatMap(({ at, long, stout, fan }, i) => {
    const bend = bends[i] ?? 0;
    const more = max(0, bend);
    // As the joints of the arm turn.
    let turned = 0;
    const seen = [1.36 * bend, 1.72 * more ** 0.94, more ** 1.25].map((turn, j) => {
      turned += turn;
      return (long[j] ?? 0) * cos(turned);
    });
    return along(at[1], -at[2], fan + (1.35 - i) * 0.115, seen, (j) =>
      j === 0
        ? [9.6 * stout, 0.68 - 1.7 * more]
        : j === 1
          ? [9 * stout, 0.84 - 1.2 * more]
          : [9.2 * stout, 1],
    );
  });
  const pad = (from: Pad['from'], to: Pad['to'], wide: Pad['wide'], press: number) => {
    pads.push({ from, to, wide, press });
  };
  // Under the fingers, on the side of the little finger, and the ball of the thumb.
  pad([-25, 25], [-8, 33], [14, 15], 0.7);
  pad([-8, 33], [28, 32], [15, 15.5], 0.76);
  pad([-28, 16], [-25, -18], [13, 18], 0.66);
  pad([-24, -18], [-16, -45], [19, 14], 0.84);
  pad([25, -6], [18, -28], [16, 22], 0.76);
  pad([18, -28], [10, -47], [21, 13], 0.72);
  // The hollow between them is not quite off the rock.
  pad([0, 18], [-2, -30], [36, 27], 0.52);
  // The thumb lies on its side, and less of it touches.
  pad([31, -4], [47, 13], [12, 9.5], 0.42);
  pad([49, 15], [66, 33], [9.5, 10], 0.62);
  pad([60, 27], [74, 41], [10.5, 9.6], 0.84);
  return pads;
}

/** The same small difference every time. */
export function lot(n: number, salt: number): number {
  const v = sin(n * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** How many of the old hands differ from each other. Which of these it is says nothing about whose. */
export const OLD = 10;
/**
 * One of theirs: a long palm, three fingers with a joint more than ours, and a thumb on either side,
 * so that a left one and a right one leave the same. Not every finger was put down each time.
 */
export function oldPads(n: number): Pad[] {
  const own = (salt: number, low: number, high: number) => mix(low, high, lot(n + 1, salt));
  const size = own(1, 0.94, 1.06);
  const pads: Pad[] = [];
  const pad = (from: Pad['from'], to: Pad['to'], wide: Pad['wide'], press: number) => {
    const at = ([u, v]: Pad['from']) => [u * size, v * size] as const;
    pads.push({ from: at(from), to: at(to), wide, press });
  };
  const fingers = [
    [-26, 32, -0.19],
    [0, 38, 0],
    [26, 32, 0.19],
  ] as const;
  for (const [i, [u, v, fan]] of fingers.entries()) {
    const long = [45, 35, 29, 24].map((bone) => bone * size * (i === 1 ? 1.06 : 1));
    const light = own(10 + i, 0, 1) < 0.16 ? 0.3 : 1;
    const turn = fan * own(3, 0.7, 1.5) + own(20 + i, -0.05, 0.05);
    pads.push(
      ...along(u * size, v * size, turn, long, (j) => [
        [13.6, 12.4, 11.4, 11][j] ?? 11,
        ([0.74, 0.8, 0.86, 1][j] ?? 0) * light * own(30 + 4 * i + j, 0.8, 1),
      ]),
    );
  }
  for (const side of [-1, 1]) {
    const press = own(40 + side, 0, 1) < 0.24 ? 0.25 : own(44 + side, 0.75, 1);
    const reach = own(48 + side, 0.9, 1.1);
    const heel = own(52 + side, 0.66, 0.84);
    pad([side * 25, 14], [side * 23, -24], [16, 19], 0.9 * heel);
    pad([side * 21, -24], [side * 12, -54], [20, 17], heel);
    pad([side * 24, -16], [side * 45 * reach, 0], [15, 11], 0.6 * press);
    pad([side * 45 * reach, 0], [side * 58 * reach, 16], [10.8, 10.4], 0.7 * press);
    pad([side * 56 * reach, 13], [side * 68 * reach, 30], [10.8, 10.2], 0.9 * press);
    pad([side * 25, 23], [0, 31], [15, 16], 0.76);
  }
  pad([0, 20], [0, -46], [38, 26], 0.6);
  return pads;
}

/**
 * Those pads as a picture, one byte a point. Round them the warmth of the hand went a little way
 * into what grows there, and that joins them into one.
 */
export function press(pads: readonly Pad[], scale: number, out: Uint8Array, offset = 0): void {
  const { across, up, wide, tall, rise } = TILE;
  const [much, warm] = [new Float32Array(across * up), new Float32Array(across * up)];
  /** Points to a millimetre of the hand, and the point that is its middle. */
  const [ku, kv] = [(across * scale) / (wide * 1000), (up * scale) / (tall * 1000)];
  const [mu, mv] = [across / 2 - 0.5, up / 2 - 0.5 - (up * rise) / tall];
  for (const {
    from,
    to,
    wide: [r0, r1],
    press,
  } of pads) {
    const [du, dv] = [to[0] - from[0], to[1] - from[1]];
    // Only as far round it as it reaches, or this would hold up a frame.
    const reach = max(r0, r1) + WARM + 2.5;
    const [i0, i1] = [min(from[0], to[0]) - reach, max(from[0], to[0]) + reach];
    const [j0, j1] = [min(from[1], to[1]) - reach, max(from[1], to[1]) + reach];
    // Nothing may touch the rim, or the next picture would show in this one.
    for (let j = max(1, ceil(j0 * kv + mv)); j <= min(up - 2, j1 * kv + mv); j++)
      for (let i = max(1, ceil(i0 * ku + mu)); i <= min(across - 2, i1 * ku + mu); i++) {
        const [x, y] = [(i - mu) / ku, (j - mv) / kv];
        // No edge of a hand is a straight one.
        const pu = x + 1.5 * sin(y * 0.11 + 1) + 0.9 * sin(y * 0.23 + x * 0.09) - from[0];
        const pv = y + 1.5 * sin(x * 0.12 + 2) + 0.9 * sin(x * 0.21 - y * 0.08) - from[1];
        const t = max(0, min(1, (pu * du + pv * dv) / (du * du + dv * dv || 1)));
        const far = sqrt((pu - du * t) ** 2 + (pv - dv * t) ** 2);
        const r = r0 + (r1 - r0) * t;
        if (far > r + WARM) continue;
        const k = j * across + i;
        // Flesh is round, and its middle is pressed hardest. What lies side by side runs together.
        much[k] = (much[k] ?? 0) + (press * max(0, 1 - (far / r) ** 2)) ** 3;
        warm[k] = max(warm[k] ?? 0, press * (1 - max(0, far - r) / WARM) ** 3);
      }
  }
  for (const [k, sum] of much.entries())
    out[offset + k] = 255 * min(1, 0.9 * Math.cbrt(sum) + 0.12 * (warm[k] ?? 0));
}
