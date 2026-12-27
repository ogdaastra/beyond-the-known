import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { SPLAY } from './giant-bodies';
import { PACE, type Hoopback } from './hoopback';
import { chance, flat } from './land';
import { MEAL, type Pasture } from './pasture';
import type { Point } from './round';
import type { Sea } from './sea';

const { atan2, cos, floor, hypot, max, sin, sqrt } = Math;
/** There are never more on the bed than this. */
export const MARKS = 180;
/** Metres from the eye within which there are any, and between one row of prints and the next. */
const SEEN = 46;
const STRIDE = 2.5;
/** Seconds until the water has filled in a print, and until weed has closed over a bare patch. */
const FILLS = 780;
const REGROWS = MEAL * 7;
/** How many mouthfuls each of them leaves bare in one place. */
const PATCHES = 2;
/** Seconds between two looks at which of them are near enough. */
const LOOKS = 0.5;
/** Nobody leaves a print on a slope steeper than this. */
const STEEP = 0.7;
/** Metres behind its middle at which a walker has its last feet. */
const BEHIND = 7;

/** One mark on the bed. `age` is in seconds. */
export interface Trace {
  readonly kind: 'print' | 'patch';
  /** The same for the same mark, for as long as it is there. */
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly high: number;
  readonly turn: number;
  readonly size: number;
  readonly age: number;
}

const ahead: Point = [0, 0, 0];

/**
 * Where the largest of the walkers has been, as far as it can still be seen. It keeps to its round
 * and to the hour, so its trail is known without anybody having been there to watch it.
 */
export function trail(
  walkers: readonly Hoopback[],
  hour: number,
  eye: Vec3,
  out: Trace[],
  seen = SEEN,
): void {
  const round = walkers[0]?.round;
  if (!round) return;
  const { length } = round;
  const rows = floor(length / STRIDE);
  for (let n = 0; n < rows; n++) {
    const s = (n / rows) * length;
    round.sample(s, ahead);
    const [x, y, z] = ahead;
    if (hypot(x - eye[0], z - eye[2]) > seen + SPLAY) continue;
    let since = Infinity;
    for (const { start } of walkers) {
      const gone = (((start + hour * PACE - s) % length) + length) % length;
      since = Math.min(since, (gone - BEHIND) / PACE);
    }
    if (since < 0 || since > FILLS) continue;
    round.sample(s + 2, ahead);
    const turn = atan2(ahead[0] - x, ahead[2] - z);
    for (const side of [-1, 1]) {
      const wide = side * (SPLAY + 0.5 * (chance(n * 1.7 + side) - 0.5));
      const along = 1.3 * (chance(n * 3.1 + side) - 0.5) + side * 0.5;
      out.push({
        ...{ kind: 'print', key: `p${String(n)}${side > 0 ? 'l' : 'r'}`, high: y + 4, turn },
        x: x + cos(turn) * wide + sin(turn) * along,
        z: z - sin(turn) * wide + cos(turn) * along,
        ...{ size: 0.62 + 0.12 * chance(n + side * 0.3), age: since },
      });
    }
  }
}

/** Where the herds have cropped the bed bare, and it has not grown back yet. */
export function cropped(
  herds: readonly Pasture[],
  hour: number,
  eye: Vec3,
  out: Trace[],
  seen = SEEN,
): void {
  const now = floor(hour / MEAL);
  herds.forEach((one, h) => {
    const { ground, each } = one;
    if (flat(ground.at, eye) > seen + ground.radius) return;
    for (let n = now; n > now - REGROWS / MEAL; n--) {
      const [x, z] = one.meadow(n);
      const count = each.length * PATCHES;
      for (let i = 0; i < count; i++) {
        const luck = chance(n * 1.3 + i * 2.7 + h);
        // One after the other, for as long as they were there.
        const age = hour - (n + 0.12 + (0.85 * (i + luck)) / count) * MEAL;
        if (age < 0 || age > REGROWS) continue;
        const turn = n + i * 2.39996;
        const far = 1.2 + 1.7 * sqrt(i + luck);
        out.push({
          ...{ kind: 'patch', key: `g${String(h)}.${String(n)}.${String(i)}` },
          ...{ x: x + sin(turn) * far, z: z + cos(turn) * far, high: ground.at[1] + 6 },
          ...{ turn: turn * 1.7, size: 0.5 + 0.35 * luck, age },
        });
      }
    }
  });
}

interface Seat {
  readonly y: number;
  readonly dx: number;
  readonly dz: number;
}

/** Marks that animals have left on the sea bed. One draw, and nothing at all where there are none. */
export class Traces {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Where, and which way round. */
  private readonly place = new InstancedBufferAttribute(new Float32Array(MARKS * 4), 4);
  /** How the bed slopes there, how large it is, and what it is. */
  private readonly look = new InstancedBufferAttribute(new Float32Array(MARKS * 4), 4);
  /** Its age when it was written, and how long it lasts. */
  private readonly age = new InstancedBufferAttribute(new Float32Array(MARKS * 2), 2);
  private readonly time = { value: 0 };
  private readonly light = { value: 1 };
  private readonly seats = new Map<string, Seat | null>();
  private readonly found: Trace[] = [];
  private wait = 0;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3),
    );
    geometry.setIndex([0, 2, 1, 0, 3, 2]);
    for (const [name, own] of [
      ['place', this.place],
      ['look', this.look],
      ['age', this.age],
    ] as const) {
      own.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, own);
    }
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name: 'sea-traces',
        ...{ transparent: true, depthWrite: false, fog: true, userData: { inSea: true } },
        ...{ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 },
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), time: this.time, light: this.light },
        vertexShader: /* glsl */ `
          attribute vec4 place, look;
          attribute vec2 age;
          uniform float time;
          varying vec2 at;
          varying float ink, away, patchy, own;
          varying vec3 spot;
          void main() {
            at = position.xz * 1.35;
            patchy = look.w;
            own = fract(place.w * 3.7 + place.x * 0.31) * 6.28;
            float old = age.x + time;
            // It takes a moment to be made and a long time to go.
            ink = smoothstep(0.0, 4.0, old) * (1.0 - smoothstep(0.35, 1.0, old / age.y));
            float c = cos(place.w), s = sin(place.w);
            vec2 flatly = at * look.z * vec2(patchy > 0.5 ? 0.62 : 1.0, 1.0);
            vec3 p = vec3(flatly.x * c + flatly.y * s, 0.0, flatly.y * c - flatly.x * s);
            p.y = p.x * look.x + p.z * look.y + 0.03;
            spot = place.xyz + p;
            vec4 view = viewMatrix * vec4(spot, 1.0);
            away = -view.z;
            gl_Position = ink > 0.004 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          #include <sea_from_above>
          uniform float light;
          #ifdef FOG_EXP2
            uniform float fogDensity;
          #endif
          varying vec2 at;
          varying float ink, away, patchy, own;
          varying vec3 spot;
          void main() {
            float turn = atan(at.y, at.x);
            float r = length(at) * (1.0 + 0.07 * sin(turn * 3.0 + own) + 0.04 * sin(turn * 7.0 - own));
            float dark, pale;
            if (patchy > 0.5) {
              // Bare down to the silt, in the strokes of a comb.
              float bare = 1.0 - smoothstep(0.55, 1.0, r);
              float bend = at.x + 0.09 * sin(at.y * 3.0 + own) + 0.03 * sin(at.y * 11.0 - own);
              float comb = 0.5 + 0.28 * sin(bend * 23.0) + 0.22 * sin(bend * 37.0 + own);
              // Each stroke of it begins and ends somewhere else.
              comb *= smoothstep(-0.2, 0.5, sin(at.y * 2.6 + 2.0 * sin(bend * 9.0 + own)));
              pale = bare * (0.12 + 0.26 * comb);
              dark = bare * 0.18 * (1.0 - comb);
            } else {
              // Pressed in, with what was under it pushed up all round.
              float dent = 1.0 - smoothstep(0.62, 0.86, r);
              float wall = smoothstep(0.3, 0.8, r) * dent;
              dark = 0.3 * dent + 0.26 * wall * (0.6 - 0.4 * sin(turn + own));
              // Most of it on the side the foot was pushing towards.
              float heap = 0.35 + 0.65 * smoothstep(-0.5, 0.9, sin(turn - 0.4 + 0.3 * sin(own)));
              pale = 0.3 * heap * smoothstep(0.76, 0.94, r) * (1.0 - smoothstep(0.96, 1.3, r));
            }
            float alpha = (dark + pale) * ink;
            #ifdef FOG_EXP2
              alpha *= exp(-fogDensity * fogDensity * away * away);
            #endif
            if (seaEyeDepth <= 0.0 && seaDepthAt(spot) > 0.0) alpha *= seaSunk(vec3(0.0), spot).a;
            if (alpha < 0.004) discard;
            vec3 tone = mix(vec3(0.03, 0.035, 0.03), vec3(0.24, 0.36, 0.31) * light, pale / max(0.001, dark + pale));
            gl_FragColor = vec4(tone, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.mesh.name = 'sea-traces';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    render.add(this.mesh, 'world');
  }

  /** The bed under one of them, or null where it is no place for a mark. Undefined: not loaded yet. */
  private seat(sea: Sea, { key, x, z, high, size }: Trace): Seat | null | undefined {
    const known = this.seats.get(key);
    if (known !== undefined) return known;
    const y = sea.floor(x, z, high);
    if (y === null) return undefined;
    const reach = max(0.3, size);
    const slope = (dx: number, dz: number) =>
      ((sea.floor(x + dx * reach, z + dz * reach, high) ?? y) -
        (sea.floor(x - dx * reach, z - dz * reach, high) ?? y)) /
      (2 * reach);
    const [dx, dz] = [slope(1, 0), slope(0, 1)];
    const seat = hypot(dx, dz) > STEEP || y > -1.5 ? null : { y, dx, dz };
    if (this.seats.size > MARKS * 4) this.seats.clear();
    this.seats.set(key, seat);
    return seat;
  }

  /** Look again at once: the hour or the place has jumped. */
  forget(): void {
    this.wait = 0;
  }

  /** `light` is how much there is down here to see by. */
  update(
    sea: Sea,
    dt: number,
    hour: number,
    eye: Vec3,
    light: number,
    walkers: readonly Hoopback[],
    herds: readonly Pasture[],
    beds: readonly Trace[] = [],
  ): void {
    const { mesh, found, place, look, age } = this;
    this.time.value += dt;
    this.light.value = light;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = LOOKS;
    this.time.value = 0;
    found.length = 0;
    for (const bed of beds) if (hypot(bed.x - eye[0], bed.z - eye[2]) < SEEN) found.push(bed);
    trail(walkers, hour, eye, found);
    cropped(herds, hour, eye, found);
    let shown = 0;
    for (const one of found) {
      if (shown >= MARKS) break;
      const seat = this.seat(sea, one);
      if (!seat) continue;
      const patch = one.kind === 'patch';
      place.setXYZW(shown, one.x, seat.y, one.z, one.turn);
      look.setXYZW(shown, seat.dx, seat.dz, one.size, patch ? 1 : 0);
      age.setXY(shown++, one.age, patch ? REGROWS : FILLS);
    }
    mesh.geometry.instanceCount = shown;
    mesh.visible = shown > 0;
    if (!shown) return;
    for (const own of [place, look, age]) {
      own.clearUpdateRanges();
      own.addUpdateRange(0, shown * own.itemSize);
      own.needsUpdate = true;
    }
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
