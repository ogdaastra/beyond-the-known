import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Material,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  entityId,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type QualityPreset,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { flatLength } from '../core/length';
import { SCAN_REACH } from '../core/scan-reach';
import { Sighting } from '../core/sighting';
import { Fright, GONE } from './fright';
import { clamp, dice, mix, smooth } from './growth';
import { belongs, lee, reaches } from './places';
import { pinion, scuttler, thorax, tumbler, wing } from './stir-forms';
import { uneven } from '../core/uneven';

/** Side of the cube of air round the eye that holds seeds and pollen. */
const BOX = 34;
const MOTES: Readonly<Record<QualityPreset, number>> = { low: 260, medium: 760, high: 1300 };
const FLITTERS = 30;
const SCUTTLERS = 16;
const TUMBLERS = 12;
const FLOCK = 13;
/** What the ones that fly by day sit on, and what draws the ones that fly by night. */
const DAY = ['bloom', 'bloom-pale', 'reed', 'cups', 'lily', 'saucers', 'candle', 'vase'];
const NIGHT = [
  ...['nightbell', 'lantern', 'broadleaf', 'puff', 'candelabra'],
  ...['belltree', 'gilt', 'chorister', 'inner-frills'],
];
/** What can be heard when somebody pushes through it. */
const LEAFY = [
  ...['reed', 'broadleaf', 'plume', 'tussock', 'parasol-young', 'fern', 'nightbell', 'thatch'],
  ...['mane', 'mist-mane', 'swag', 'lantern', 'rust-mane', 'rust-thatch', 'belltree', 'inner-reed'],
];
/** The middle of each flock's round, how far it goes, and how high. */
const rounds: readonly (readonly [x: number, z: number, wide: number, high: number])[] = [
  [-20, 60, 120, 62],
  [-190, 190, 110, 58],
  [40, 270, 95, 86],
  [-120, 470, 120, 104],
  [500, 520, 100, 92],
  [480, -300, 95, 84],
];
/**
 * Where each round comes nearest to the ground, how high that ground is,
 * and from how far off it comes down. The flock drops there to
 * pick at whatever the wind has lifted, near enough for the scanner.
 */
const LOWS: readonly (readonly [x: number, z: number, ground: number, from: number])[] = [
  [115, 127, 44.6, 32],
  [-306, 104, 30.8, 32],
  [-18, 302, 53.2, 32],
  [-59, 415, 65.6, 32],
  [459, 539, 76.4, 32],
  // There is higher ground close by.
  [479, -292, 62, 20],
];
/** Metres between the ground and the middle of a flock that has dropped. */
const SKIM = 7.5;
/** Daylight that the flocks need to fly in. */
const SEEN = 0.06;
/** The pages in the journal for those of them that somebody would stop to look at. */
export const smallLife = {
  scuttlers: 'small_scuttlers',
  tumblers: 'small_tumblers',
  flocks: 'small_flocks',
} as const;
type Small = keyof typeof smallLife;

/** Where the middle of a flock is on its round. */
export function flight(f: number, t: number, out: Vector3): Vector3 {
  const [cx, cz, wide, high] = rounds[f] ?? [0, 0, 0, 0];
  const [lx, lz, ground, from] = LOWS[f] ?? [0, 0, 0, 1];
  const x = cx + wide * Math.sin(t + f) + 0.3 * wide * Math.sin(2.3 * t);
  const z = cz + wide * 0.8 * Math.cos(1.3 * t + f);
  const y = high + 9 * Math.sin(1.7 * t + f * 2);
  const stoop = Math.exp(-((x - lx) ** 2 + (z - lz) ** 2) / from ** 2);
  return out.set(x, mix(y, Math.min(y, ground + SKIM), stoop), z);
}

const wings = [0xff9a6a, 0xffd070, 0x8fd8e8, 0xc89aff, 0xff8ab8] as const;
const shells = [0xd8a888, 0x9a88b8, 0xc86a5a, 0x7a9a94] as const;

type Vec = Readonly<Record<'x' | 'y' | 'z', number>>;

interface Flitter {
  readonly at: Vector3;
  readonly to: Vector3;
  readonly pace: Vector3;
  /** Seconds left of sitting still. Below 0 it is on its way. */
  rest: number;
  /** From 0 to 1 as it comes, and back as it goes. */
  here: number;
  leaving: boolean;
  beat: number;
  heading: number;
  readonly size: number;
}
interface Scuttler {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Seconds until it does something else, and metres each second meanwhile. */
  wait: number;
  pace: number;
  here: number;
  hiding: boolean;
  readonly size: number;
}
interface Tumbler {
  x: number;
  z: number;
  y: number;
  readonly turn: Quaternion;
  readonly size: number;
  here: number;
  hop: number;
}

export interface StirOptions {
  /** The tops of plants of these kinds near a place. */
  readonly tops: (
    names: readonly string[],
    at: readonly [number, number],
    metres: number,
  ) => Vec3[];
  readonly indoors: () => boolean;
  /** The level of the sea, where this is the air of a hollow that daylight never comes into. */
  readonly under?: () => number | null;
  readonly still: () => boolean;
  /** Tell the scanner about a kind of animal, and where one of them is. */
  readonly watch?: (
    id: EntityId,
    discovery: DiscoveryId,
    site: {
      readonly position: Vec3;
      readonly body: Sighting['body'];
      readonly radius: number;
      readonly aim: number;
      readonly yields: true;
      readonly plain: true;
    },
  ) => Unsubscribe;
}

/**
 * The small life that nobody has to find: seeds on the wind, wings among the flowers, shells that
 * run for cover, dry plants rolling over the ash, and flocks that come low now and then. The
 * shells, the rolling plants and the flocks can be scanned once. None of it can be hunted, and it
 * is a little afraid of whoever comes.
 */
export class Stir implements GameSystem {
  readonly id = 'stir';
  readonly order = SYSTEM_ORDER.render - 1;
  private services: GameServices | null = null;
  private readonly roll = dice(9001);
  private readonly meshes: InstancedMesh<BufferGeometry, MeshLambertMaterial>[] = [];
  private motes: Points<BufferGeometry, ShaderMaterial> | null = null;
  private flitters: Flitter[] = [];
  private scuttlers: Scuttler[] = [];
  private tumblers: Tumbler[] = [];
  private perches: Vec3[] = [];
  private asked = 0;
  private sea = 0;
  private time = 0;
  /** Seconds until each of these is heard again. */
  private brush = 0;
  private song = 4;
  private cry = 9;
  private scream = 0;
  /** They have been heard screaming at this storm already. */
  private heard = false;
  private readonly fright = new Fright();
  /** How far the flocks are on their rounds, how far their wings are, and how far they stray. */
  private lap = 0;
  private stroke = 0;
  private stray = 0;
  private readonly eye: [number, number, number] = [0, 0, 0];
  private readonly gaze: [number, number, number] = [0, 0, 1];
  /** Whichever of each kind the look is on, for as long as that kind has no page. */
  private readonly sightings = new Map<Small, Sighting>();
  private readonly off: Unsubscribe[] = [];
  private readonly was = new Vector3();
  private readonly blown = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly lift = new Quaternion();
  private readonly size = new Vector3();
  private readonly spot = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly ahead = new Vector3(1, 0, 0);
  private readonly aside = new Vector3(-lee[1], 0, lee[0]);

  constructor(private readonly options: StirOptions) {}

  init(services: GameServices): void {
    this.services = services;
    const { render } = services;
    const add = (name: string, form: BufferGeometry, many: number, tints: readonly number[]) => {
      const mesh = new InstancedMesh(
        form,
        new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
        many,
      );
      mesh.name = `stir-${name}`;
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      const tint = new Color();
      for (let i = 0; i < many; i++)
        mesh.setColorAt(i, tint.setHex(tints[Math.floor(i / 2) % tints.length] ?? 0xffffff));
      render.add(mesh, 'world');
      this.meshes.push(mesh);
      return mesh;
    };
    add('wings', wing(), FLITTERS * 2, wings);
    add('bodies', thorax(), FLITTERS, [0xffffff]);
    add('scuttlers', scuttler(), SCUTTLERS, shells);
    add('tumblers', tumbler(), TUMBLERS, [0xffffff, 0xd8b0a0]);
    add('flocks', pinion(), rounds.length * FLOCK * 2, [0x6a5a6a]);
    const { roll } = this;
    this.flitters = Array.from({ length: FLITTERS }, () => ({
      at: new Vector3(),
      to: new Vector3(),
      pace: new Vector3(),
      rest: 0,
      here: 0,
      leaving: true,
      beat: roll() * 6,
      heading: 0,
      size: 0.12 + 0.13 * roll() ** 2,
    }));
    this.scuttlers = Array.from({ length: SCUTTLERS }, () => ({
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      wait: 0,
      pace: 0,
      here: 0,
      hiding: true,
      size: 0.18 + 0.24 * roll() ** 2,
    }));
    this.tumblers = Array.from({ length: TUMBLERS }, () => ({
      x: 0,
      z: 0,
      y: 0,
      turn: new Quaternion(),
      size: 0.2 + 0.34 * roll(),
      here: 0,
      hop: roll() * 6,
    }));
    this.motes = this.air();
    render.add(this.motes, 'world');
    const { watch } = this.options;
    for (const [kind, id] of Object.entries(smallLife) as [Small, string][]) {
      if (!watch || !services.content.discovery(discoveryId(id))) continue;
      const sighting = new Sighting({ eye: this.eye, gaze: this.gaze });
      const { position, body } = sighting;
      this.sightings.set(kind, sighting);
      this.off.push(
        watch(entityId(id), discoveryId(id), {
          position,
          body,
          radius: SCAN_REACH,
          aim: 0,
          yields: true,
          plain: true,
        }),
      );
    }
  }

  /** Down and pollen by day, and sparks of living light by night. The processor moves none of it. */
  private air(): Points<BufferGeometry, ShaderMaterial> {
    const { roll } = this;
    const many = MOTES.high;
    const place = new Float32Array(many * 3);
    const nature = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) {
      for (let axis = 0; axis < 3; axis++) place[i * 3 + axis] = roll() * BOX;
      // Every seventh is a seed on a tuft of down. The rest are pollen.
      const down = i % 7 === 0;
      nature.set(
        [down ? 1 : 0, down ? 0.03 + 0.03 * roll() : 0.006 + 0.008 * roll(), roll()],
        i * 3,
      );
    }
    const form = new BufferGeometry();
    form.setAttribute('position', new BufferAttribute(place, 3));
    form.setAttribute('nature', new BufferAttribute(nature, 3));
    const points = new Points(
      form,
      new ShaderMaterial({
        name: 'stir-air',
        uniforms: {
          blown: { value: this.blown },
          clock: { value: 0 },
          tall: { value: 540 },
          strength: { value: 0 },
          dark: { value: 0 },
          sunny: { value: 1 },
          sea: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec3 nature; // Whether it is down, its size in metres, and a number of its own.
          uniform vec3 blown;
          uniform float clock, tall, strength, dark, sunny, sea;
          varying vec4 tone;
          varying vec2 shape;
          varying float near;
          void main() {
            float own = nature.z * 6.2831853;
            vec3 wander = vec3(sin(clock * 0.5 + own), 0.8 * sin(clock * 0.37 + own * 3.0), cos(clock * 0.43 + own * 2.0))
              * mix(0.5, 0.9, dark);
            vec3 offset = mod(position + blown * (0.6 + 0.5 * nature.z) + wander - cameraPosition, ${BOX.toFixed(1)})
              - ${(BOX / 2).toFixed(1)};
            vec3 at = cameraPosition + offset;
            float far = length(offset);
            float seen = strength * smoothstep(0.5, 1.6, far) * (1.0 - smoothstep(9.0, 16.5, far)) * smoothstep(0.1, 0.6, at.y - sea);
            bool down = nature.x > 0.5;
            // By night only some of the pollen is alight, and each of them comes and goes.
            float spark = step(0.86, fract(nature.z * 17.0)) * smoothstep(0.1, 0.9, sin(clock * 0.9 + own * 5.0));
            float size = nature.y * mix(1.0, down ? 1.0 : 2.4, dark * spark);
            vec4 view = viewMatrix * vec4(at, 1.0);
            gl_Position = seen > 0.002 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
            float wide = size * projectionMatrix[1][1] * tall / max(0.2, -view.z);
            float drawn = clamp(wide, 1.6, 40.0);
            gl_PointSize = drawn;
            near = smoothstep(9.0, 22.0, drawn);
            float thin = min(1.0, wide / drawn) * seen;
            vec3 day = mix(vec3(0.95, 0.82, 0.55), vec3(0.98, 0.93, 0.88), nature.x) * (0.25 + 0.75 * sunny);
            tone = vec4(day * 0.8, 0.8) * thin * (1.0 - dark * (down ? 0.75 : 1.0));
            vec3 light = mix(vec3(0.45, 0.95, 0.80), vec3(1.0, 0.72, 0.38), step(0.5, fract(nature.z * 31.0)));
            if (!down) tone += vec4(light * 1.5, 0.0) * dark * spark * thin;
            shape = vec2(nature.x, own + clock * 0.4);
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 tone;
          varying vec2 shape;
          varying float near;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float body = (1.0 - r) * (1.0 - r) + smoothstep(0.35, 0.2, r);
            if (shape.x > 0.5) {
              // A tuft of down over one small seed. Only from close by can the hairs be told apart, and
              // no two are as long.
              float round = atan(p.y, p.x);
              float hair = pow(abs(cos(round * 7.5 + 0.7 * sin(round * 2.0 + shape.y))), 5.0);
              float reach = 0.82 + 0.14 * sin(round * 3.0 + shape.y);
              float tuft = 0.3 * (1.0 - smoothstep(0.15, 0.85, r));
              body = tuft + near * (0.8 * smoothstep(0.13, 0.07, r) + 0.42 * hair * smoothstep(reach, reach - 0.3, r));
            }
            gl_FragColor = tone * min(body, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    points.name = 'stir-air';
    points.frustumCulled = false;
    points.renderOrder = 6;
    return points;
  }

  /** One of a kind, for the scanner. */
  private seen(kind: Small, { x, y, z }: Vec, girth: number, lift = 0): void {
    this.sightings.get(kind)?.consider([x, y, z], girth, lift);
  }

  update(dt: number): void {
    const { services, options } = this;
    if (!services) return;
    const { clock, sky, world, render } = services;
    render.camera.position.toArray(this.eye);
    render.camera.getWorldDirection(this.spot).toArray(this.gaze);
    for (const [kind, sighting] of this.sightings) {
      sighting.reset();
      if (services.discovery.isRecorded(discoveryId(smallLife[kind]))) this.sightings.delete(kind);
    }
    const step = clock.paused ? 0 : Math.min(dt, 0.1) * (options.still() ? 0.45 : 1);
    this.time += step;
    const { position: eye } = render.camera;
    const wind = sky?.wind ?? 0.3;
    const under = options.under?.() ?? null;
    this.sea = under ?? 0;
    const day = under === null ? (sky?.daylight ?? 1) : 0;
    const dark = 1 - smooth(day, 0.03, 0.42);
    const rain = under === null ? (sky?.rain ?? 0) : 0;
    const [wx, wz] = sky?.drift ?? lee;
    this.blown.x += wx * (0.35 + 2.2 * wind) * step;
    this.blown.z += wz * (0.35 + 2.2 * wind) * step;
    this.blown.y -= 0.07 * step;
    const floor = world.groundAt?.(eye.x, eye.z, eye.y + 0.5);
    const outside = eye.y > this.sea + 0.1 && !options.indoors();
    const sheltered = under !== null || !floor || eye.y - floor.y > 30 ? 1 : floor.open;
    this.paintAir(outside ? smooth(sheltered, 0.25, 0.7) * (1 - 0.85 * rain) : 0, dark, day);
    if (!clock.paused) {
      const { fright } = this;
      if (under === null) fright.update(Math.min(dt, 0.1), sky?.omen ?? 0, rain, sky?.drift ?? lee);
      const { panic } = fright;
      this.lap += step * 0.052 * (1 + 0.9 * panic);
      this.stroke += step * (1 + 0.7 * panic);
      this.stray += step * (1 + 4 * panic);
    }
    // Whoever is under water sees none of the rest of it.
    for (const mesh of this.meshes) mesh.visible = eye.y > this.sea - 0.5;
    if (eye.y <= this.sea - 0.5) return;
    const calm = outside && rain < 0.5 && !this.fright.panic;
    this.fly(step, eye, dark, calm, wind);
    this.run(step, eye, world, outside, under === null ? (sky?.omen ?? 0) : 0);
    this.tumble(step, eye, world, wind);
    this.soar(eye, day);
    if (step > 0) {
      this.speak(Math.min(dt, 0.1), eye, dark, calm);
      this.shriek(Math.min(dt, 0.1), eye, day);
    }
  }

  private speak(step: number, eye: Vector3, dark: number, calm: boolean): void {
    const { services, options, roll, perches, was } = this;
    if (!services) return;
    const { audio } = services;
    const pace = flatLength(eye.x - was.x, eye.z - was.z) / step;
    was.copy(eye);
    this.brush -= step;
    if (this.brush <= 0 && pace > 0.7 && pace < 12) {
      this.brush = 0.3;
      const feet = eye.y - 1.6;
      const through = options
        .tops(LEAFY, [eye.x, eye.z], 0.75)
        .filter(([, y]) => y > feet - 0.3 && y < feet + 3).length;
      if (through) {
        this.brush = 0.45 + 0.4 * roll();
        const volume = Math.min(1, 0.3 + 0.12 * through) * Math.min(1, 0.4 + pace / 7);
        audio.play(audioCueId('leaves_part'), { volume });
      }
    }
    this.song -= step;
    if (this.song <= 0) {
      this.song = dark > 0.5 ? 1.6 + 5 * roll() : 5 + 11 * roll();
      const from = perches[Math.floor(roll() * perches.length)];
      // They fall silent when somebody is close.
      if (calm && from && flatLength(from[0] - eye.x, from[2] - eye.z) > 5)
        audio.play(audioCueId(dark > 0.5 ? 'small_chirr' : 'small_pip'), { position: from });
    }
    this.cry -= step;
    if (this.cry <= 0) {
      this.cry = 16 + 26 * roll();
      const near = this.nearest(eye);
      if (calm && dark < 0.6 && near.distanceTo(eye) < 170)
        audio.play(audioCueId('flock_far'), { position: near.toArray() });
    }
  }

  private nearest(eye: Vector3): Vector3 {
    return this.flocks.reduce((a, b) =>
      a.distanceToSquared(eye) < b.distanceToSquared(eye) ? a : b,
    );
  }

  /** A storm is about to break, and every flock knows. One scream runs into the next. */
  private shriek(step: number, eye: Vector3, day: number): void {
    const { services, fright, roll } = this;
    if (!fright.panic) this.heard = false;
    if (!services || !fright.screams || day <= SEEN) return;
    this.scream -= step;
    if (this.scream > 0) return;
    this.scream = 1.9 + 1.3 * roll();
    const from = this.nearest(eye);
    if (from.distanceTo(eye) > 320) return;
    services.audio.play(audioCueId(this.heard ? 'flock_panic_on' : 'flock_panic'), {
      position: from.toArray(),
    });
    this.heard = true;
  }

  private paintAir(strength: number, dark: number, day: number): void {
    const { motes, services } = this;
    if (!motes || !services) return;
    motes.visible = strength > 0.01;
    if (!motes.visible) return;
    const set = (name: string, value: number) => {
      const slot = motes.material.uniforms[name];
      if (slot) slot.value = value;
    };
    set('clock', this.time);
    set('strength', strength);
    set('dark', dark);
    set('sunny', clamp(day));
    set('sea', this.sea);
    set('tall', window.innerHeight * 0.5);
    motes.geometry.setDrawRange(0, MOTES[services.render.quality.preset]);
  }

  private fly(step: number, eye: Vector3, dark: number, calm: boolean, wind: number): void {
    const { roll, options, flitters, spot } = this;
    this.asked -= step;
    if (this.asked <= 0) {
      this.asked = 2;
      this.perches = options.tops(dark > 0.5 ? NIGHT : DAY, [eye.x, eye.z], 26);
    }
    const { perches } = this;
    const pick = (to: Vector3) => {
      const next = perches[Math.floor(roll() * perches.length)];
      if (next) to.set(...next);
      return !!next;
    };
    const [flaps, bodies] = this.meshes;
    if (!flaps || !bodies) return;
    // As many as there are flowers for.
    const most = calm ? Math.min(FLITTERS, Math.ceil(perches.length / 5)) : 0;
    flitters.forEach((one, i) => {
      const { at, to, pace } = one;
      const far = flatLength(at.x - eye.x, at.z - eye.z);
      if (one.here <= 0) {
        if (i >= most || !pick(at)) {
          Stir.hide(this.matrix, flaps, i * 2, 2);
          Stir.hide(this.matrix, bodies, i, 1);
          return;
        }
        one.leaving = flatLength(at.x - eye.x, at.z - eye.z) < 5;
        if (one.leaving) return;
        at.y += 0.6 + roll();
        pick(to);
        one.rest = -1;
        one.here = 0.01;
      }
      if (i >= most || far > 34) one.leaving = true;
      one.here = clamp(one.here + (one.leaving ? -0.8 : 1) * step);
      const near = at.distanceTo(eye);
      if (one.rest > 0) {
        one.rest -= step;
        if (near < 1.9 || one.rest <= 0) {
          one.rest = -1;
          pick(to);
          pace.y = 0.9;
        }
      } else {
        // Never in a straight line, and never quite where the wind would have it.
        spot.subVectors(to, at);
        const left = spot.length();
        spot.multiplyScalar(1.5 / Math.max(0.4, left));
        const wild = Math.min(1, left);
        const t = this.time * 2.3 + i * 5;
        spot.x += (Math.sin(t * 1.3) * 0.9 + Math.sin(t * 2.9) * 0.5) * wild + 0.25 * wind;
        spot.y += (Math.sin(t * 2.1) * 0.8 + 0.35) * wild;
        spot.z += (Math.cos(t * 1.7) * 0.9 + Math.sin(t * 3.7) * 0.5) * wild + 0.35 * wind;
        if (near < 2.2) spot.addScaledVector(at, 2.4 / near).addScaledVector(eye, -2.4 / near);
        pace.lerp(spot, Math.min(1, step * 3.4));
        at.addScaledVector(pace, step);
        if (left < 0.09) {
          at.copy(to);
          one.rest = 1.5 + 6 * roll();
        }
      }
      if (flatLength(pace.x, pace.z) > 0.12) {
        const want = Math.atan2(-pace.z, pace.x);
        const by = Math.atan2(Math.sin(want - one.heading), Math.cos(want - one.heading));
        one.heading += by * Math.min(1, step * 6);
      }
      one.beat += step * (one.rest > 0 ? 1.6 : 21);
      const open =
        one.rest > 0 ? 0.75 + 0.55 * Math.sin(one.beat) : 0.35 + 0.95 * Math.sin(one.beat);
      const size = one.size * smooth(one.here, 0, 1) * (1 + 0.3 * dark);
      this.turn.setFromAxisAngle(this.up, one.heading);
      for (const side of [1, -1]) {
        this.lift.setFromAxisAngle(this.ahead, -open * side).premultiply(this.turn);
        this.matrix.compose(at, this.lift, this.size.set(size, size, size * side));
        flaps.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), this.matrix);
      }
      this.matrix.compose(at, this.turn, this.size.setScalar(size * 0.85));
      bodies.setMatrixAt(i, this.matrix);
    });
    flaps.material.emissive.setRGB(0.25, 0.42, 0.6).multiplyScalar(dark * 0.9);
    Stir.sent(flaps);
    Stir.sent(bodies);
  }

  private run(
    step: number,
    eye: Vector3,
    world: GameServices['world'],
    outside: boolean,
    omen: number,
  ): void {
    const mesh = this.meshes[2];
    if (!mesh) return;
    const { roll, scuttlers, turn, lift, matrix, spot } = this;
    /** Under the land it is the floor there that counts. */
    const below = this.sea ? eye.y + 2 : undefined;
    /** Whether one could stand here, and at what height. */
    const stand = (x: number, z: number): number | null => {
      const ground = world.groundAt?.(x, z, below);
      if (!ground || ground.y < this.sea + 0.35 || ground.up < 0.8 || ground.damp > 0.9)
        return null;
      return Math.abs(ground.y - eye.y) < 9 ? ground.y : null;
    };
    scuttlers.forEach((one, i) => {
      if (one.here <= 0 && one.hiding) {
        one.wait -= step;
        if (one.wait > 0 || !outside || omen > 0) {
          Stir.hide(matrix, mesh, i, 1);
          return;
        }
        // Up out of the ground again, a little way off.
        const [a, far] = [roll() * Math.PI * 2, 7 + 13 * roll()];
        const [x, z] = [eye.x + Math.cos(a) * far, eye.z + Math.sin(a) * far];
        const y = stand(x, z);
        one.wait = 0.4 + roll();
        if (y === null) return;
        Object.assign(one, { x, y, z, hiding: false, here: 0.01, pace: 0, wait: 1 + 3 * roll() });
        one.heading = roll() * Math.PI * 2;
      }
      const [dx, dz] = [one.x - eye.x, one.z - eye.z];
      const near = flatLength(dx, dz);
      one.wait -= step;
      // Into the ground before a storm, one after another.
      if (omen > 0.1 + (0.8 * i) / scuttlers.length && !one.hiding) {
        one.hiding = true;
        one.pace = 0;
        one.wait = 3 + 9 * roll();
      }
      if (!one.hiding && near < 3.6 && one.pace < 2) {
        // Straight away from whoever it is, and under as soon as there is room to dig.
        one.heading = Math.atan2(-dz, dx) + 1.1 * (roll() - 0.5);
        one.pace = 2.6 + 1.2 * roll();
        one.wait = 1.1 + 1.3 * roll();
        this.services?.audio.play(audioCueId('small_patter'), {
          position: [one.x, one.y + 0.1, one.z],
          volume: 0.5 + one.size,
        });
      } else if (one.wait <= 0) {
        if (one.pace > 2 || near > 30) {
          one.hiding = true;
          one.pace = 0;
          one.wait = 3 + 9 * roll();
        } else if (one.pace > 0) {
          one.pace = 0;
          one.wait = 0.8 + 4 * roll() ** 2;
        } else {
          one.pace = 0.35 + 0.6 * roll();
          one.heading += 2.4 * (roll() - 0.5);
          one.wait = 0.4 + 1.3 * roll();
        }
      }
      one.here = clamp(one.here + (one.hiding ? -1.7 : 1.7) * step);
      if (one.pace > 0) {
        const x = one.x + Math.cos(one.heading) * one.pace * step;
        const z = one.z - Math.sin(one.heading) * one.pace * step;
        const y = stand(x, z);
        if (y === null || Math.abs(y - one.y) > 0.4) one.heading += 1.4;
        else Object.assign(one, { x, y, z });
      }
      const ground = world.groundAt?.(one.x, one.z, below);
      const busy = one.pace > 0 ? Math.sin(this.time * 34 + i) : 0;
      if (ground) spot.set(ground.toward[0], ground.up, ground.toward[1]);
      else spot.copy(this.up);
      lift.setFromUnitVectors(this.up, spot);
      turn.setFromAxisAngle(this.up, one.heading + 0.09 * busy).premultiply(lift);
      const sunk = one.size * 0.55 * (1 - smooth(one.here, 0, 1));
      spot.set(one.x, one.y - sunk + 0.012 * one.size * (1 + busy), one.z);
      const grown = one.size * smooth(one.here, 0, 0.5);
      mesh.setMatrixAt(i, matrix.compose(spot, turn, this.size.setScalar(grown)));
      if (one.here > 0.5) this.seen('scuttlers', one, 0.6 * one.size + 0.1, 0.3 * one.size);
    });
    Stir.sent(mesh);
  }

  private tumble(step: number, eye: Vector3, world: GameServices['world'], wind: number): void {
    const mesh = this.meshes[3];
    if (!mesh) return;
    const { roll, tumblers, matrix, spot } = this;
    mesh.visible &&= reaches(['flats'], eye.x, eye.z, 90);
    if (!mesh.visible) return;
    tumblers.forEach((one, i) => {
      const home = belongs(['flats'], one.x, one.z);
      if (one.here <= 0) {
        Stir.hide(matrix, mesh, i, 1);
        const [x, z] = [-300 + 120 * (roll() - 0.5), 285 + 180 * (roll() - 0.5)];
        const ground = world.groundAt?.(x, z);
        if (!ground || ground.kind !== 'ash' || ground.up < 0.9 || belongs(['flats'], x, z) < 0.3)
          return;
        Object.assign(one, { x, z, y: ground.y, here: 0.01 });
      }
      // The wind comes in gusts, and lets each of them lie for a while.
      const gust = Math.max(
        0,
        Math.sin(this.time * 0.33 - (one.x * lee[0] + one.z * lee[1]) * 0.03),
      );
      const pace = (0.5 + 5 * wind) * gust * gust;
      const veer = 0.5 * uneven(this.time * 0.21 + i * 2);
      one.x += (lee[0] - veer * lee[1]) * pace * step;
      one.z += (lee[1] + veer * lee[0]) * pace * step;
      const y = world.heightAt(one.x, one.z);
      if (y === null || y < one.y - 3 || y > one.y + 1.5 || home < 0.05)
        one.here = Math.min(one.here, 0.99) - step;
      else one.here = clamp(one.here + step);
      one.hop += pace * step * 1.4;
      one.y = mix(one.y, y ?? one.y, Math.min(1, step * 9));
      this.turn.setFromAxisAngle(this.aside, -(pace * step) / one.size);
      one.turn.premultiply(this.turn).normalize();
      const bounce = Math.abs(Math.sin(one.hop)) * 0.3 * Math.min(1, pace * 0.5);
      spot.set(one.x, one.y + one.size * 0.9 + bounce, one.z);
      const size = Math.max(0.001, one.size * smooth(one.here, 0, 1));
      mesh.setMatrixAt(i, matrix.compose(spot, one.turn, this.size.setScalar(size)));
      if (one.here > 0.5) this.seen('tumblers', spot, size);
    });
    Stir.sent(mesh);
  }

  /** The flocks keep to rounds of their own, until a storm drives them off and lets them come back. */
  private soar(eye: Vector3, day: number): void {
    const mesh = this.meshes[4];
    if (!mesh) return;
    mesh.visible &&= day > SEEN;
    if (!mesh.visible) return;
    const { matrix, spot, turn, lift, lap, stray, stroke } = this;
    const { panic, away, way, pace } = this.fright;
    const wide = 1 + 0.9 * panic;
    rounds.forEach(([cx, cz], f) => {
      const seen = flatLength(cx - eye.x, cz - eye.z) < 480;
      // They do not all leave from the same place in the same second.
      const late = 22 * (f % 3);
      const at = (t: number, out: Vector3, off = away) => {
        const gone = Math.max(0, off - late);
        flight(f, t, out);
        out.x += way[0] * gone;
        out.y += Math.min(45, 0.16 * gone);
        out.z += way[1] * gone;
        return out;
      };
      const middle = this.flocks[f];
      if (middle) {
        if (away < GONE) at(lap, middle);
        else middle.set(0, 1e4, 0);
      }
      for (let n = 0; n < FLOCK; n++) {
        const i = (f * FLOCK + n) * 2;
        if (!seen || away >= GONE) {
          Stir.hide(matrix, mesh, i, 2);
          continue;
        }
        const own = n * 2.4;
        const t = lap - n * 0.011;
        // Where it will be in a moment, on its round and with whatever takes it from there.
        at(t + 0.01, spot, away && away + (pace * 0.01) / 0.052);
        const [ax, ay, az] = spot.toArray();
        at(t, spot);
        const heading = Math.atan2(-(az - spot.z), ax - spot.x);
        const climb = Math.atan2(ay - spot.y, flatLength(ax - spot.x, az - spot.z));
        spot.x += 5.5 * wide * Math.sin(own + stray * 0.23);
        spot.y += 2.6 * wide * Math.sin(own * 1.7 + stray * 0.31);
        spot.z += 5.5 * wide * Math.cos(own * 1.3 + stray * 0.19);
        this.seen('flocks', spot, 0.7);
        turn.setFromAxisAngle(this.up, heading);
        turn.multiply(lift.setFromAxisAngle(this.aloft, climb));
        // A few strokes, and then a long glide.
        const glide = smooth(Math.sin(stroke * 0.5 + own), -0.2, 0.5) * (1 - panic);
        const flap = 0.12 + 0.62 * (1 - glide) * Math.sin(stroke * 7 + own);
        const size = 0.9 + 0.4 * Math.sin(own * 3);
        const pose = new Quaternion();
        for (const side of [1, -1]) {
          pose.setFromAxisAngle(this.ahead, -flap * side).premultiply(turn);
          matrix.compose(spot, pose, this.size.set(size, size, size * side));
          mesh.setMatrixAt(i + (side > 0 ? 0 : 1), matrix);
        }
      }
    });
    Stir.sent(mesh);
  }
  private readonly aloft = new Vector3(0, 0, 1);
  /** Where the head of each flock is. */
  private readonly flocks = rounds.map(() => new Vector3(0, 1e4, 0));

  private static hide(matrix: Matrix4, mesh: InstancedMesh, from: number, many: number): void {
    matrix.makeScale(0, 0, 0);
    for (let i = 0; i < many; i++) mesh.setMatrixAt(from + i, matrix);
  }
  private static sent(mesh: InstancedMesh): void {
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    const { services } = this;
    for (const off of this.off.splice(0)) off();
    this.sightings.clear();
    const gone = [...this.meshes.splice(0), ...(this.motes ? [this.motes] : [])];
    this.motes = null;
    for (const mesh of gone) {
      services?.render.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
      if (mesh instanceof InstancedMesh) mesh.dispose();
    }
    this.services = null;
  }
}
