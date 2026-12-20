import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { encodeMesh } from './model';

// Run from the repository root with node --import tsx. +Z is the swimming direction.
// Each station pairs the outer flutes with a second, darker inner surface.
type Station = [length: number, radius: number, tint: number, ridge: number];
const skirt: Station = [-0.64, 0.89, 0xc5dec8, 0.05];
const waist: Station = [-0.38, 0.52, 0x38626e, 0];
const crest: Station = [0.09, 0.92, 0x447986, 0.14];
const shoulder: Station = [0.39, 0.78, 0x39747d, 0.1];
const lip: Station = [0.7, 0.47, 0xb2d4c4, 0];

function model(far: boolean) {
  const steps = far ? 12 : 30,
    sector = steps / 3;
  const stations: Station[] = far
    ? [skirt, waist, crest, shoulder, lip]
    : [
        skirt,
        [-0.595, 0.875, 0x77b1a8, 0.06],
        [-0.51, 0.72, 0x295363, 0.055],
        waist,
        [-0.2, 0.69, 0x2c5663, 0.19],
        crest,
        shoulder,
        [0.58, 0.59, 0x254654, 0.055],
        [0.66, 0.46, 0x5a8c91, 0],
        lip,
      ];
  const positions: number[] = [],
    colors: number[] = [],
    body: number[] = [],
    rim: number[] = [];
  const pigment = new Color(),
    ice = new Color(0xd4e6c8);
  const ring = (k: number, j: number, inner = 0) => (2 * k + inner) * steps + (j % steps);
  for (const [k, [z, r, hex, lift]] of stations.entries())
    for (const inner of [0, 1]) {
      for (let j = 0; j < steps; j++) {
        const a = (j * Math.PI * 2) / steps;
        const ridge = Math.pow(0.5 + 0.5 * Math.cos(3 * a), 3);
        const flute = Math.cos(6 * a);
        const flare = Math.max(0, (-z - 0.38) / 0.26);
        const radius = r + lift * ridge + 0.073 * flare * flute - inner * (0.092 + 0.046 * ridge);
        const turn = a + z * 0.74 + 0.17 * Math.cos(z * 4);
        positions.push(
          0.332 * radius * Math.cos(turn),
          0.414 * radius * Math.sin(turn),
          z - 0.06 * flare * flute,
        );
        pigment.setHex(inner ? 0x182d3a : hex);
        if (!inner && lift > 0) pigment.lerp(ice, 0.95 * ridge);
        if (inner && !k) pigment.setHex(0x769e90);
        colors.push(pigment.r, pigment.g, pigment.b);
      }
    }
  const quad = (a: number, b: number, c: number, d: number, stream = body) =>
    stream.push(a, b, c, a, c, d);
  const first = stations.indexOf(waist),
    last = stations.indexOf(shoulder);
  // Open three long windows. Turn their edges in so no surface needs two-sided shading.
  for (let j = 0; j < steps; j++) {
    const start = sector / 2 - (far ? 1 : 2),
      end = sector - start;
    const col = j % sector;
    for (let k = 0; k < stations.length - 1; k++) {
      const a = ring(k, j),
        b = ring(k, j + 1),
        c = ring(k + 1, j + 1),
        d = ring(k + 1, j);
      const window = k >= first && k < last && col >= start && col < end;
      if (!window) {
        quad(a, b, c, d, k === (far ? 0 : 1) ? rim : body);
        quad(a + steps, d + steps, c + steps, b + steps, k === 0 ? rim : body);
      } else {
        if (k === first) quad(a, b, b + steps, a + steps);
        if (k === last - 1) quad(c, d, d + steps, c + steps);
        if (col === start) quad(d, a, a + steps, d + steps);
        if (col === end - 1) quad(b, c, c + steps, b + steps);
      }
    }
    const p = ring(0, j),
      q = ring(0, j + 1),
      s = ring(stations.length - 1, j),
      t = ring(stations.length - 1, j + 1);
    quad(q, p, p + steps, q + steps);
    quad(s, t, t + steps, s + steps, rim);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  shape.setIndex([...body, ...rim]);
  shape.computeVertexNormals();
  // Rounded binary fractions retain sub-millimetre detail while allowing
  // long runs of zero bytes in meshopt's component streams.
  for (const [name, scale] of [
    ['position', 4096],
    ['normal', 4096],
  ] as const) {
    const attr = shape.getAttribute(name);
    for (let i = 0; i < attr.count; i++)
      for (let j = 0; j < 3; j++)
        attr.setComponent(i, j, Math.round(attr.getComponent(i, j) * scale) / scale);
  }
  const batch = (node: string, indices: number[]) => {
    shape.setIndex(indices);
    return { node: node + (far ? '_far' : ''), geometry: shape.toNonIndexed(), tint: '#ffffff' };
  };
  const parts = [batch('drifter_body', body), batch('drifter_rim', rim)];
  shape.dispose();
  return parts;
}

export function swimmerModel() {
  return encodeMesh('phase-drifter', [...model(false), ...model(true)], 'joint');
}
