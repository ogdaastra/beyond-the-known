import type { Vec3 } from '../contracts';
import { Mason, stone, tone, type CityServices } from './city/mason';
import { relief } from './city/relief';
import { put } from './city/stands';
import { marks, type Mark } from './marks';

const { atan2, cos, PI, sin } = Math;
const wet = { deep: 0x1f3b49, mass: 0x2f5463, face: 0x3f6d78 } as const;

/** Both pictures look towards the middle of the bench. */
const inward = ([x, , z]: Vec3) => atan2(-x, -224 - z);

/** Two courses of stone, and between them a band of metal that nothing has settled on. */
function seam(m: Mason) {
  const at: Vec3 = [-16, -15, -192];
  const turn = 0.35;
  for (let i = 0; i < 4; i++) {
    const u = -2.4 + i * 1.6;
    m.block(put(at, turn, u, 0.3, 0), [0.785, 0.55, 0.62], i % 2 ? wet.mass : wet.deep, { turn });
    m.block(put(at, turn, u, 1.65, 0), [0.785, 0.42, 0.56], i % 2 ? wet.face : wet.mass, { turn });
  }
  m.block(put(at, turn, 0, 1.04, 0), [3.24, 0.21, 0.66], tone.bright, { turn, bevel: 0.03 });
}

/** Chevrons that point down, and two bands of waves: broad below, and narrow above. */
function waves(m: Mason) {
  const at: Vec3 = [14, -24, -218];
  relief(m, at, inward(at), { wide: 3, high: 2.5, stone: wet.mass }, ({ line, wave }) => {
    for (const u of [-0.9, 0, 0.9])
      for (const v of [-0.78, -0.95])
        line([
          [u - 0.24, v + 0.16],
          [u, v],
          [u + 0.24, v + 0.16],
        ]);
    for (const v of [-0.3, 0]) wave(-1.25, 1.25, (u) => v + 0.12 * sin(u * 5));
    for (const v of [0.36, 0.5, 0.64]) wave(-1.25, 1.25, (u) => v + 0.035 * sin(u * 16), tone.pale);
    line(
      [
        [-1.25, 0.86],
        [1.25, 0.86],
      ],
      tone.pale,
    );
  });
}

/** A line straight down, and arcs that leave it on both sides. */
function branches(m: Mason) {
  const at: Vec3 = [24, -20.67, -214];
  relief(m, at, inward(at), { wide: 2.8, high: 2.7, stone: wet.deep }, ({ line }) => {
    line(
      [
        [0, 1.1],
        [0, -1.1],
      ],
      tone.bright,
      0.08,
    );
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        line(
          Array.from({ length: 9 }, (_, k) => {
            const a = (k * PI) / 16;
            const r = 0.36 + 0.24 * i;
            return [s * r * sin(a), 0.8 - r * (1 - cos(a)) - 0.42 * i] as const;
          }),
          i % 2 ? tone.pale : tone.bright,
        );
    for (const s of [-1, 1])
      line([
        [s * 1.15, 0.5],
        [s * 1.15, -1],
      ]);
  });
}

/**
 * One seat, four times over. Whoever stands in one picture sits in the next, and the cord that they
 * hold between them runs from one edge of the stone to the other.
 */
function handover(m: Mason) {
  const at: Vec3 = [-20, -12.3, -177];
  const row: readonly Mark[] = ['ring', 'wedge', 'square', 'hook', 'fork'];
  const size = { wide: 4, high: 2, stone: wet.mass };
  relief(m, at, 0.7, size, ({ line }) => {
    const head = (mark: Mark | undefined, u: number, v: number) => {
      for (const stroke of mark ? marks[mark] : [])
        line(
          stroke.map(([a, b]) => [u + 0.095 * a, v + 0.095 * b] as const),
          tone.bone,
          0.032,
        );
    };
    for (let i = 0; i < 4; i++) {
      const u = -1.38 + i * 0.92;
      // The seat, and somebody in it with a hand on the cord.
      line(
        [
          [u - 0.34, 0.02],
          [u - 0.34, -0.42],
          [u - 0.1, -0.42],
          [u - 0.1, -0.7],
        ],
        tone.alloy,
        0.05,
      );
      line(
        [
          [u - 0.25, 0.12],
          [u - 0.25, -0.35],
          [u, -0.35],
          [u, -0.7],
          [u + 0.07, -0.7],
        ],
        undefined,
        0.045,
      );
      line(
        [
          [u - 0.25, 0.04],
          [u - 0.06, -0.13],
        ],
        undefined,
        0.036,
      );
      head(row[i], u - 0.25, 0.24);
      // The next one, who has come to take over.
      line(
        [
          [u + 0.14, -0.7],
          [u + 0.21, -0.7],
          [u + 0.23, 0.32],
        ],
        undefined,
        0.045,
      );
      line(
        [
          [u + 0.23, 0.2],
          [u + 0.06, -0.09],
        ],
        undefined,
        0.036,
      );
      head(row[i + 1], u + 0.23, 0.45);
    }
    // It hangs a little between the pairs, and never as far as the ground.
    line(
      Array.from({ length: 41 }, (_, k) => {
        const u = -1.9 + k * 0.095;
        return [u, -0.18 + 0.075 * cos(((u + 1.38) / 0.92) * 2 * PI)] as const;
      }),
      tone.bright,
      0.04,
    );
  });
}

/** A slot between two stones, no wider than a hand. */
function slot(m: Mason) {
  const at: Vec3 = [-32, -13, -194];
  const turn = 0.6;
  for (const s of [-1, 1]) {
    m.block(put(at, turn, s * 0.72, 0.95, 0), [0.6, 1.25, 0.62], wet.mass, { turn, taper: 0.06 });
    m.block(put(at, turn, s * 0.13, 1, 0.5), [0.045, 1, 0.1], tone.alloy, { turn, bevel: 0.02 });
  }
  m.block(put(at, turn, 0, 2.38, 0), [1.5, 0.22, 0.72], wet.face, { turn });
  m.block(put(at, turn, 0, 1, -0.2), [0.14, 1.15, 0.2], 0x070d11, { turn, bevel: 0 });
}

/** A broad hoop of metal, half of it in the rock, with a groove that points north. */
function collar(m: Mason) {
  const [x, y, z] = [0, -18.6, -236];
  const n = 18;
  const at = (i: number, r: number, out = 0): Vec3 => {
    const a = (-0.12 + (i * 1.24) / n) * PI;
    return [x + r * cos(a), y + r * sin(a), z + out];
  };
  for (let i = 0; i < n; i++) {
    m.beam(at(i, 2.7), at(i + 1, 2.7), 1.7, 0.34, i % 6 ? tone.alloy : tone.bright);
    for (const s of [-1, 1])
      m.beam(at(i, 2.92, s * 0.7), at(i + 1, 2.92, s * 0.7), 0.24, 0.26, 0xa57b57);
  }
  m.block([x, y + 2.93, z], [0.07, 0.05, 0.86], tone.bone, { bevel: 0.02 });
}

/** Small old things on the floor of the northern bay, each by itself. */
export function buildShelf(services: CityServices): () => void {
  const m = new Mason();
  m.mark('ruins_submerged_alloy_seam', () => {
    seam(m);
  });
  m.mark('ruins_liquid_wave_glyphs', () => {
    waves(m);
  });
  m.mark('ruins_east_passage_carving', () => {
    branches(m);
  });
  m.mark('ruins_handover_slab', () => {
    handover(m);
  });
  m.mark('ruins_west_passage_vent', () => {
    slot(m);
  });
  m.mark('ruins_north_wall_collar', () => {
    collar(m);
  });
  return m.build('shelf-stones', services, stone(0x0a2130));
}
