import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  LinearFilter,
  Matrix4,
  Mesh,
  RedFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import type { GameServices } from '../contracts';
import { widthOf, type Feel, type Pool, type Roof } from './roof-air';

/** Pools that are drawn at once, and metres from the eye at which they have faded away. */
const SLOTS = 128;
const FAR = 24;
/** Sides of one of them, and how far out its rings are. */
const SIDES = 40;
const RINGS = [0.5, 0.84, 1] as const;
const CORNERS = 1 + SIDES * RINGS.length;
const FACES = SIDES * (1 + 2 * (RINGS.length - 1));
/** Directions in which the rock is felt round one of them, first half way out and then at its edge. */
const [INNER, OUTER] = [6, 12];
/** How much of the lumps in the rock can be told from the skin of the water under them. */
const ROUGH = 0.12;
/** Below this many metres it is only a drop, and takes the rock for flat. */
const DROP = 0.045;
/** Pools whose shape is made again in one frame at most, and those of them that feel for the rock. */
const [SHAPES, FELT_SHAPES] = [3, 1];
/** How much wider or narrower one may be than when its rock was felt, for as long as it still grows. */
const [NARROW, BROAD] = [0.82, 1.15];

/** Directions to a side of the map of what is round the eye, and those that are felt in one frame. */
const MAP = 22;
const FELT = 18;
/** Metres to the furthest rock that it knows. */
const REACH = 48;

interface Slot {
  pool: Pool | null;
  turn: number;
  /** How much of it there is to see, which it takes a moment to come to. */
  shown: number;
  /** Where the rock over it was felt, how wide it was then, and the heights that were found. */
  readonly felt: { x: number; z: number; wide: number };
  readonly rim: Float32Array;
  readonly half: Float32Array;
  readonly edge: Float32Array;
}

/** Between points that go once round, evenly spaced. `at` is from 0 to 1. */
function round(list: ArrayLike<number>, at: number): number {
  const n = list.length;
  const k = (((at % 1) + 1) % 1) * n;
  const i = Math.floor(k);
  const [a, b] = [list[i % n] ?? 0, list[(i + 1) % n] ?? 0];
  const t = k - i;
  return a + (b - a) * t * t * (3 - 2 * t);
}

/**
 * Pools of air under rock as they look from below: a level skin that throws back whatever is under
 * it, with an edge that is round like a drop's. All of them are one draw. What they mirror is not
 * drawn a second time: a small map of how far the rock is in each direction says what the water and
 * the cave would look like that way, and the explorer comes from a picture of their own.
 */
export class Silver {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** The picture of the explorer, and where a point under the skin is in it. */
  readonly image = { value: null as Texture | null };
  readonly size = { value: new Vector2(1, 1) };
  readonly within = { value: new Matrix4() };
  readonly mirrored = { value: 0 };
  private readonly time = { value: 0 };
  private readonly state = { value: Array.from({ length: SLOTS }, () => new Vector4()) };
  private readonly slots: Slot[] = Array.from({ length: SLOTS }, () => ({
    pool: null,
    turn: -1,
    shown: 0,
    felt: { x: 0, z: 0, wide: 0 },
    rim: new Float32Array(OUTER),
    half: new Float32Array(INNER),
    edge: new Float32Array(SIDES),
  }));
  private readonly place = dynamic(3);
  private readonly up = dynamic(3);
  /** Which way is outwards on x and z, metres to the edge, and half the width of all of it. */
  private readonly form = dynamic(4);
  private readonly map: DataTexture;
  private readonly ways: readonly (readonly [number, number, number])[];
  private felt = 0;
  private readonly feltFrom = new Vector3(Infinity, 0, 0);
  private look = 0;
  private readonly roof: Roof = { y: 0, nx: 0, ny: -1, nz: 0 };
  private readonly reach = new Float32Array(SIDES);

  constructor(private readonly feel: Feel) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.place);
    geometry.setAttribute('up', this.up);
    geometry.setAttribute('form', this.form);
    geometry.setIndex(new BufferAttribute(facesOf(), 1));
    geometry.setDrawRange(0, 0);
    const data = new Uint8Array(MAP * MAP).fill(40);
    this.map = new DataTexture(data, MAP, MAP, RedFormat);
    this.map.minFilter = this.map.magFilter = LinearFilter;
    this.map.unpackAlignment = 1;
    this.map.needsUpdate = true;
    // The half of all directions that lies below, and a little over it, on a round map.
    this.ways = Array.from({ length: MAP * MAP }, (_, i) => {
      // Not one row after the other, or it would be seen to come in from one side.
      const [u, v] = [(i % MAP) + 0.5, Math.floor(i / MAP) + 0.5].map((n) => (2 * n) / MAP - 1);
      const [x = 0, z = 0] = [u, v];
      const r2 = x * x + z * z;
      return [(2 * x) / (1 + r2), (r2 - 1) / (1 + r2), (2 * z) / (1 + r2)];
    });
    const { time, state, image, size, within, mirrored } = this;
    const material = new ShaderMaterial({
      name: 'roof-silver',
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      userData: { inSea: true },
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      uniforms: { time, state, image, size, within, mirrored, round: { value: this.map } },
      vertexShader,
      fragmentShader,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'roof-silver';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2.5;
    this.mesh.userData['unreflected'] = true;
  }

  /** Call every frame. `still` keeps them from trembling much. */
  update(
    dt: number,
    pools: ReadonlySet<Pool>,
    eye: Vector3,
    wet: boolean,
    still: boolean,
    physics: Pick<GameServices['physics'], 'raycast'>,
  ): void {
    const { slots, mesh, time, state } = this;
    if (!wet || !pools.size) {
      mesh.visible = false;
      this.look = 0;
      return;
    }
    time.value = (time.value + dt * (still ? 0.3 : 1)) % 3600;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.25;
      this.choose(pools, eye);
    }
    let [shapes, feels] = [0, 0];
    let used = 0;
    for (const [i, slot] of slots.entries()) {
      const { pool } = slot;
      if (!pool) continue;
      if (!pools.has(pool)) {
        this.empty(i);
        continue;
      }
      if (slot.turn !== pool.turn && shapes < SHAPES) {
        const { felt } = slot;
        const share = pool.wide / felt.wide;
        const near = share > NARROW && share < BROAD && felt.x === pool.x && felt.z === pool.z;
        const done = pool.wide === widthOf(pool.air);
        // A drop costs nothing. The rest feel for the rock again once they have come to rest.
        const feel = pool.wide >= DROP && (!near || (done && share !== 1));
        if (!feel || feels < FELT_SHAPES) {
          shapes++;
          if (feel) feels++;
          slot.turn = pool.turn;
          this.shape(i, slot, pool, feel);
        }
      }
      if (slot.turn >= 0) slot.shown = Math.min(1, slot.shown + dt * 3);
      const far = Math.hypot(pool.x - eye.x, pool.y - eye.y, pool.z - eye.z);
      const seen = slot.shown * Math.min(1, Math.max(0, (FAR - far) / 6));
      state.value[i]?.set(pool.stir * (still ? 0.25 : 1), pool.own * 50, seen, 0);
      used = i + 1;
    }
    mesh.visible = used > 0;
    mesh.geometry.setDrawRange(0, used * FACES * 3);
    if (used) this.survey(eye, physics);
  }

  /** The nearest of them, and first of all the large ones. */
  private choose(pools: ReadonlySet<Pool>, eye: Vector3): void {
    const { slots } = this;
    const near: { pool: Pool; worth: number }[] = [];
    for (const pool of pools) {
      if (!pool.seated) continue;
      const far = Math.hypot(pool.x - eye.x, pool.y - eye.y, pool.z - eye.z);
      if (far < FAR && pool.y > eye.y - 1.5) near.push({ pool, worth: (pool.wide + 0.02) / far });
    }
    if (near.length > SLOTS) near.sort((a, b) => b.worth - a.worth).length = SLOTS;
    const wanted = new Set(near.map(({ pool }) => pool));
    for (const [i, { pool }] of slots.entries()) if (pool && !wanted.delete(pool)) this.empty(i);
    let i = 0;
    for (const pool of wanted) {
      while (slots[i]?.pool) i++;
      const slot = slots[i];
      if (!slot) break;
      // One that has only just come together is there at once. The others come out of the haze.
      Object.assign(slot, { pool, turn: -1, shown: pool.age < 1 ? 1 : 0 });
      slot.felt.wide = 0;
    }
  }

  private empty(i: number): void {
    const slot = this.slots[i];
    if (slot) Object.assign(slot, { pool: null, turn: -1, shown: 0 });
    this.place.array.fill(0, i * CORNERS * 3, (i + 1) * CORNERS * 3);
    this.send(this.place, i);
  }
  private send(list: BufferAttribute, i: number): void {
    const { itemSize } = list;
    list.addUpdateRange(i * CORNERS * itemSize, CORNERS * itemSize);
    list.needsUpdate = true;
  }

  /**
   * Lays one of them against the rock. Its skin is level, as water is, or leans a little with the
   * rock. The edge runs out to where the two meet, and keeps to the rock all round.
   */
  private shape(slot: number, { felt, rim, half, edge }: Slot, pool: Pool, feel: boolean): void {
    const { roof, reach, place, up, form } = this;
    const { x, y, z, nx, ny, nz, wide, own } = pool;
    const lean: readonly [number, number] = [-nx / ny, -nz / ny];
    const flat = (dx: number, dz: number) => y + lean[0] * dx + lean[1] * dz;
    const small = wide < DROP;
    /** The rock over a point beside its middle. Where there is none it goes on as it did. */
    const over = (dx: number, dz: number): number => {
      const guess = flat(dx, dz);
      const drop = 0.3 + 0.3 * wide;
      return this.feel(x + dx, Math.min(y, guess) - drop, z + dz, 2 * drop + 0.3, roof)
        ? roof.y
        : guess;
    };
    let level = y;
    let [gx, gz] = lean;
    if (feel) Object.assign(felt, { x, z, wide });
    if (!small) {
      level = gx = gz = 0;
      for (let i = 0; i < OUTER; i++) {
        const turn = (i / OUTER) * 2 * Math.PI;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        if (feel) rim[i] = over(c * wide, s * wide);
        const h = rim[i] ?? y;
        level += h / OUTER;
        gx += (2 * h * c) / (OUTER * wide);
        gz += (2 * h * s) / (OUTER * wide);
      }
      for (let i = 0; feel && i < INNER; i++) {
        const turn = (i / INNER) * 2 * Math.PI;
        half[i] = over(Math.cos(turn) * wide * RINGS[0], Math.sin(turn) * wide * RINGS[0]);
      }
      // The larger it is, the more it is water that lies level, and the less a skin on the rock.
      const lies = 1 - 0.75 * Math.min(1, wide / 0.6);
      gx *= lies;
      gz *= lies;
    }
    const skin = (dx: number, dz: number) => level + gx * dx + gz * dz;
    const thick = Math.min(0.009, 0.4 * wide);
    const give = 0.02 + 0.22 * wide;
    for (let i = 0; i < SIDES; i++) {
      const at = i / SIDES;
      const turn = at * 2 * Math.PI;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      let out =
        1 +
        0.09 * Math.sin(2 * turn + own * 40) +
        0.055 * Math.sin(3 * turn + own * 90) +
        0.03 * Math.sin(5 * turn + own * 170);
      if (!small)
        // Further out where the hollow goes on, and less far where the rock comes down.
        out *= Math.min(
          1.4,
          Math.max(0.55, 1 + (5 * (round(rim, at) - skin(c * wide, s * wide))) / (wide + 0.15)),
        );
      reach[i] = wide * out;
    }
    // Water has no corners.
    for (let pass = 0; pass < (small ? 0 : 3); pass++) {
      let before = reach[SIDES - 1] ?? wide;
      const start = reach[0] ?? wide;
      for (let i = 0; i < SIDES; i++) {
        const here = reach[i] ?? wide;
        const after = i + 1 < SIDES ? (reach[i + 1] ?? wide) : start;
        reach[i] = (before + 2 * here + after) / 4;
        before = here;
      }
    }
    for (let i = 0; i < SIDES; i++) {
      const turn = (i / SIDES) * 2 * Math.PI;
      const r = reach[i] ?? wide;
      const [dx, dz] = [Math.cos(turn) * r, Math.sin(turn) * r];
      if (small) edge[i] = flat(dx, dz);
      else if (feel && !(i % 2)) edge[i] = over(dx, dz);
    }
    if (feel)
      for (let i = 1; i < SIDES; i += 2)
        edge[i] = ((edge[i - 1] ?? y) + (edge[(i + 1) % SIDES] ?? y)) / 2;
    const first = slot * CORNERS;
    const set = (
      n: number,
      dx: number,
      dz: number,
      h: number,
      ox: number,
      oz: number,
      e: number,
    ) => {
      place.setXYZ(first + n, x + dx, h, z + dz);
      form.setXYZW(first + n, ox, oz, e, wide);
    };
    set(0, 0, 0, Math.min(level, y) - thick, 0, 0, wide);
    for (const [ring, share] of RINGS.entries())
      for (let i = 0; i < SIDES; i++) {
        const turn = (i / SIDES) * 2 * Math.PI;
        const [c, s, r] = [Math.cos(turn), Math.sin(turn), reach[i] ?? wide];
        const [dx, dz] = [c * r * share, s * r * share];
        // At a ledge it ends in the rock, and does not hang down beside it.
        const lies = skin(dx, dz);
        const [low, high] = [lies - give, lies + give];
        const out = Math.min(high, Math.max(low, edge[i] ?? y));
        let h = out - 0.002;
        if (ring < RINGS.length - 1) {
          const inner = small ? flat(dx, dz) : Math.max(low, round(half, i / SIDES));
          const rock = ring ? inner + (out - inner) * 0.7 : inner;
          h = Math.min(lies, rock) - thick;
        }
        set(1 + ring * SIDES + i, dx, dz, h, c, s, r * (1 - share));
      }
    this.turnUp(first, gx, gz);
    this.send(place, slot);
    this.send(up, slot);
    this.send(form, slot);
  }

  /** Which way each corner of the skin faces, from the faces round it. The edge goes with the rest. */
  private turnUp(first: number, gx: number, gz: number): void {
    const { place, up } = this;
    const [p, n] = [place.array as Float32Array, up.array as Float32Array];
    n.fill(0, first * 3, (first + CORNERS) * 3);
    const inner = SIDES * (1 + 2 * (RINGS.length - 2)) * 3;
    for (let f = 0; f < inner; f += 3) {
      const corners = [0, 1, 2].map((k) => 3 * (first + (FACE[f + k] ?? 0)));
      const [a = 0, b = 0, c = 0] = corners;
      const at = (i: number, axis: number) => p[i + axis] ?? 0;
      const [ux, uy, uz] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)];
      const [vx, vy, vz] = [at(c, 0) - at(a, 0), at(c, 1) - at(a, 1), at(c, 2) - at(a, 2)];
      const [wx, wy, wz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const down = wy > 0 ? -1 : 1;
      for (const i of corners) {
        n[i] = (n[i] ?? 0) + wx * down;
        n[i + 1] = (n[i + 1] ?? 0) + wy * down;
        n[i + 2] = (n[i + 2] ?? 0) + wz * down;
      }
    }
    // It is water, so for the most part it is level whatever the rock over it does.
    const long = Math.hypot(gx, 1, gz);
    for (let i = 3 * first; i < 3 * (first + CORNERS); i += 3) {
      const [a = 0, b = 0, c = 0] = [n[i], n[i + 1], n[i + 2]];
      const own = ROUGH / Math.max(1e-6, Math.hypot(a, b, c));
      n[i] = a * own + ((1 - ROUGH) * gx) / long;
      n[i + 1] = b * own - (1 - ROUGH) / long;
      n[i + 2] = c * own + ((1 - ROUGH) * gz) / long;
    }
    // The last ring has the direction of the one inside it.
    const last = 3 * (first + 1 + (RINGS.length - 1) * SIDES);
    n.copyWithin(last, last - 3 * SIDES, last);
  }

  /** How far the rock is from the eye all round, a few directions at a time and only as they move. */
  private survey(
    { x, y, z }: Vector3,
    { raycast }: Pick<GameServices['physics'], 'raycast'>,
  ): void {
    const { ways, map, feltFrom } = this;
    if (this.felt >= ways.length) {
      if (Math.hypot(x - feltFrom.x, y - feltFrom.y, z - feltFrom.z) < 0.7) return;
      this.felt = 0;
    }
    if (!this.felt) feltFrom.set(x, y, z);
    const data = map.image.data as Uint8Array;
    for (let n = 0; n < FELT && this.felt < ways.length; n++) {
      const i = (this.felt++ * 151) % ways.length;
      const way = ways[i];
      if (!way) continue;
      const hit = raycast([feltFrom.x, feltFrom.y, feltFrom.z], way, REACH, ['terrain']);
      const far = 255 * Math.sqrt((hit?.distance ?? REACH) / REACH);
      data[i] = (data[i] ?? far) * 0.35 + far * 0.65;
    }
    map.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.map.dispose();
  }
}

const dynamic = (size: number) => {
  const list = new BufferAttribute(new Float32Array(SLOTS * CORNERS * size), size);
  return list.setUsage(DynamicDrawUsage);
};
/** The faces of one of them, from the middle outwards. */
const FACE = (() => {
  const list: number[] = [];
  for (let i = 0; i < SIDES; i++) list.push(0, 1 + i, 1 + ((i + 1) % SIDES));
  for (let ring = 1; ring < RINGS.length; ring++)
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [1 + (ring - 1) * SIDES + i, 1 + (ring - 1) * SIDES + ((i + 1) % SIDES)];
      list.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  return list;
})();
function facesOf(): Uint16Array {
  const all = new Uint16Array(SLOTS * FACE.length);
  for (let slot = 0; slot < SLOTS; slot++)
    for (const [k, corner] of FACE.entries()) all[slot * FACE.length + k] = slot * CORNERS + corner;
  return all;
}

const vertexShader = /* glsl */ `
  attribute vec3 up;
  attribute vec4 form;
  uniform vec4 state[${String(SLOTS)}]; // How much it trembles, a number of its own, how much shows.
  uniform float time;
  varying vec3 at, faces;
  varying vec4 shape;
  varying vec3 mood;
  void main() {
    mood = state[gl_VertexID / ${String(CORNERS)}].xyz;
    vec3 p = position;
    // Its edge gives with every knock, longer one way as it is shorter the other.
    float turn = atan(form.y, form.x);
    float sway = sin(2.0 * turn + mood.y) * sin(time * 9.0 + mood.y)
      + 0.6 * sin(3.0 * turn - mood.y) * sin(time * 13.0);
    p.xz += form.xy * (form.w - form.z) * 0.05 * mood.x * sway;
    at = p;
    faces = up;
    shape = form;
    gl_Position = mood.z <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0)
      : projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  #include <sea_optics>
  uniform float time, mirrored;
  uniform sampler2D round, image;
  uniform vec2 size;
  uniform mat4 within;
  varying vec3 at, faces;
  varying vec4 shape;
  varying vec3 mood;

  float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float grain(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(dice(i), dice(i + vec2(1.0, 0.0)), f.x),
      mix(dice(i + vec2(0.0, 1.0)), dice(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // Air has no colour. What it gives back is paler than the water that it lies in.
  vec3 silvery(vec3 colour) {
    return mix(colour, dot(colour, vec3(0.25, 0.5, 0.25)) * vec3(0.95, 1.07, 1.09), 0.7);
  }
  // What lies that way from under the skin: rock at the distance that it was felt at, behind water.
  vec3 cave(vec3 way, float depth, float lampOn) {
    vec2 p = way.xz / max(0.2, 1.0 - way.y);
    float far = texture2D(round, p * 0.5 + 0.5).r;
    far = far * far * ${REACH.toFixed(1)};
    float below = depth - way.y * far;
    // The floor has light on it, and a wall less of it. Neither is all one colour.
    vec3 spot = at + way * far;
    float lumps = grain(spot.xz * 1.1 + spot.y) * 0.6 + grain(spot.zx * 3.1 - spot.y * 2.0) * 0.4;
    vec3 rock = (seaHue(depth) * seaHour(depth) * 1.1 + vec3(0.07, 0.13, 0.14))
      * (0.45 + 0.7 * max(0.0, -way.y)) * (0.15 + 2.6 * lumps * lumps);
    // The lamp that is on the roof lights all of the cave a little.
    rock += lampOn * vec3(0.62, 0.72, 0.68) * (0.2 + 1.3 * lumps * lumps) / (1.0 + 0.3 * far);
    vec3 left = exp(-seaEyeLoss * far);
    vec3 seen = rock * left + seaVeil(way, far, depth) * (1.0 - left);
    if (seaGlowCount > 0) seen += 0.5 * seaGlowOn(at + way * min(far, 12.0), -way, 0.5) * left;
    return seen;
  }

  void main() {
    float edge = shape.z;
    float shows = smoothstep(0.0, max(fwidth(edge) * 1.6, 0.0004), edge) * mood.z;
    if (shows < 0.01) discard;
    vec3 off = at - cameraPosition;
    float path = length(off);
    vec3 ray = off / max(path, 0.001);
    float depth = max(0.05, seaEyeDepth - off.y);

    // It bulges down at the edge as a drop does, and is flat within.
    float bead = min(0.024, 0.55 * shape.w);
    float k = clamp(1.0 - edge / bead, 0.0, 1.0);
    vec3 skin = normalize(faces);
    vec2 q = at.xz;
    // Small waves that cross, and rings that run in from the edge after a knock.
    float calm = 0.0022 + 0.075 * mood.x;
    float near = exp(-path * 0.12);
    vec2 lean = calm * near * (
      vec2(0.8, 0.6) * cos(dot(q, vec2(17.0, 12.8)) + time * 3.1 + mood.y)
      + vec2(-0.5, 0.87) * cos(dot(q, vec2(-14.0, 24.4)) - time * 4.3)
      + vec2(0.95, -0.3) * 0.7 * cos(dot(q, vec2(38.0, -12.0)) + time * 6.7));
    lean += shape.xy * mood.x * 0.10 * near * sin(edge * 95.0 + time * 15.0) * exp(-edge * 5.0);
    vec3 normal = normalize(skin + vec3(lean.x, 0.0, lean.y));
    normal = normalize(normal * sqrt(1.0 - 0.94 * k * k) + vec3(shape.x, 0.0, shape.y) * k * 0.97);

    float facing = clamp(-dot(ray, normal), 0.0, 1.0);
    vec3 way = reflect(ray, normal);
    // How much of their lamp falls on it, and from where.
    vec3 lamp = vec3(0.0, -1.0, 0.0);
    float lit = 0.0;
    if (seaLampPower > 0.0) {
      lamp = seaLampAt.xyz - at;
      float gap = length(lamp);
      lamp /= max(gap, 0.001);
      lit = min(1.4, seaLampPower) * (1.0 - smoothstep(0.35 * seaLampAt.w, seaLampAt.w, gap));
    }
    float cone = lit * smoothstep(seaLampAlong.w - 0.06, mix(seaLampAlong.w, 1.0, 0.5), dot(-lamp, seaLampAlong.xyz));
    vec3 seen = silvery(cave(way, depth, lit * max(0.0, seaLampAlong.y)));

    // Themselves. Their picture was taken in one level skin, so each point is looked up in that one.
    vec4 self = vec4(0.0);
    if (mirrored > 0.0) {
      vec4 there = within * vec4(at + way * path, 1.0);
      vec2 uv = there.xy / there.w * 0.5 + 0.5;
      if (there.w > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))))
        self = texture2D(image, uv) * mirrored;
      vec3 left = exp(-seaEyeLoss * path);
      seen = mix(seen, self.rgb * left + seaVeil(way, path, depth) * (1.0 - left) * self.a, self.a);
    }

    // Straight up one looks through it, at rock that has air on it. From aside it gives all back.
    float gives = mix(0.66, 1.0, 1.0 - smoothstep(0.60, 0.80, facing));
    vec3 rock = (seaHue(depth) * 0.5 + vec3(0.02, 0.045, 0.05)) * 0.3;
    vec3 colour = mix(rock, seen * 1.25 + vec3(0.008, 0.014, 0.015), max(gives, self.a * 0.92));
    // Light gathers in the curve of the edge, most of all on the side of open water.
    vec2 side = normalize(shape.xy + 1e-4);
    float open_ = texture2D(round, vec2(side.x, side.y) * 0.36 + 0.5).r;
    float thread = smoothstep(0.35, 0.8, k) * (1.0 - smoothstep(0.86, 1.0, k));
    colour += silvery(seaHue(depth) * 1.3 + vec3(0.05, 0.08, 0.085)) * thread * (0.2 + 1.7 * open_ * open_);
    colour *= 1.0 - 0.32 * smoothstep(0.0, 0.3, k) * (1.0 - smoothstep(0.3, 0.55, k));
    // The lamp itself, the haze round it, and a thread of it all along the edge.
    float back = max(0.0, dot(way, lamp));
    colour += vec3(1.0, 0.97, 0.88) * ((cone + 0.1 * lit) * (3.0 * pow(back, 900.0) + 0.7 * pow(back, 40.0))
      + cone * (0.22 * pow(back, 4.0) + 0.06));
    colour = seaSee(min(colour, vec3(1.0)), ray, path, seaEyeDepth);
    gl_FragColor = vec4(colour, shows);
  }`;
