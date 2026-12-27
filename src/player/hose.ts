import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3, type Material } from 'three';

const [RINGS, SIDES] = [22, 7] as const;
/** Metres, from its middle to the outside. */
const THICK = 0.0085;

/** A hose that hangs between two places, stiff where it leaves each of them. */
export class Hose {
  readonly mesh: Mesh<BufferGeometry, Material>;
  private readonly at = new Vector3();
  private readonly along = new Vector3();
  private readonly side = new Vector3();
  private readonly over = new Vector3();
  private readonly bends: readonly [Vector3, Vector3, Vector3, Vector3] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];

  constructor(material: Material) {
    const shape = new BufferGeometry();
    const many = RINGS * SIDES;
    for (const name of ['position', 'normal'])
      shape.setAttribute(name, new Float32BufferAttribute(new Float32Array(many * 3), 3));
    const colours: number[] = [];
    const tint = new Color();
    for (let i = 0; i < many; i++) {
      // A rubber hose with a cuff at both ends.
      const ring = Math.floor(i / SIDES);
      tint.set(ring < 2 || ring > RINGS - 3 ? 0x6f7a7d : 0x20282b);
      colours.push(tint.r, tint.g, tint.b);
    }
    shape.setAttribute('color', new Float32BufferAttribute(colours, 3));
    const faces: number[] = [];
    for (let r = 0; r + 1 < RINGS; r++)
      for (let s = 0; s < SIDES; s++) {
        const [a, b] = [r * SIDES + s, r * SIDES + ((s + 1) % SIDES)];
        faces.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    shape.setIndex(faces);
    this.mesh = new Mesh(shape, material);
    this.mesh.name = 'rinse-hose';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** From the head, which it leaves that way, to where it comes out of the wall. */
  hang(from: Vector3, out: Vector3, to: Vector3, up: Vector3): void {
    const { at, along, side, over, bends } = this;
    const [a, b, c, d] = bends;
    a.copy(from);
    d.copy(to);
    b.copy(from).addScaledVector(out, 0.16).addScaledVector(up, -0.12);
    c.copy(to).addScaledVector(up, -0.42);
    const position = this.mesh.geometry.getAttribute('position');
    const normal = this.mesh.geometry.getAttribute('normal');
    for (let r = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1);
      const s = 1 - t;
      at.set(0, 0, 0)
        .addScaledVector(a, s * s * s)
        .addScaledVector(b, 3 * s * s * t)
        .addScaledVector(c, 3 * s * t * t)
        .addScaledVector(d, t * t * t);
      along
        .set(0, 0, 0)
        .addScaledVector(a, -s * s)
        .addScaledVector(b, s * s - 2 * s * t)
        .addScaledVector(c, 2 * s * t - t * t)
        .addScaledVector(d, t * t)
        .normalize();
      side.set(0.21, 0.35, 0.91).cross(along).normalize();
      over.crossVectors(along, side);
      for (let k = 0; k < SIDES; k++) {
        const turn = (k / SIDES) * Math.PI * 2;
        const [x, y] = [Math.cos(turn), Math.sin(turn)];
        const i = r * SIDES + k;
        const nx = side.x * x + over.x * y;
        const ny = side.y * x + over.y * y;
        const nz = side.z * x + over.z * y;
        normal.setXYZ(i, nx, ny, nz);
        position.setXYZ(i, at.x + nx * THICK, at.y + ny * THICK, at.z + nz * THICK);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
