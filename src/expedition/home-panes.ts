import type { Vec3 } from '../contracts';
import type { Pane } from '../core/panes';
import { spin } from './habitat-shapes';
import type { Habitats, Home } from './habitats';

const { cos, PI, sin } = Math;
interface Glass {
  readonly at: Vec3;
  /** Radians about the upright from +X to the way that it faces. */
  readonly turn: number;
  readonly half: Pane['half'];
  readonly high?: boolean;
}

/** The round window in the cover of an opening that leads nowhere yet. */
const PORTHOLE = { in: 0.12, up: 1.38, half: 0.6 } as const;
const quarters = [0, 1, 2, 3].map((n) => (n * PI) / 2);
const around = (
  out: number,
  turn: number,
  up: number,
  half: Pane['half'],
  high = false,
): Glass => ({
  at: [cos(turn) * out, up, -sin(turn) * out],
  ...{ turn, half, high },
});

/** The glass that belongs to each kind of room, in its own frame. */
const own: Readonly<Record<string, readonly Glass[]>> = {
  // Its cut corners are glass from the dado up. Over the doors there is only a band of it.
  dome: quarters.flatMap((turn) => [
    around(3.04, turn + PI / 4, 1.74, [0.84, 1.02]),
    around(2.6, turn, 2.7, [1.4, 0.45], true),
  ]),
  // A bow of seven panes, taken as three.
  window: [
    { at: [1.14, 1.4, 0], turn: 0, half: [0.66, 0.94] },
    ...[-1, 1].map((side): Glass => ({
      at: [0.72, 1.4, side * 1.1],
      turn: -side * 0.86,
      half: [0.6, 0.94],
    })),
  ],
};

/** Every window of a home that has the sea behind it, or the weather, or `any` of the two. */
export function panesOf(
  habitats: Habitats,
  home: Home,
  behind: 'sea' | 'weather' | 'any' = 'sea',
): Pane[] {
  const panes: Pane[] = [];
  const add = (x: number, y: number, z: number, turn: number, rest: Omit<Pane, 'at' | 'out'>) => {
    const way = home.heading + turn;
    panes.push({ at: home.toWorld(x, y, z), out: [cos(way), -sin(way)], ...rest });
  };
  for (const piece of home.pieces) {
    if (!habitats.shape(piece).inside) continue;
    if (behind !== 'any' && piece.depth > 0 !== (behind === 'sea')) continue;
    const pose = habitats.pose(home, piece);
    for (const { at, turn, half, high } of own[habitats.module(piece.module).shape] ?? []) {
      const [x, z] = spin(at[0], at[2], pose.angle);
      const rest = { half, ...(high && { high }) };
      add(pose.x + x, pose.y + at[1], pose.z + z, pose.angle + turn, rest);
    }
    for (const port of habitats.ports(piece)) {
      if (habitats.beyond(home, port, piece.id)) continue;
      const turn = (port.side * PI) / 2;
      const [x, z] = spin(-PORTHOLE.in, 0, turn);
      const half = [PORTHOLE.half, PORTHOLE.half] as const;
      add(port.x + x, port.y + PORTHOLE.up, port.z + z, turn, { half, round: true });
    }
  }
  return panes;
}

/** Metres that a roof reaches past its walls. */
const EAVES = 0.15;
/** The edges of every roof that rain falls on, near a place. */
export function roofsOf(habitats: Habitats, [x, , z]: Vec3) {
  return habitats.homes
    .filter(({ origin }) => Math.hypot(origin[0] - x, origin[2] - z) < 60)
    .flatMap((home) =>
      home.pieces.flatMap((piece) => {
        const { inside, foot } = habitats.shape(piece);
        if (!inside || piece.depth > 0) return [];
        const pose = habitats.pose(home, piece);
        const under = (a: number, b: number): Vec3 => {
          const along = (t: number, from: number, to: number) =>
            (from + to) / 2 + t * ((to - from) / 2 + EAVES);
          const [dx, dz] = spin(along(a, foot.x0, foot.x1), along(b, foot.z0, foot.z1), pose.angle);
          return home.toWorld(pose.x + dx, pose.y, pose.z + dz);
        };
        return [{ at: home.toWorld(pose.x, pose.y, pose.z), under }];
      }),
    );
}
