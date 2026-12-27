import type { BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';

/** The middle of the switch in the frame of its dock, on the wall between the lead and the hatch. */
export const switchAt: Vec3 = [1, 1.3, 0.95];
/** Its lamp, while what lies in the dock is charged, and while it is not. */
export const SWITCHED = { on: 0x7fe0c0, off: 0xd0542e } as const;

const [x, y, z] = switchAt;
const PIVOT = y - 0.02;

/** The box on the wall, with the cable that runs up to the charging lead. */
export function dockSwitch(cabin: Forge): void {
  cabin.panel(0x2b3a44, [0.15, 0.25, 0.06], { at: [x, y, z + 0.02], grain: 0 }, 0.012);
  cabin.box(0x8d979b, [0.036, 0.13, 0.008], { at: [x, PIVOT, z - 0.013], grain: 0 });
  cabin.box(0x2b3a44, [0.022, 0.2, 0.022], { at: [x, y + 0.22, z + 0.03], grain: 0 });
  cabin.box(0x2b3a44, [0.27, 0.022, 0.022], { at: [x - 0.124, y + 0.32, z + 0.03], grain: 0 });
}

/** Up is on and down is off, as on every breaker. */
export function dockLever(off: boolean): BufferGeometry {
  const way = off ? -1 : 1;
  const f = new Forge(0);
  f.box(0x9aa7ad, [0.02, 0.075, 0.018], {
    at: [x, PIVOT + way * 0.028, z - 0.034],
    turn: [way * -0.5, 0, 0],
    grain: 0,
  });
  f.panel(
    0xe8703a,
    [0.06, 0.03, 0.03],
    { at: [x, PIVOT + way * 0.062, z - 0.054], grain: 0 },
    0.008,
  );
  return f.buildSmooth(0);
}

export const dockLamp = (): BufferGeometry =>
  new Forge(0)
    .box(0xffffff, [0.05, 0.018, 0.012], { at: [x, y + 0.095, z - 0.013], grain: 0 })
    .build(0);
