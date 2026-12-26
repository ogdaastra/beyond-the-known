import { BufferGeometry, Mesh } from 'three';
import type { Vec2, Vec3 } from '../../contracts';
import { rows } from '../city/laid';
import { carved, Mason, type CityServices } from '../city/mason';
import { outline, oval, upright } from '../city/upright';
import { track, voussoirs, type Outline } from '../city/voussoirs';
import { old } from '../basin/stone';
import { gate } from './plan';

const { abs, cos, exp, floor, max, min, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const [gx, gy, gz] = gate;

/** Out of the wall towards the bench, up it, and along it to the south. */
const at = (out: number, up: number, along: number): Vec3 => [gx + out, gy + up, gz + along];
const paints = [0x667680, 0x71818a, 0x7b8a91, 0x6c7b83, 0x5f6f79];

/** The wall is struck from here, so that it holds the bench like an arm. */
const R = 9.5;
const WING = { end: 0.5, long: 6 };
/** One side of the wall, from its low end to the stone beside the shutter. */
function wing(m: Mason, metal: Mason, side: number) {
  const tall = side > 0 ? 4.7 : 4.05;
  const [near, far] = [2.17, side > 0 ? 8.6 : 7.2];
  /** How high it stands, and how thick, by how far it is from the shutter. */
  const crest = (along: number) => {
    const t = max(0, min(1, (far - along) / (far - near)));
    // It sweeps up like the back of a wave, and is level where it meets the stones of the opening.
    const s = t * t * (3 - 2 * t);
    return 1.05 + (tall - 1.05) * mix(t ** 2.2, s, 0.55);
  };
  const top = 4;
  const face = (s: number, up: number, out: number): Vec3 => {
    const { t, side: across, nose } = outline(s, WING.end, WING.long);
    const along = mix(far, near, t);
    const thick = mix(0.36, 0.56, t) * (1 - 0.22 * (up / top)) + 0.14 * exp(-up / 0.35);
    const a = along / R;
    // The end by the shutter is cut off flat.
    const on = t === 0 ? -nose * (thick + out) : -nose * (0.02 + out);
    const off = across * (thick + out) - 0.12;
    const r = R - off;
    const own = crest(along + (t === 0 ? on : 0));
    return at(
      R - r * cos(a) + sin(a) * on,
      -0.7 + (up / top) * (own + 0.7),
      side * (r * sin(a) + on * cos(a)),
    );
  };
  upright(m, face, {
    ...{ half: oval(WING.end, WING.long, 2, 6), rows: rows(0, 0.95, 1.75, 2.5, 3.3, top) },
    ...{ wide: [1.4, 2.6], seed: 11 + side, wear: 0.14 },
    colour: (_, chance) => paints[floor(chance * 4.99)] ?? old.mid,
    head: (i) => (i % 2 ? 0x84939a : 0x7a8a92),
  });
  const line = Array.from({ length: 13 }, (_, i): Vec3[] => {
    const along = mix(far - 0.1, near + 0.1, i / 12);
    const a = along / R;
    return (
      [
        [-0.06, -0.04],
        [-0.06, 0.04],
        [0.06, 0.04],
        [0.06, -0.04],
      ] as const
    ).map(([u, v]) => {
      const r = R + 0.12 - u;
      return at(R - r * cos(a), crest(along) + v + 0.02, side * r * sin(a));
    });
  });
  metal.chain(line, () => old.bright, { loose: true });
}

/** A post beside the shutter, flat in front where the valve sits. */
function post(m: Mason, side: number) {
  const [half, end] = [0.44, 0.4];
  const long = 0.44;
  upright(
    m,
    (s, up, out) => {
      const { t, side: across, nose } = outline(s, end, long);
      const foot = 0.1 * exp(-max(0, up - 0.45) / 0.18);
      // Its front is flat, and its back round.
      const v = mix(-0.2, 0.38, t) + (t === 1 ? nose * out : nose * (0.3 + out));
      const wide = t === 1 ? (abs(across) > 0.01 ? Math.sign(across) * half : 0) : across * half;
      const grown =
        wide +
        Math.sign(wide) * (t === 1 && nose > 0.99 ? 0 : out + foot * (side * wide > 0 ? 1 : 0));
      return at(v + (t ? foot * 0.4 : 0), -0.7 + up, side * 1.62 + grown);
    },
    {
      ...{ half: oval(end, long, 2), rows: rows(0, 0.95, 1.72, 2.86, 3.8) },
      ...{ wide: [2, 3.4], seed: 31 + side, wear: 0.05, proud: 0.02 },
      colour: (row) => paints[(row + (side > 0 ? 1 : 3)) % 5] ?? old.mid,
      head: () => 0x7a8a92,
    },
  );
}

/** Three long stones over it, higher on one side than on the other. */
function lintel(m: Mason, metal: Mason) {
  const crest = (along: number) =>
    4.35 + 0.85 * exp(-(((along - 1.5) / 1.5) ** 2)) - 0.05 * along ** 2;
  const low = 3.08;
  const ends = [-2.75, 2.85] as const;
  const points = Array.from({ length: 23 }, (_, i): Vec3 => {
    const along = mix(...ends, i / 22);
    return at(0, (low + crest(along)) / 2, along);
  });
  const way = track(points, [0, 1, 0]);
  const over = way.at(1).v[1] > 0 ? 1 : -1;
  const shape: Outline = (metres) => {
    const along = mix(...ends, metres / way.long);
    const high = (crest(along) - low) / 2;
    const deep = 0.385;
    return (
      [
        [deep, -high],
        [deep, high - 0.3],
        [deep * 0.8, high - 0.09],
        [deep * 0.4, high],
        [-deep * 0.4, high],
        [-deep * 0.8, high - 0.09],
        [-deep, high - 0.3],
        [-deep, -high],
      ] as readonly Vec2[]
    ).map(([u, v]): Vec2 => [u * over, v * over]);
  };
  voussoirs(m, way, shape, {
    ...{ cuts: [0, 1.75, 4.05, way.long], bends: 5, wear: 0.1 },
    colour: (i) => [0x74848c, 0x84939a, 0x6f7f87][i % 3] ?? old.mid,
  });
  const line = Array.from({ length: 19 }, (_, i): Vec3[] => {
    const along = mix(ends[0] + 0.25, ends[1] - 0.25, i / 18);
    return (
      [
        [-0.07, -0.04],
        [-0.07, 0.035],
        [0.07, 0.035],
        [0.07, -0.04],
      ] as const
    ).map(([u, v]) => at(u, crest(along) + v, along));
  });
  metal.chain(line, () => old.bright, { loose: true });
}

/** The wall at the edge of the bench, with an opening for the shutter in it. */
export function buildWeir(m: Mason, metal: Mason) {
  for (const side of [-1, 1]) {
    wing(m, metal, side);
    post(m, side);
  }
  lintel(m, metal);
}

const ASIDE = 9;
/**
 * What closes the opening, round the middle of its foot: strakes of stone that lap over each other,
 * and each has a lip of metal. It is one piece, and goes down into the sill.
 */
export function buildShutter(): { readonly mesh: Mesh; readonly dispose: () => void } {
  const m = new Mason();
  const [low, high] = [-0.3, 3.06];
  const many = 5;
  const half = 1.165;
  const parts = 8;
  // All of it has to lie in one patch of ground, to be one piece. So it is made beside the middle.
  const place = (out: number, up: number, along: number): Vec3 => [out + ASIDE, up, along + ASIDE];
  const bow = (u: number) => 0.05 * (1 - (u / half) ** 2);
  for (let i = 0; i < many; i++) {
    const [a, b] = [mix(low, high, i / many), mix(low, high, (i + 1) / many)];
    // They rise towards the middle, as the marks on it always did.
    const lift = (u: number) => 0.16 * (1 - abs(u) / half) * (i ? 1 : 0);
    const next = (u: number) => (i === many - 1 ? 0 : 0.16 * (1 - abs(u) / half));
    const slab = (from: (u: number) => Vec2, to: (u: number) => Vec2, colour: number) => {
      m.chain(
        Array.from({ length: parts + 1 }, (_, k): Vec3[] => {
          const u = mix(-half, half, k / parts);
          const [v0, y0] = from(u);
          const [v1, y1] = to(u);
          return [
            place(-0.1, y0, u),
            place(v0, y0, u),
            place(v0 + 0.012, y0 + 0.05, u),
            place(v1, y1, u),
            place(-0.1, y1, u),
          ];
        }),
        () => colour,
        { loose: true },
      );
    };
    slab(
      (u) => [0.05 + bow(u), a + lift(u)],
      (u) => [0.005 + bow(u), b + next(u) + 0.01],
      paints[(i * 2) % 5] ?? old.mid,
    );
    m.chain(
      Array.from({ length: parts + 1 }, (_, k): Vec3[] => {
        const u = mix(-half + 0.02, half - 0.02, k / parts);
        const [v, y] = [0.05 + bow(u), a + lift(u)];
        return [
          place(v - 0.03, y - 0.012, u),
          place(v + 0.026, y - 0.012, u),
          place(v + 0.034, y + 0.03, u),
          place(v + 0.026, y + 0.075, u),
          place(v - 0.03, y + 0.075, u),
        ];
      }),
      () => (i % 2 ? old.alloy : old.bright),
      { loose: true },
    );
  }
  let mesh = new Mesh(new BufferGeometry());
  const services = {
    render: {
      add(object: Mesh) {
        mesh = object;
      },
      remove: () => undefined,
    },
  } as unknown as CityServices;
  const dispose = m.build('shelf-shutter', services, carved(0x0a2130));
  mesh.geometry.translate(-ASIDE, 0, -ASIDE);
  return { mesh, dispose };
}
