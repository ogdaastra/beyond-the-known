import {
  Box3,
  CapsuleGeometry,
  Color,
  CustomBlending,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
  Vector4,
  type BufferGeometry,
  type IUniform,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
  type Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CreatureDefinition } from '../contracts';
import { cityLooks } from './city-bodies';
import { SPACING as TRAIL } from './colossus';
import { deepLooks } from './deep-bodies';
import { elder, elderHide, elderLaid, elderSkin } from './elder-body';
import { guestLooks } from './elder-guests';
import { LINKS as BONES, SPACING as BONE } from './elder-pose';
import { farLooks } from './far-bodies';
import { giantLooks, HIP, LEGS, LINK, REACH, SPLAY, TALL } from './giant-bodies';
import { greatLook, LINKS, SPACING } from './great-body';
import { heelerLook } from './heeler-body';
import { SPACING as JOINT, SPINE } from './searcher';
import { searcherLaid, searcherLook } from './searcher-body';
import { escortLook } from './escort-body';
import { fretLook } from './fret-body';
import { mimicLook } from './mimic-body';
import { piggybackLook } from './piggyback-body';
import type { Look } from './herd';
import { looks } from './land-bodies';
import { skins } from './living-sea';
import { openLooks } from './open-bodies';
import { enliven, hide, JOINTS } from './skin';
import { slopeLooks } from './slope-bodies';
import { veilLook } from './veils';

type Triple = readonly [number, number, number];
type Extra = Readonly<Record<string, Triple>>;
/** How one of them carries itself after so many seconds, in the numbers that its skin is told. */
interface Manner {
  readonly live: Triple;
  readonly move?: Triple;
  readonly extra?: Extra;
}
interface Room {
  /** Metres from its own middle, over the ground, to the furthest part of it. */
  readonly out: number;
  readonly low: number;
  readonly high: number;
  /** What it measures from end to end. Twice the way out when it is left out. */
  readonly long?: number;
}
interface Pose {
  readonly manner?: (t: number) => Manner;
  /** Bodies that are laid out by numbers of their own. */
  readonly laid?: () => { readonly uniforms: Record<string, IUniform>; step(t: number): void };
  /** For bodies whose shape is not known before they are drawn. */
  readonly room?: Room;
  /** Small ones that are never seen alone: where the others are, in metres. */
  readonly company?: readonly Triple[];
}

const { cos, max, min, PI, sin } = Math;
const wave = (t: number, pace = 1) => 0.5 - 0.5 * cos(t * pace);
/** Mostly at rest, and now and then all the way. */
const now = (t: number, pace = 1) => wave(t, pace) ** 3;

const allLooks: Readonly<Record<string, Look>> = {
  ...looks,
  ...cityLooks,
  ...farLooks,
  ...deepLooks,
  ...openLooks,
  ...giantLooks,
  ...slopeLooks,
  ...skins,
  calls_round: greatLook,
  keeps_behind: heelerLook,
  carries_its_young: piggybackLook,
  does_impressions: mimicLook,
  rides_along: escortLook,
  touches_glass: fretLook,
  veils: veilLook,
  goes_looking: searcherLook,
  sings_last: { name: 'elder', body: elder, material: elderSkin, hide: elderHide },
  ...guestLooks,
};

/** The spine of a long body, laid round in part of a circle so that all of it fits over a table. */
function curl(joints: number, spacing: number, turn: number) {
  const long = spacing * (joints - 1);
  const at = (i: number) => (i / (joints - 1) - 0.5) * turn;
  const sides = Array.from({ length: joints }, (_, i) => new Vector3(sin(at(i)), 0, cos(at(i))));
  const spine = sides.map((side) => side.clone().multiplyScalar(long / turn));
  const box = new Box3().setFromPoints(spine);
  const middle = box.getCenter(new Vector3());
  for (const joint of spine) joint.sub(middle);
  return { spine, sides, long, out: max(...spine.map((joint) => joint.length())) };
}
const long = (joints: number, spacing: number, turn: number, thick: number, tall: number): Room => {
  const { out, long: length } = curl(joints, spacing, turn);
  return { out: out + thick, low: -tall, high: tall, long: length };
};

const poses: Readonly<Record<string, Pose>> = {
  shoals: {
    manner: (t) => ({ live: [t * 7, 0.6, 1], move: [0.1 * sin(t * 0.7), 0, 0.7] }),
    company: [
      [0, 0, 0],
      [0.17, 0.07, -0.12],
      [-0.16, 0.03, -0.18],
      [0.06, -0.1, -0.24],
      [-0.09, 0.13, -0.3],
      [0.2, -0.04, -0.38],
      [-0.2, -0.09, -0.42],
    ],
  },
  hunts: { manner: (t) => ({ live: [t * 3.2, 0.7, 1], move: [0.25 * sin(t * 0.5), 0, 0.6] }) },
  keeps_ground: { manner: (t) => ({ live: [t * 1.8, 0.7, 0.35 + 0.65 * now(t, 0.5)] }) },
  furls: { manner: (t) => ({ live: [t * 0.6, 0.7, 1 - 0.85 * now(t, 0.45)] }) },
  gnaws_hulls: { manner: (t) => ({ live: [t * 2.4, 0.8, 0.2] }) },
  burrows: {
    manner: (t) => {
      const up = wave(t, 0.5);
      return { live: [t * 7, max(0, 1 - 2 * up), 0.25 + 0.75 * up] };
    },
  },
  wades: {
    manner: (t) => ({
      live: [t, 0.9, 0.5 + 0.3 * sin(t * 0.4)],
      extra: Object.fromEntries(
        [0, 1, 2].map((i) => {
          const at = i * 2.0944;
          return [`foot${String(i)}`, [sin(at) * 0.95, -1.7, cos(at) * 0.95] as const];
        }),
      ),
    }),
    room: { out: 1.05, low: -1.7, high: 0.45 },
  },
  comes_with_rain: { manner: (t) => ({ live: [t * 1.6, 0.8, 0.25 + 0.75 * wave(t, 0.4)] }) },
  soars: { manner: (t) => ({ live: [t * 3, 0.8, -0.35 - 0.45 * wave(t, 0.4)] }) },
  drifts: { manner: (t) => ({ live: [t * 1.6, 0.8, 0], extra: { drag: [0, 0, 0] } }) },
  stands_ground: {
    manner: (t) => ({
      live: [t * 1.6, 0.35, 0.8],
      extra: { more: [0.3, 0.25 + 0.75 * wave(t, 0.5), 0] },
    }),
  },
  // It lets its shells down now and then, and they light up.
  rings_rock: {
    manner: (t) => ({
      live: [t * 2, 0.15 + now(t, 0.5), now(t, 0.5)],
      move: [0, 0, 1 - now(t, 0.5)],
    }),
  },
  crosses_courts: { manner: (t) => ({ live: [t * 4.6, 0.9, 0] }) },
  climbs_stone: { manner: (t) => ({ live: [t * 1.6, 0.8, wave(t, 1.6)] }) },
  grazes_in_line: { manner: (t) => ({ live: [t * 2, 0.8, 0.25 * wave(t, 0.3)] }) },
  strains_water: { manner: (t) => ({ live: [t * 0.8, 0.8, 0.3 * wave(t, 0.3)] }) },
  lofts: { manner: (t) => ({ live: [t * 0.9, 0.8, 0.5 + 0.3 * sin(t * 0.5)] }) },
  climbs_sand: { manner: (t) => ({ live: [t * 3, 0.9, 0.5 * now(t, 0.4)] }) },
  guards_heat: { manner: (t) => ({ live: [t * 2, 0.7, now(t, 0.4)] }) },
  clears_falls: { manner: (t) => ({ live: [t * 4, 0.9, 0.5 * now(t, 0.5)] }) },
  asks_for_touch: {
    manner: (t) => ({
      live: [t * 2.4, 0.6, 0],
      extra: {
        mien: [now(t, 1.3) ** 4, 0.5 + 0.4 * sin(t * 0.7), 0],
        face: [0.35 * sin(t * 0.5), 0, 0.2 * sin(t * 0.8)],
      },
    }),
  },
  carries_its_young: {
    manner: (t) => ({
      live: [t * 1.7, 0.6, 1],
      extra: {
        mien: [now(t, 1.3) ** 4, 0.4 + 0.5 * sin(t * 0.7), 0.4],
        face: [0.3 * sin(t * 0.5), 0.05, 0.15 * sin(t * 0.8)],
      },
    }),
  },
  browses_roof: { manner: (t) => ({ live: [t * 1.4, 0.8, 0.2 + 0.3 * wave(t, 0.4)] }) },
  lies_in_wait: { manner: (t) => ({ live: [t * 0.8, 1, 0.9 * now(t, 0.4)] }) },
  skates_brine: { manner: (t) => ({ live: [t, 0.8, now(t, 1.4)] }) },
  stands_in_ooze: {
    manner: (t) => ({
      live: [t * 0.6, 0.8, 0.35 * now(t, 0.35)],
      extra: { mien: [0, 0.25 * sin(t * 0.3), 0] },
    }),
  },
  walks_in_line: { manner: (t) => ({ live: [t * 2.4, 0.8, now(t, 0.5)] }) },
  strings_lights: { manner: (t) => ({ live: [t, 0.5 + 0.8 * wave(t, 1.3), 0.7] }) },
  turns_out: {
    manner: (t) => ({ live: [t * 0.9, 0.5 + 1.2 * now(t, 0.5), now(t, 0.5)] }),
    room: { out: 1.2, low: -0.9, high: 0.9 },
  },
  hangs_lit: { manner: (t) => ({ live: [t * 0.3, 0.4 + 0.6 * wave(t, 0.7), 0] }) },
  // Forwards, and as easily back again.
  keeps_behind: {
    manner: (t) => ({
      live: [9 * sin(t * 0.25), 0.9 * now(t, 0.9), 0],
      move: [0.3 * sin(t * 0.4), 0, 0.5],
    }),
  },
  rides_along: {
    manner: (t) => ({ live: [t * 6, 0.5, 1], move: [0.14 * sin(t * 0.6), 0, 0.45] }),
    company: [
      [0, 0, 0],
      [0.27, 0.05, -0.2],
      [-0.24, -0.06, -0.3],
    ],
  },
  // Down on the bed, and then up with its fins out.
  does_impressions: {
    manner: (t) => ({
      live: [t * 1.15, 0, now(t, 0.4)],
      move: [now(t, 2.1) > 0.9 ? 1 : 0, 0.15 + 0.75 * now(t, 0.4), 0.9],
    }),
    room: { out: 0.95, low: 0, high: 0.6 },
  },
  // It never quite settles, and every so often its sail goes up.
  touches_glass: { manner: (t) => ({ live: [t * 6, 0.5, now(t, 0.7)], move: [0, 0, 0.3] }) },
  soars_under: { manner: (t) => ({ live: [t * 1.1, 0.8, 0] }) },
  rears_up: {
    manner: (t) => ({ live: [t * 1.1, 1, 0.1 + 0.8 * now(t, 0.6)] }),
    room: { out: 1.9, low: 0, high: 3, long: 5 },
  },
  walks_shelf: {
    laid: () => {
      const feet = Array.from({ length: LEGS }, () => new Vector3());
      const uniforms = {
        skinFeet: { value: feet },
        ...{ skinBeat: { value: 0 }, skinSeam: { value: 0 }, skinSweep: { value: 0.8 } },
      };
      return {
        uniforms,
        step: (t) => {
          uniforms.skinBeat.value = t * 1.6;
          uniforms.skinSeam.value = 0.6 + 0.4 * sin(t * 1.2);
          feet.forEach((foot, i) => {
            const row = i >> 1;
            // Two sets of three legs, turn about: down and back, and up and forward.
            const at = t * 0.9 + ((i + row) % 2) * PI;
            foot.set(
              (i % 2 ? 1 : -1) * (HIP.out[row as 0 | 1 | 2] + SPLAY),
              -TALL + 1.1 * max(0, sin(at)),
              HIP.along[row as 0 | 1 | 2] * 1.25 - 0.9 * cos(at),
            );
          });
        },
      };
    },
    room: { out: 7.6, low: -3.6, high: 4.4, long: 12.6 },
  },
  roams: {
    laid: () => {
      const uniforms = {
        skinSpine: { value: curl(JOINTS, TRAIL, 2).spine },
        ...{ skinBeat: { value: 0 }, skinNight: { value: 0.9 }, skinWave: { value: 0 } },
      };
      return {
        uniforms,
        step: (t) => {
          uniforms.skinBeat.value = t * 1.1;
          uniforms.skinWave.value = (t * 9) % 60;
        },
      };
    },
    room: long(JOINTS, TRAIL, 2, 3.2, 3.4),
  },
  haunts_walls: {
    laid: () => {
      const uniforms = {
        skinSpine: { value: curl(JOINTS, REACH, 2).spine },
        ...{ skinBeat: { value: 0 }, skinPush: { value: 0.35 }, skinFold: { value: 0 } },
        ...{ skinGape: { value: 0 }, skinRun: { value: 0 }, skinAnger: { value: 0.3 } },
      };
      return {
        uniforms,
        step: (t) => {
          uniforms.skinBeat.value = t * 2;
          uniforms.skinGape.value = now(t, 0.5);
          uniforms.skinRun.value = t * 0.35;
          uniforms.skinFold.value = 0.4 * now(t + 2, 0.5);
        },
      };
    },
    room: long(JOINTS, REACH, 2, 1.6, 1.7),
  },
  breathes_slowly: {
    laid: () => {
      const uniforms = {
        skinSpine: { value: curl(JOINTS, LINK, 1).spine },
        ...{ skinBeat: { value: 0 }, skinBreath: { value: 0 }, skinWake: { value: 1 } },
      };
      return {
        uniforms,
        step: (t) => {
          uniforms.skinBeat.value = t * 1.1;
          uniforms.skinBreath.value = wave(t, 0.6);
        },
      };
    },
    room: long(JOINTS, LINK, 1, 1.5, 3.2),
  },
  // Its mouth opens, and its lamps run from its neck to its tail.
  goes_looking: {
    laid: () => {
      const { spine } = curl(SPINE, JOINT, 4.6);
      const uniforms = searcherLaid();
      uniforms.skinSpine.value = spine;
      const [neck, next] = spine;
      if (neck && next) uniforms.seekNose.value.subVectors(neck, next).normalize();
      if (neck) uniforms.seekLure.value.copy(neck).addScaledVector(uniforms.seekNose.value, 7);
      uniforms.seekEye.value = 1;
      return {
        uniforms,
        step: (t) => {
          uniforms.seekBeat.value = t * 1.1;
          uniforms.seekGape.value = now(t, 0.5);
          uniforms.seekEmber.value = uniforms.seekGape.value;
          uniforms.seekLit.value.forEach((_, i, all) => (all[i] = now(t * 2 - i * 0.2)));
        },
      };
    },
    room: long(SPINE, JOINT, 4.6, 4, 5),
  },
  sings_last: {
    laid: () => {
      const { spine, sides } = curl(BONES, BONE, 2.2);
      const uniforms = elderLaid();
      uniforms.skinSpine.value = spine;
      uniforms.fallSides.value = sides;
      return {
        uniforms,
        step: (t) => {
          const row = 0.35 * sin(t * 0.6);
          uniforms.fallFins.value = [row, row - 0.2 * cos(t * 0.6), row, row - 0.2 * cos(t * 0.6)];
          uniforms.fallTail.value = 0.6 * cos(t * 0.8);
          uniforms.fallWave.value = ((t * 2) % 24) - 4;
          uniforms.fallSong.value = 1;
        },
      };
    },
    room: long(BONES, BONE, 2.2, 6, 3.4),
  },
  empties_rooms: {
    manner: (t) => ({ live: [t * 4, 1, 0], move: [0.3 * sin(t * 0.6), 0, 0.6] }),
  },
  sits_on_bones: { manner: (t) => ({ live: [t * 0.6, 0.7, 1 - 0.9 * now(t, 0.45)] }) },
  calls_round: {
    laid: () => {
      const { spine, sides } = curl(LINKS, SPACING, 4.4);
      const notes = new Vector4();
      const uniforms = {
        ...{ skinSpine: { value: spine }, skinSides: { value: sides } },
        ...{ skinNotes: { value: notes }, skinBeat: { value: 0 }, skinRun: { value: 0 } },
      };
      return {
        uniforms,
        step: (t) => {
          uniforms.skinBeat.value = t * 1.3;
          uniforms.skinRun.value = (t * 7) % 70;
          notes.set(now(t, 0.7), now(t - 0.6, 0.7), now(t - 1.2, 0.7), now(t - 1.8, 0.7));
        },
      };
    },
    room: long(LINKS, SPACING, 4.4, 3.4, 3.6),
  },
};
const plain = (t: number): Manner => ({ live: [t * 2.2, 0.8, 0.85], move: [0, 0, 0.5] });

/** Room over the table, in metres: as far out, and as high, as anything on it reaches. */
const OUT = 0.44;
const HIGH = 0.62;
/** Anything longer than this has somebody beside it, to show how large it is. */
const LARGE = 4;
const SEA = 0x6ff5ea;

interface Light {
  readonly holoTime: { value: number };
  /** How much of it has come up out of the table, from 0 to 1. */
  readonly holoShown: { value: number };
  /** Lowest point of it in the world, and how tall it is. */
  readonly holoSpan: { value: [number, number] };
  readonly holoTint: { value: Color };
}

/** Turns a skin into light. `depth` only works out which parts of it are in front. */
function illumine(material: MeshStandardMaterial, light: Light, depth: boolean): void {
  const base = material.onBeforeCompile.bind(material);
  const name = material.customProgramCacheKey();
  material.fog = false;
  material.transparent = true;
  material.depthWrite = depth;
  material.colorWrite = !depth;
  if (!depth) {
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
  }
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, light);
    shader.vertexShader =
      'varying float holoY;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 holoAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          holoAt = instanceMatrix * holoAt;
        #endif
        holoY = (modelMatrix * holoAt).y;`,
      );
    shader.fragmentShader =
      `varying float holoY;
      uniform float holoTime, holoShown;
      uniform vec2 holoSpan;
      uniform vec3 holoTint;
      ` +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          float holoUp = (holoY - holoSpan.x) / holoSpan.y;
          float holoEdge = holoShown * 1.25 - 0.1;
          if (holoUp > holoEdge) discard;`,
        )
        .replace(
          '#include <tonemapping_fragment>',
          `float holoRim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          holoRim *= holoRim;
          vec3 holoOwn = diffuseColor.rgb;
          float holoPale = dot(holoOwn, vec3(0.3, 0.59, 0.11));
          // Lit from the table under it, and from nowhere else.
          float holoLit = 0.62 + 0.38 * abs(normal.y);
          vec3 holoBody = mix(holoTint * (0.05 + 1.15 * holoPale), holoOwn * 1.5, 0.42) * holoLit;
          float holoLine = 0.86 + 0.14 * sin(holoY * 900.0 - holoTime * 5.0);
          float holoBand = exp(-pow(fract(holoUp * 0.5 - holoTime * 0.13) * 9.0 - 1.0, 2.0));
          float holoFront = exp(-pow((holoEdge - holoUp) * 16.0, 2.0)) * step(holoShown, 0.995);
          gl_FragColor.rgb = (holoBody + holoTint * (0.62 * holoRim + 0.12 * holoBand)
            + skinGlow * min(skinShine, 1.4) * 0.8) * holoLine + holoTint * 1.6 * holoFront;
          gl_FragColor.a = 0.6;
          #include <tonemapping_fragment>`,
        );
  };
  material.customProgramCacheKey = () => `holo-${depth ? 'depth-' : ''}${name}`;
}

/** What a dream leaves of a skin: how much of it is lost in the distance, and in what colours. */
export interface Shade {
  readonly shadeLost: { value: number };
  readonly shadeBehind: { value: Texture | null };
  /** One over the pixels that it is drawn into. */
  readonly shadePixel: { value: Vector2 };
}

/** Turns a skin into a shape against whatever is behind it. Only what shines by itself still does. */
function benight(material: MeshStandardMaterial, shade: Shade): void {
  const base = material.onBeforeCompile.bind(material);
  const name = material.customProgramCacheKey();
  material.fog = false;
  material.toneMapped = false;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, shade);
    shader.fragmentShader =
      `uniform float shadeLost;
      uniform sampler2D shadeBehind;
      uniform vec2 shadePixel;
      ` +
      shader.fragmentShader
        .replace(
          '#include <tonemapping_fragment>',
          `vec3 shadeFar = textureLod(shadeBehind, 1.0 - gl_FragCoord.xy * shadePixel, 3.0).rgb;
          float shadeRim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          float shadeUp = 0.5 + 0.5 * normal.y;
          vec3 shadeOwn = mix(vec3(0.012), diffuseColor.rgb, 0.3);
          vec3 shadeBody = shadeFar * (0.07 + 0.2 * shadeUp * shadeUp) + shadeOwn * shadeFar * 0.5;
          shadeBody += shadeFar * 0.3 * shadeRim * shadeRim * shadeRim;
          gl_FragColor = vec4(mix(shadeBody, shadeFar * 0.82, shadeLost)
            + skinGlow * min(skinShine, 1.4) * 0.5 * (1.0 - 0.7 * shadeLost), 1.0);`,
        )
        .replace('#include <colorspace_fragment>', '');
  };
  material.customProgramCacheKey = () => `shade-${name}`;
}

/** An animal in light, no larger than the table that it stands over. */
export interface Likeness {
  readonly object: Object3D;
  /** Metres from end to end in life. */
  readonly metres: number;
  /** `shown` is how far it has come up, from 0 to 1. */
  update(seconds: number, shown: number): void;
  dispose(): void;
}

/** Can this one be drawn small? Clouds of light and things that nobody has seen the whole of can not. */
export const drawable = ({ habit }: Pick<CreatureDefinition, 'habit'>): boolean =>
  !!habit && habit in allLooks;

/** Somebody 1.8 metres tall, with a tank on their back. */
function diver(): BufferGeometry {
  const part = (r: number, tall: number, x: number, y: number, z = 0, lean = 0) =>
    new CapsuleGeometry(r, tall, 2, 7).rotateZ(lean).translate(x, y, z);
  const parts = [
    part(0.15, 0.04, 0, 1.63),
    part(0.19, 0.36, 0, 1.14),
    part(0.12, 0.34, 0, 1.16, -0.24),
    part(0.09, 0.7, 0.12, 0.44, 0, 0.06),
    part(0.09, 0.7, -0.12, 0.44, 0, -0.06),
    part(0.06, 0.5, 0.3, 1.08, 0, 0.22),
    part(0.06, 0.5, -0.3, 1.08, 0, -0.22),
  ];
  const whole = mergeGeometries(parts);
  for (const one of parts) one.dispose();
  return whole;
}

/** With a `shade` it is not made of light. It is only a shape, that turns no way by itself. */
export function likeness(
  { habit = '' }: { readonly habit?: string | undefined },
  shade?: Shade,
): Likeness | null {
  const look = allLooks[habit];
  if (!look) return null;
  const pose = poses[habit] ?? {};
  const time = { value: 0 };
  const light: Light = {
    holoTime: time,
    holoShown: { value: 0 },
    holoSpan: { value: [0, 1] },
    holoTint: { value: new Color(SEA) },
  };
  const laid = pose.laid?.();
  const geometry = look.body();
  const manner = pose.manner ?? plain;
  const own = new Map<string, InstancedBufferAttribute>();
  const company = pose.company ?? [[0, 0, 0]];
  if (!laid)
    for (const name of ['live', 'move', ...Object.keys(manner(0).extra ?? {})]) {
      const numbers = new InstancedBufferAttribute(new Float32Array(company.length * 3), 3);
      own.set(name, numbers);
      geometry.setAttribute(name, numbers);
    }

  const object = new Group();
  object.name = 'likeness';
  const materials: MeshStandardMaterial[] = [];
  // Folds are in metres of the living animal. On a small one they are taller than all of it, and it
  // breaks up into specks.
  const { relief: _, ...frame } = look.hide.frame;
  const skin = { ...look.hide, frame };
  for (const depth of shade ? [true] : [true, false]) {
    const material = (look.material ?? hide)();
    enliven(material, laid ? { ...skin, uniforms: laid.uniforms } : skin, time);
    if (shade) benight(material, shade);
    else illumine(material, light, depth);
    materials.push(material);
    let mesh: Mesh;
    if (laid) mesh = new Mesh(geometry, material);
    else {
      const many = new InstancedMesh(geometry, material, company.length);
      company.forEach(([x, y, z], i) => {
        many.setMatrixAt(i, new Matrix4().makeTranslation(x, y, z));
      });
      mesh = many;
    }
    mesh.frustumCulled = false;
    mesh.renderOrder = depth ? 20 : 21;
    object.add(mesh);
  }

  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new Box3();
  const middle: [number, number] = [0, 0];
  let { room } = pose;
  if (!room) {
    const all = new Box3();
    for (const [x, y, z] of company) all.union(box.clone().translate(new Vector3(x, y, z)));
    middle[0] = (all.min.x + all.max.x) / 2;
    middle[1] = (all.min.z + all.max.z) / 2;
    const [wide, deep] = [all.max.x - all.min.x, all.max.z - all.min.z];
    room = {
      out: max(wide, deep) / 2,
      low: all.min.y,
      high: all.max.y,
      long: max(box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y),
    };
  }
  const tall = room.high - room.low;
  const size = min(OUT / room.out, HIGH / tall);
  const metres = room.long ?? room.out * 2;
  // It turns round its own middle, and hangs halfway up the light.
  const pivot = new Group();
  const lift = -room.low * size + max(0, (HIGH - tall * size) / 2) * 0.7;
  for (const part of [...object.children]) {
    part.scale.setScalar(size);
    part.position.set(-middle[0] * size, lift, -middle[1] * size);
    pivot.add(part);
  }
  object.add(pivot);

  let beside: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  if (metres > LARGE && !shade) {
    beside = new Mesh(
      diver(),
      new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.85, fog: false }),
    );
    beside.scale.setScalar(size);
    beside.position.set(0.3, 0.012, 0.3);
    beside.renderOrder = 21;
    object.add(beside);
  }

  const foot = new Vector3();
  return {
    object,
    metres,
    update(seconds, shown) {
      time.value = seconds;
      light.holoShown.value = shown;
      object.getWorldPosition(foot);
      light.holoSpan.value = [foot.y + lift + room.low * size, tall * size];
      if (!shade) pivot.rotation.y = seconds * 0.24;
      if (beside) beside.material.opacity = 0.85 * max(0, shown * 2 - 1);
      if (laid) {
        laid.step(seconds);
        return;
      }
      company.forEach((_, i) => {
        const { live, move = [0, 0, 1], extra = {} } = manner(seconds + i * 0.37);
        own.get('live')?.setXYZ(i, ...live);
        own.get('move')?.setXYZ(i, ...move);
        for (const [name, value] of Object.entries(extra)) own.get(name)?.setXYZ(i, ...value);
      });
      for (const numbers of own.values()) numbers.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      for (const material of materials) material.dispose();
      beside?.geometry.dispose();
      beside?.material.dispose();
    },
  };
}
