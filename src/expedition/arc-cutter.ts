import { Mesh, MeshLambertMaterial } from 'three';
import { Forge } from './forge';

/** The tool for sealed bays, in the space of the right glove. The nozzle points along -Z. */
export function arcCutter() {
  const f = new Forge(0);
  const dark = 0x202b31;
  // Pistol grip with a cell in its foot.
  f.panel(dark, [0.036, 0.13, 0.05], { at: [0, -0.02, -0.01], turn: [0.16, 0, 0] }, 0.012);
  f.panel(0x5fd0ff, [0.04, 0.03, 0.054], { at: [0, -0.092, 0.002], turn: [0.16, 0, 0] }, 0.008);
  // Body, cooling fins and a shroud around the electrodes.
  f.panel(0xe7dec3, [0.062, 0.062, 0.17], { at: [0, 0.072, -0.05], grain: 0.02 }, 0.018);
  f.panel(0xf47736, [0.066, 0.014, 0.12], { at: [0, 0.084, -0.052], grain: 0 }, 0.005);
  for (let i = 0; i < 4; i++)
    f.tube(0x7f929b, 0.031, 0.031, 0.007, 12, {
      at: [0, 0.07, -0.148 - i * 0.014],
      turn: [1.571, 0, 0],
      grain: 0,
    });
  f.tube(dark, 0.017, 0.026, 0.07, 10, { at: [0, 0.07, -0.225], turn: [-1.571, 0, 0], grain: 0 });
  for (const side of [-1, 1])
    f.tube(0xffd08a, 0.0035, 0.0045, 0.05, 6, {
      at: [side * 0.008, 0.07, -0.275],
      turn: [-1.571, 0, side * 0.1],
      tip: 0xfff4d8,
      grain: 0,
    });
  f.panel(0x0b2b33, [0.036, 0.026, 0.006], { at: [0, 0.112, 0.02], turn: [-0.5, 0, 0] }, 0.002);
  const mesh = new Mesh(
    f.buildSmooth(0),
    new MeshLambertMaterial({ vertexColors: true, emissive: 0x111824 }),
  );
  mesh.name = 'arc-cutter';
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
