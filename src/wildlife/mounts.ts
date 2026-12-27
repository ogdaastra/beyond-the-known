import {
  discoveryId,
  entityId,
  type CreatureDefinition,
  type Mount,
  type Vec3,
} from '../contracts';
import { flippers, girth, LENGTH, vents } from './bodies';
import type { Colossus } from './colossus';
import { SPACING as COLOSSUS_LINK } from './colossus';
import { LINK, WING } from './giant-bodies';
import { LINKS, SPACING as GREAT_LINK } from './great-body';
import type { GreatOne } from './great-one';
import type { Hoopback } from './hoopback';
import type { Overcast } from './overcast';
import type { Point } from './round';
import type { Underhill } from './underhill';

const { abs, cos, exp, floor, hypot, max, min, sin } = Math;

/** The same as in GLSL. */
const soften = (from: number, to: number, v: number): number => {
  const t = min(1, max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const cross = (a: Vec3, b: Vec3, out: Point): void => {
  const [x, y, z] = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  out[0] = x;
  out[1] = y;
  out[2] = z;
};
const level = (v: Point): void => {
  const long = max(1e-9, hypot(...v));
  for (const k of [0, 1, 2] as const) v[k] /= long;
};

/** Where the middle of a body that follows a line of joints is, and which way that goes: `follow` in skin.ts. */
class Line {
  readonly mid: Point = [0, 0, 0];
  readonly fore: Point = [0, 0, 1];
  readonly side: Point = [1, 0, 0];
  readonly top: Point = [0, 1, 0];
  /** The joint in front of the last point, and how far it is on the way to the next. */
  joint = 0;
  t = 0;

  constructor(
    private readonly spine: readonly Point[],
    private readonly spacing: number,
  ) {}

  at(z: number): void {
    const { spine, mid, fore, spacing } = this;
    const s = max(0, -z / spacing);
    const i = floor(s);
    const t = s - i;
    const joint = (n: number) => spine[min(spine.length - 1, max(0, n))] ?? mid;
    const [a, b, c, d] = [joint(i - 1), joint(i), joint(i + 1), joint(i + 2)];
    for (const k of [0, 1, 2] as const) {
      const [p, q, r] = [
        c[k] - a[k],
        2 * a[k] - 5 * b[k] + 4 * c[k] - d[k],
        3 * b[k] - a[k] - 3 * c[k] + d[k],
      ];
      mid[k] = 0.5 * (2 * b[k] + p * t + q * t * t + r * t * t * t);
      fore[k] = -(p + 2 * q * t + 3 * r * t * t);
    }
    level(fore);
    this.joint = i;
    this.t = t;
  }

  /** Its left side is level, however it goes. */
  upright(): void {
    const { fore, side, top } = this;
    side[0] = fore[2];
    side[1] = 0;
    side[2] = -fore[0];
    level(side);
    cross(fore, side, top);
  }

  put(x: number, y: number, ahead: number, out: Point): void {
    const { mid, side, top, fore } = this;
    for (const k of [0, 1, 2] as const)
      out[k] = mid[k] + side[k] * x + top[k] * y + fore[k] * ahead;
  }
}

/** How far down a wing pushes: `skinDown` in skin.ts, whose x this is. */
const down = (beat: number): number => cos(beat + 0.5 * (1 - cos(beat)));
const back = (beat: number): number => max(0, -sin(beat + 0.5 * (1 - cos(beat))));

type Skin = Mount['skin'];
type Kin = Pick<CreatureDefinition, 'id' | 'scanDiscovery'>;
const known = ({ id, scanDiscovery }: Kin) => ({
  kind: entityId(id),
  find: scanDiscovery ? discoveryId(scanDiscovery) : null,
});

/*
 * Each of these does in numbers what the graphics card does with the skin of that animal, so that a
 * hand on it stays there. `tests/e2e/mounts.spec.ts` holds the two against each other. Change them together.
 */

/** How far it is lifted there by the stroke of its tail, and by its nod. */
const colossusRises = (beat: number, z: number): number => {
  const tail = min(1.05, max(0, (-z - 9) / 26));
  return (
    1.15 * tail * tail * sin(beat * 0.5 + z * 0.1) + 0.14 * soften(-9, 0, z) * sin(beat * 0.5 + 0.6)
  );
};

/** The shortest way off one of its flippers, for something at that place on its body at rest. */
function offFlipper(beat: number, x: number, y: number, z: number, room: number, out: Point) {
  const out1 = abs(x);
  for (const one of flippers) {
    if (z > one.z + 2 + room || z < one.z - 5 - room) continue;
    const row = beat - 0.6 * one.beat + 0.1 * z;
    const lean = 0.2 * down(row) - 0.08;
    const more = 0.68 * down(row - 0.9) - 0.2 - lean;
    // `skinWing`, the other way round: how far out on the flipper that is.
    const from = 2.05 - 0.8 * soften(12, 22, -z);
    let [along, middle] = [0, lean];
    for (let i = 0; i < 3; i++) {
      const far = max(0, out1 - from) / cos(middle);
      along = (from + far - 0.8 * one.half) / (0.2 * one.half + one.long);
      middle = lean + 0.5 * more * min(1, max(0, along));
    }
    const t = min(1, max(0, along));
    const beyond = (along - 1) * one.long;
    const high =
      -0.7 +
      (max(0, out1 - from) * sin(middle)) / cos(middle) +
      (0.5 * sin(t * Math.PI * 0.5) - 0.45 * t) * cos(lean + more * t);
    const swept = z - t * (0.75 * back(row) - 0.3 - 0.35 * down(row));
    const thick = 0.28 * (1 - 0.6 * t) + room;
    const ways: readonly (readonly [axis: 0 | 1 | 2, metres: number, sign: number])[] = [
      [1, thick - abs(y - high), y < high ? -1 : 1],
      [2, one.z + 1.5 - 4.4 * t + room - swept, 1],
      [2, swept - (one.z - 1.5 - 2 * t - room), -1],
      [0, room - beyond, x < 0 ? -1 : 1],
    ];
    const least = ways.reduce((a, b) => (b[1] < a[1] ? b : a));
    if (least[1] <= 0) continue;
    out.fill(0);
    out[least[0]] = least[1] * least[2];
    return true;
  }
  return false;
}

/** The end of one of its flippers, on its body at rest: `pair` from its head back, and 1 or -1 for the side. */
export function flipperTip(beat: number, pair: number, side: 1 | -1, out: Point): void {
  const one = flippers[pair];
  if (!one) return;
  const row = beat - 0.6 * one.beat + 0.1 * one.z;
  const lean = 0.2 * down(row) - 0.08;
  const middle = lean + 0.5 * (0.68 * down(row - 0.9) - 0.2 - lean);
  out[0] = side * (2.05 - 0.8 * soften(12, 22, -one.z) + one.long * cos(middle));
  out[1] = -0.7 + one.long * sin(middle);
  out[2] = one.z - (0.75 * back(row) - 0.3 - 0.35 * down(row));
}

export function colossusMount(kin: Kin, one: Colossus, skin: Skin): Mount {
  const line = new Line(one.spine, COLOSSUS_LINK);
  /** From the middle of its body at `z` to a point, along its side, its back and its nose. */
  const local: Point = [0, 0, 0];
  const seen = (at: Vec3, z: number) => {
    line.at(z);
    line.upright();
    const { mid, side, top, fore } = line;
    const [x, y, w] = [at[0] - mid[0], at[1] - mid[1], at[2] - mid[2]];
    [side, top, fore].forEach((way, k) => (local[k] = x * way[0] + y * way[1] + w * way[2]));
  };
  return {
    ...known(kin),
    ...{ voices: ['giant_'], skin, back: { fore: -2.6, aft: -15, wide: 1.7 } },
    air: vents,
    get far() {
      return one.far;
    },
    get beat() {
      return one.beat;
    },
    place(x, y, z, out) {
      line.at(z);
      line.upright();
      line.put(x, y + colossusRises(one.beat, z), max(0, z), out);
    },
    fends(at, room, out) {
      let [least, z] = [Infinity, 0];
      one.spine.forEach((joint, i) => {
        const far = hypot(at[0] - joint[0], at[1] - joint[1], at[2] - joint[2]);
        if (far < least) [least, z] = [far, -i * COLOSSUS_LINK];
      });
      if (one.far === Infinity || least > 8 + room) return false;
      for (let i = 0; i < 3; i++) {
        seen(at, z);
        z = min(0, max(2 - LENGTH, z + local[2]));
      }
      seen(at, z);
      const y = local[1] - colossusRises(one.beat, z);
      const [half, high, low] = girth(z);
      const [wide, tall, long] = [half + room, (y < 0 ? -low : high) + room, 0.4 + room];
      const share = hypot(local[0] / wide, y / tall, local[2] / long);
      if (share < 1) {
        // Straight out from the middle of it, or up for whoever is right there.
        if (share < 0.05) [local[0], local[1], local[2]] = [0, tall, 0];
        else
          for (const k of [0, 1, 2] as const) local[k] = (k === 1 ? y : local[k]) * (1 / share - 1);
      } else if (!offFlipper(one.beat, local[0], y, z, room, local)) return false;
      const { side, top, fore } = line;
      for (const k of [0, 1, 2] as const)
        out[k] = side[k] * local[0] + top[k] * local[1] + fore[k] * local[2];
      return true;
    },
  };
}

export function greatMount(kin: Kin, one: GreatOne, skin: Skin): Mount {
  const line = new Line(one.spine, GREAT_LINK);
  const flank: Point = [1, 0, 0];
  return {
    ...known(kin),
    ...{ voices: ['great_', 'sounding_'], skin, back: { fore: -3, aft: -21, wide: 1.5 } },
    get far() {
      return one.mood === 'round' ? one.far : Infinity;
    },
    get beat() {
      return one.beat;
    },
    place(x, y, z, out) {
      line.at(z);
      const { side, top, fore, joint, t } = line;
      const of = (n: number) => one.sides[min(LINKS - 1, n)] ?? flank;
      const [a, b] = [of(joint), of(joint + 1)];
      for (const k of [0, 1, 2] as const) flank[k] = a[k] + (b[k] - a[k]) * t;
      cross(fore, flank, top);
      level(top);
      cross(top, fore, side);
      line.put(
        x + 0.35 * soften(26, 50, -z) * sin(one.beat * 0.37 + z * 0.11),
        y + 0.4 * soften(20, 50, -z) * sin(one.beat * 0.5 + z * 0.16),
        max(0, z),
        out,
      );
    },
  };
}

export function hoopbackMount(kin: Kin, one: Hoopback, skin: Skin): Mount {
  return {
    ...known(kin),
    ...{ voices: ['hoop_'], skin, back: { fore: 4.8, aft: 0.5, wide: 1.5 } },
    get far() {
      return one.far;
    },
    get beat() {
      return one.beat;
    },
    place(x, y, z, out) {
      const { position: p, nose: n } = one;
      const flat = max(1e-4, hypot(n[0], n[2]));
      out[0] = p[0] + (x * n[2] - y * n[0] * n[1]) / flat + z * n[0];
      out[1] = p[1] + y * flat + z * n[1];
      out[2] = p[2] + (-x * n[0] - y * n[2] * n[1]) / flat + z * n[2];
    },
  };
}

export function overcastMount(kin: Kin, one: Overcast, skin: Skin): Mount {
  const side: Point = [1, 0, 0];
  const top: Point = [0, 1, 0];
  return {
    ...known(kin),
    ...{ voices: ['over_'], skin, back: { fore: 2.1, aft: 0.2, wide: 2.6 } },
    get far() {
      return one.far;
    },
    get beat() {
      return one.beat;
    },
    place(x, y, z, out) {
      const { position: p, nose, beat, feeds } = one;
      cross(one.top, nose, side);
      level(side);
      cross(nose, side, top);
      // `skinWing`, out from the middle.
      const arm = abs(x) / WING;
      const root = 0.13 * down(beat) - 0.04 * feeds;
      const lean = root + (0.44 * down(beat - 1.5) - 0.06 * feeds - root) * arm;
      const part = 0.5 * (lean - root);
      const far = abs(x) * (1 - (part * part) / 6);
      const across = far * cos(root + part) - y * sin(lean);
      const up = far * sin(root + part) + y * cos(lean);
      const ahead = z + 0.9 * arm * arm * (0.35 - back(beat - 1.5));
      const aside = x < 0 ? -across : across;
      for (const k of [0, 1, 2] as const)
        out[k] = p[k] + side[k] * aside + top[k] * up + nose[k] * ahead;
    },
  };
}

export function underhillMount(kin: Kin, one: Underhill, skin: Skin): Mount {
  const line = new Line(one.spine, LINK);
  return {
    ...known(kin),
    ...{ voices: ['under_'], skin, back: { fore: -3.4, aft: -9, wide: 1.8 } },
    get far() {
      return one.far;
    },
    get beat() {
      return one.beat;
    },
    place(x, y, z, out) {
      line.at(z);
      line.upright();
      const lung = exp(-(((-z - 6.5) / 4.6) ** 2)) * one.breath;
      line.put(
        x * (1 + 0.07 * lung),
        y * (1 + (y > 0 ? 0.2 : 0.04) * lung) +
          one.wake * 0.45 * soften(9, 18, -z) * sin(one.beat * 0.9 + z * 0.25),
        max(0, z),
        out,
      );
    },
  };
}
