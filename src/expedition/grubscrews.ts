import {
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { GameServices } from '../contracts';
import { Forge } from './forge';
import { place } from './strider-plan';
import { onSkin } from './strider-skin';

const { abs, cos, hypot, min, PI, random, sin, sqrt } = Math;

const CRAWL = 130;
const FLY = 54;
const GLASS = 10;
/** Metres from the hole that they come up in cracks, and how high they climb the bit. */
const [CLOSE, FAR] = [0.7, 2.5];
const CLIMB = 0.95;

const SHELL = 0x8a3520;
const RIDGE = 0xc9793a;
const DARK = 0x1f1614;

/** One of them, a unit long, with its head along -Z: a body with a thread round it, like a screw. */
function beetle(open: boolean): BufferGeometry {
  const f = new Forge(0);
  for (let i = 0; i < 5; i++) {
    const wide = [0.13, 0.19, 0.21, 0.19, 0.12][i] ?? 0.1;
    f.rock(
      i % 2 ? RIDGE : SHELL,
      wide,
      { at: [0, 0.2, 0.42 - i * 0.155], scale: [1.1, 0.95, 0.62], turn: [0.22, 0, 0], grain: 0.05 },
      1,
    );
  }
  // A flat head with a slot across it.
  f.tube(DARK, 0.15, 0.17, 0.12, 8, { at: [0, 0.19, -0.39], turn: [PI / 2, 0, 0], grain: 0 });
  f.box(RIDGE, [0.26, 0.05, 0.03], { at: [0, 0.2, -0.455], grain: 0 });
  for (const side of [-1, 1])
    for (const z of [-0.2, 0.02, 0.24]) {
      const [a, b, c] = [
        [side * 0.12, 0.16, z],
        [side * 0.32, 0.28, z * 1.3],
        [side * 0.42, 0, z * 1.55],
      ] as const;
      f.quad(a, b, [b[0], b[1], b[2] + 0.045], [a[0], a[1], a[2] + 0.045], [DARK]);
      f.quad(b, c, c, [b[0], b[1], b[2] + 0.045], [DARK]);
      f.quad([a[0], a[1], a[2] + 0.045], [b[0], b[1], b[2] + 0.045], b, a, [DARK]);
      f.quad([b[0], b[1], b[2] + 0.045], c, c, b, [DARK]);
    }
  if (open)
    for (const side of [-1, 1]) {
      const wing = [
        [side * 0.08, 0.34, -0.2],
        [side * 0.62, 0.5, -0.34],
        [side * 0.7, 0.48, 0.05],
        [side * 0.12, 0.34, 0.16],
      ] as const;
      f.quad(wing[0], wing[1], wing[2], wing[3], [0xd9cdb0]);
      f.quad(wing[3], wing[2], wing[1], wing[0], [0xd9cdb0]);
    }
  return f.build(0);
}

interface One {
  /** Under way at all, and going home again. */
  out: boolean;
  back: boolean;
  /** The share of the way that it has come, and how long that is. */
  way: number;
  long: number;
  turn: number;
  far: number;
  pace: number;
  size: number;
  /** Something of its own, so that no two of them do the same. */
  readonly lot: number;
}
const fresh = (): One => ({
  ...{ out: false, back: false, way: 0, long: 1, turn: 0, far: 0, pace: 0, size: 0 },
  lot: random(),
});

const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, -1);
const MIDDLE = new Vector3();

/** What the grubscrews are after at this moment. */
export interface Bait {
  /** Where the bit goes into the ground, in the world, and how the rover stands. */
  readonly at: Vector3;
  readonly turn: Quaternion;
  readonly body: Vector3;
  /** The share of them that is about. */
  readonly swarm: number;
  readonly daylight: number;
  readonly still: boolean;
}

/** It went back into its crack in this very step. */
const gone = ({ out }: { readonly out: boolean }) => !out;

/** Small beetles that come up out of the cracks to a drill that runs, and crawl and fly at it. */
export class Grubscrews {
  private readonly root = new Group();
  private readonly paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  private readonly crawling: InstancedMesh;
  private readonly flying: InstancedMesh;
  private readonly ones = Array.from({ length: CRAWL + FLY + GLASS }, fresh);
  private readonly hole = new Vector3(NaN);
  private readonly heights = new Map<number, number>();
  private readonly m = new Matrix4();
  private readonly p = new Vector3();
  private readonly n = new Vector3();
  private readonly q = new Quaternion();
  private readonly r = new Quaternion();
  private readonly s = new Vector3();
  private age = 0;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    /** Height of whatever stands under a place, near this height. */
    private readonly ground: (x: number, y: number, z: number) => number,
  ) {
    const batch = (geometry: BufferGeometry, count: number) => {
      const mesh = new InstancedMesh(geometry, this.paint, count);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
      return mesh;
    };
    this.crawling = batch(beetle(false), CRAWL + GLASS);
    this.flying = batch(beetle(true), FLY);
    this.root.name = 'grubscrews';
    this.root.visible = false;
    render.add(this.root, 'world');
  }

  /** The ground round the hole, felt once for each few centimetres of it. */
  private level(x: number, z: number): number {
    const { hole, heights } = this;
    const [i, j] = [Math.round((x - hole.x) / 0.16), Math.round((z - hole.z) / 0.16)];
    const key = (i + 200) * 400 + j + 200;
    let y = heights.get(key);
    if (y === undefined) {
      y = this.ground(hole.x + i * 0.16, hole.y, hole.z + j * 0.16);
      heights.set(key, y);
    }
    return y;
  }

  update(dt: number, bait: Bait | null): void {
    const { ones, root } = this;
    const swarm = bait?.swarm ?? 0;
    if (!bait || (swarm <= 0 && !root.visible)) {
      if (root.visible) {
        root.visible = false;
        for (const one of ones) one.out = false;
      }
      return;
    }
    if (!(hypot(bait.at.x - this.hole.x, bait.at.z - this.hole.z) < 0.4)) {
      this.hole.copy(bait.at);
      this.heights.clear();
      for (const one of ones) one.out = false;
    }
    root.visible = true;
    this.age += dt;
    this.paint.color.setScalar(0.35 + 0.65 * bait.daylight);
    let [crawled, flown] = [0, 0];
    let any = false;
    for (const [i, one] of ones.entries()) {
      const kind = i < CRAWL ? 'crawl' : i < CRAWL + FLY ? 'fly' : 'glass';
      const first = kind === 'glass' ? 0.35 : 0;
      const wanted = one.lot * (1 - first) + first < swarm;
      if (!one.out) {
        if (!wanted || random() > dt * 1.3) continue;
        one.out = true;
        one.back = false;
        one.way = 0;
        one.turn = random() * PI * 2;
        one.far = CLOSE + (FAR - CLOSE) * sqrt(random());
        one.long = one.far + CLIMB * (0.35 + 0.65 * random());
        one.pace = 0.22 + 0.2 * random();
        one.size = 0.042 + 0.022 * random();
      }
      any = true;
      if (!wanted && one.lot < 0.7) one.back = true;
      const mesh = kind === 'fly' ? this.flying : this.crawling;
      if (kind === 'crawl') this.crawl(one, dt);
      else if (kind === 'fly') this.fly(one, dt, bait);
      else this.walk(one, dt, bait);
      if (gone(one)) continue;
      mesh.setMatrixAt(kind === 'fly' ? flown++ : crawled++, this.m);
    }
    this.crawling.count = crawled;
    this.flying.count = flown;
    this.crawling.instanceMatrix.needsUpdate = this.flying.instanceMatrix.needsUpdate = true;
    if (!any && swarm <= 0) root.visible = false;
  }

  /** From a crack to the bit, and round and round that until it is stuck. */
  private crawl(one: One, dt: number): void {
    const { m, p, n, q, r, s, hole } = this;
    one.way += (one.back ? -1.6 : 1) * one.pace * dt;
    if (one.way > one.long || one.way < 0) {
      one.out = false;
      return;
    }
    const wave = 0.22 * sin(one.way * 5 + one.lot * 40) + 0.1 * sin(one.way * 13 + one.lot * 90);
    const size = one.size * min(1, one.way * 8);
    if (one.way < one.far) {
      const left = one.far - one.way;
      const a = one.turn + (wave * min(1, left)) / (0.4 + left);
      p.set(hole.x + left * cos(a), 0, hole.z + left * sin(a));
      p.y = this.level(p.x, p.z);
      // It leans with the ground that it walks on.
      const e = 0.16;
      n.set(this.level(p.x - e, p.z) - this.level(p.x + e, p.z), 2 * e, this.level(p.x, p.z - e) - this.level(p.x, p.z + e)).normalize(); // prettier-ignore
      const facing = (one.back ? PI : 0) + 0.7 * cos(one.way * 5 + one.lot * 40);
      q.setFromAxisAngle(UP, PI / 2 - a + facing);
      q.premultiply(r.setFromUnitVectors(UP, n));
    } else {
      const up = one.way - one.far;
      const a = one.turn + up * 7;
      n.set(cos(a), 0, sin(a));
      p.set(hole.x, hole.y + up, hole.z).addScaledVector(n, 0.075);
      q.setFromUnitVectors(UP, n);
      s.copy(AHEAD).applyQuaternion(q);
      q.premultiply(r.setFromUnitVectors(s, UP));
    }
    m.compose(p, q, s.setScalar(size));
  }

  /** Round the mast in loops, and now and then right at it. */
  private fly(one: One, dt: number, { still }: Bait): void {
    const { m, p, n, q, r, s, hole, age } = this;
    one.way += (one.back ? -1 : 1) * dt * 0.5;
    if (one.way < 0) {
      one.out = false;
      return;
    }
    const [k, speed] = [one.lot * 50, still ? 0.35 : 1];
    const t = age * speed * (1.5 + one.lot) + k;
    const wide = (0.2 + 0.75 * abs(sin(t * 0.31 + k))) * (1 + 1.2 * Math.max(0, 1 - one.way));
    const at = (u: number, out: Vector3) =>
      out.set(
        hole.x + wide * cos(u * 1.7) + 0.16 * sin(u * 4.3),
        hole.y + min(1, one.way) * (1.35 + 0.95 * sin(u * 0.9 + k) + 0.12 * sin(u * 5.1)) + 0.05,
        hole.z + wide * sin(u * 1.7) + 0.16 * cos(u * 3.7),
      );
    at(t, p);
    at(t + 0.05, n)
      .sub(p)
      .normalize();
    q.setFromUnitVectors(AHEAD, n);
    // Its wings are too fast to be seen, so it only trembles.
    q.multiply(r.setFromAxisAngle(AHEAD, still ? 0 : 0.5 * sin(age * 60 + k)));
    m.compose(p, q, s.setScalar(one.size * 1.15 * min(1, one.way * 3)));
  }

  /** Over the windscreen, looking for a way in. */
  private walk(one: One, dt: number, { turn, body, still }: Bait): void {
    const { m, p, n, q, r, s } = this;
    one.way += (one.back ? -2.5 : 1) * dt * (still ? 0.02 : 0.05) * (0.6 + one.lot);
    if (one.way < 0 || one.way > 1.4) {
      one.out = false;
      return;
    }
    const spot = (t: number) =>
      [
        2.36 - 0.8 * min(1, t * 0.9) - 0.03 * sin(t * 21 + one.turn),
        (one.lot - 0.35) * 3.4 * 0.42 + 0.12 * sin(t * 9 + one.turn) + 0.3 * cos(one.turn),
      ] as const;
    const at = place(onSkin([...spot(one.way)], -0.004));
    const over = place(onSkin([...spot(one.way)], -0.104));
    const next = place(onSkin([...spot(one.way + 0.01)], -0.004));
    p.fromArray(at);
    n.fromArray(over).sub(p).normalize();
    s.fromArray(next).sub(p);
    s.addScaledVector(n, -s.dot(n)).normalize();
    m.lookAt(s, MIDDLE, n);
    q.setFromRotationMatrix(m).multiply(r.setFromAxisAngle(UP, PI));
    p.applyQuaternion(turn).add(body);
    q.premultiply(turn);
    m.compose(p, q, s.setScalar(one.size * min(1, one.way * 20)));
  }

  dispose(): void {
    this.render.remove(this.root);
    this.crawling.geometry.dispose();
    this.flying.geometry.dispose();
    this.crawling.dispose();
    this.flying.dispose();
    this.paint.dispose();
  }
}
