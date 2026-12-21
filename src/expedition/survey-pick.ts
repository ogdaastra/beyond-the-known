import { Mesh, MeshLambertMaterial } from 'three';
import { Forge } from './forge';

/** The first fabricated tool, in the space of the right glove. The grip points along -Z. */
export function surveyPick() {
  const f = new Forge(0);
  const steel = 0x9fb0b6;
  const dark = 0x2a353b;
  // Bound handle, held a third of the way up.
  f.tube(0x55636a, 0.014, 0.016, 0.34, 10, { at: [0, 0.075, -0.02], grain: 0.03 });
  for (let i = 0; i < 6; i++)
    f.hoop(0xd9622f, 0.0165, 0.0035, 12, {
      at: [0, -0.035 + i * 0.014, -0.02],
      turn: [1.571, 0, 0],
      grain: 0.05,
    });
  f.tube(dark, 0.021, 0.018, 0.025, 10, { at: [0, -0.095, -0.02], grain: 0 });
  // Head: a fused-glass point on a forged saddle, and a flat pry behind it.
  f.panel(steel, [0.036, 0.05, 0.075], { at: [0, 0.245, -0.03], tip: 0xc4d0d2, grain: 0 }, 0.007);
  f.box(0xd9622f, [0.038, 0.012, 0.05], { at: [0, 0.245, -0.03], grain: 0 });
  f.cone(0x6fd6cf, 0.019, 0.15, 6, {
    at: [0, 0.236, -0.137],
    turn: [-1.68, 0, 0],
    tip: 0xd8fff6,
    grain: 0,
  });
  f.panel(steel, [0.04, 0.012, 0.07], { at: [0, 0.243, 0.04], turn: [0.24, 0, 0] }, 0.003);
  const mesh = new Mesh(
    f.buildSmooth(0),
    new MeshLambertMaterial({ vertexColors: true, emissive: 0x111824 }),
  );
  mesh.name = 'survey-pick';
  mesh.rotation.set(-0.35, 0, 0);
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
