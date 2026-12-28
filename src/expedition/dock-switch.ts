import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { paints } from './cabin-bits';
import { Forge } from './forge';
import { type Joiner, through } from './joinery';

/** The middle of the switch in the frame of its dock, on the wall between the lead and the hatch. */
export const switchAt: Vec3 = [1, 1.3, 0.95];
/** Its lamp, while what lies in the dock is charged, and while it is not. */
export const SWITCHED = { on: 0x7fe0c0, off: 0xd0542e } as const;

const [x, y, z] = switchAt;
const PIVOT = y - 0.02;

/** The box on the wall, with the cable that runs up to the charging lead. */
export function dockSwitch(j: Joiner): void {
  const { iron, steel, rubber, brass } = paints;
  const face = z - 0.01;
  j.block(iron, [0.15, 0.25, 0.06], { at: [x, y, z + 0.02], edge: 0.012, steps: 2, bare: '+z' });
  j.block({ ...steel, dim: 0.9 }, [0.036, 0.13, 0.008], { at: [x, PIVOT, z - 0.013], edge: 0.002 });
  for (const across of [-1, 1])
    for (const up of [-1, 1])
      j.screw(steel, 0.007, {
        at: [x + across * 0.058, y + up * 0.108, face],
        turn: [-Math.PI / 2, 0, 0],
      });
  j.tube(
    rubber,
    through(
      [
        [x, y + 0.11, z + 0.03],
        [x, y + 0.27, z + 0.03],
        [x - 0.05, y + 0.32, z + 0.03],
        [x - 0.26, y + 0.32, z + 0.03],
      ],
      14,
    ),
    0.011,
    { sides: 8 },
  );
  for (const up of [0.15, 0.24])
    j.block(brass, [0.034, 0.012, 0.008], { at: [x, y + up, z + 0.02], edge: 0.003 });
}

/** What its lever turns about, and the tab on the end of that. Out of the wall is -Z. */
export const leverAt: Vec3 = [x, PIVOT, z - 0.013];
export const leverTab: Vec3 = [0, 0.062, -0.041];
/** Up is on and down is off, as on every breaker: radians about its own X. */
export const leverTurn = (off: number): number => 2 * Math.atan2(leverTab[1], leverTab[2]) * off;
/** The lever while it is on, from what it turns about. */
export function dockLever(): BufferGeometry {
  const f = new Forge(0);
  f.box(0x9aa7ad, [0.02, 0.075, 0.018], { at: [0, 0.028, -0.021], turn: [-0.5, 0, 0], grain: 0 });
  f.panel(0xe8703a, [0.06, 0.03, 0.03], { at: [...leverTab], grain: 0 }, 0.008);
  return f.buildSmooth(0);
}

export const dockLamp = (): BufferGeometry =>
  new Forge(0)
    .box(0xffffff, [0.05, 0.018, 0.012], { at: [x, y + 0.095, z - 0.013], grain: 0 })
    .build(0);
