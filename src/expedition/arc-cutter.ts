import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';

const BARS = 6;
/** This many bars are a warning. */
const LOW = 1;
const COOL = new Color(0x0e3238);
const LIT = new Color(0x7dffe4);
const HOT = new Color(0xffa24a);

/** What moves and shines on the tool for sealed bays, put on `mesh`. The nozzle is along -Z. */
export function cutterLights(mesh: Object3D) {
  // A row of bars on the back plate shows what is left in the battery. The tip glows with heat.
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
    /** Heat builds while it is cutting, and takes longer to go than it did to come. */
    run(now: number, cutting: boolean, charge: number) {
      const dt = Math.min(0.1, Math.max(0, now - last));
      last = now;
      heat += (Number(cutting) - heat) * (1 - Math.exp(-dt / (cutting ? 1.4 : 3.2)));
      glow.visible = heat > 0.03;
      glow.material.opacity = 0.85 * heat;
      const bars = Math.ceil(charge * BARS);
      if (bars === shown) return;
      shown = bars;
      for (let i = 0; i < BARS; i++)
        gauge.setColorAt(i, i >= bars ? COOL : bars <= LOW ? HOT : LIT);
      if (gauge.instanceColor) gauge.instanceColor.needsUpdate = true;
    },
    dispose() {
      gauge.geometry.dispose();
      gauge.material.dispose();
      gauge.dispose();
      glow.geometry.dispose();
      glow.material.dispose();
    },
  };
}
