/** What was sent down in boxes: everything small enough to be carried or bolted on, as it was made. */
import { Mesh, type BufferGeometry } from 'three';
import { Forge } from '../../src/expedition/forge';
import { eyeParts } from '../../src/expedition/manta-eye';
import { drawHeld, type HeldName } from '../../src/expedition/printed/held';
import { skimmerModel } from '../../src/expedition/skimmer-model';
import {
  bright,
  copper,
  dark,
  foam,
  hazard,
  ivory,
  orange,
  pale,
  steel,
} from '../../src/expedition/wreck-parts';
import type { Triple } from './soup';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const slate = 0x39505c;
const glass = 0x9fd4d8;

const forged = (make: (f: Forge) => void): BufferGeometry => {
  const f = new Forge(0);
  make(f);
  return f.buildSmooth(0, 0.6);
};
const held = (name: HeldName) => drawHeld(name).solid;
const skimmer = (long: boolean) => {
  const { root } = skimmerModel(long);
  const [body] = root.children[0]?.children ?? [];
  if (!(body instanceof Mesh)) throw new Error('The skimmer has no body');
  return (body as Mesh).geometry;
};

/** A belt lamp: a housing, a bezel, a lens as wide as a hand and a clip behind. Lies along X. */
const lamp = (shell: number, ring: number, lens: number, caged = 0) =>
  forged((f) => {
    f.tube(shell, 0.075, 0.095, 0.2, 14, { at: [-0.03, 0.1, 0], turn: [0, 0, HALF], grain: 0.03 });
    for (let i = 0; i < 5; i++)
      f.tube(slate, 0.092, 0.092, 0.012, 14, {
        at: [0.045 - i * 0.03, 0.1, 0],
        turn: [0, 0, HALF],
      });
    f.tube(ring, 0.125, 0.105, 0.06, 18, { at: [-0.155, 0.1, 0], turn: [0, 0, HALF], grain: 0 });
    f.tube(lens, 0.1, 0.1, 0.012, 18, { at: [-0.19, 0.1, 0], turn: [0, 0, HALF], grain: 0.1 });
    f.panel(dark, [0.17, 0.02, 0.1], { at: [0.0, 0.205, 0] }, 0.008);
    f.panel(ring, [0.05, 0.05, 0.05], { at: [0.075, 0.1, 0.08] }, 0.01);
    for (let i = 0; i < caged; i++) {
      const a = (i / caged) * TAU;
      f.box(ring, [0.16, 0.012, 0.016], {
        at: [-0.24, 0.1 + 0.085 * Math.sin(a), 0.085 * Math.cos(a)],
        turn: [0, 0, 0],
      });
    }
    if (caged) f.hoop(ring, 0.085, 0.01, 16, { at: [-0.32, 0.1, 0], turn: [0, HALF, 0] });
  });

/** A frame for the back, lying on it: two rails, rungs, straps and what hangs on it. */
const backFrame = (rail: number, wide: number, bag: number, rungs = 5) =>
  forged((f) => {
    for (const side of [-1, 1]) {
      f.tube(rail, 0.018, 0.018, 0.92, 8, { at: [0, 0.05, side * wide], turn: [0, 0, HALF] });
      f.tube(rail, 0.018, 0.018, 0.22, 8, {
        at: [0.53, 0.1, side * wide * 0.94],
        turn: [0, 0, HALF + 0.55],
      });
      f.panel(
        bag,
        [0.5, 0.17, 0.2],
        { at: [-0.12, 0.13, side * (wide + 0.12)], grain: 0.05 },
        0.05,
      );
      f.panel(dark, [0.52, 0.02, 0.035], { at: [-0.12, 0.215, side * (wide + 0.1)] }, 0.006);
      f.panel(dark, [0.6, 0.012, 0.06], {
        at: [0.05, 0.03, side * wide * 0.5],
        turn: [0, 0.12, 0],
      });
    }
    for (let i = 0; i < rungs; i++)
      f.tube(steel, 0.012, 0.012, wide * 2, 7, {
        at: [-0.4 + (i / (rungs - 1)) * 0.8, 0.05, 0],
        turn: [HALF, 0, 0],
      });
  });

const fin = (f: Forge, blade: number, at: Triple, turn: Triple) => {
  const g = new Forge(0);
  g.panel(dark, [0.26, 0.09, 0.13], { at: [-0.18, 0.06, 0], grain: 0.03 }, 0.035);
  g.panel(orange, [0.05, 0.1, 0.14], { at: [-0.27, 0.06, 0], grain: 0 }, 0.02);
  for (let i = 0; i < 7; i++) {
    const [a, b] = [i / 7, (i + 1) / 7];
    const wide = (t: number) => 0.075 + 0.075 * t ** 0.8;
    const high = (t: number) => 0.05 + 0.05 * t * t;
    const [x0, x1] = [-0.05 + a * 0.5, -0.05 + b * 0.5];
    const [w0, w1, h0, h1] = [wide(a), wide(b), high(a), high(b)];
    g.quad([x0, h0, -w0], [x0, h0, w0], [x1, h1, w1], [x1, h1, -w1], [blade]);
    g.quad(
      [x0, h0 - 0.012, w0],
      [x0, h0 - 0.012, -w0],
      [x1, h1 - 0.012, -w1],
      [x1, h1 - 0.012, w1],
      [blade],
    );
    for (const side of [-1, 1])
      g.box(dark, [0.075, 0.03, 0.016], {
        at: [(x0 + x1) / 2, (h0 + h1) / 2, (side * (w0 + w1)) / 2],
        turn: [0, -side * 0.14, 0.16 * b],
      });
  }
  const [ax, ay, az] = at;
  const [cos, sin] = [Math.cos(turn[1]), Math.sin(turn[1])];
  f.graft(g, ([x, y, z]) => [ax + x * cos + z * sin, ay + y + x * turn[2], az - x * sin + z * cos]);
};

const mask = forged((f) => {
  f.panel(dark, [0.12, 0.17, 0.26], { at: [-0.08, 0.13, 0], grain: 0.02 }, 0.05);
  f.panel(glass, [0.02, 0.1, 0.2], { at: [-0.145, 0.16, 0], grain: 0.08 }, 0.01);
  f.panel(orange, [0.03, 0.02, 0.23], { at: [-0.142, 0.22, 0] }, 0.008);
  for (const side of [-1, 1]) {
    f.tube(ivory, 0.065, 0.065, 0.13, 14, { at: [0.0, 0.07, side * 0.17], turn: [HALF, 0, 0] });
    f.tube(steel, 0.05, 0.068, 0.02, 14, { at: [0.0, 0.07, side * 0.245], turn: [HALF, 0, 0] });
    for (let i = 0; i < 6; i++)
      f.tube(slate, 0.026, 0.026, 0.028, 9, {
        at: [0.06 + i * 0.028, 0.06 + 0.02 * Math.sin(i), side * (0.13 - i * 0.012)],
        turn: [0, 0, HALF],
      });
  }
  f.panel(ivory, [0.2, 0.13, 0.17], { at: [0.29, 0.08, 0], tip: pale }, 0.03);
  for (let i = 0; i < 3; i++)
    f.tube(0x7fd6c2, 0.022, 0.022, 0.18, 10, {
      at: [0.24 + i * 0.05, 0.15, 0],
      turn: [HALF, 0, 0],
    });
});

/** Folded wings of silk on ribs, laid out flat with one side half open. */
const mantle = forged((f) => {
  backFold(f, 0xcbb7f2, 0x7d6da8);
});
function backFold(f: Forge, silk: number, rib: number) {
  f.panel(rib, [0.5, 0.07, 0.14], { at: [0, 0.05, 0], tip: 0xb8a7d8 }, 0.02);
  f.hoop(0xe5bd8b, 0.06, 0.014, 14, { at: [0.12, 0.09, 0], turn: [HALF, 0, 0] });
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const spread = side > 0 ? 0.3 : 0.1;
      const a = side * (0.35 + i * spread);
      const long = 0.62 - i * 0.04;
      const end: Triple = [-Math.cos(a) * long + 0.18, 0.03 + i * 0.02, Math.sin(a) * long];
      f.box(rib, [long, 0.014, 0.018], {
        at: [(0.18 + end[0]) / 2, 0.055 + i * 0.012, end[2] / 2],
        turn: [0, a, 0],
      });
      if (i < 4) {
        const b = side * (0.35 + (i + 1) * spread);
        const far = 0.58 - i * 0.04;
        const next: Triple = [-Math.cos(b) * far + 0.18, 0.05 + i * 0.02, Math.sin(b) * far];
        const middle: Triple = [(end[0] + next[0]) / 2 + 0.05, 0.02, (end[2] + next[2]) / 2];
        const root: Triple = [0.16, 0.05, side * 0.03];
        for (const [p, q] of [
          [end, middle],
          [middle, next],
        ] as const)
          f.quad(root, p, q, q, [silk, 0xa995d6, silk]);
      }
    }
}

/** A pair of ducted fans on one mount, as they come out of a wing. */
const fans = (ring: number, blade: number, blades: number, lined = 0) =>
  forged((f) => {
    for (const side of [-1, 1]) {
      const at = (y: number): Triple => [0, 0.36 + y, side * 0.43];
      for (const [i, r] of [0.35, 0.37, 0.36].entries())
        f.hoop(i === 1 ? ring : slate, r, 0.045, 26, {
          at: at(-0.1 + i * 0.08),
          turn: [HALF, 0, 0],
        });
      if (lined)
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU;
          f.box(lined, [0.1, 0.22, 0.04], {
            at: [0.31 * Math.cos(a), 0.34, side * 0.43 + 0.31 * Math.sin(a)],
            turn: [0, HALF - a, 0],
            grain: 0.25,
          });
        }
      f.tube(dark, 0.06, 0.085, 0.26, 12, { at: at(-0.02) });
      for (let i = 0; i < blades; i++) {
        const a = (i / blades) * TAU + side;
        f.box(blade, [0.25, 0.012, 0.075], {
          at: [0.17 * Math.cos(a), 0.37, side * 0.43 + 0.17 * Math.sin(a)],
          turn: [0.6, -a, 0],
          grain: 0.04,
        });
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.4;
        f.box(steel, [0.3, 0.03, 0.03], {
          at: [0.2 * Math.cos(a), 0.24, side * 0.43 + 0.2 * Math.sin(a)],
          turn: [0, -a, 0],
        });
      }
    }
    f.panel(ivory, [0.34, 0.16, 0.3], { at: [0, 0.36, 0], tip: pale }, 0.05);
    f.panel(orange, [0.36, 0.03, 0.12], { at: [0, 0.445, 0] }, 0.01);
  });

/** Cells side by side in a cradle. */
const cells = (count: number, tint: number, coil = 0, long = 0.62) =>
  forged((f) => {
    const wide = count * 0.24;
    f.panel(slate, [long + 0.16, 0.08, wide + 0.1], { at: [0, 0.06, 0], grain: 0.04 }, 0.02);
    for (const x of [-1, 1])
      f.panel(ivory, [0.06, 0.3, wide + 0.12], { at: [x * (long / 2 + 0.06), 0.17, 0] }, 0.02);
    for (let i = 0; i < count; i++) {
      const z = (i - (count - 1) / 2) * 0.24;
      f.tube(ivory, 0.1, 0.1, long, 16, { at: [0, 0.2, z], turn: [0, 0, HALF], grain: 0.03 });
      for (const x of [-0.3, 0, 0.3])
        f.tube(tint, 0.104, 0.104, long * 0.12, 16, { at: [x * long, 0.2, z], turn: [0, 0, HALF] });
      f.tube(dark, 0.04, 0.04, long + 0.1, 8, { at: [0, 0.2, z], turn: [0, 0, HALF] });
      if (coil)
        for (let k = 0; k < 7; k++)
          f.hoop(coil, 0.115, 0.014, 14, {
            at: [-long * 0.38 + (k / 6) * long * 0.76, 0.2, z],
            turn: [0, HALF, 0],
          });
    }
    f.tube(copper, 0.018, 0.018, wide, 7, { at: [long / 2 - 0.02, 0.33, 0], turn: [HALF, 0, 0] });
  });

/** Lamp heads along a bar. */
const lampBar = (count: number, size: number, gap: number, bar = slate) =>
  forged((f) => {
    const long = count * gap;
    f.panel(bar, [long + 0.1, 0.1, 0.12], { at: [0, 0.1, 0.06], grain: 0.03 }, 0.025);
    f.panel(orange, [long, 0.025, 0.05], { at: [0, 0.16, 0.06] }, 0.008);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * gap;
      const tipped = i % 3 === 1 ? 0.3 : 0;
      f.tube(ivory, size, size * 0.7, size * 1.1, 16, {
        at: [x, 0.13 + size * 0.4, -0.06],
        turn: [-HALF + tipped, 0, 0],
      });
      f.tube(steel, size * 1.1, size * 1.05, 0.035, 16, {
        at: [x, 0.13 + size * 0.4 + tipped * 0.1, -0.06 - size * 0.55],
        turn: [-HALF + tipped, 0, 0],
      });
      f.tube(i % 2 ? 0x2b3a40 : 0xfff0cf, size * 0.9, size * 0.9, 0.012, 16, {
        at: [x, 0.13 + size * 0.4 + tipped * 0.12, -0.08 - size * 0.55],
        turn: [-HALF + tipped, 0, 0],
        grain: 0.1,
      });
    }
  });

/** Ribs that go round a hull, one behind the other on a spine. */
const ribs = (rib: number, web: number, count: number, r: number, reach = 3.6, thick = 0.05) =>
  forged((f) => {
    const steps = 18;
    for (let k = 0; k < count; k++) {
      const x = (k - (count - 1) / 2) * 0.46;
      const size = r * (1 - 0.06 * Math.abs(k - (count - 1) / 2));
      for (let i = 0; i < steps; i++) {
        const a = -reach / 2 + ((i + 0.5) / steps) * reach + HALF;
        const long = (reach / steps) * size * 1.08;
        const at: Triple = [x, r * 0.55 + size * Math.sin(a), size * Math.cos(a)];
        f.box(i % 6 === 2 ? web : rib, [0.13, long, thick], { at, turn: [HALF - a + HALF, 0, 0] });
        f.box(steel, [0.04, long, thick * 1.7], { at, turn: [HALF - a + HALF, 0, 0] });
      }
    }
    for (const a of [HALF, HALF - 0.95, HALF + 0.95])
      f.box(web, [count * 0.46, 0.07, 0.07], {
        at: [0, r * 0.55 + r * 0.97 * Math.sin(a), r * 0.97 * Math.cos(a)],
        turn: [a, 0, 0],
      });
  });

/** A curved piece of plate with seams and bolts, lying with its hollow side down. */
const plating = (tint: number, lines: number, long: number, wide: number, thick = 0.07) =>
  forged((f) => {
    const [nx, nz] = [6, 7];
    const point = (i: number, k: number, up: number): Triple => {
      const [u, v] = [i / nx - 0.5, k / nz - 0.5];
      return [u * long, 0.34 - v * v * wide * 0.95 - u * u * 0.3 + up, v * wide];
    };
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const line = i === 2 || k === 3 ? lines : tint;
        f.quad(point(i, k, 0), point(i, k + 1, 0), point(i + 1, k + 1, 0), point(i + 1, k, 0), [
          line,
        ]);
        f.quad(
          point(i, k, -thick),
          point(i + 1, k, -thick),
          point(i + 1, k + 1, -thick),
          point(i, k + 1, -thick),
          [0x2a3338],
        );
      }
    const rim = (a: Triple, b: Triple) =>
      f.quad(a, b, [b[0], b[1] - thick, b[2]], [a[0], a[1] - thick, a[2]], [steel]);
    for (let i = 0; i < nx; i++) {
      rim(point(i + 1, 0, 0), point(i, 0, 0));
      rim(point(i, nz, 0), point(i + 1, nz, 0));
    }
    for (let k = 0; k < nz; k++) {
      rim(point(0, k, 0), point(0, k + 1, 0));
      rim(point(nx, k + 1, 0), point(nx, k, 0));
    }
    for (let i = 0; i <= nx; i += 2)
      for (const k of [0.35, nz - 0.35])
        f.tube(steel, 0.02, 0.026, 0.024, 7, { at: point(i * 0.94 + 0.18, k, 0.01) });
  });

const pod = forged((f) => {
  const angles = Array.from({ length: 21 }, (_, i) => (i / 20) * TAU);
  f.loft(
    [
      { x: -0.8, half: 0.02, low: 0.26, high: 0.3, square: 2.4 },
      { x: -0.7, half: 0.22, low: 0.1, high: 0.46, square: 2.6 },
      { x: -0.4, half: 0.33, low: 0.02, high: 0.56, square: 3 },
      { x: 0.35, half: 0.34, low: 0.02, high: 0.57, square: 3.2 },
      { x: 0.72, half: 0.2, low: 0.12, high: 0.46, square: 2.6 },
      { x: 0.84, half: 0.04, low: 0.26, high: 0.32, square: 2.2 },
    ],
    angles,
    (x, y) => (y < 0.2 ? slate : Math.abs(x) < 0.06 ? orange : ivory),
  );
  for (const side of [-1, 1]) {
    f.panel(steel, [0.12, 0.2, 0.05], { at: [-0.32, 0.6, side * 0.16] }, 0.01);
    f.panel(steel, [0.12, 0.2, 0.05], { at: [0.32, 0.6, side * 0.16] }, 0.01);
  }
  f.panel(dark, [0.4, 0.03, 0.2], { at: [0, 0.58, 0] }, 0.01);
});
const dish = forged((f) => {
  f.tube(ivory, 0.16, 0.24, 0.26, 16, { at: [0, 0.15, 0], tip: pale });
  f.tube(orange, 0.245, 0.245, 0.03, 16, { at: [0, 0.07, 0] });
  for (let i = 0; i < 5; i++) {
    const [r, y] = [0.1 + i * 0.075, 0.3 + i * i * 0.012];
    f.hoop(i % 2 ? 0x4fb9ae : slate, r, 0.03, 26, { at: [0, y, 0], turn: [HALF, 0, 0] });
  }
  for (let i = 0; i < 6; i++)
    f.box(steel, [0.36, 0.025, 0.025], {
      at: [0.2 * Math.cos(i * 1.047), 0.35, 0.2 * Math.sin(i * 1.047)],
      turn: [0, -i * 1.047, 0.32],
    });
  f.tube(0x79f2dc, 0.05, 0.05, 0.16, 10, { at: [0, 0.4, 0] });
});
/** A rail with a basket on it, lashed with cord. */
const basket = (tint: number, wide = 0.75) =>
  forged((f) => {
    for (const y of [0.04, 0.24, 0.44])
      for (const side of [-1, 1]) {
        f.tube(tint, 0.022, 0.022, 1.3, 7, { at: [0, y, side * wide * 0.5], turn: [0, 0, HALF] });
        f.tube(tint, 0.022, 0.022, wide, 7, { at: [side * 0.65, y, 0], turn: [HALF, 0, 0] });
      }
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1])
        f.tube(steel, 0.014, 0.014, 0.44, 6, { at: [-0.6 + i * 0.24, 0.24, side * wide * 0.5] });
    for (let i = 0; i < 8; i++)
      f.box(steel, [0.05, 0.016, wide], { at: [-0.6 + i * 0.17, 0.035, 0] });
    for (const x of [-0.4, 0.15])
      f.hoop(0xc9a15a, 0.05, 0.016, 10, { at: [x, 0.44, wide * 0.5], turn: [0, HALF, 0] });
    f.panel(orange, [0.3, 0.12, 0.02], { at: [0.2, 0.34, wide * 0.52] }, 0.008);
  });
/** A crown with teeth on the end of a drive. */
const drill = (r: number, tooth: number, head: number) =>
  forged((f) => {
    f.tube(slate, r * 0.62, r * 0.7, r * 1.5, 16, { at: [r * 0.95, r, 0], turn: [0, 0, HALF] });
    for (let i = 0; i < 4; i++)
      f.hoop(steel, r * 0.72, r * 0.07, 18, {
        at: [r * (0.5 + i * 0.3), r, 0],
        turn: [0, HALF, 0],
      });
    f.tube(head, r, r * 0.86, r * 0.6, 20, {
      at: [-r * 0.1, r, 0],
      turn: [0, 0, HALF],
      grain: 0.04,
    });
    f.tube(dark, r * 0.6, r * 0.6, r * 0.62, 16, { at: [-r * 0.12, r, 0], turn: [0, 0, HALF] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      f.cone(tooth, r * 0.16, r * 0.42, 5, {
        at: [-r * 0.55, r + r * 0.82 * Math.sin(a), r * 0.82 * Math.cos(a)],
        turn: [0, 0, HALF],
        grain: 0.15,
      });
    }
    f.panel(orange, [r * 0.5, r * 0.3, r * 0.9], { at: [r * 1.5, r * 1.55, 0] }, 0.02);
  });

/** Pearls in a cradle, each on a bed of salt petals between two caps. */
const pearls = (count: number, shell: number, petal: number, r: number) =>
  forged((f) => {
    const gap = r * 3.1;
    const long = count * gap;
    f.panel(slate, [long + 0.2, 0.08, r * 3], { at: [0, 0.06, 0], grain: 0.04 }, 0.02);
    for (const x of [-1, 1])
      f.panel(shell, [0.07, r * 2.6, r * 3.1], { at: [x * (long / 2 + 0.07), r * 1.4, 0] }, 0.03);
    for (const side of [-1, 1]) {
      const at: Triple = [0, r * 2.5, side * r * 1.35];
      f.tube(steel, 0.022, 0.022, long + 0.14, 8, { at, turn: [0, 0, HALF] });
      f.tube(copper, 0.016, 0.016, long + 0.1, 7, {
        at: [0, 0.13, side * r * 1.42],
        turn: [0, 0, HALF],
      });
    }
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * gap;
      f.tube(dark, r * 0.9, r * 1.1, 0.07, 18, { at: [x, 0.13, 0] });
      // The outer petals lie flatter than the ones that hold the pearl.
      for (const [ring, many] of [9, 7].entries())
        for (let k = 0; k < many; k++) {
          const a = (k / many) * TAU + ring * 0.35 + i;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const [out, up] = ring ? [r * 1.12, r * 1.05] : [r * 1.42, r * 0.72];
          const point = (away: number, high: number, wide: number): Triple => [
            x + c * away - s * wide,
            0.15 + high,
            s * away + c * wide,
          ];
          const [foot, tip, wide] = [r * 0.5, r * 0.12, r * (ring ? 0.42 : 0.5)];
          const [p, q] = [point(foot, 0, -tip), point(foot, 0, tip)];
          const [m, n] = [point(out * 0.86, up * 0.5, -wide), point(out * 0.86, up * 0.5, wide)];
          const [t, u] = [point(out, up, -tip), point(out, up, tip)];
          for (const [a0, b0, c0, d0] of [
            [p, q, n, m],
            [m, n, u, t],
          ] as const) {
            f.quad(a0, b0, c0, d0, [petal]);
            f.quad(d0, c0, b0, a0, [petal]);
          }
        }
      f.rock(0xf3efe6, r * 0.66, { at: [x, 0.15 + r * 0.8, 0], grain: 0 }, 2);
    }
  });

/** A hoop that stood ahead of a screw, with spars across it that all lean one way. */
const vanes = (spar: number, r: number, count: number) =>
  forged((f) => {
    f.hoop(orange, r, 0.045, 34, { at: [0, 0.2, 0], turn: [HALF, 0, 0] });
    f.hoop(steel, r * 0.97, 0.03, 34, { at: [0, 0.3, 0], turn: [HALF, 0, 0] });
    f.tube(slate, 0.14, 0.17, 0.3, 16, { at: [0, 0.22, 0] });
    f.tube(orange, 0.1, 0.14, 0.06, 16, { at: [0, 0.4, 0] });
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const at = (t: number, edge: number, thick: number): Triple => {
        const away = 0.12 + t * (r - 0.12);
        const round = a + t * 0.24;
        const wide = edge * (0.09 + 0.05 * t);
        // It lies aslant, so that water is turned on its way through.
        return [
          away * Math.cos(round) - wide * 0.72 * Math.sin(round),
          0.24 + wide * 0.9 + thick,
          away * Math.sin(round) + wide * 0.72 * Math.cos(round),
        ];
      };
      for (let k = 0; k < 6; k++) {
        const [p, q] = [k / 6, (k + 1) / 6];
        const tint = k === 5 ? steel : spar;
        f.quad(at(p, -1, 0.014), at(p, 1, 0.014), at(q, 1, 0.014), at(q, -1, 0.014), [tint]);
        f.quad(at(q, -1, -0.014), at(q, 1, -0.014), at(p, 1, -0.014), at(p, -1, -0.014), [tint]);
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3;
      f.tube(steel, 0.028, 0.028, 0.3, 7, { at: [r * Math.cos(a), 0.1, r * Math.sin(a)] });
    }
  });

/** Everything by its name, as it was before it broke. Lies on Y = 0. */
export const kit = {
  swim_fins: () =>
    forged((f) => {
      fin(f, 0x3fb0c9, [0.05, 0, -0.17], [0, 0.12, 0]);
      fin(f, 0x3fb0c9, [0.0, 0.02, 0.16], [0, -0.35, 0.06]);
    }),
  rebreather: () => mask,
  arc_cutter: () => held('arc-cutter'),
  field_lamp: () => lamp(ivory, orange, 0xffe9a8),
  pack_frame: () => backFrame(0xb98d63, 0.17, 0xc99a5c),
  skimmer: () => skimmer(false),
  sample_kit: () => held('sample-kit'),
  long_tongs: () => held('long-tongs'),
  tuned_pick: () => held('survey-pick'),
  reef_lamp: () => lamp(0x5d8f86, 0xe5bd8b, 0xffd66b, 5),
  long_skimmer: () => skimmer(true),
  wide_frame: () => backFrame(0xb7a6dd, 0.27, 0x8d7fb0, 7),
  fine_cutter: () =>
    forged((f) => {
      f.panel(dark, [0.12, 0.05, 0.045], { at: [0.17, 0.03, 0.07], turn: [0, -0.6, 0] }, 0.014);
      f.panel(0xe7e2c0, [0.24, 0.075, 0.075], { at: [0.04, 0.045, 0] }, 0.02);
      f.panel(0xdadc8d, [0.16, 0.02, 0.08], { at: [0.03, 0.08, 0] }, 0.006);
      for (let i = 0; i < 3; i++)
        f.tube(steel, 0.036, 0.036, 0.01, 12, {
          at: [-0.1 - i * 0.02, 0.045, 0],
          turn: [0, 0, HALF],
        });
      f.tube(dark, 0.01, 0.026, 0.12, 10, { at: [-0.21, 0.045, 0], turn: [0, 0, HALF] });
      f.tube(0xdadc8d, 0.004, 0.006, 0.09, 6, { at: [-0.3, 0.045, 0], turn: [0, 0, HALF] });
    }),
  still_lamp: () => lamp(0x8b8398, 0xe5bd8b, 0xffd9b8, 7),
  sail_mantle: () => mantle,
  core_cutter: () => drill(0.11, 0xe7d6ff, 0xb98d63),
  evening_lamp: () => lamp(0x7a5a3a, 0xc8703a, 0xffc24a, 4),
  vigil_lamp: () =>
    forged((f) => {
      f.hoop(0x9fb0c4, 0.14, 0.022, 22, { at: [0, 0.05, 0], turn: [HALF, 0, 0] });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.4;
        f.rock(0xe6ecff, 0.05, { at: [0.14 * Math.cos(a), 0.07, 0.14 * Math.sin(a)], grain: 0 }, 2);
        f.hoop(steel, 0.05, 0.008, 12, { at: [0.14 * Math.cos(a), 0.07, 0.14 * Math.sin(a)] });
      }
      f.panel(slate, [0.16, 0.05, 0.12], { at: [0.2, 0.04, 0] }, 0.015);
    }),
  cargo_pod: () => pod,
  long_cell: () => cells(3, 0x5fd0ff),
  soft_ducts: () => fans(0x6fbf5a, 0x8b9aa2, 4, 0x5e8f4a),
  wide_lamps: () => lampBar(2, 0.17, 0.5),
  sounder: () => dish,
  pressure_frame: () => ribs(0xc08a5a, ivory, 3, 0.78),
  race_fans: () => fans(orange, 0xd9dee0, 7),
  lacquered_hull: () => plating(0x8fd6b0, 0x5fa88a, 1.7, 1.3),
  timed_fans: () => fans(0xb9a5ea, 0xc7bfe0, 6),
  trench_frame: () => ribs(0x4a5a9c, 0xd8a184, 4, 0.82, 3.8, 0.07),
  storm_cell: () => cells(2, 0x7fe0d2, copper, 0.72),
  hull_armour: () => plating(0x6f6a86, hazard, 1.8, 1.4, 0.13),
  draught_frame: () => ribs(0x9fd0e6, 0x8d7a5c, 4, 0.86, 4, 0.06),
  still_frame: () => ribs(0x5fc4c0, 0xe8b9b0, 4, 0.9, 4.2, 0.12),
  cell_rack: () => cells(3, 0x7fe0d2, 0, 0.8),
  twin_jets: () =>
    forged((f) => {
      f.panel(ivory, [0.6, 0.36, 0.5], { at: [0.2, 0.3, 0], tip: pale }, 0.08);
      f.panel(orange, [0.62, 0.05, 0.2], { at: [0.2, 0.49, 0] }, 0.02);
      for (const side of [-1, 1]) {
        f.tube(slate, 0.17, 0.12, 0.42, 16, { at: [-0.28, 0.26, side * 0.21], turn: [0, 0, HALF] });
        f.hoop(0x8fd3e8, 0.17, 0.03, 18, { at: [-0.48, 0.26, side * 0.21], turn: [0, HALF, 0] });
        f.tube(dark, 0.12, 0.12, 0.05, 14, { at: [-0.47, 0.26, side * 0.21], turn: [0, 0, HALF] });
      }
    }),
  second_basket: () => basket(0x8d8468),
  lamp_crown: () =>
    forged((f) => {
      f.hoop(slate, 0.62, 0.05, 30, { at: [0, 0.16, 0], turn: [HALF, 0, 0] });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.2;
        const at: Triple = [0.62 * Math.cos(a), 0.2, 0.62 * Math.sin(a)];
        f.tube(ivory, 0.13, 0.09, 0.15, 14, { at, turn: [0, -a, -HALF] });
        f.tube(i % 2 ? 0x2b3a40 : 0xffd98a, 0.115, 0.115, 0.02, 14, {
          at: [0.71 * Math.cos(a), 0.2, 0.71 * Math.sin(a)],
          turn: [0, -a, -HALF],
        });
      }
    }),
  deep_frame: () => ribs(0x6f6a86, hazard, 3, 1.05, 4.4, 0.12),
  heavy_cutter: () => drill(0.34, 0x5a6a9a, 0xc9531f),
  draught_brace: () => ribs(0xb8324c, 0x9fd0e6, 3, 1.05, 4.2, 0.13),
  still_brace: () => ribs(0x5fc4c0, 0xe8b9b0, 3, 1.1, 4.4, 0.15),
  pressure_ribs: () => ribs(0x6d7c84, orange, 3, 1.35, 2.6, 0.12),
  silent_screws: () =>
    forged((f) => {
      f.tube(dark, 0.14, 0.2, 0.5, 14, { at: [0, 0.24, 0] });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const at = (t: number, edge: number, up: number): Triple => {
          const r = 0.16 + t * 0.92;
          const wide = 0.15 * Math.sin(Math.PI * (0.22 + 0.74 * t)) + 0.015;
          const round = a + t * 0.62 + (edge * wide) / r;
          return [
            r * Math.cos(round),
            0.28 + up - edge * wide * (0.62 - 0.4 * t),
            r * Math.sin(round),
          ];
        };
        for (let k = 0; k < 8; k++) {
          const [p, q] = [k / 8, (k + 1) / 8];
          f.quad(at(p, -1, 0.012), at(p, 1, 0.012), at(q, 1, 0.012), at(q, -1, 0.012), [0x9fb0c4]);
          f.quad(
            at(q, -1, -0.012),
            at(q, 1, -0.012),
            at(p, 1, -0.012),
            at(p, -1, -0.012),
            [0x7f8fa2],
          );
        }
      }
    }),
  light_bar: () => lampBar(4, 0.12, 0.36),
  long_cells: () => cells(2, 0x5fb3ae, 0, 1.7),
  flood_array: () => lampBar(6, 0.12, 0.34),
  heavy_plating: () => plating(0x4d6976, orange, 2.3, 1.7, 0.15),
  leaning_vanes: () => vanes(0x9fc4d4, 1.05, 7),
  pearl_cell: () => pearls(1, 0xd6e0fa, 0xf0c8c2, 0.3),
  pearl_bank: () => pearls(3, 0x8d8468, 0xf0aea6, 0.22),
  /** Upside down, on the collar that it hung from. */
  hull_scanner: () =>
    forged((f) => {
      for (const part of Object.values(eyeParts))
        f.graft(part(), ([x, y, z]) => [-z * 1.6, (0.23 - y) * 1.6, -x * 1.6]);
    }),
} as const satisfies Record<string, () => BufferGeometry>;
export type KitName = keyof typeof kit;

/** The bottom half of a travel case with foam in it, burst along one side. Open to the sky. */
export function box(long: number, wide: number, tint = ivory): BufferGeometry {
  return forged((f) => {
    const high = Math.min(0.24, wide * 0.42);
    f.panel(tint, [long, 0.05, wide], { at: [0, 0.025, 0], grain: 0.04 }, 0.02);
    for (const side of [-1, 1]) {
      f.panel(tint, [long, high, 0.05], { at: [0, high / 2, side * wide * 0.5], tip: pale }, 0.02);
      f.panel(tint, [0.05, high, wide], { at: [side * long * 0.5, high / 2, 0], tip: pale }, 0.02);
      f.panel(orange, [long * 0.5, 0.05, 0.02], {
        at: [0, high * 0.6, side * (wide * 0.5 + 0.03)],
      });
      for (const end of [-1, 1])
        f.panel(
          dark,
          [0.09, high * 1.04, 0.09],
          { at: [end * long * 0.5, high / 2, side * wide * 0.5] },
          0.02,
        );
    }
    f.box(foam, [long * 0.94, high * 0.45, wide * 0.92], { at: [0, high * 0.26, 0], grain: 0.12 });
    for (const x of [-0.28, 0.28])
      f.panel(steel, [0.07, 0.06, 0.04], { at: [x * long, high * 0.92, wide * 0.52] }, 0.01);
  });
}
/** Its lid, off its hinges and lying on its back. */
export function lid(long: number, wide: number, tint = ivory): BufferGeometry {
  return forged((f) => {
    f.panel(tint, [long, 0.05, wide], { at: [0, 0.03, 0], grain: 0.04 }, 0.02);
    f.box(foam, [long * 0.9, 0.05, wide * 0.88], { at: [0, 0.07, 0], grain: 0.16 });
    for (const side of [-1, 1])
      f.panel(tint, [long, 0.09, 0.04], { at: [0, 0.055, side * wide * 0.5] }, 0.015);
    f.panel(orange, [long * 0.5, 0.012, 0.09], { at: [0, 0.1, 0] }, 0.004);
  });
}

/** What a suit is made to look like: its shell, its joints, its trim and its visor. */
export interface Tailoring {
  readonly shell: number;
  readonly joint: number;
  readonly trim: number;
  readonly visor: number;
  /** Rings that stand out round each limb. */
  readonly rings: number;
  /** How heavy it is. 1 is a thin one. */
  readonly bulk: number;
}
export const suits = {
  pressure_suit: {
    shell: 0xdfe3df,
    joint: 0x3a5b78,
    trim: 0xf47736,
    visor: 0x8fb7d9,
    rings: 3,
    bulk: 1,
  },
  trench_suit: {
    shell: 0xd8683a,
    joint: 0x2c3d47,
    trim: 0xe7dec3,
    visor: 0x9fd4d8,
    rings: 4,
    bulk: 1.12,
  },
  fathom_suit: {
    shell: 0x7e8fd0,
    joint: 0x2b3050,
    trim: 0xe5bd8b,
    visor: 0xc6d4ff,
    rings: 5,
    bulk: 1.2,
  },
  draught_suit: {
    shell: 0x9fd0e6,
    joint: 0x34505f,
    trim: 0xe7dec3,
    visor: 0xd8f0ff,
    rings: 5,
    bulk: 1.2,
  },
  kiln_suit: {
    shell: 0xd99a4a,
    joint: 0x5a3a28,
    trim: 0xf3dcae,
    visor: 0xffe0a8,
    rings: 4,
    bulk: 1.28,
  },
  still_suit: {
    shell: 0x5fc4c0,
    joint: 0x24484c,
    trim: 0xe8b9b0,
    visor: 0xbfeee8,
    rings: 6,
    bulk: 1.3,
  },
} as const satisfies Record<string, Tailoring>;
export type SuitName = keyof typeof suits;

/** One limb of an empty suit along X from the origin: a cuff, plates and the ribbed joints between. */
function limb(
  f: Forge,
  { shell, joint, trim, rings, bulk }: Tailoring,
  long: number,
  r: number,
): void {
  const [thick, half] = [r * bulk, long / 2];
  for (const [x, l] of [
    [half * 0.45, half * 0.72],
    [half * 1.5, half * 0.66],
  ] as const) {
    f.tube(shell, thick * 0.92, thick, l, 14, { at: [x, 0, 0], turn: [0, 0, HALF], grain: 0.03 });
    f.tube(trim, thick * 1.06, thick * 1.06, 0.03, 14, { at: [x, 0, 0], turn: [0, 0, HALF] });
  }
  for (let i = 0; i < rings; i++)
    f.hoop(joint, thick * 0.86, thick * 0.2, 14, {
      at: [half * (0.82 + i * (0.34 / rings)), 0, 0],
      turn: [0, HALF, 0],
    });
  f.tube(steel, thick * 0.98, thick * 0.98, 0.05, 14, { at: [long, 0, 0], turn: [0, 0, HALF] });
  f.tube(dark, thick * 0.8, thick * 0.8, 0.055, 14, { at: [long, 0, 0], turn: [0, 0, HALF] });
}
/** The chest with its helmet ring, lying on its back with the neck towards -X. Hollow and empty. */
export function torso(cut: Tailoring): BufferGeometry {
  return forged((f) => {
    const { shell, joint, trim, bulk } = cut;
    const angles = Array.from({ length: 25 }, (_, i) => (i / 24) * TAU);
    const s = bulk;
    f.loft(
      [
        { x: -0.36, half: 0.15 * s, low: 0.02, high: 0.3 * s, square: 2.4 },
        { x: -0.28, half: 0.27 * s, low: 0, high: 0.36 * s, square: 2.8 },
        ...[-0.1, -0.094, -0.03, -0.024].map((x) => ({
          ...{ x, half: 0.29 * s, low: 0, high: 0.4 * s, square: 3 },
        })),
        { x: 0.22, half: 0.24 * s, low: 0.02, high: 0.33 * s, square: 2.8 },
        { x: 0.34, half: 0.22 * s, low: 0.03, high: 0.3 * s, square: 2.6 },
      ],
      angles,
      (x, y) => (x > 0.2 ? joint : Math.abs(x + 0.06) < 0.03 ? trim : y < 0.08 ? joint : shell),
    );
    for (let i = 0; i < 3; i++)
      f.hoop(joint, 0.2 * s, 0.035, 18, { at: [0.3 + i * 0.05, 0.16 * s, 0], turn: [0, HALF, 0] });
    f.hoop(steel, 0.17 * s, 0.032, 22, { at: [-0.38, 0.16 * s, 0], turn: [0, HALF, 0] });
    f.tube(dark, 0.15 * s, 0.15 * s, 0.03, 18, { at: [-0.37, 0.16 * s, 0], turn: [0, 0, HALF] });
    f.panel(slate, [0.2, 0.05, 0.22], { at: [0.02, 0.41 * s, 0] }, 0.02);
    f.panel(trim, [0.05, 0.03, 0.15], { at: [-0.05, 0.445 * s, 0] }, 0.008);
    for (const side of [-1, 1]) {
      f.hoop(steel, 0.11 * s, 0.028, 16, { at: [-0.18, 0.2 * s, side * 0.29 * s] });
      f.tube(dark, 0.1 * s, 0.1 * s, 0.02, 14, {
        at: [-0.18, 0.2 * s, side * 0.285 * s],
        turn: [HALF, 0, 0],
      });
      f.tube(copper, 0.015, 0.015, 0.3, 7, {
        at: [0.0, 0.36 * s, side * 0.17],
        turn: [0, 0, HALF],
      });
    }
  });
}
export function helmet({ shell, trim, visor, joint, bulk }: Tailoring): BufferGeometry {
  return forged((f) => {
    const r = 0.21 * bulk;
    f.rock(shell, r, { at: [0, r * 0.95, 0], scale: [1.05, 0.96, 1], grain: 0.02 }, 3);
    f.rock(visor, r * 0.93, { at: [-r * 0.24, r, 0], scale: [0.98, 0.7, 0.84], grain: 0.02 }, 3);
    f.hoop(trim, r * 0.76, 0.02, 24, {
      at: [-r * 0.62, r, 0],
      turn: [0, HALF, 0],
      scale: [1.08, 0.84, 1],
    });
    f.hoop(steel, r * 0.8, 0.03, 22, { at: [0, r * 0.12, 0], turn: [HALF, 0, 0] });
    for (const side of [-1, 1])
      f.tube(joint, 0.05, 0.06, 0.05, 12, { at: [0.02, r, side * r], turn: [HALF, 0, 0] });
    f.tube(bright, 0.028, 0.028, 0.1, 10, { at: [r * 0.7, r * 1.5, 0.05], turn: [0, 0, 0.5] });
  });
}
export const arm = (cut: Tailoring) =>
  forged((f) => {
    limb(f, cut, 0.62, 0.085);
    f.panel(cut.joint, [0.16, 0.07 * cut.bulk, 0.11], { at: [-0.06, 0, 0], grain: 0.05 }, 0.03);
    for (let i = 0; i < 3; i++)
      f.panel(cut.joint, [0.09, 0.03, 0.028], { at: [-0.17, 0.005, (i - 1) * 0.036] }, 0.012);
    f.panel(cut.joint, [0.07, 0.03, 0.03], { at: [-0.07, 0.0, 0.075], turn: [0, 0.7, 0] }, 0.012);
  });
export const leg = (cut: Tailoring) =>
  forged((f) => {
    limb(f, cut, 0.86, 0.11);
    f.panel(cut.joint, [0.13, 0.32, 0.15], { at: [-0.06, 0.07, 0], grain: 0.04 }, 0.04);
    f.panel(cut.trim, [0.04, 0.34, 0.16], { at: [-0.13, 0.07, 0] }, 0.015);
  });
