import type { Vec2, Vec3 } from '../../contracts';
import type { Cut, Mason } from './mason';

const { abs, cos, PI, sign, sin } = Math;

/** One outline of a turned piece. */
export interface Ring {
  /** Half as wide and half as deep as it is, and how high it lies. */
  readonly wide: number;
  readonly deep: number;
  readonly up: number;
  /** How far its middle has gone aside and forward. */
  readonly aside?: number;
  readonly on?: number;
  /** How much higher it lies at its far side than in its middle. */
  readonly tilt?: Vec2;
}

/**
 * One piece of stone or metal in the round, cut to a row of outlines from its foot to its crown.
 * `square` is 2 for ovals and more for those with flat sides. `place` takes across, up and forward.
 */
export function turned(
  m: Mason,
  place: (u: number, h: number, v: number) => Vec3,
  rings: readonly Ring[],
  colours: readonly number[],
  { square = 2.6, sides = 16, ...cut }: Cut & { square?: number; sides?: number } = {},
) {
  m.loft(
    rings.map(({ wide, deep, up, aside = 0, on = 0, tilt = [0, 0] }) =>
      Array.from({ length: sides }, (_, i) => {
        const a = ((i + 0.5) / sides) * 2 * PI;
        const [c, s] = [cos(a), sin(a)].map((t) => sign(t) * abs(t) ** (2 / square)) as [
          number,
          number,
        ];
        return place(aside + wide * c, up + tilt[0] * c + tilt[1] * s, on + deep * s);
      }),
    ),
    colours,
    cut,
  );
}
