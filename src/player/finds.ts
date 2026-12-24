import {
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Find } from '../contracts';
import { tint, weld } from './instruments';

const at = new Vector3();

/** A lump with flat faces, each a little lighter or darker than the next. */
function lump(radius: number, seed: number): BufferGeometry {
  const shape = tint(new IcosahedronGeometry(radius, 1), 0xffffff);
  const position = shape.getAttribute('position');
  const colour = shape.getAttribute('color') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    // The same for every corner that lies here, so that it stays closed.
    const [x, y, z] = [at.x, at.y, at.z].map((n) => n / radius) as [number, number, number];
    const dent = Math.sin(x * 5.1 + seed) + Math.sin(y * 4.3 + seed * 2.1) + Math.sin(z * 6.2);
    at.multiplyScalar(1 + 0.1 * dent);
    position.setXYZ(i, at.x * 1.12, at.y * 0.86, at.z);
    const shade = 0.72 + 0.28 * Math.abs(Math.sin(Math.floor(i / 3) * 2.4 + seed));
    colour.setXYZ(i, shade, shade, shade);
  }
  shape.computeVertexNormals();
  return shape;
}

/** A six-sided prism with a point, growing up and out from the palm. */
function prism(radius: number, height: number, lean: number, turn: number, shade: number) {
  const point = radius * 1.7;
  const parts = [
    tint(new CylinderGeometry(radius, radius * 0.8, height, 6).translate(0, height / 2, 0), shade),
    tint(new ConeGeometry(radius, point, 6).translate(0, height + point / 2, 0), 0xffffff),
  ];
  return weld(parts).rotateZ(lean).rotateY(turn).toNonIndexed();
}

const shapes: Readonly<Record<Find['shape'], () => BufferGeometry>> = {
  stone: () =>
    weld([
      lump(0.036, 1),
      lump(0.021, 4).translate(0.026, 0.026, 0.012),
      lump(0.016, 7).translate(-0.02, 0.03, -0.016),
    ]),
  crystal: () => {
    const cluster = weld([
      prism(0.013, 0.06, 0.06, 0, 0xd8d8d8),
      prism(0.01, 0.042, 0.5, 0.7, 0xc4c4c4),
      prism(0.009, 0.036, 0.62, 2.9, 0xe6e6e6),
      prism(0.008, 0.03, 0.55, 4.8, 0xcccccc),
    ]);
    cluster.computeVertexNormals();
    return cluster.translate(0, -0.03, 0);
  },
  soft: () => {
    const parts = [tint(new SphereGeometry(0.026, 12, 9).scale(1, 1.25, 1), 0xffffff)];
    for (let i = 0; i < 6; i++)
      parts.push(
        tint(
          new ConeGeometry(0.0115, 0.066, 5)
            .scale(1, 1, 0.35)
            .translate(0, 0.036, 0)
            .rotateZ(0.42 + 0.2 * (i % 2))
            .rotateY(i * 1.05),
          i % 2 ? 0xb9b9b9 : 0xdedede,
        ),
      );
    return weld(parts);
  },
  vial: () =>
    weld([
      tint(new CylinderGeometry(0.015, 0.015, 0.066, 12), 0xffffff),
      tint(new CylinderGeometry(0.0155, 0.0155, 0.008, 12).translate(0, -0.034, 0), 0x3a444a),
      tint(new CylinderGeometry(0.017, 0.017, 0.016, 12).translate(0, 0.04, 0), 0x3a444a),
    ]),
  part: () =>
    weld([
      tint(new RoundedBoxGeometry(0.056, 0.07, 0.04, 2, 0.007), 0xf0f0f0),
      tint(new RoundedBoxGeometry(0.06, 0.012, 0.044, 2, 0.004).translate(0, 0.018, 0), 0x4a555b),
      tint(new CylinderGeometry(0.008, 0.008, 0.014, 10).translate(0.012, 0.04, 0), 0x8f9aa0),
    ]),
};

/** What was found, as large as a hand can hold. White, to be coloured by its material. */
export const findShape = (shape: Find['shape']): BufferGeometry => shapes[shape]();
