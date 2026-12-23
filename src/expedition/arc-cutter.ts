import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import { Forge } from './forge';

const BARS = 6;
const COOL = new Color(0x0e3238);
const LIT = new Color(0x7dffe4);
const HOT = new Color(0xffa24a);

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
  // A row of bars on the back plate counts the heat in the tip, and the tip glows with it.
  const gauge = new InstancedMesh(
    new BoxGeometry(0.0036, 0.016, 0.001),
    new MeshBasicMaterial({ toneMapped: false }),
    BARS,
  );
  gauge.name = 'cutter-gauge';
  gauge.position.set(0, 0.1136, 0.0232);
  gauge.rotation.x = -0.5;
  gauge.frustumCulled = false;
  const at = new Matrix4();
  for (let i = 0; i < BARS; i++) {
    gauge.setMatrixAt(i, at.makeTranslation((i - (BARS - 1) / 2) * 0.0053, 0, 0));
    gauge.setColorAt(i, COOL);
  }
  const glow = new Mesh(
    new SphereGeometry(0.011, 10, 8),
    new MeshBasicMaterial({
      color: 0xffa050,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
  );
  glow.position.set(0, 0.07, -0.3);
  glow.scale.z = 2;
  glow.visible = false;
  mesh.add(gauge, glow);
  let heat = 0;
  let last = 0;
  let shown = -1;
  return {
    mesh,
    /** Heat builds while it is cutting, and takes longer to go than it did to come. */
    run(now: number, cutting: boolean) {
      const dt = Math.min(0.1, Math.max(0, now - last));
      last = now;
      heat += (Number(cutting) - heat) * (1 - Math.exp(-dt / (cutting ? 1.4 : 3.2)));
      glow.visible = heat > 0.03;
      glow.material.opacity = 0.85 * heat;
      const bars = Math.round(heat * BARS);
      if (bars === shown) return;
      shown = bars;
      for (let i = 0; i < BARS; i++)
        gauge.setColorAt(i, i >= bars ? COOL : i >= BARS - 2 ? HOT : LIT);
      if (gauge.instanceColor) gauge.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      gauge.geometry.dispose();
      gauge.material.dispose();
      gauge.dispose();
      glow.geometry.dispose();
      glow.material.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
