import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MeshLambertMaterial,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  type Material,
} from 'three';
import type { Arm } from './arm';
import { carried, MIDDLE } from './arm-model';
import { SPOT, type Mark } from './deeds';
import { outline, type Felt } from './outline';
import { chance, clamp, smooth } from './springs';

const { abs, atan2, cos, max, min, PI, sin } = Math;
const TAU = 2 * PI;

/** Seconds that it can be seen on their arm, and how long it takes to come off. */
const STAYS: Readonly<Record<Mark, number>> = { bandage: 240, patch: 300, salve: 45 };
const COMES_OFF: Readonly<Record<Mark, number>> = { bandage: 1.6, patch: 0.5, salve: 12 };

/** The way that the middle or the start of it looks when it is put on. */
const FACES: Readonly<Record<Mark, readonly [number, number, number]>> = {
  bandage: [0, 1, 0.12],
  patch: [0, 0.73, 0.68],
  salve: [0, 0.8, 0.6],
};

/** Millimetres along the arm that a mark can be on. */
const [LOW, HIGH] = [112, 232];
const Z = SPOT * 1000;

/** Something that lies on the sleeve and goes wherever that goes. */
class Cover {
  private readonly at: number[] = [];
  private readonly tint: number[] = [];
  private readonly bones: number[] = [];
  private readonly shares: number[] = [];
  readonly faces: number[] = [];
  private readonly colour = new Color();

  add(z: number, angle: number, r: number, tint: number, shade = 1): number {
    this.at.push((cos(angle) * r) / 1000, (sin(angle) * r) / 1000, z / 1000);
    this.colour.set(tint).multiplyScalar(shade).toArray(this.tint, this.tint.length);
    const hold = carried(z);
    for (let i = 0; i < 4; i++) {
      this.bones.push(hold[i]?.[0] ?? 0);
      this.shares.push(hold[i]?.[1] ?? 0);
    }
    return this.at.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.faces.push(a, b, c, b, d, c);
  }
  build(): BufferGeometry {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    shape.setAttribute('color', new Float32BufferAttribute(this.tint, 3));
    shape.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4));
    shape.setAttribute('skinWeight', new Float32BufferAttribute(this.shares, 4));
    shape.setIndex(this.faces);
    shape.computeVertexNormals();
    return shape;
  }
}

/** `from` is where the top of the arm is, and `way` whether it goes round by a larger angle. */
type Shape = (felt: Felt, from: number, way: 1 | -1) => BufferGeometry;

const GAUZE = 0xf4ead2;
/** Three rounds of gauze, each half over the last one, and a clip at the end. */
const bandage: Shape = (felt, from, way) => {
  const cover = new Cover();
  const [turns, each] = [3, 34];
  const across = [-1, -0.94, -0.5, 0, 0.5, 0.94, 1];
  let last: number[] = [];
  const steps = turns * each;
  for (let i = 0; i <= steps; i++) {
    const turn = i / each;
    const z = Z - 13 + (26 * i) / steps + 1.6 * sin(turn * 5.1);
    const angle = from + way * turn * TAU;
    const row = across.map((side, k) => {
      const wide = 20 + 0.8 * sin(turn * 11);
      const edge = abs(side) === 1;
      // It lies on the round below it, and pulls the sleeve in a little.
      const lift = 1.1 + 0.85 * turn + (edge ? -0.7 : 0) + 0.35 * sin(turn * 23 + k * 2.4);
      const near = felt(z + side * wide, angle);
      const mean = (near + felt(z, angle - 0.16) + felt(z, angle + 0.16)) / 3;
      const weave = 0.96 + 0.05 * chance(i * 7 + k, 3) - (abs(side) > 0.9 ? 0.16 : 0);
      return cover.add(z + side * wide, angle, mean + lift, GAUZE, weave);
    });
    for (let k = 1; k < row.length && last.length; k++) {
      const [a = 0, b = 0, c = 0, d = 0] = [last[k - 1], last[k], row[k - 1], row[k]];
      if (way > 0) cover.quad(a, c, b, d);
      else cover.quad(a, b, c, d);
    }
    last = row;
  }
  // The clip that holds the end of it.
  const end = from + way * (turns * TAU - 0.1);
  const clip = [-1, 1].map((u) =>
    [-1, -0.6, 0.6, 1].map((v) =>
      cover.add(
        Z + 13 + v * 15,
        end + way * u * 0.09,
        felt(Z + 13 + v * 15, end) + (abs(v) === 1 ? 3.2 : 5),
        0xe8652a,
      ),
    ),
  );
  for (let k = 1; k < 4; k++) {
    const [a = 0, b = 0, c = 0, d = 0] = [
      clip[0]?.[k - 1],
      clip[0]?.[k],
      clip[1]?.[k - 1],
      clip[1]?.[k],
    ];
    if (way > 0) cover.quad(a, c, b, d);
    else cover.quad(a, b, c, d);
  }
  return cover.build();
};

/** A round patch, with a seam near its edge. */
const patch: Shape = (felt, from, way) => {
  const cover = new Cover();
  const rings = [0, 8, 16, 24, 27, 28.6, 30.2, 33, 34];
  let last: number[] = [];
  const sides = 40;
  for (const [i, r] of rings.entries()) {
    const row = Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * TAU;
      const z = Z + r * cos(a);
      const base = felt(Z, from);
      const angle = from + (way * r * sin(a)) / max(20, base);
      const seam = i === 5 && k % 2 === 0;
      const lift = r > 33.5 ? 0 : r > 32 ? 1.2 : 1.7;
      return cover.add(
        z,
        angle,
        felt(z, angle) + lift,
        seam ? 0xfff0e0 : 0xffb9d5,
        r > 30 ? 0.86 : 1,
      );
    });
    for (let k = 1; k <= sides && last.length; k++) {
      const [a = 0, b = 0, c = 0, d = 0] = [last[k - 1], last[k], row[k - 1], row[k]];
      if (way > 0) cover.quad(a, b, c, d);
      else cover.quad(a, c, b, d);
    }
    last = row;
  }
  return cover.build();
};

/** A film of it along the arm, thinner towards its edges. */
const salve: Shape = (felt, from, way) => {
  const cover = new Cover();
  let last: number[] = [];
  const [long, wide] = [30, 12];
  for (let i = 0; i <= long; i++) {
    const t = i / long;
    const z = 124 + 82 * t;
    const half = (0.5 + 0.06 * sin(t * 13)) * Math.sqrt(smooth(min(1, t * 5, (1 - t) * 5)));
    const row = Array.from({ length: wide + 1 }, (_, k) => {
      const side = (k / wide) * 2 - 1;
      const angle = from + way * side * half;
      const ridge = 0.5 * sin(side * 9 + t * 3) * (1 - side * side);
      return cover.add(z, angle, felt(z, angle) + 0.9 + 1.1 * (1 - side ** 4) + ridge, 0xffc04a);
    });
    for (let k = 1; k <= wide && last.length; k++) {
      const [a = 0, b = 0, c = 0, d = 0] = [last[k - 1], last[k], row[k - 1], row[k]];
      if (way > 0) cover.quad(a, b, c, d);
      else cover.quad(a, c, b, d);
    }
    last = row;
  }
  return cover.build();
};

const shapes: Readonly<Record<Mark, Shape>> = { bandage, patch, salve };

/** What their left arm still shows of the last time that they were looked after. */
export class Marks {
  private readonly film = new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.55,
    emissive: 0x6a3f08,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  private readonly on = new Map<Mark, { readonly mesh: SkinnedMesh; age: number; much: number }>();
  private felt: Felt | null = null;
  private readonly look = new Vector3();

  constructor(
    private readonly arm: Arm,
    private readonly cloth: Material,
  ) {}

  /** The angle on the arm at which something faces that way, as they see it. */
  private angle(x: number, y: number, z: number): number {
    const middle = this.arm.model.bones[MIDDLE];
    this.look.set(x, y, z);
    if (middle) this.look.applyQuaternion(middle.quaternion.clone().invert());
    return atan2(this.look.y, this.look.x);
  }

  /** That much of it is on the arm now, from 0 to 1, and it only gets more. */
  lay(mark: Mark, much: number): void {
    let one = this.on.get(mark);
    if (!one || (one.age > 0 && much < 1)) {
      this.remove(mark);
      const { mesh: sleeve } = this.arm.model;
      this.felt ??= outline(sleeve.geometry, LOW, HIGH);
      // It starts on the side that they see, and goes over that and away from them.
      const from = this.angle(...FACES[mark]);
      const far = this.angle(0, 0.12, -1);
      const way = sin(far - from) >= 0 ? 1 : -1;
      const material = mark === 'salve' ? this.film : this.cloth;
      const mesh = new SkinnedMesh(shapes[mark](this.felt, from, way), material);
      mesh.name = `on-arm-${mark}`;
      mesh.frustumCulled = false;
      mesh.bind(sleeve.skeleton, sleeve.bindMatrix);
      sleeve.parent?.add(mesh);
      this.on.set(mark, (one = { mesh, age: 0, much: 0 }));
    }
    one.age = 0;
    one.much = max(one.much, much);
    this.draw(one.mesh, one.much);
  }

  private draw(mesh: SkinnedMesh, much: number): void {
    const { index } = mesh.geometry;
    mesh.geometry.setDrawRange(0, Math.floor((clamp(much, 0, 1) * (index?.count ?? 0)) / 6) * 6);
  }

  update(dt: number): void {
    for (const [mark, one] of this.on) {
      one.age += dt;
      const off = (one.age - STAYS[mark]) / COMES_OFF[mark];
      if (off <= 0) continue;
      if (off >= 1) this.remove(mark);
      else if (mark === 'salve') this.film.opacity = 0.55 * (1 - off);
      else this.draw(one.mesh, 1 - smooth(off));
    }
  }

  has(mark: Mark): boolean {
    return this.on.has(mark);
  }
  private remove(mark: Mark): void {
    const one = this.on.get(mark);
    if (!one) return;
    this.on.delete(mark);
    one.mesh.removeFromParent();
    one.mesh.geometry.dispose();
    if (mark === 'salve') this.film.opacity = 0.55;
  }
  /** Another suit is on, or it is another day. */
  clear(): void {
    for (const mark of [...this.on.keys()]) this.remove(mark);
    this.felt = null;
  }
  dispose(): void {
    this.clear();
    this.film.dispose();
  }
}
