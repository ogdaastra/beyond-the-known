import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Vec3 } from '../contracts';
import { BAYS, isFull, type Cells } from './charger';
import { Forge } from './forge';

/** The middle of a charger over the floor it hangs above, and half of how wide and high it is. */
export const chargerAt = { up: 1.42, wide: 0.22, high: 0.27, deep: 0.13 } as const;

const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const navy = 0x24384a;
const dark = 0x1c2731;
const steel = 0x7d8a92;
const orange = 0xe8703a;
const paper = 0xefe8d6;

export const PITCH = 0.09;
/** The first one is on the left of whoever faces it. */
export const across = (bay: number) => ((BAYS - 1) / 2 - bay) * PITCH;
/** The foot of a battery that stands in its bay. */
export const FOOT = 0.018;
const STEPS = 5;
const step = (i: number): Vec3 => [0.0735, -0.158 + i * 0.026, 0];

/**
 * The housing as a vehicle has it: the one in a home is in cabin-machines.ts. It hangs with its back
 * at x = 0 and faces +X, over a floor at 0.
 */
export function chargerShape(): { readonly body: Forge; readonly glow: Forge } {
  const { up, wide, high, deep } = chargerAt;
  const f = new Forge(0);
  const g = new Forge(0);
  const put = (colour: number, size: Vec3, [x, y, z]: Vec3, edge?: number) =>
    f.panel(colour, size, { at: [x, up + y, z], grain: 0 }, edge);
  put(navy, [0.03, high * 2 - 0.03, wide * 2 - 0.03], [0.015, 0, 0], 0.01);
  // A frame of cast panels round the bays, with an orange lip that the batteries stand behind.
  for (const side of [-1, 1])
    put(cream, [deep, high * 2, 0.036], [deep / 2, 0, side * (wide - 0.018)], 0.012);
  put(pale, [deep + 0.012, 0.05, wide * 2], [deep / 2 + 0.006, high - 0.025, 0], 0.014);
  put(cream, [deep, 0.05, wide * 2], [deep / 2, 0.025 - high, 0], 0.014);
  put(orange, [0.018, 0.026, wide * 2 - 0.074], [deep - 0.018, 0.034, 0], 0.006);
  put(dark, [deep - 0.02, 0.022, wide * 2 - 0.074], [(deep - 0.02) / 2, FOOT - 0.011, 0], 0.004);
  put(cream, [0.05, 0.19, wide * 2 - 0.074], [0.04, -0.107, 0], 0.01);
  for (let bay = 0; bay < BAYS; bay++) {
    const z = across(bay);
    // Two contacts and a clip behind each battery, and the dark window of its meter below.
    for (const side of [-1, 1])
      f.box(0xc98f4a, [0.012, 0.07, 0.007], { at: [0.036, up + 0.1, z + side * 0.012], grain: 0 });
    f.box(steel, [0.03, 0.012, 0.05], { at: [0.045, up + 0.19, z], grain: 0 });
    put(dark, [0.012, 0.142, 0.062], [0.066, -0.106, z], 0.004);
    if (bay) f.box(0x3b5266, [0.07, 0.17, 0.006], { at: [0.05, up + 0.115, z + PITCH / 2] });
  }
  // Four screws, a paper label, and the lead that goes up into the wall.
  for (const side of [-1, 1])
    for (const [y, x] of [
      [high - 0.026, deep + 0.012],
      [0.026 - high, deep],
    ] as const) {
      f.tube(steel, 0.008, 0.008, 0.006, 8, {
        at: [x + 0.002, up + y, side * (wide - 0.02)],
        turn: [0, 0, Math.PI / 2],
        grain: 0,
      });
      f.box(dark, [0.002, 0.003, 0.012], {
        at: [x + 0.0055, up + y, side * (wide - 0.02)],
        turn: [side * 0.6 + y, 0, 0],
        grain: 0,
      });
    }
  f.box(paper, [0.002, 0.024, 0.13], { at: [deep + 0.0125, up + high - 0.026, 0.06], grain: 0 });
  for (const [i, long] of [0.1, 0.07].entries())
    f.box(dark, [0.002, 0.004, long], {
      at: [deep + 0.0135, up + high - 0.021 - i * 0.01, 0.06 + (0.1 - long) / 2],
      grain: 0,
    });
  for (let i = 0; i < 3; i++)
    f.box(orange, [0.002, 0.024, 0.012], {
      at: [deep + 0.0125, up + high - 0.026, -0.13 + i * 0.022],
      grain: 0,
    });
  f.tube(dark, 0.013, 0.013, 0.18, 8, { at: [0.022, up + high + 0.08, -0.15], grain: 0 });
  f.hoop(steel, 0.016, 0.005, 10, {
    at: [0.022, up + high + 0.03, -0.15],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  put(steel, [0.05, 0.07, 0.07], [0.025, high + 0.2, -0.15], 0.012);
  // A lamp over the bays, so that they can be seen into.
  g.box(0xffe2b4, [0.012, 0.006, wide * 2 - 0.12], { at: [0.1, up + high - 0.053, 0], grain: 0 });
  return { body: f, glow: g };
}

/** One battery, standing on its foot. The ones in a hand look the same. */
export function batteryShape(size = 1): Forge {
  const f = new Forge(0);
  const s = (n: number) => n * size;
  f.panel(0x2b3a44, [s(0.056), s(0.128), s(0.056)], { at: [0, s(0.064), 0], grain: 0 }, s(0.01));
  f.panel(0x3fb0d8, [s(0.059), s(0.032), s(0.059)], { at: [0, s(0.086), 0], grain: 0 }, s(0.006));
  f.box(paper, [s(0.002), s(0.022), s(0.03)], { at: [s(0.0288), s(0.044), 0], grain: 0 });
  f.tube(0xffd08a, s(0.015), s(0.015), s(0.016), 24, { at: [0, s(0.136), 0], grain: 0 });
  return f;
}
const segment = () => new Forge(0).box(0xffffff, [0.004, 0.018, 0.05], { grain: 0 }).build(0);

const LIT = new Color(0x7fe0c0);
const FULL = new Color(0xc4ffe6);
const DARK = new Color(0x182a33);
const WAITS = new Color(0xffb45c);

export interface Charging {
  readonly cells: Cells;
  /** It gets enough power to go on. */
  readonly fed: boolean;
}

export const chargerShapes = {
  battery: () => batteryShape().buildSmooth(0, 0.6, 1000),
  segment,
} satisfies Record<string, () => BufferGeometry>;

/**
 * The batteries that stand in some chargers, and the meter below each of them. Five steps lit are a
 * full battery. The step that is being filled blinks. Without power, only the lowest one is lit.
 */
export class ChargerDisplay {
  readonly batteries: InstancedMesh;
  readonly meters: InstancedMesh;
  private shown = '';
  private readonly colour = new Color();

  constructor(
    shapes: Readonly<Record<keyof typeof chargerShapes, BufferGeometry>>,
    paint: Material,
    lamp: Material,
    private readonly bases: readonly Matrix4[],
  ) {
    const count = bases.length * BAYS;
    this.batteries = new InstancedMesh(shapes.battery, paint, count);
    this.meters = new InstancedMesh(shapes.segment, lamp, count * STEPS);
    this.batteries.name = 'charger-batteries';
    this.meters.name = 'charger-meters';
    this.batteries.instanceMatrix.setUsage(DynamicDrawUsage);
    // Whoever moves them knows where they are. The bounds of one battery would hide them all.
    this.batteries.frustumCulled = this.meters.frustumCulled = false;
    const at = new Matrix4();
    for (const [n, base] of bases.entries())
      for (let bay = 0; bay < BAYS; bay++)
        for (let i = 0; i < STEPS; i++) {
          const [x, y] = step(i);
          at.makeTranslation(x, chargerAt.up + y, across(bay)).premultiply(base);
          const index = (n * BAYS + bay) * STEPS + i;
          this.meters.setMatrixAt(index, at);
          this.meters.setColorAt(index, DARK);
        }
  }

  update(time: number, still: boolean, state: (index: number) => Charging): void {
    const on = still || time % 1.2 < 0.75;
    const states = this.bases.map((_, i) => state(i));
    const now = states
      .map(
        ({ cells, fed }) =>
          `${String(fed)}${cells.map((c) => (c === null ? '-' : isFull(c) ? 'f' : Math.floor(c * STEPS))).join('')}`,
      )
      .join('|')
      .concat(String(on));
    if (now === this.shown) return;
    this.shown = now;
    const at = new Matrix4();
    let standing = 0;
    for (const [n, { cells, fed }] of states.entries()) {
      const base = this.bases[n];
      if (!base) continue;
      for (const [bay, cell] of cells.entries()) {
        if (cell !== null) {
          at.makeTranslation(0.076, chargerAt.up + FOOT, across(bay)).premultiply(base);
          this.batteries.setMatrixAt(standing++, at);
        }
        const steps = cell === null ? 0 : isFull(cell) ? STEPS : Math.floor(cell * STEPS);
        for (let i = 0; i < STEPS; i++) {
          this.colour.copy(DARK);
          if (cell !== null && !fed && steps < STEPS) this.colour.copy(i ? DARK : WAITS);
          else if (i < steps) this.colour.copy(steps === STEPS ? FULL : LIT);
          else if (cell !== null && i === steps && on) this.colour.copy(LIT);
          this.meters.setColorAt((n * BAYS + bay) * STEPS + i, this.colour);
        }
      }
    }
    this.batteries.count = standing;
    this.batteries.instanceMatrix.needsUpdate = true;
    if (this.meters.instanceColor) this.meters.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.batteries, this.meters]) {
      mesh.removeFromParent();
      mesh.dispose();
    }
  }
}
