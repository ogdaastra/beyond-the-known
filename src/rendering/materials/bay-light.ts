import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MathUtils,
  MeshBasicMaterial,
  type MeshLambertMaterial,
} from 'three';

// Inlaid metal follows the upper fold on both faces. Each strip stops short
// of the slot. Keep this separate from the rough cliff texture to preserve
// a continuous thin line across the two levels.
export function inlay() {
  const positions: number[] = [];
  for (const side of [-1, 1]) {
    const rise = side === 1 ? 8 : 7.36;
    for (const face of [-1, 1]) {
      const z = face * 0.51;
      const a = [side * 0.72, rise - 1.16, z],
        b = [side * 3.28, rise - 0.32, z];
      const c = [side * 3.28, rise - 0.46, z],
        d = [side * 0.72, rise - 1.3, z];
      if (face === side) positions.push(...a, ...d, ...b, ...b, ...d, ...c);
      else positions.push(...a, ...b, ...d, ...b, ...c, ...d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return g;
}
const shade = new Color(0x16303d),
  bounce = new Color(0x91e3d2).multiplyScalar(0.31);
const brass = new Color(0xb78962).multiplyScalar(0.23),
  citron = new Color(0xdadc8d).multiply(new Color().setRGB(14, 2.5, 1.2));

export function bayLight(wall: MeshLambertMaterial) {
  const line = new MeshBasicMaterial();
  let t = 0;
  let goal = 0;
  function paint() {
    const progress = MathUtils.smoothstep(t, 0, 1);
    wall.emissive.lerpColors(shade, bounce, progress);
    line.color.lerpColors(brass, citron, progress);
  }
  paint();
  return {
    line,
    set(active: boolean, snap: boolean) {
      goal = Number(active);
      if (snap) {
        t = goal;
        paint();
      }
    },
    update(dt: number, reduced: boolean) {
      if (t === goal) return;
      const step = reduced ? 1 : dt / 2.5;
      t = MathUtils.clamp(t + Math.sign(goal - t) * step, 0, 1);
      paint();
    },
  };
}
