import type { Vec3 } from '../../contracts';
import { tone, type Mason } from '../city/mason';
import { buildShell, buildStem, cold, metal, shell, type Shell } from './hull';
import { boat, lamps, landed, mooring, slung, waiting } from './plan';
import { bar, block8, frame, inside, ring, slab, strip, type Frame } from './shape';

const { cos, PI, sin } = Math;

const small: Shell = {
  lines: boat,
  bay: 0.94,
  courses: [0.02, 0.36, 0.6, 0.8, 1],
  thick: 0.05,
  colours: [tone.slate, 0x645f78, 0x4d4861, 0x6d6780],
  trim: metal,
  folds: 4,
};

/** A boat for one. `shut` says whether anything is in the neck in its floor. */
function rowing(m: Mason, lights: Mason | null, f: Frame, shut: boolean) {
  buildShell(m, f, small);
  buildStem(m, lights, f, small, 1);
  buildStem(m, lights, f, small, -1);
  bar(m, f, [-2.7, 0.03, 0], [2.7, 0.03, 0], [0.2, 0.12], tone.alloy);
  // Boards of stone over the ribs, the seat, and a rest for the feet.
  for (let i = 0; i < 4; i++)
    slab(m, f, [-1.62 + i * 0.9 + (i > 1 ? 0.36 : 0), 0.24, 0], [0.4, 0.025, 0.46], tone.paving, {
      bevel: 0.01,
    });
  slab(m, f, [-0.95, 0.52, 0], [0.22, 0.05, 0.8], tone.pale, { bevel: 0.02 });
  slab(m, f, [-0.95, 0.36, 0], [0.12, 0.12, 0.3], tone.deep);
  slab(m, f, [0.95, 0.42, 0], [0.07, 0.16, 0.42], tone.deep, { bevel: 0.02 });
  ring(m, f, [0.2, 0.25, 0], 0.13, 0.07, tone.alloy, { sides: 8 });
  // The plug is in its hole, or on the seat.
  slab(m, f, shut ? [0.2, 0.3, 0] : [-0.93, 0.63, 0.22], [0.075, 0.06, 0.075], tone.bright, {
    bevel: 0.02,
    loose: true,
  });
  if (!shut) slab(m, f, [0.2, 0.24, 0], [0.1, 0.01, 0.1], 0x0a0a10, { loose: true });
}

export function buildLanded(m: Mason): void {
  m.mark('city_three_boats');
  for (const berth of landed) {
    const f = frame(berth);
    m.within([berth.at[0], berth.at[2]], () => {
      rowing(m, null, f, false);
      // Two rests, cut to the shape of the keel.
      for (const u of [-1.55, 1.55]) {
        slab(m, f, [u, -0.6, 0], [0.24, 0.55, 0.95], tone.deep, { bevel: 0.05 });
        for (const side of [-1, 1])
          slab(
            m,
            inside(f, { at: [u, 0.12, side * 0.78], turn: 0, roll: side * -0.5 }),
            [0, 0, 0],
            [0.22, 0.2, 0.13],
            tone.slate,
            { bevel: 0.04 },
          );
      }
    });
  }
}

/** Links of a chain, from one point of `f` to another. */
function chain(m: Mason, f: Frame, from: Vec3, to: Vec3, size: number, colour: number) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const n = Math.max(1, Math.round(long / (size * 1.5)));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const at: Vec3 = [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
    ];
    ring(m, f, at, size, size * 0.3, colour, {
      plane: i % 2 ? 'uh' : 'hv',
      sides: 7,
      loose: true,
    });
  }
}

/** A lid of thin stones from rail to rail, with a hatch in the top of it. It keeps the air in. */
function lid(m: Mason, f: Frame) {
  const [bays, across] = [7, 8];
  const { half, deep } = boat;
  const at = (k: number, i: number, less: number): Vec3 => {
    const s = -half * 0.97 + (half * 1.94 * k) / bays;
    const [u, y, z] = shell(boat, s, 1);
    const a = (i / across) * PI;
    const high = 0.1 + 0.5 * (1 - (s / half) ** 2);
    return [u, y + 0.03 + (high - less) * sin(a), -(z - less) * cos(a)];
  };
  for (let k = 0; k < bays; k++)
    for (let i = 0; i < across; i++) {
      const sheet = (less: number) =>
        [at(k, i, less), at(k, i + 1, less), at(k + 1, i + 1, less), at(k + 1, i, less)].map((p) =>
          f(...p),
        );
      block8(m, [sheet(0), sheet(0.04)], small.colours[(k * 3 + (i >> 1)) % 4] ?? tone.slate);
    }
  // Bands over the joints.
  for (let k = 1; k < bays; k++)
    strip(
      m,
      f,
      Array.from({ length: across + 1 }, (_, i) => at(k, i, -0.015)),
      [0.07, 0.03],
      metal[k % 2] ?? tone.alloy,
      { up: [1, 0, 0], loose: true },
    );
  const top = deep + 0.63;
  ring(m, f, [0, top + 0.03, 0], 0.32, 0.09, tone.alloy, { sides: 12 });
  slab(m, f, [0, top + 0.02, 0], [0.24, 0.05, 0.24], tone.pale, { bevel: 0.03 });
  ring(m, f, [0, top + 0.12, 0], 0.1, 0.035, tone.bright, { plane: 'uh', sides: 8, loose: true });
}

export function buildWaiting(m: Mason, lights: Mason): void {
  m.mark('hollow_waiting_boat');
  const f = frame(waiting);
  const [x, floor, z] = waiting.line;
  m.within([x, z], () => {
    lights.within([x, z], () => {
      rowing(m, lights, f, true);
      lid(m, f);
      const g = frame({ at: [x, floor, z], turn: 0.35 });
      const up = waiting.at[1] - floor;
      slab(m, g, [0, 0.12, 0], [0.7, 0.3, 0.7], tone.deep, { bevel: 0.1 });
      ring(m, g, [0, 0.62, 0], 0.26, 0.1, tone.alloy, { plane: 'uh', sides: 10 });
      bar(m, g, [0, 0.86, 0], [0, up - 0.02, 0], [0.05, 0.05], tone.bright, {
        up: [1, 0, 0],
        loose: true,
      });
      // One loop and a loose end.
      ring(m, g, [0, 1.02, 0.07], 0.13, 0.045, tone.bright, { plane: 'hv', sides: 8, loose: true });
      strip(
        m,
        g,
        [
          [0, 0.92, 0.05],
          [0.1, 0.7, 0.16],
          [0.16, 0.46, 0.22],
        ],
        [0.045, 0.045],
        tone.bright,
        { loose: true, up: [1, 0, 0] },
      );
    });
  });
}

/** A block that was never set down, and the bells that carry it. */
export function buildSlung(m: Mason): void {
  m.mark('ruins_slung_block');
  const f = frame(slung);
  const low = 0.45;
  const [a, b, c] = [2.6, 0.85, 1.25] as const;
  m.within([slung.at[0], slung.at[2]], () => {
    slab(m, f, [0, low + b, 0], [a, b, c], tone.slate, { bevel: 0.12 });
    // The rebates that it would have been laid by.
    for (const s of [-1, 1])
      slab(m, f, [s * (a + 0.12), low + b, 0], [0.14, b * 0.55, c * 0.5], tone.deep, {
        bevel: 0.04,
      });
    const lift = 5.4;
    for (const u of [-1.6, 1.6]) {
      const k = 0.09;
      slab(m, f, [u, low - 0.03, 0], [0.24, k / 2, c + k], tone.alloy);
      slab(m, f, [u, low + 2 * b + 0.03, 0], [0.24, k / 2, c + k], tone.alloy);
      for (const side of [-1, 1]) {
        slab(m, f, [u, low + b, side * (c + k / 2)], [0.24, b + k, k / 2], tone.alloy);
        ring(m, f, [u, low + 2 * b + 0.26, side * c], 0.17, 0.08, tone.bright, {
          plane: 'uh',
          sides: 8,
          loose: true,
        });
        bar(
          m,
          f,
          [u, low + 2 * b + 0.4, side * c],
          [u * 1.02, low + lift - 0.4, side * 1.12],
          [0.06, 0.06],
          tone.bright,
          { up: [1, 0, 0], loose: true },
        );
        bell(m, inside(f, { at: [u * 1.02, low + lift, side * 1.12], turn: 0 }));
      }
    }
    for (const u of [-1.63, 1.63])
      bar(m, f, [u, low + lift + 0.5, -0.4], [u, low + lift + 0.5, 0.4], [0.12, 0.12], metal[1]);
    for (const v of [-1.12, 1.12])
      bar(m, f, [-0.8, low + lift + 0.5, v], [0.8, low + lift + 0.5, v], [0.12, 0.12], metal[1]);
    // A line keeps it from wandering.
    slab(m, f, [4.4, 0.05, 0.4], [0.5, 0.26, 0.5], tone.deep, { bevel: 0.08 });
    ring(m, f, [4.4, 0.46, 0.4], 0.2, 0.08, tone.alloy, { plane: 'uh', sides: 8 });
    bar(m, f, [4.36, 0.64, 0.4], [a + 0.22, low + b, 0.1], [0.05, 0.05], tone.bright, {
      loose: true,
    });
  });
}
/** A bell with its mouth down. It holds air as long as nobody tips it. */
function bell(m: Mason, f: Frame) {
  const n = 10;
  const profile = [
    [1.02, -0.5],
    [1.06, 0.1],
    [0.88, 0.72],
    [0.46, 1.1],
    [0.12, 1.2],
  ] as const;
  const at = (i: number, k: number, less = 0) => {
    const [r, h] = profile[k] ?? [0, 0];
    const a = (i / n) * PI * 2;
    return f((r - less) * cos(a), h - less * 0.6, (r - less) * sin(a));
  };
  for (let k = 1; k < profile.length; k++)
    for (let i = 0; i < n; i++) {
      const [p, q] = [
        [at(i, k - 1), at(i + 1, k - 1), at(i + 1, k), at(i, k)],
        [at(i, k - 1, 0.07), at(i + 1, k - 1, 0.07), at(i + 1, k, 0.07), at(i, k, 0.07)],
      ];
      block8(m, [p, q], k === 1 || k === 4 ? tone.alloy : i % 2 ? tone.slate : 0x645f78);
    }
  ring(m, f, [0, 1.32, 0], 0.14, 0.07, tone.bright, { plane: 'uh', sides: 8, loose: true });
}

/** An upright stone with a ring through it. */
export function buildMooring(m: Mason): void {
  m.mark('basin_mooring_stone');
  const f = frame(mooring);
  m.within([mooring.at[0], mooring.at[2]], () => {
    slab(m, f, [0, 0.05, 0], [1.5, 0.5, 1.35], tone.deep, { bevel: 0.12 });
    // The shaft narrows, in three courses. Its top has been let in for the line to lie in.
    const sizes = [
      [0.92, 0.8],
      [0.82, 0.72],
      [0.74, 0.65],
      [0.68, 0.6],
    ] as const;
    const level = [0.52, 1.45, 2.4, 3.2] as const;
    for (let i = 1; i < 4; i++) {
      const end = (k: number) => {
        const [p, q] = sizes[k] ?? [1, 1];
        const h = (level[k] ?? 0) + (k === i - 1 ? 0.015 : -0.015);
        return [f(-p, h, -q), f(p, h, -q), f(p, h, q), f(-p, h, q)];
      };
      block8(m, [end(i - 1), end(i)], i === 2 ? tone.slate : 0x645f78, { light: 0.92 + i * 0.05 });
    }
    for (const v of [-0.43, 0.43])
      slab(m, f, [0, 3.45, v], [0.74, 0.27, 0.2], tone.pale, { bevel: 0.07 });
    slab(m, f, [0, 3.2, 0], [0.7, 0.06, 0.26], tone.deep, { bevel: 0.02 });
    // The ring, and a collar on either side of the stone.
    for (const u of [-0.8, 0.8])
      slab(m, f, [u, 2.02, 0], [0.09, 0.3, 0.3], tone.alloy, { bevel: 0.04 });
    ring(m, f, [1.12, 1.68, 0], 0.46, 0.17, tone.bright, { plane: 'uh', sides: 14 });
    // Two links are still on it. The third has been opened, and laid beside the stone.
    chain(m, f, [1.5, 1.24, 0], [1.66, 0.5, 0.02], 0.2, tone.alloy);
    ring(m, f, [2.05, 0.05, 0.35], 0.24, 0.07, tone.alloy, {
      sides: 7,
      from: 0.4,
      to: 5.6,
      loose: true,
    });
  });
}

/** Small lamps in the sockets of a slab, row by row. */
export function buildLamps(m: Mason, lights: Mason): void {
  m.mark('hollow_lamp_rows');
  const f = frame(lamps);
  const [x, , z] = lamps.at;
  const columns = 9;
  m.within([x, z], () => {
    lights.within([x, z], () => {
      // Five long stones, one to a row.
      for (let j = 0; j < lamps.rows; j++) {
        const v = (j - (lamps.rows - 1) / 2) * 1.3;
        for (const s of [-1, 1])
          slab(m, f, [s * 2.87, -0.85, v], [2.84, 0.85, 0.63], j % 2 ? cold.face : cold.mass, {
            bevel: 0.05,
            light: 1 + ((j + s) % 3) * 0.05,
          });
        for (let i = 0; i < columns; i++) {
          const u = (i - (columns - 1) / 2) * 1.24;
          const held = j < lamps.rows - 1 || i < lamps.left;
          ring(m, f, [u, 0.02, v], 0.15, 0.07, metal[(i + j) % 2] ?? tone.alloy, {
            sides: 6,
            loose: true,
          });
          if (!held) {
            slab(m, f, [u, 0.012, v], [0.09, 0.008, 0.09], 0x070b0e, { loose: true });
            continue;
          }
          const turn = ((i * 5 + j * 3) % 7) * 0.13;
          const own = inside(f, { at: [u, 0, v], turn });
          slab(m, own, [0, 0.08, 0], [0.1, 0.08, 0.1], tone.alloy, { bevel: 0.03 });
          for (const p of [-1, 1])
            for (const q of [-1, 1])
              bar(
                m,
                own,
                [p * 0.085, 0.14, q * 0.085],
                [p * 0.06, 0.44, q * 0.06],
                [0.022, 0.022],
                tone.bright,
                {
                  loose: true,
                  up: [1, 0, 0],
                },
              );
          slab(m, own, [0, 0.46, 0], [0.085, 0.03, 0.085], tone.alloy, { loose: true });
          slab(lights, own, [0, 0.29, 0], [0.048, 0.12, 0.048], 0xdadc8d, { loose: true });
        }
      }
    });
  });
}
