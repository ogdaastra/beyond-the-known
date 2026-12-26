import type { Vec3 } from '../../contracts';
import { tone, type Mason } from '../city/mason';
import { bar, ring, slab, strip, frame, type Frame } from '../wrecks/shape';
import { bowl, levelOf, type Bowl, type Stage } from './plan';

const { cos, PI, sin } = Math;
/** Staves that a bowl is laid from, and bands of them from the mouth to the crown. */
const STAVES = 12,
  BANDS = 5;
/** Older than anything in the city, so it is darker and rougher than what came after. */
const staves = [0x554f63, 0x4a4558, 0x5e576b, 0x443f51] as const;
/** Metres that a leg goes on for under the mouth. The bed always hides the end of it. */
const LEG = 7.4;

const finds: Readonly<Record<Stage, string>> = {
  1: 'ruins_bowl_of_air',
  2: 'expanse_worn_rim',
  3: 'expanse_strung_pebbles',
  4: 'expanse_hung_bowl',
};

/** How far out the wall is at a share of the way up it, and how high that is over the mouth. */
function wall(t: number, less: number): readonly [r: number, h: number] {
  const a = (t * PI) / 2;
  return [(bowl.outer - less) * cos(a) ** 0.86, (bowl.high - less) * sin(a) ** 0.94];
}

function dome(m: Mason, f: Frame) {
  const at = (i: number, k: number, less: number): Vec3 => {
    const [r, h] = wall(k / BANDS, less);
    const a = (2 * PI * i) / STAVES;
    return f(r * cos(a), h, r * sin(a));
  };
  const middle = f(0, 0.6, 0);
  for (let i = 0; i < STAVES; i++) {
    // Each stave was cut by hand, so its joints do not quite meet those of the next.
    const colour = staves[(i * 5) % 4] ?? tone.deep;
    for (let k = 0; k < BANDS; k++) {
      const light = 0.86 + 0.16 * (k / BANDS) + 0.05 * ((i * 7 + k * 3) % 3);
      const quad = (less: number) => [
        at(i, k, less),
        at(i + 1, k, less),
        at(i + 1, k + 1, less),
        at(i, k + 1, less),
      ];
      const [a, b, c, d] = quad(0) as [Vec3, Vec3, Vec3, Vec3];
      if (k === BANDS - 1) m.outward([a, b, c], middle, colour, light);
      else m.outward([a, b, c, d], middle, colour, light);
      // The inside, for whoever has come up into it: turned to look at its middle.
      const under = quad(bowl.thick).slice(0, k === BANDS - 1 ? 3 : 4);
      const [x = 0, y = 0, z = 0] = [0, 1, 2].map(
        (n) =>
          (4 * under.reduce((sum, p) => sum + (p[n] ?? 0), 0)) / under.length -
          3 * (middle[n] ?? 0),
      );
      m.outward(under, [x, y, z], 0x9a93a8, 1.15);
    }
    const lip = [at(i, 0, 0), at(i + 1, 0, 0), at(i + 1, 0, bowl.thick), at(i, 0, bowl.thick)];
    m.outward(lip, f(0, 5, 0), tone.slate, 1.1);
  }
}

/** The bands that say which one it is. They are the first of it that shows from above. */
function count(m: Mason, lights: Mason, f: Frame, stage: Stage) {
  for (let n = 0; n < stage; n++) {
    const t = 0.1 + n * 0.115;
    const [r, h] = wall(t, 0);
    ring(lights, f, [0, h, 0], r + 0.012, 0.05, 0xffe2ac, { sides: STAVES * 2, loose: true });
    ring(m, f, [0, h - 0.055, 0], r + 0.03, 0.06, tone.alloy, { sides: STAVES * 2, loose: true });
  }
  // What they held on to while they breathed.
  ring(m, f, [0, 0.16, 0], bowl.inner - 0.16, 0.055, tone.bright, { sides: 18, loose: true });
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3 + 0.2;
    const [c, s] = [cos(a), sin(a)];
    bar(
      m,
      f,
      [c * (bowl.inner - 0.16), 0.16, s * (bowl.inner - 0.16)],
      [c * bowl.inner, 0.22, s * bowl.inner],
      [0.05, 0.05],
      tone.alloy,
      { loose: true },
    );
  }
  // One dim line round the inside too, where the wall of the bowl begins to close in.
  const [r, h] = wall(0.4, bowl.thick);
  ring(lights, f, [0, h, 0], r - 0.05, 0.022, 0x9a7a4c, { sides: STAVES, loose: true });
}

function legs(m: Mason, f: Frame, stage: Stage) {
  const many = 3;
  for (let i = 0; i < many; i++) {
    const a = (2 * PI * i) / many + 0.3;
    const [c, s] = [cos(a), sin(a)];
    const out = (h: number) => bowl.outer + 0.08 - h * 0.17;
    const [top, foot] = [0.72, -LEG];
    bar(
      m,
      f,
      [c * out(top) * 0.98, top, s * out(top) * 0.98],
      [c * out(foot), foot, s * out(foot)],
      [0.3, 0.36],
      staves[i] ?? tone.deep,
      { up: [c, 0, s] },
    );
    // A shoe of metal where the leg takes hold of the rim.
    slab(
      m,
      f,
      [c * (bowl.outer + 0.05), 0.14, s * (bowl.outer + 0.05)],
      [0.24, 0.2, 0.24],
      tone.alloy,
      {
        bevel: 0.04,
      },
    );
  }
  if (stage < 2) return;
  // The deeper ones are held together below as well.
  const r = bowl.outer + 0.08 + 1.9 * 0.17;
  const corners = Array.from({ length: many + 1 }, (_, i): Vec3 => {
    const a = (2 * PI * i) / many + 0.3;
    return [r * cos(a), -1.9, r * sin(a)];
  });
  strip(m, f, corners, [0.1, 0.14], tone.alloy);
}

/** A row of stones on a string, one for each of them who came as far as this. */
function pebbles(m: Mason, f: Frame) {
  const r = bowl.inner - 0.32;
  slab(m, f, [r * 0.98, 0.62, 0], [0.18, 0.035, 0.62], tone.slate, { bevel: 0.015 });
  for (let i = 0; i < 9; i++) {
    const v = -0.52 + i * 0.13;
    const size = 0.034 + 0.012 * ((i * 5) % 3);
    slab(
      m,
      f,
      [r * 0.95 + 0.01 * (i % 2), 0.655 + size, v],
      [size * 1.1, size, size * 1.25],
      i % 3 ? tone.pale : tone.dust,
      {
        bevel: size * 0.45,
        loose: true,
      },
    );
  }
  bar(m, f, [r * 0.95, 0.7, -0.6], [r * 0.95, 0.7, 0.6], [0.012, 0.012], tone.bright, {
    loose: true,
  });
}

/** An arm of stone that stands on the edge, and the chain down from the end of it. */
function gallows(m: Mason, one: Bowl, [px, ground, pz]: Vec3) {
  const [dx, dz] = [one.x - px, one.z - pz];
  const far = Math.hypot(dx, dz);
  // Its own +U goes out over the edge.
  const f = frame({ at: [px, ground, pz], turn: Math.atan2(-dz, dx) });
  const high = 3.1;
  slab(m, f, [-0.7, 0, 0], [1.5, 0.85, 1], staves[0], { bevel: 0.14 });
  slab(m, f, [-0.9, 1, 0], [0.95, 0.4, 0.7], staves[2], { bevel: 0.1 });
  bar(m, f, [-0.4, 0.5, 0], [-0.1, high, 0], [0.62, 0.62], staves[1], { up: [1, 0, 0] });
  bar(m, f, [-1.9, high - 0.35, 0], [far + 0.45, high + 0.3, 0], [0.42, 0.56], staves[3]);
  bar(m, f, [-0.2, 1.3, 0], [far * 0.6, high - 0.02, 0], [0.26, 0.3], staves[0]);
  // What it weighs is balanced by a block at the back.
  slab(m, f, [-1.9, high - 0.75, 0], [0.55, 0.62, 0.6], staves[2], { bevel: 0.1 });
  for (const u of [0, far * 0.6, far])
    slab(m, f, [u, high + 0.06 + 0.1 * (u / far), 0], [0.09, 0.4, 0.3], tone.alloy, {
      bevel: 0.02,
    });
  const g = frame({ at: [one.x, 0, one.z], turn: one.turn });
  const [top, low] = [ground + high - 0.1, levelOf(one) + bowl.high];
  const link = 0.25;
  const many = Math.max(1, Math.round((top - low) / (link * 1.62)));
  for (let i = 0; i < many; i++)
    ring(m, g, [0, low + ((i + 0.5) * (top - low)) / many, 0], link, 0.075, tone.alloy, {
      plane: i % 2 ? 'uh' : 'hv',
      sides: 6,
      loose: true,
    });
  // Four rods spread the pull over the crown.
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    const [r, h] = wall(0.52, -0.03);
    bar(
      m,
      g,
      [0, low + 0.55, 0],
      [r * cos(a), levelOf(one) + h, r * sin(a)],
      [0.07, 0.07],
      tone.alloy,
      {
        up: [sin(a), 0, cos(a)],
        loose: true,
      },
    );
  }
}

export function buildBowl(m: Mason, lights: Mason, one: Bowl): void {
  const f = frame({ at: [one.x, levelOf(one), one.z], turn: one.turn });
  m.within([one.x, one.z], () => {
    m.mark(finds[one.stage], () => {
      dome(m, f);
      if (!one.arm) legs(m, f, one.stage);
      if (one.stage === 3) pebbles(m, f);
      lights.within([one.x, one.z], () => {
        count(m, lights, f, one.stage);
      });
      if (one.arm) gallows(m, one, one.arm);
    });
  });
}
