import {
  BufferAttribute,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshBasicMaterial,
  OctahedronGeometry,
  Quaternion,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Vec3 } from '../contracts';

const { cos, max, min, PI, random, sin, sqrt } = Math;

/** Grains that there can be, in the air and on the floor, and seams that can run at once. */
const GRAINS = 900;
const SEAMS = 5;
/** Metres a second each second. Fine sand in a room soon falls no faster than this. */
const FALL = 9;
const FASTEST = 3.2;
/** Seconds that what has come down lies there, and that it takes to be gone. */
const LIES = 50;
const GOES = 20;
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const sand = new Color(0xcdb98c);

/** Lit from above, as everything in a room is. */
function shaded(shape: BufferGeometry): BufferGeometry {
  const normal = shape.getAttribute('normal');
  const light = Float32Array.from(
    { length: normal.count * 3 },
    (_, i) => 0.72 + 0.28 * normal.getY(Math.floor(i / 3)),
  );
  return shape.setAttribute('color', new BufferAttribute(light, 3));
}
/** A heap with a foot that runs out flat, and no two sides the same. */
function mound(): BufferGeometry {
  const sides = Array.from({ length: 13 }, (_, i) => {
    const out = i / 12;
    return new Vector2(out, (1 - out) ** 1.5 * (1 + 0.6 * out));
  }).reverse();
  const shape = new LatheGeometry(sides, 32);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const way = Math.atan2(at.getZ(i), at.getX(i));
    const wide = 1 + 0.13 * sin(way * 3 + 1) + 0.09 * sin(way * 5);
    at.setXYZ(i, at.getX(i) * wide, at.getY(i), at.getZ(i) * wide);
  }
  shape.computeVertexNormals();
  return shaded(shape);
}

/** A crack in a ceiling that sand runs out of. */
export interface Seam {
  /** Where it comes out, and how high whatever is under it is. */
  readonly at: Vec3;
  readonly floor: number;
  /** Grains a second to begin with, and seconds until the last. */
  readonly runs: number;
  readonly long: number;
}

interface Running extends Seam {
  age: number;
  owed: number;
  /** How much of its heap has come down, from 0 to 1. */
  heap: number;
}
interface Grain {
  state: 'gone' | 'falls' | 'lies';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  from: Running | null;
}

/** Sand that trickles out of a ceiling in thin strings, and the small heaps that it leaves. */
export class CeilingSand {
  readonly root = new Group();
  private readonly paint = new MeshBasicMaterial({ vertexColors: true, fog: false });
  private readonly bits = new InstancedMesh(
    shaded(new OctahedronGeometry(1, 1)),
    this.paint,
    GRAINS,
  );
  private readonly heaps = new InstancedMesh(mound(), this.paint, SEAMS);
  private readonly grains: Grain[] = Array.from({ length: GRAINS }, () => ({
    ...{ state: 'gone' as const, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, from: null },
  }));
  private readonly seams: (Running | null)[] = Array.from({ length: SEAMS }, () => null);
  private next = 0;
  private turn = 0;

  constructor() {
    this.root.name = 'ceiling-sand';
    this.root.visible = false;
    for (const mesh of [this.bits, this.heaps]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, HIDDEN);
      this.root.add(mesh);
    }
    const tint = new Color();
    for (let i = 0; i < GRAINS; i++)
      this.bits.setColorAt(i, tint.copy(sand).multiplyScalar(0.8 + 0.4 * random()));
    for (let i = 0; i < SEAMS; i++) this.heaps.setColorAt(i, sand);
  }

  run(seam: Seam): void {
    this.seams[this.turn] = { ...seam, age: 0, owed: 0, heap: 0 };
    this.turn = (this.turn + 1) % SEAMS;
    this.root.visible = true;
  }

  clear(): void {
    this.seams.fill(null);
    for (const [i, grain] of this.grains.entries()) {
      grain.state = 'gone';
      this.bits.setMatrixAt(i, HIDDEN);
    }
    this.bits.instanceMatrix.needsUpdate = true;
    this.root.visible = false;
  }

  private readonly work = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly face = new Quaternion();

  /** `light` is how bright the room is. */
  update(dt: number, light: Color): void {
    if (!this.root.visible) return;
    this.paint.color.copy(light);
    let busy = false;
    for (const [i, seam] of this.seams.entries()) {
      if (!seam) {
        this.heaps.setMatrixAt(i, HIDDEN);
        continue;
      }
      seam.age += dt;
      const left = 1 - seam.age / seam.long;
      if (seam.age > 0 && left > 0) {
        // It runs in fits: a string of it, a few grains, and then a string again.
        const fits = 0.55 + 0.45 * sin(seam.age * 5.1 + i * 2) * sin(seam.age * 2.3 + i);
        seam.owed += seam.runs * left * fits * dt;
        for (; seam.owed >= 1; seam.owed--) this.drop(seam, dt);
      }
      const gone = max(0, (seam.age - seam.long - LIES) / GOES);
      if (gone >= 1) {
        this.seams[i] = null;
        this.sweep(seam);
        continue;
      }
      busy = true;
      const wide = 0.034 * sqrt(seam.heap) * (1 - gone);
      const { at, floor } = seam;
      this.work.compose(
        this.spot.set(at[0], floor - 0.002, at[2]),
        this.face.identity(),
        this.size.set(wide * 1.2, wide * 0.3, wide),
      );
      this.heaps.setMatrixAt(i, this.work);
    }
    this.heaps.instanceMatrix.needsUpdate = true;
    for (const [i, grain] of this.grains.entries()) {
      if (grain.state !== 'falls') continue;
      busy = true;
      grain.vy = max(-FASTEST, grain.vy - FALL * dt);
      grain.x += grain.vx * dt;
      grain.y += grain.vy * dt;
      grain.z += grain.vz * dt;
      if (grain.from && grain.y <= grain.from.floor) {
        grain.state = 'lies';
        grain.from.heap = min(1, grain.from.heap + 1 / (0.3 * grain.from.runs * grain.from.long));
        // It bounces a little way off, most of them hardly at all.
        const [way, out] = [random() * 2 * PI, 0.15 * random() ** 2.4];
        this.work.compose(
          this.spot.set(
            grain.x + cos(way) * out,
            grain.from.floor + grain.size * 0.3,
            grain.z + sin(way) * out,
          ),
          this.face.identity(),
          this.size.set(grain.size * 1.2, grain.size * 0.7, grain.size),
        );
        this.bits.setMatrixAt(i, this.work);
        continue;
      }
      // The faster it falls, the more the eye draws it out into a line.
      const [wide, long] = [1.3 * grain.size, grain.size * (1.3 + 2 * -grain.vy)];
      this.work.compose(
        this.spot.set(grain.x, grain.y, grain.z),
        this.face.identity(),
        this.size.set(wide, long, wide),
      );
      this.bits.setMatrixAt(i, this.work);
    }
    this.bits.instanceMatrix.needsUpdate = true;
    this.root.visible = busy;
  }

  /** What lay under one of them is gone. */
  private sweep(seam: Running): void {
    for (const [i, grain] of this.grains.entries()) {
      if (grain.from !== seam) continue;
      grain.state = 'gone';
      grain.from = null;
      this.bits.setMatrixAt(i, HIDDEN);
    }
  }

  private drop(seam: Running, dt: number): void {
    const grain = this.grains[this.next];
    this.next = (this.next + 1) % GRAINS;
    if (!grain) return;
    const [way, out] = [random() * 2 * PI, random() * 0.012];
    grain.state = 'falls';
    grain.from = seam;
    // Along the seam rather than round a hole.
    grain.x = seam.at[0] + cos(way) * out * 2.4;
    grain.y = seam.at[1];
    grain.z = seam.at[2] + sin(way) * out;
    grain.vx = (random() - 0.5) * 0.07;
    grain.vz = (random() - 0.5) * 0.07;
    // Those of one frame did not all let go at once.
    grain.vy = -0.1 * random() - FALL * dt * random();
    grain.y += grain.vy * dt * random();
    grain.size = 0.0018 + 0.0022 * random() * random();
  }

  dispose(): void {
    for (const mesh of [this.bits, this.heaps]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.paint.dispose();
  }
}
