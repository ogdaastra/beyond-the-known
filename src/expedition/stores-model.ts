import { Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';
import type { Fixing, WreckModel } from './wreck-models';
import { bright, dark, foam, hazard, ivory, loose, orange, pale, steel } from './wreck-parts';

/** Three drums stand in a cage, and a fourth lies where it rolled out. */
const stood: readonly number[] = [-0.56, 0, 0.56];
const [wide, tall, foot] = [0.245, 0.74, 0.17];
const strayed = { at: [0.42, 0.23, 1.02] as Vec3, turn: 0.5 };
/** The way its lid faces. */
const out = new Vector3(Math.sin(strayed.turn), 0, Math.cos(strayed.turn));
const over = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out);
/** Lay something down that was made standing up. */
function fell(f: Forge, at: Vec3, make: (f: Forge) => void): void {
  const one = new Forge(0);
  make(one);
  const point = new Vector3();
  f.graft(one, ([x, y, z]) => {
    point.set(x, y, z).applyQuaternion(over);
    return [point.x + at[0], point.y + at[1], point.z + at[2]];
  });
}
const mouth = out
  .clone()
  .multiplyScalar(tall + 0.02)
  .add(new Vector3(...strayed.at))
  .toArray();

function drum(f: Forge, x: number, y: number): void {
  f.tube(ivory, wide, wide, tall, 28, { at: [x, y + tall / 2, 0], tip: pale, grain: 0.05 });
  for (const [up, tint] of [
    [0.05, steel],
    [0.25, ivory],
    [0.49, orange],
    [0.7, steel],
  ] as const)
    // prettier-ignore
    f.hoop(tint, wide + 0.004, 0.016, 28, { at: [x, y + up, 0], turn: [1.571, 0, 0], grain: 0.03 });
  f.tube(foam, wide * 0.86, wide * 0.86, 0.02, 20, { at: [x, y + tall, 0], grain: 0.04 });
  f.panel(hazard, [0.16, 0.12, 0.012], { at: [x, y + 0.37, wide], grain: 0.04 }, 0.01);
}
/** Screwed down, with a bar across it to turn it by. */
const lid = (f: Forge) => {
  f.tube(steel, wide * 0.94, wide, 0.05, 26, { grain: 0.04 });
  f.tube(orange, wide * 0.5, wide * 0.55, 0.03, 20, { at: [0, 0.035, 0], grain: 0.02 });
  f.panel(dark, [wide * 1.5, 0.035, 0.05], { at: [0, 0.062, 0], turn: [0, 0.6, 0] }, 0.012);
};
const capped = (x: number): Fixing => ({
  shape: loose(lid),
  hinge: [x, foot + tall + 0.02, 0],
  at: [x, foot + tall + 0.03, 0],
  half: [wide, 0.07, wide],
  work: [x, foot + tall + 0.08, 0.05],
  comesOff: true,
  sound: 'valve',
});

function body(): BufferGeometry {
  const f = new Forge(0.4);
  f.panel(steel, [1.86, 0.07, 0.72], { at: [0, 0.13, 0], grain: 0.06 }, 0.02);
  for (const z of [-0.26, 0.26])
    f.panel(dark, [1.96, 0.1, 0.11], { at: [0, 0.05, z], grain: 0.04 }, 0.025);
  for (const x of stood) drum(f, x, foot);
  fell(f, strayed.at, (one) => {
    drum(one, 0, 0);
  });
  for (const x of [-0.93, 0.93])
    for (const z of [-0.34, 0.34]) {
      // One corner took the landing.
      const bent = x > 0 && z > 0;
      f.tube(steel, 0.024, 0.024, 1.12, 10, {
        at: [x + (bent ? 0.1 : 0), 0.7, z + (bent ? 0.06 : 0)],
        turn: bent ? [0.11, 0, -0.18] : [0, 0, 0],
        grain: 0.05,
      });
      f.tube(orange, 0.036, 0.036, 0.12, 10, { at: [x, 0.24, z], grain: 0.03 });
    }
  for (const y of [0.62, 1.24]) {
    f.tube(steel, 0.018, 0.018, 1.86, 8, { at: [0, y, -0.34], turn: [0, 0, 1.571], grain: 0.04 });
    f.tube(steel, 0.018, 0.018, 0.68, 8, { at: [-0.93, y, 0], turn: [1.571, 0, 0], grain: 0.04 });
  }
  f.tube(steel, 0.018, 0.018, 1.9, 8, { at: [0.03, 1.21, 0.37], turn: [0.03, 0, 1.6] });
  f.tube(steel, 0.018, 0.018, 0.7, 8, { at: [1.02, 1.2, 0.02], turn: [1.5, 0, 0] });
  // Where it hung from, and what is left of the line.
  for (const x of [-0.93, 0.93]) f.hoop(bright, 0.06, 0.012, 14, { at: [x, 1.31, -0.34] });
  return f.buildSmooth(0.4, 0.5);
}

export const stores: WreckModel = {
  body,
  silent: true,
  solids: [
    { at: [0, 0.54, 0], half: [0.86, 0.38, 0.25] },
    { at: [0, 0.08, 0], half: [0.98, 0.09, 0.36] },
    {
      at: [(strayed.at[0] + mouth[0]) / 2, 0.22, (strayed.at[2] + mouth[2]) / 2],
      half: [0.3, 0.22, 0.36],
    },
  ],
  stance: [0.9, 0.7],
  fixings: {
    strap: {
      shape: loose((f) => {
        for (const y of [-0.17, 0.17]) {
          f.panel(orange, [1.9, 0.055, 0.012], { grain: 0.05, at: [0, y, 0] }, 0.005);
          for (const x of [-0.95, 0.95])
            f.panel(orange, [0.012, 0.055, 0.3], { grain: 0.05, at: [x, y, -0.15] }, 0.005);
        }
        f.panel(bright, [0.13, 0.46, 0.03], { at: [0.28, 0, 0.012], grain: 0.03 }, 0.012);
        f.panel(dark, [0.05, 0.2, 0.04], { at: [0.28, 0.02, 0.035], grain: 0 }, 0.012);
      }),
      hinge: [0, 0.6, 0.275],
      at: [0, 0.6, 0.29],
      half: [0.96, 0.24, 0.04],
      work: [0.28, 0.62, 0.33],
      comesOff: true,
    },
    drum_left: capped(-0.56),
    drum_middle: capped(0),
    drum_right: capped(0.56),
    drum_loose: {
      shape: loose((f) => {
        fell(f, [0, 0, 0], lid);
      }),
      hinge: mouth,
      at: mouth,
      half: [0.24, 0.24, 0.14],
      work: [mouth[0] + 0.05, mouth[1], mouth[2] + 0.1],
      comesOff: true,
      sound: 'valve',
    },
  },
};
