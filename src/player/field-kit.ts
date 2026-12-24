import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Temporary hard-surface suit and equipment until the art leases are available.
// Build rigid parts once, batching the coloured panels into one draw per moving part.
const seal = 0x17222d;
const cloth = 0x345368;
const shell = 0xe7dec3;
const stripe = 0xf47736;
const glass = 0x072f39;
const light = 0x67ffde;

class Panels {
  private readonly pieces: BufferGeometry[] = [];
  private add(shape: BufferGeometry, tint: number, x: number, y: number, z: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    geometry.translate(x, y, z);
    const colour = new Color(tint);
    const count = geometry.getAttribute('position').count;
    const rgb = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) colour.toArray(rgb, i * 3);
    geometry.setAttribute('color', new BufferAttribute(rgb, 3));
    this.pieces.push(geometry);
  }
  panel(tint: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    this.add(new RoundedBoxGeometry(w, h, d, 1, 0.009).rotateZ(roll), tint, x, y, z);
  }
  ring(tint: number, z: number, front: number, back: number, length: number, y = 0) {
    this.add(new CylinderGeometry(back, front, length, 12).rotateX(Math.PI / 2), tint, 0, y, z);
  }
  finish(name: string, material: MeshLambertMaterial) {
    const mesh = new Mesh(mergeGeometries(this.pieces), material);
    mesh.name = name;
    for (const g of this.pieces) g.dispose();
    return mesh;
  }
}

function tool(receiver: boolean, material: MeshLambertMaterial) {
  const p = new Panels();
  p.panel(seal, 0, -0.069, -0.067, 0.052, 0.04, 0.058);
  p.panel(seal, 0, 0.041, -0.062, 0.047, 0.101, 0.051);
  if (receiver) {
    p.panel(cloth, 0, 0.133, -0.073, 0.114, 0.159, 0.084);
    p.panel(stripe, 0, 0.193, -0.073, 0.118, 0.025, 0.086);
    for (const side of [-1, 1]) {
      p.panel(seal, side * 0.041, 0.231, -0.07, 0.015, 0.089, 0.019);
      p.panel(shell, side * 0.041, 0.264, -0.07, 0.016, 0.023, 0.02);
    }
    p.ring(shell, -0.03, 0.052, 0.052, 0.021, 0.134);
    p.ring(glass, -0.016, 0.043, 0.043, 0.009, 0.134);
    for (let i = -2; i <= 2; i++)
      p.panel(light, i * 0.012, 0.134, -0.009, 0.005, 0.054 - Math.abs(i) * 0.018, 0.005);
  } else {
    p.ring(seal, -0.137, 0.055, 0.066, 0.128, 0.117);
    p.ring(stripe, -0.168, 0.063, 0.064, 0.026, 0.117);
    p.panel(shell, 0, 0.117, -0.054, 0.16, 0.113, 0.132);
    p.panel(seal, 0, 0.117, 0.014, 0.149, 0.102, 0.018);
    p.panel(glass, 0, 0.123, 0.022, 0.123, 0.069, 0.009);
    p.ring(cloth, 0.027, 0.028, 0.028, 0.002, 0.123);
    p.ring(light, 0.029, 0.022, 0.022, 0.002, 0.123);
    p.ring(glass, 0.031, 0.019, 0.019, 0.002, 0.123);
    for (const side of [-1, 1]) p.panel(light, side * 0.043, 0.123, 0.027, 0.021, 0.004, 0.004);
    for (let i = 0; i < 3; i++)
      p.panel(i === 0 ? stripe : cloth, -0.044 + i * 0.023, 0.078, 0.024, 0.017, 0.007, 0.008);
  }
  return p.finish(receiver ? 'held-receiver' : 'held-scanner', material);
}

export function makeFieldKit() {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    emissive: 0x091120,
  });
  const root = new Group(),
    hands = new Group(),
    body = new Group();
  root.name = 'first-person-kit';
  root.add(hands, body);
  const scanner = tool(false, material),
    receiver = tool(true, material);
  const vest = new Panels();
  vest.panel(cloth, 0, -0.57, 0.249, 0.35, 0.54, 0.22);
  vest.panel(seal, 0, -0.39, 0.14, 0.32, 0.18, 0.05);
  vest.panel(shell, 0, -0.39, 0.109, 0.19, 0.18, 0.024);
  vest.panel(stripe, 0, -0.39, 0.095, 0.055, 0.17, 0.01);
  vest.panel(seal, 0, -0.711, 0.202, 0.407, 0.089, 0.282);
  vest.panel(shell, 0, -0.704, 0.049, 0.108, 0.064, 0.041);
  for (const side of [-1, 1]) {
    vest.panel(stripe, side * 0.139, -0.51, 0.124, 0.044, 0.328, 0.026);
    vest.panel(cloth, side * 0.14, -0.71, 0.077, 0.107, 0.144, 0.078);
  }
  body.add(vest.finish('suit', material));
  return {
    root,
    hands,
    scanner,
    receiver,
    body,
    material,
    dispose() {
      for (const one of [root, scanner, receiver])
        one.traverse((child) => {
          if (child instanceof Mesh) (child as Mesh).geometry.dispose();
        });
      material.dispose();
    },
  };
}
