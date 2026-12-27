import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  Vector3,
  Vector4,
  type Material,
  type MeshLambertMaterial,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { PALM } from './arm-model';
import { chance, clamp } from './springs';
import { charts, FINE, LIMBS, LONG, ROUND, type Limb, type SuitMarks } from './suit-marks';

type Shader = Pick<
  WebGLProgramParametersWithUniforms,
  'uniforms' | 'vertexShader' | 'fragmentShader'
>;
type Patch = (shader: Shader) => void;

/** What each material that shows marks does to its shader, for one that is made after it. */
const patches = new WeakMap<Material, Patch>();
/** The same marks on another material that is drawn in its place. */
export const marksOn = (material: Material): Patch | null => patches.get(material) ?? null;

/** Nothing shows on it, not even that it is wet. */
const unworn = { value: new Vector4(0, 0, 0, 0) };

const GRAIN = 128;
/** Dirt never lies evenly: blots, specks, crumbs and the threads of the cloth, without a seam. */
function grain(): DataTexture {
  const data = new Uint8Array(GRAIN * GRAIN * 4);
  const soft = (x: number, y: number, cells: number, seed: number): number => {
    const [u, v] = [(x / GRAIN) * cells, (y / GRAIN) * cells];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j].map((n) => n * n * (3 - 2 * n)) as [number, number];
    const at = (a: number, b: number) =>
      chance(((i + a) % cells) + ((j + b) % cells) * cells, seed);
    const low = at(0, 0) * (1 - s) + at(1, 0) * s;
    return low * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
  };
  for (let y = 0; y < GRAIN; y++)
    for (let x = 0; x < GRAIN; x++) {
      let blot = 0;
      for (const [cells, share, seed] of [
        [4, 0.42, 1],
        [9, 0.27, 2],
        [19, 0.18, 3],
        [41, 0.13, 4],
      ] as const)
        blot += share * soft(x, y, cells, seed);
      const speck = 0.5 * soft(x, y, 64, 5) + 0.5 * chance(x + y * GRAIN, 6);
      const crumb = soft(x, y, 32, 7) ** 2 * (0.6 + 0.8 * soft(x, y, 13, 8));
      const thread =
        0.5 + 0.5 * Math.sin((x / GRAIN) * Math.PI * 64) * Math.cos((y / GRAIN) * Math.PI * 48);
      const i = (x + y * GRAIN) * 4;
      // The blots use all of the room that there is between nothing and all.
      data[i] = 255 * clamp((blot - 0.28) / 0.44, 0, 1);
      data[i + 1] = 255 * speck;
      data[i + 2] = 255 * clamp(crumb, 0, 1);
      data[i + 3] = 255 * thread;
    }
  const texture = new DataTexture(data, GRAIN, GRAIN, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Out of the shape of a limb into one that runs along Z, with what is written for the left. */
function frame(limb: Limb): Matrix4 {
  const side = limb.startsWith('right') ? -1 : 1;
  if (limb.endsWith('arm')) return new Matrix4().makeScale(side, 1, 1);
  // The trunk and the legs hang along Y, and their front is a quarter of the way round.
  const deep = limb === 'trunk' ? 0.15 : 0;
  return new Matrix4().set(side, 0, 0, 0, 0, 0, -1, deep, 0, 1, 0, 0, 0, 0, 0, 1);
}

const declare = `
uniform sampler2D wearFilm, wearFine, wearGrain;
uniform vec4 wearChart;
uniform vec3 wearEarth;
uniform vec4 wearState;
uniform float wearLuck;
varying vec3 vWear;
varying vec3 vWearOut;
`;

const paint = `
{
  // Laid out flat: once round the limb, and all of it from end to end.
  float around = atan(vWear.y, vWear.x) * 0.15915494;
  if (wearChart.w > 0.0) {
    // A hand is flat, so its back and its palm are each seen from straight ahead.
    float flat_ = clamp(vWear.y / 0.046, -1.0, 1.0) * 0.25;
    float hand = smoothstep(wearChart.w + 0.015, wearChart.w - 0.025, vWear.z);
    float faces = vWearOut.x > 0.0 ? flat_ : 0.5 - flat_;
    around += (fract(faces - around + 0.5) - 0.5) * hand;
  }
  // At the seam it jumps by a whole turn. Counted from elsewhere, it does not.
  float other = fract(around);
  if (fwidth(other) < fwidth(around) - 0.0001) around = other;
  vec2 laid = vec2(around, (vWear.z - wearChart.x) * wearChart.y);
  vec4 film = texture2D(wearFilm, laid);
  vec2 cloth = vec2(around * wearChart.z, vWear.z);
  // Whole turns of the pattern go round it, so that there is no seam where it meets itself.
  vec2 wide = vec2(around * floor(wearChart.z / 0.12 + 0.5), cloth.y / 0.12) + wearLuck;
  vec4 blots = texture2D(wearGrain, wide);
  vec4 fines = texture2D(wearGrain, wide * 4.0 + 0.37);
  float much = wearState.x;

  // The sea shows nothing on a suit that is all wet. Out of it, a wet one is darker.
  float wet = smoothstep(0.0, 0.55, film.b * 1.5 - 0.5 * blots.r) * wearState.y;
  diffuseColor.rgb *= 1.0 - 0.42 * wet;

  float silt = film.r * much;
  if (silt > 0.004) {
    float lies = clamp((silt * 1.7 - blots.r * 0.95 - 0.2 * fines.r) * 1.5, 0.0, 1.0);
    lies = max(lies * (0.62 + 0.3 * fines.g), 0.26 * silt);
    vec3 mud = wearEarth * (0.7 + 0.5 * blots.b + 0.2 * fines.g);
    // Wet mud is dark, and it is always wet in the sea.
    mud *= 1.0 - 0.4 * max(wet, 1.0 - wearState.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, mud, lies);
  }

  // Salt is a haze over what has dried, with a line where the last of the water was.
  float salt = film.g * much * (1.0 - 0.9 * wet);
  if (salt > 0.004) {
    vec4 pools = texture2D(wearGrain, wide * 0.5 + 0.13);
    float shore = salt * 1.3 - pools.r - 0.12 * (fines.r - 0.5);
    float inside = smoothstep(-0.02, 0.03, shore);
    // Not every shore left as much as the next.
    float left = smoothstep(0.2, 0.75, blots.r) * (0.3 + 0.9 * fines.g);
    float edge = inside * smoothstep(0.11, 0.015, shore) * left;
    float second = smoothstep(0.03, 0.0, abs(shore - 0.3)) * left;
    float crumbs = smoothstep(0.35, 0.8, fines.b) * (0.25 + edge);
    float white = salt * (0.2 + 0.25 * blots.b) + inside * 0.035 + edge * 0.3 + second * 0.1;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.65, 0.68), clamp(white + 0.24 * crumbs * inside, 0.0, 0.7));
  }

  // Torn cloth is pale and rough along its edges, and dark where it goes in.
  vec2 torn = texture2D(wearFine, laid).rg;
  if (torn.r > 0.2) {
    float rough = torn.r + 0.2 * (fines.g - 0.5);
    float deep = torn.g * much;
    // Fresh water takes the shallow ones along.
    much *= torn.g < 0.495 ? 1.0 - film.a : 1.0;
    deep *= torn.g < 0.495 ? 1.0 - film.a : 1.0;
    float pale = smoothstep(0.42, 0.56, rough) * (0.25 + 0.5 * deep);
    float groove = smoothstep(0.52, 0.66, rough) * smoothstep(0.45, 0.8, deep);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.31, 0.3), pale * step(0.001, much));
    diffuseColor.rgb *= 1.0 - 0.8 * groove;
  }
}
`;

interface Bolt {
  readonly film: DataTexture;
  readonly fine: DataTexture;
  readonly uniforms: Record<string, { value: unknown }>;
  filmed: number;
  scored: number;
}

/**
 * What the suit is made of, with whatever it has been through on it. The marks belong to the cloth
 * and go wherever that goes, and a clean suit looks just as it did without any of this.
 */
export class SuitCloth {
  private readonly grain: Texture = grain();
  private readonly bolts: Readonly<Record<Limb, Bolt>>;
  private readonly earth = { value: new Vector3() };
  /** How much of the marks there is to see, and how much air there is round it. */
  private readonly state = { value: new Vector4(1, 1, 0, 0) };
  private worn: SuitMarks | null = null;

  constructor() {
    this.bolts = Object.fromEntries(LIMBS.map((limb) => [limb, this.bolt(limb)])) as Record<
      Limb,
      Bolt
    >;
  }

  private bolt(limb: Limb): Bolt {
    const sheet = (width: number, height: number, each: 2 | 4) => {
      const texture = new DataTexture(
        new Uint8Array(width * height * each),
        width,
        height,
        each === 2 ? RGFormat : RGBAFormat,
      );
      texture.wrapS = RepeatWrapping;
      texture.magFilter = texture.minFilter = LinearFilter;
      texture.needsUpdate = true;
      return texture;
    };
    const { from, to, round } = charts[limb];
    const [film, fine] = [sheet(ROUND, LONG, 4), sheet(FINE.round, FINE.long, 2)];
    return {
      film,
      fine,
      filmed: 0,
      scored: 0,
      uniforms: {
        wearFilm: { value: film },
        wearFine: { value: fine },
        wearGrain: { value: this.grain },
        wearFrame: { value: frame(limb) },
        // The arm is flat from the wrist on.
        wearChart: {
          value: new Vector4(from, 1 / (to - from), round, limb.endsWith('arm') ? PALM : 0),
        },
        // No two of them get dirty in the same way.
        wearLuck: { value: 0.29 * LIMBS.indexOf(limb) },
        wearEarth: this.earth,
        wearState: this.state,
      },
    };
  }

  /** The same material, for that part of the suit. `fresh` is for one that nobody has worn yet. */
  cut(material: MeshLambertMaterial, limb: Limb, fresh = false): MeshLambertMaterial {
    const uniforms = { ...this.bolts[limb].uniforms, ...(fresh && { wearState: unworn }) };
    const own = material.clone();
    // It goes on glowing with the first one.
    own.emissive = material.emissive;
    const before = material.onBeforeCompile.bind(material);
    const patch: Patch = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        'uniform mat4 wearFrame;\nvarying vec3 vWear;\nvarying vec3 vWearOut;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWear = (wearFrame * vec4(position, 1.0)).xyz;
          vWearOut = mat3(wearFrame) * normal;`,
        );
      shader.fragmentShader =
        declare +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>${paint}`,
        );
    };
    own.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      patch(shader);
    };
    const key = material.customProgramCacheKey();
    own.customProgramCacheKey = () => `worn ${key}`;
    patches.set(own, patch);
    return own;
  }

  /** Show what is on that suit. `much` is from 0 to 1, and `air` is 0 for somebody under water. */
  update(marks: SuitMarks, much: number, air: number): void {
    const fresh = marks !== this.worn;
    this.worn = marks;
    this.state.value.set(much, air, 0, 0);
    // The colours of a picture are written for the eye, and the light goes by how bright they are.
    this.earth.value.fromArray(marks.earth.map((n) => n ** 2.2));
    for (const limb of LIMBS) {
      const [bolt, sheet] = [this.bolts[limb], marks.sheets[limb]];
      if (fresh || bolt.filmed !== sheet.filmed) {
        (bolt.film.image.data as Uint8Array).set(sheet.film);
        bolt.film.needsUpdate = true;
        bolt.filmed = sheet.filmed;
      }
      if (fresh || bolt.scored !== sheet.scored) {
        (bolt.fine.image.data as Uint8Array).set(sheet.fine);
        bolt.fine.needsUpdate = true;
        bolt.scored = sheet.scored;
      }
    }
  }

  dispose(): void {
    this.grain.dispose();
    for (const { film, fine } of Object.values(this.bolts)) {
      film.dispose();
      fine.dispose();
    }
  }
}
