import { Matrix3, Matrix4, type BufferGeometry } from 'three';
import { Forge } from './forge';
import {
  around,
  Batch,
  casing,
  cover,
  fill,
  passage,
  passageLamps,
  strut,
  type Parts,
} from './habitat-models';
import { POD } from './habitat-shapes';

/** What a small home far from anywhere is made of. */
type Triple = readonly [number, number, number];

const dark = 0x1c2731;
const steel = 0x7d8a92;
const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const seam = 0x5c625f;
const orange = 0xe8703a;

/** The middle of the chamber. Its door is where every other airlock has one. */
const middle = (POD.x0 + POD.x1) / 2;
const shift = ([x, y, z]: Triple): Triple => [x + middle, y, z];

/** Two finished parts as one, with the second set down somewhere else. */
function join(
  a: BufferGeometry | undefined,
  b: BufferGeometry | undefined,
  matrix: Matrix4,
  channels: 3 | 4 = 3,
): BufferGeometry {
  const still = new Matrix4();
  const joined = new Batch(channels)
    .add(a, still, new Matrix3())
    .add(b, matrix, new Matrix3().getNormalMatrix(matrix))
    .build();
  a?.dispose();
  b?.dispose();
  return joined;
}

/** One chamber that is airlock, shelter and store. The far end is a wall with a window in it. */
export function pod(): Parts {
  const tube = passage((POD.x1 - POD.x0) / 2, 0);
  const hull = new Forge().graft(tube.hull, shift);
  const cabin = new Forge().graft(tube.cabin, shift);
  const glow = new Forge(0);
  for (const x of [-2.2, -1.1, 0, 1])
    hull.loft(
      [
        casing(x - 0.08, 0.02),
        casing(x - 0.05, 0.1),
        casing(x + 0.05, 0.1),
        casing(x + 0.08, 0.02),
      ],
      around,
      () => (x > 0.5 || x < -2 ? orange : seam),
    );
  for (const side of [-1, 1]) {
    // Its air, in two long bottles, and the skids it was dropped on.
    hull.tube(cream, 0.17, 0.17, 2.1, 12, {
      at: [-0.6, 0.5, side * 1.36],
      turn: [0, 0, Math.PI / 2],
      tip: pale,
      grain: 0,
    });
    for (const x of [-1.68, 0.48])
      hull.rock(orange, 0.17, { at: [x, 0.5, side * 1.36], grain: 0 }, 1);
    strut(hull, steel, [-2.6, -0.3, side * 0.95], [1.5, -0.3, side * 0.95], 0.12);
    hull.box(orange, [0.1, 2.7, 0.1], { at: [1.46, 1.1, side * 1.08], grain: 0 });
    glow.box(0xffdca8, [0.03, 1.5, 0.05], { at: [1.515, 1.2, side * 1.08], grain: 0 });
    glow.box(0xffe2b4, [2.9, 0.03, 0.05], { at: [-0.7, 1.36, side * 0.985], grain: 0 });
    cabin.tube(0x7a868c, 0.05, 0.05, 3.5, 8, {
      at: [-0.6, 2.16, side * 0.8],
      turn: [0, 0, Math.PI / 2],
      grain: 0,
    });
  }
  hull.box(orange, [0.1, 0.1, 2.26], { at: [1.46, 2.48, 0], grain: 0 });
  // A lifting eye, a hatch for the habitat builder and a stub of an aerial on the roof.
  hull.hoop(steel, 0.17, 0.035, 14, { at: [-0.6, 2.84, 0], turn: [0, Math.PI / 2, 0] });
  hull.panel(dark, [0.9, 0.08, 0.7], { at: [0.4, 2.64, 0] });
  hull.tube(steel, 0.02, 0.03, 0.9, 6, { at: [-1.9, 3.05, 0.4] });
  glow.rock(0xff9a4a, 0.045, { at: [-1.9, 3.52, 0.4] }, 1);

  // The panel that works the pump, a net of rope and tools, and a drain under the door.
  cabin.panel(0x52646e, [0.5, 0.62, 0.08], { at: [0.75, 1.32, 0.95], grain: 0 });
  cabin.panel(orange, [0.09, 0.3, 0.09], { at: [0.62, 1.28, 0.89], turn: [0.5, 0, 0], grain: 0 });
  glow.box(0x8df1ff, [0.2, 0.12, 0.02], { at: [0.84, 1.45, 0.9], grain: 0 });
  for (const [i, tint] of [0x86f3c8, 0xffdc97, 0xff8a5a].entries())
    glow.box(tint, [0.04, 0.04, 0.02], { at: [0.78 + i * 0.07, 1.22, 0.9], grain: 0 });
  for (let i = 0; i < 4; i++)
    cabin.hoop([orange, 0x3f6076, 0xb98a3e, orange][i] ?? orange, 0.15 - i * 0.012, 0.022, 14, {
      at: [-0.5 + i * 0.03, 1.5 - i * 0.02, -0.93 + i * 0.02],
      grain: 0,
    });
  cabin.panel(0x3f6076, [0.46, 0.3, 0.16], { at: [-1.1, 1.52, -0.9], tip: 0x5a8098 });
  cabin.box(dark, [0.9, 0.01, 0.9], { at: [0.7, 0.006, 0], grain: 0 });
  for (let i = 0; i < 6; i++)
    cabin.box(steel, [0.05, 0.02, 0.86], { at: [0.34 + i * 0.145, 0.014, 0], grain: 0 });
  glow.box(0xffe2b4, [2.4, 0.03, 0.3], { at: [-0.7, 2.36, 0], grain: 0 });

  const end = cover();
  const back = new Matrix4().makeRotationY(Math.PI).setPosition(POD.x0, 0, 0);
  const baked = cabin.bakeRoom(
    passageLamps(1.9).map((lamp) => ({ ...lamp, at: shift(lamp.at) })),
    fill,
    { min: [-9, 0, -1], max: [9, 2.38, 1] },
  );
  return {
    hull: join(hull.buildSmooth(0), end.hull, back),
    cabin: join(baked, end.cabin, back),
    glow: join(glow.build(0.001), end.glow, back),
    ...(end.glass && { glass: join(undefined, end.glass, back, 4) }),
  };
}

/** Tall enough to be heard from the far side of the map, and guyed against the weather. */
export function mast(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  const top = 5.2;
  f.panel(0x36424d, [0.8, 0.16, 0.8], { at: [0, 0.08, 0] });
  f.panel(cream, [0.34, 0.6, 0.44], { at: [0.1, 0.46, 0], tip: pale, grain: 0 });
  f.box(orange, [0.35, 0.06, 0.45], { at: [0.1, 0.62, 0], grain: 0 });
  // Three legs that close as they climb, tied together by rungs.
  const leg = (i: number, t: number): Triple => {
    const turn = (i * Math.PI * 2) / 3;
    const reach = 0.26 - 0.2 * t;
    return [Math.cos(turn) * reach - 0.06, 0.1 + t * top, -Math.sin(turn) * reach];
  };
  for (let i = 0; i < 3; i++) {
    strut(f, steel, leg(i, 0), leg(i, 1), 0.045);
    for (let n = 0; n < 9; n++) {
      strut(f, seam, leg(i, n / 9), leg((i + 1) % 3, n / 9), 0.022);
      strut(f, seam, leg(i, n / 9), leg((i + 1) % 3, (n + 1) / 9), 0.018);
    }
    const turn = ((i + 0.5) * Math.PI * 2) / 3;
    strut(f, dark, [-0.06, 3.6, 0], [Math.cos(turn) * 0.62, 0.04, -Math.sin(turn) * 0.62], 0.014);
  }
  // A shallow dish that looks to the horizon, and a whip above the lamp.
  f.cone(pale, 0.46, 0.2, 14, { at: [0.2, 4.35, 0], turn: [0, 0, Math.PI / 2], grain: 0.02 });
  f.tube(orange, 0.02, 0.02, 0.36, 6, { at: [0.42, 4.35, 0], turn: [0, 0, Math.PI / 2] });
  f.rock(dark, 0.05, { at: [0.6, 4.35, 0] }, 1);
  f.tube(steel, 0.008, 0.014, 0.8, 5, { at: [-0.06, top + 0.6, 0] });
  f.box(dark, [0.16, 0.05, 0.16], { at: [-0.06, top + 0.12, 0], grain: 0 });
  glow.rock(0xffb45c, 0.075, { at: [-0.06, top + 0.2, 0], grain: 0 }, 1);
  glow.box(0x8df1ff, [0.02, 0.14, 0.2], { at: [0.28, 0.46, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Where the blades turn, in the frame of the turbine. */
export const hub = [0.52, 2.35, 0] as const;

export function turbine(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  f.tube(0x36424d, 0.46, 0.6, 0.2, 12, { at: [0, 0.1, 0] });
  f.tube(steel, 0.075, 0.13, 2.1, 10, { at: [0, 1.2, 0], grain: 0 });
  f.box(orange, [0.24, 0.3, 0.24], { at: [0, 0.6, 0], grain: 0 });
  f.tube(cream, 0.17, 0.2, 0.86, 12, {
    at: [0.02, hub[1], 0],
    turn: [0, 0, -Math.PI / 2],
    tip: pale,
    grain: 0,
  });
  f.cone(orange, 0.17, 0.3, 12, { at: [-0.55, hub[1], 0], turn: [0, 0, Math.PI / 2], grain: 0 });
  // The tail that keeps it facing the flow.
  f.panel(pale, [0.42, 0.62, 0.03], { at: [-0.78, hub[1] + 0.12, 0], tip: orange, grain: 0 });
  glow.box(0x86f3c8, [0.02, 0.05, 0.12], { at: [0.13, 0.64, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Three broad blades and a nose, turning round X. */
export function rotor(): BufferGeometry {
  const f = new Forge(0);
  f.cone(orange, 0.15, 0.24, 12, { at: [0.12, 0, 0], turn: [0, 0, -Math.PI / 2], grain: 0 });
  for (let i = 0; i < 3; i++) {
    const turn = (i * Math.PI * 2) / 3;
    const [y, z] = [Math.cos(turn), Math.sin(turn)];
    const blade = new Forge(0)
      .panel(0xffffff, [0.05, 0.82, 0.24], { at: [0, 0.52, 0], turn: [0, 0.5, 0], grain: 0 })
      .build(0.001)
      .rotateX(turn);
    f.part(blade, pale, { grain: 0.04 });
    f.rock(orange, 0.06, { at: [0, y * 0.93, z * 0.93], grain: 0 }, 1);
  }
  return f.buildSmooth(0);
}
