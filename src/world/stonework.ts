import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial } from 'three';
import type { GameServices, Vec3 } from '../contracts';

export type StoneServices = Pick<GameServices, 'physics' | 'bus'> & {
  render: Pick<GameServices['render'], 'add' | 'remove'>;
};

// A course describes a horizontal cross-section, from foot to crown.
// Offset the centre between courses to cut a curving or leaning profile.
export type Course = readonly [
  y: number,
  offset: number,
  radius: number,
  depth: number,
  colour: number,
];

/** Batch contiguous stone and mineral bands into a single indexed surface.
 * Points run clockwise as seen from above. Use the very same faces for contact. */
export class Stonework {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly faces: number[] = [];
  add([x, y, z]: Vec3, yaw: number, courses: readonly Course[], sides = 8, scale = 1) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const start = this.positions.length / 3;
    const tint = new Color();
    for (const [level, offset, radius, depth, colour] of courses) {
      const first = this.positions.length / 3;
      tint.setHex(colour);
      for (let i = 0; i < sides; i++) {
        const a = (2 * Math.PI * i) / sides;
        const u = offset + radius * Math.cos(a),
          v = depth * Math.sin(a);
        this.positions.push(
          x + scale * (u * cos + v * sin),
          y + scale * level,
          z + scale * (v * cos - u * sin),
        );
        const wear = 0.88 + 0.12 * Math.cos(3 * a + level);
        this.colours.push(tint.r * wear, tint.g * wear, tint.b * wear);
        if (first !== start) {
          const p = first + i,
            q = first + ((i + 1) % sides);
          this.faces.push(p - sides, p, q, q, q - sides, p - sides);
        }
      }
    }
    const top = this.positions.length / 3 - sides;
    for (let i = 1; i < sides - 1; i++) {
      this.faces.push(start, start + i, start + i + 1, top, top + i + 1, top + i);
    }
  }
  build(name: string) {
    if (!this.faces.length) return;
    const vertices = new Float32Array(this.positions),
      indices = new Uint32Array(this.faces);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    const mesh = new Mesh(
      geometry,
      new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    mesh.name = name;
    return {
      mesh,
      shape: { kind: 'trimesh' as const, vertices, indices },
      dispose() {
        geometry.dispose();
        mesh.material.dispose();
      },
    };
  }
}
