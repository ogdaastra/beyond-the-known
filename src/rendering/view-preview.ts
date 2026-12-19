import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Single-draw scale and framing reference until A5 attaches the authored rig. */
export function createViewPreview() {
  const parts: BufferGeometry[] = [];
  const tint = new Color();
  function part(geometry: BufferGeometry, hex: number) {
    const count = geometry.getAttribute('position').count;
    const colors = new BufferAttribute(new Uint8Array(count * 3), 3, true);
    tint.setHex(hex);
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute('color', colors);
    parts.push(geometry);
  }
  function ring(z: number, length: number, radius: number, hex: number, end = radius) {
    part(
      new CylinderGeometry(radius, end, length, 24).rotateX(Math.PI / 2).translate(0, 0, z),
      hex,
    );
  }
  const dark = 0x233040,
    brass = 0xb78962,
    shell = 0xd7c9aa;
  // Cuff, ribbed seal and glove.
  ring(0.11, 0.21, 0.061, 0x56616a, 0.046);
  ring(0.035, 0.062, 0.054, dark);
  for (let i = 0; i < 4; i++) ring(0.012 + i * 0.013, 0.006, 0.056, 0x465379);
  ring(0.07, 0.014, 0.056, brass);
  const glove = new SphereGeometry(1, 16, 10);
  part(glove.scale(0.053, 0.045, 0.08).translate(0, 0, -0.045), dark);
  for (let i = 0; i < 4; i++)
    part(
      new SphereGeometry(1, 10, 8)
        .scale(0.036, 0.036, 0.013)
        .translate(0.019, 0.028, -0.045 - i * 0.021),
      0x34455a,
    );
  part(
    new SphereGeometry(1, 12, 8)
      .scale(0.02, 0.024, 0.051)
      .rotateY(-0.28)
      .translate(-0.039, 0.034, -0.046),
    0x425265,
  );
  // A neutral instrument blank. Recessed face and raised protective bands.
  const start = parts.length;
  ring(-0.092, 0.183, 0.038, shell, 0.031);
  ring(-0.152, 0.036, 0.037, dark);
  ring(-0.133, 0.01, 0.038, brass);
  ring(-0.036, 0.023, 0.041, dark);
  ring(-0.005, 0.025, 0.043, brass);
  ring(0.008, 0.009, 0.04, dark);
  ring(0.013, 0.004, 0.03, 0x51696a);
  ring(0.016, 0.004, 0.027, 0x233040);
  ring(0.019, 0.003, 0.011, 0x91e3d2);
  for (const piece of parts.slice(start)) piece.translate(0, 0.072, -0.021);
  const geometry = mergeGeometries(parts);
  for (const piece of parts) piece.dispose();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const root = new Mesh(geometry, material);
  root.name = 'view-scale-reference';
  root.position.set(0.211, -0.207, -0.408);
  root.rotation.set(-0.22, 0.38, -0.12);
  return {
    root,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
