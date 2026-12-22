import {
  Box3,
  LOD,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshLambertMaterial,
  Vector3,
} from 'three';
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

interface Section {
  start: number;
  sides: number;
  rows: number;
}

/** Batch contiguous stone and mineral bands into a single indexed surface.
 * Keep the surveyed shell for contact. The fluting stands a few cm proud. */
export class Stonework {
  private readonly sections: Section[] = [];
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly faces: number[] = [];
  add([x, y, z]: Vec3, yaw: number, courses: readonly Course[], sides = 8, scale = 1) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const start = this.positions.length / 3;
    this.sections.push({ start, sides, rows: courses.length });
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
  // Follow the actual corners of each tapered course, including leaning
  // crowns. A deep chase along the side reveals two slim metal shoulders.
  private flutes(sections: readonly Section[], geometry: BufferGeometry) {
    const positions: number[] = [],
      colours: number[] = [],
      faces: number[] = [];
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      d = new Vector3();
    const lower = new Vector3(),
      upper = new Vector3(),
      out = new Vector3(),
      point = new Vector3();
    const base = new Color(),
      tint = new Color(),
      bronze = new Color(0xc58150),
      chalk = new Color(0xdde1ba);
    const profile = [
      [0.06, -0.12, 0.3],
      [0.1, 0.63, 0.47],
      [0.15, 1, 1.45],
      [0.19, 0.78, 0.82],
      [0.25, 0.27, 0.36],
      [0.32, 0.39, 0.68],
      [0.5, 0.64, 1.1],
      [0.68, 0.39, 0.68],
      [0.75, 0.27, 0.36],
      [0.81, 0.78, 0.82],
      [0.85, 1, 1.45],
      [0.9, 0.63, 0.47],
      [0.94, -0.12, 0.3],
    ] as const;
    for (const { start, sides, rows } of sections) {
      for (let j = 0; j < rows - 1; j++)
        for (let i = 0; i < sides; i++) {
          const left = start + j * sides + i,
            right = start + j * sides + ((i + 1) % sides);
          a.fromArray(this.positions, 3 * left);
          b.fromArray(this.positions, 3 * right);
          c.fromArray(this.positions, 3 * (left + sides));
          d.fromArray(this.positions, 3 * (right + sides));
          const h = c.y - a.y;
          if (h < 0.09) continue;
          const lip = Math.min(0.048, h * 0.15, a.distanceTo(b) * 0.12, c.distanceTo(d) * 0.12);
          out.subVectors(b, a);
          out.set(out.z, 0, -out.x).normalize();
          const bevel = lip / h;
          const oldColour = base.fromArray(this.colours, left * 3);
          const nextColour = new Color().fromArray(this.colours, (left + sides) * 3);
          const first = positions.length / 3;
          for (const [t, depth, exposure] of [
            [0, -0.12, 0.24],
            [bevel, 1, 0.75],
            [1 - bevel * 1.8, 1, 0.92],
            [1 - bevel * 0.7, 1.24, 1.38],
            [1, -0.12, 0.55],
          ] as const) {
            lower.lerpVectors(a, c, t);
            upper.lerpVectors(b, d, t);
            for (const [k, [u, relief, shade]] of profile.entries()) {
              const index = positions.length / 3;
              point
                .lerpVectors(lower, upper, u)
                .addScaledVector(out, lip * Math.min(depth, relief));
              positions.push(point.x, point.y, point.z);
              tint.lerpColors(oldColour, nextColour, t);
              if (k === 2 || k === 10) tint.lerp(i % 3 === 0 ? chalk : bronze, 0.71);
              if (exposure > 1) tint.lerp(bronze, 0.48);
              tint.multiplyScalar(
                shade * exposure * (0.93 + 0.07 * Math.sin(0.71 * point.x + point.y * 3)),
              );
              colours.push(tint.r, tint.g, tint.b);
              if (k && index >= first + profile.length) {
                const p = index - profile.length;
                faces.push(p - 1, index - 1, index, p - 1, index, p);
              }
            }
          }
        }
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
  }
  build(name: string) {
    if (!this.faces.length) return;
    const vertices = new Float32Array(this.positions),
      indices = new Uint32Array(this.faces);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 3));
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.faces), 1));
    geometry.computeVertexNormals();
    const mesh = new Mesh(
      geometry,
      new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    mesh.name = name;

    // A single run of masonry can span 256 m. The polished channels project
    // only a fraction of a pixel on the horizon. Keep the solid continuous
    // and build the raised faces in local groups as the camera approaches.
    const blocks = new Map<string, { bounds: Box3; pieces: Section[] }>();
    const point = new Vector3();
    for (const section of this.sections) {
      const { start, sides, rows } = section;
      point.fromArray(vertices, 3 * start);
      const key = [Math.floor(point.x / 16), Math.floor(point.z / 16)].join(',');
      let block = blocks.get(key);
      if (!block) {
        block = { bounds: new Box3(), pieces: [] };
        blocks.set(key, block);
      }
      block.pieces.push(section);
      for (let i = start; i < start + sides * rows; i++)
        block.bounds.expandByPoint(point.fromArray(vertices, 3 * i));
    }
    const relief: BufferGeometry[] = [];
    for (const { bounds, pieces } of blocks.values()) {
      const group = new LOD();
      const cuts = new Mesh(new BufferGeometry(), mesh.material);
      cuts.visible = false;
      cuts.name = 'stone-fluting';
      group.add(cuts);
      mesh.add(group);
      relief.push(cuts.geometry);
      // Use the distance to the closest surface, including the foot of tall
      // walls, and a second threshold to avoid flicker on a boundary.
      group.update = (camera) => {
        point.setFromMatrixPosition(camera.matrixWorld);
        group.worldToLocal(point);
        const further = (group.userData['further'] as number | undefined) ?? 1;
        cuts.visible = bounds.distanceToPoint(point) <= (cuts.visible ? 52 : 46) * further;
        if (cuts.visible && !cuts.geometry.index) this.flutes(pieces, cuts.geometry);
      };
    }
    return {
      mesh,
      shape: { kind: 'trimesh' as const, vertices, indices },
      dispose() {
        for (const cuts of relief) cuts.dispose();
        geometry.dispose();
        mesh.material.dispose();
      },
    };
  }
}
