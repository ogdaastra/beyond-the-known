import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Vector3,
  type Material,
} from 'three';
import type { Vec3 } from '../../contracts';

const { cos, max, PI, round, sin } = Math;

/** Level of the ground at a point, or null while nobody knows it yet. */
export type Level = (x: number, z: number) => number | null;

/** A sheet that somebody has still to lay on the ground. */
interface Laid {
  readonly first: number;
  readonly count: number;
  readonly level: Level;
  /** Metres that it lies over the ground. */
  readonly over: number;
  /** Puts something out of the way where the ground is lower than this. */
  readonly least: number;
  tries?: number;
}

/**
 * Sheets of one material in one shape. Each corner carries `run`: how far round it is, how many
 * metres along, how much of it there is and which sheet it belongs to.
 */
export class Sheets {
  private readonly at: number[] = [];
  private readonly run: number[] = [];
  private readonly out: number[] = [];
  private readonly faces: number[] = [];
  private readonly laid: Laid[] = [];
  private geometry: BufferGeometry | null = null;

  private corner(
    [x, y, z]: Vec3,
    run: readonly [number, number, number, number],
    out: Vec3 = [0, 1, 0],
  ) {
    this.at.push(x, y, z);
    this.run.push(...run);
    this.out.push(...out);
  }
  private weave(first: number, wide: number, long: number) {
    for (let j = 1; j < long; j++)
      for (let i = 1; i < wide; i++) {
        const a = first + (j - 1) * wide + i - 1,
          b = first + j * wide + i - 1;
        this.faces.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }

  /**
   * Turned round an upright line. Each row is a level, how far out it is and how much of it there
   * is. `tile` is the metres round it that the pattern takes before it repeats.
   */
  turned(
    [x, z]: readonly [number, number],
    rows: readonly (readonly [y: number, r: number, much: number])[],
    kind: number,
    { sides = 28, tile = 6 } = {},
  ) {
    const first = this.at.length / 3;
    const repeats = max(1, round((2 * PI * max(...rows.map(([, r]) => r))) / tile));
    let along = 0;
    rows.forEach(([y, r, much], j) => {
      const last = rows[j - 1];
      if (last) along += Math.hypot(y - last[0], r - last[1]);
      for (let i = 0; i <= sides; i++) {
        const a = (i * 2 * PI) / sides + kind;
        this.corner(
          [x + r * cos(a), y, z + r * sin(a)],
          [(i / sides) * repeats, along, much, kind],
          [cos(a), 0, sin(a)],
        );
      }
    });
    this.weave(first, sides + 1, rows.length);
    return this;
  }

  /**
   * A tube along a line. Each point is the middle of it, how wide it is and how much of it there is.
   * `steps` is how many rings there are from one point to the next.
   */
  piped(
    line: readonly (readonly [at: Vec3, r: number, much: number])[],
    kind: number,
    { sides = 20, tile = 5, steps: each = 6 } = {},
  ) {
    const first = this.at.length / 3;
    const curve = new CatmullRomCurve3(line.map(([at]) => new Vector3(...at)));
    const steps = each * (line.length - 1);
    curve.arcLengthDivisions = max(200, 2 * steps);
    const { normals, binormals } = curve.computeFrenetFrames(steps);
    const long = curve.getLength();
    const repeats = max(1, round((2 * PI * max(...line.map(([, r]) => r))) / tile));
    for (let j = 0; j <= steps; j++) {
      const p = curve.getPointAt(j / steps),
        n = normals[j],
        b = binormals[j];
      if (!n || !b) continue;
      const t = (j / steps) * (line.length - 1);
      const [from, to] = [line[Math.floor(t)], line[Math.min(line.length - 1, Math.floor(t) + 1)]];
      const part = t - Math.floor(t);
      const r = (from?.[1] ?? 0) * (1 - part) + (to?.[1] ?? 0) * part,
        much = (from?.[2] ?? 0) * (1 - part) + (to?.[2] ?? 0) * part;
      for (let i = 0; i <= sides; i++) {
        const a = (i * 2 * PI) / sides;
        const [c, s] = [r * cos(a), r * sin(a)];
        this.corner(
          [p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s],
          [(i / sides) * repeats, (j / steps) * long, much, kind],
          [n.x * cos(a) + b.x * sin(a), n.y * cos(a) + b.y * sin(a), n.z * cos(a) + b.z * sin(a)],
        );
      }
    }
    this.weave(first, sides + 1, steps + 1);
    return this;
  }

  /** Lies flat round a point: how far out each ring is, and how much of it there is there. */
  ringed(
    [x, z]: readonly [number, number],
    rings: readonly (readonly [r: number, much: number])[],
    kind: number,
    {
      level,
      over = 0.1,
      least = -Infinity,
      flat = 0,
      sides = 48,
      tile = 6,
    }: Partial<Laid> & {
      readonly flat?: number;
      readonly sides?: number;
      readonly tile?: number;
    } = {},
  ) {
    const first = this.at.length / 3;
    const repeats = max(1, round((2 * PI * max(...rings.map(([r]) => r))) / tile / 2));
    for (const [r, much] of rings)
      for (let i = 0; i <= sides; i++) {
        const a = (i * 2 * PI) / sides;
        this.corner([x + r * cos(a), flat, z + r * sin(a)], [(i / sides) * repeats, r, much, kind]);
      }
    this.weave(first, sides + 1, rings.length);
    if (level) this.laid.push({ first, count: this.at.length / 3 - first, level, over, least });
    return this;
  }

  /** A band along a line on the ground. */
  banded(
    line: readonly (readonly [x: number, z: number])[],
    half: number,
    kind: number,
    { level, over = 0.1, least = -Infinity }: Partial<Laid> = {},
  ) {
    const first = this.at.length / 3;
    const across = 7;
    const steps: [number, number, number, number][] = [];
    line.forEach(([bx, bz], n) => {
      const [ax, az] = line[n - 1] ?? [bx, bz];
      const long = Math.hypot(bx - ax, bz - az);
      const many = n ? max(1, round(long / 1.4)) : 1;
      for (let i = 1; i <= many; i++) {
        const t = i / many;
        const [cx, cz] = n ? [bx, bz] : (line[1] ?? [bx + 1, bz]);
        const [dx, dz] = n ? [bx - ax, bz - az] : [cx - bx, cz - bz];
        const size = Math.hypot(dx, dz) || 1;
        steps.push([ax + (bx - ax) * t, az + (bz - az) * t, dx / size, dz / size]);
      }
    });
    let along = 0;
    steps.forEach(([x, z, dx, dz], j) => {
      const last = steps[j - 1],
        next = steps[j + 1];
      if (last) along += Math.hypot(x - last[0], z - last[1]);
      // At a bend, square to both sides of it.
      const [ex, ez] = next ? [(dx + next[2]) / 2, (dz + next[3]) / 2] : [dx, dz];
      const ends = Math.min(1, (j + 0.2) / 2, (steps.length - 1 - j + 0.2) / 2);
      for (let i = 0; i < across; i++) {
        const u = (2 * i) / (across - 1) - 1;
        this.corner(
          [x - ez * u * half, 0, z + ex * u * half],
          [u, along, ends * (1 - u * u), kind],
        );
      }
    });
    this.weave(first, across, steps.length);
    if (level) this.laid.push({ first, count: this.at.length / 3 - first, level, over, least });
    return this;
  }

  mesh(name: string, material: Material): Mesh {
    const geometry = new BufferGeometry();
    // It is given its levels later, and nobody should make a simpler shape of it.
    const at = new BufferAttribute(new Float32Array(this.at), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', at);
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.out), 3));
    geometry.setAttribute('run', new BufferAttribute(new Float32Array(this.run), 4));
    geometry.setIndex(this.faces);
    this.geometry = geometry;
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }

  /**
   * Lays one more sheet on the ground, as far as that is there by now. What stands in solid rock is
   * left out. True when nothing is left to do.
   */
  lay(): boolean {
    const { geometry, laid } = this;
    const at = geometry?.attributes['position'],
      run = geometry?.attributes['run'];
    const sheet = laid.shift();
    if (!geometry || !at || !run || !sheet) return true;
    const { first, count, level, over, least } = sheet;
    let found = 0,
      last = NOWHERE;
    for (let i = first; i < first + count; i++) {
      const y = level(at.getX(i), at.getZ(i));
      if (y !== null) found++;
      const gone = y === null || y < least;
      // A corner without ground of its own stays beside the one before it, and shows nothing.
      if (!gone) last = y;
      at.setY(i, last + over);
      run.setZ(i, gone ? 0 : (this.run[4 * i + 2] ?? 0));
    }
    // The first few may have had none before them.
    for (let i = first + count - 1, next = last; i >= first; i--) {
      if (at.getY(i) < 0.9 * NOWHERE) at.setY(i, next + over);
      else next = at.getY(i) - over;
    }
    if (found) {
      at.needsUpdate = run.needsUpdate = true;
      geometry.computeBoundingSphere();
    }
    // Ground comes in piece by piece, so part of a sheet is worth another look for a while.
    if (found < count && (!found || (sheet.tries = (sheet.tries ?? 0) + 1) < TRIES))
      laid.push(sheet);
    return laid.length === 0;
  }
}
/** Far under everything, for the corners of a sheet that has no ground there. */
const NOWHERE = -2000;
const TRIES = 90;

/**
 * Many small squares that the graphics card moves by itself. `home` is where each belongs, and
 * `own` what is its own: a number from 0 to 1, a size, a kind and one more.
 */
export function swarm(
  name: string,
  material: Material,
  each: readonly { readonly home: Vec3; readonly own: readonly [number, number, number, number] }[],
): Mesh<InstancedBufferGeometry> {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3).setUsage(
      DynamicDrawUsage,
    ),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute(
    'home',
    new InstancedBufferAttribute(new Float32Array(each.flatMap(({ home }) => home)), 3),
  );
  geometry.setAttribute(
    'own',
    new InstancedBufferAttribute(new Float32Array(each.flatMap(({ own }) => own)), 4),
  );
  geometry.instanceCount = each.length;
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  return mesh;
}
/** What a sheet hands on to its fragments: `along` is its `run`, and `aside` the way it faces. */
export const sheet = {
  head: 'varying vec4 along;\nvarying vec3 aside;',
  points: 'attribute vec4 run;',
  move: 'along = run;\naside = normal;',
} as const;
/** 1 where a sheet is seen square on and 0 where it is seen from its edge, without any facets. */
export const squarely = 'abs(dot(normalize(aside), normalize(cameraPosition - at)))';
/** What the vertex shader of a swarm needs. `face` turns a corner of the square to the eye. */
export const swarming = `
  attribute vec3 home;
  attribute vec4 own;
  vec3 face(vec2 corner) {
    return vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * corner.x
      + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * corner.y;
  }
  // Nothing is drawn smaller than about a pixel. It is drawn fainter.
  float sized(vec3 middle, float size, out float faint) {
    float least = 0.0016 * distance(middle, cameraPosition);
    faint = min(1.0, size / least);
    faint *= faint;
    return max(size, least);
  }
`;

/** Numbers that look like chance and are the same every time. */
export function rolls(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Everything of one level, drawn together or not at all. */
export function levelGroup(name: string, ...meshes: readonly Mesh[]): Group {
  const group = new Group();
  group.name = name;
  group.add(...meshes);
  group.traverse((object) => {
    if (object instanceof Mesh) object.userData['unreflected'] = true;
  });
  return group;
}
