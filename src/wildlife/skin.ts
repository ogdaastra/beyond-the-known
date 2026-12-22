import { Color, MeshStandardMaterial, type IUniform } from 'three';

/** Colour and grain that no two square metres share. Works in the animal's own frame. */
const grain = /* glsl */ `
  float skinHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float skinNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(skinHash(i), skinHash(i + vec3(1,0,0)), f.x),
          mix(skinHash(i + vec3(0,1,0)), skinHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(skinHash(i + vec3(0,0,1)), skinHash(i + vec3(1,0,1)), f.x),
          mix(skinHash(i + vec3(0,1,1)), skinHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`;

/**
 * Bends an instance that swims with its tail. `live` is its beat, its light, and how far any
 * folding part is spread.
 */
export const swim = (
  nose: number,
  length: number,
  swing: number,
  waves: number,
  { flap = 0, folds = false } = {},
): Frame => ({
  head: /* glsl */ `attribute vec3 live;`,
  normal: /* glsl */ `
    float skinAt = clamp((${nose.toFixed(3)} - position.z) / ${length.toFixed(3)}, 0.0, 1.0);
    float skinPhase = live.x - skinAt * ${waves.toFixed(3)};
    // The skin turns with the slope of the bend.
    objectNormal.z += objectNormal.x * ${((2 * swing) / length).toFixed(3)} * skinAt * sin(skinPhase);
    skinLight = live.y;
  `,
  position: /* glsl */ `
    ${folds ? foldBack : `transformed.y += ${flap.toFixed(3)} * limb.x * sin(live.x * 0.5 - limb.y);`}
    transformed.x += ${swing.toFixed(3)} * skinAt * skinAt * sin(skinPhase);
  `,
});

/** A limb with a beat below 10 swims. One above 10 is a spine that lies flat until it is raised. */
const foldBack = /* glsl */ `
    if (limb.y < 9.0) transformed.y += 0.16 * limb.x * sin(live.x * 0.5 - limb.y);
    else {
      transformed.y -= limb.x * (1.0 - live.z) * 0.62;
      transformed.z -= limb.x * (1.0 - live.z) * 0.5;
      skinLight = live.z * (2.1 + 0.9 * sin(skinTime * 9.0 + position.x * 4.0));
    }
`;

/** Rooted animals that draw in. `live.x` is their sway, `live.z` how far out they are. */
export const furl: Frame = {
  head: 'attribute vec3 live;',
  normal: 'skinLight = live.y;',
  position: /* glsl */ `
    float skinOut = mix(1.0, live.z, limb.x);
    transformed.xz *= skinOut * skinOut;
    transformed.y *= 0.3 + 0.7 * live.z;
    float skinSway = 0.07 * transformed.y * live.z;
    transformed.x += skinSway * sin(live.x + limb.y + skinTime * 0.8);
    transformed.z += skinSway * cos(live.x + limb.y * 1.7 + skinTime * 0.63);
  `,
};

/** Joints in a long body. They are laid along its path every frame. */
export const JOINTS = 14;

/**
 * A body that follows its own path. Its nose is at z = 0, and each `spacing` metres back is one
 * joint further along `skinSpine`.
 */
export const trail = (spacing: number): Frame => ({
  head: /* glsl */ `
    uniform vec3 skinSpine[${String(JOINTS)}];
    uniform float skinBeat, skinNight, skinWave;
    varying float skinDark;
    vec3 skinMid, skinSide, skinTop, skinFore;
    vec3 skinJoint(int i) { return skinSpine[clamp(i, 0, ${String(JOINTS - 1)})]; }
  `,
  normal: /* glsl */ `
    float skinS = max(0.0, -position.z / ${spacing.toFixed(3)});
    int skinI = int(floor(skinS));
    float skinT = skinS - floor(skinS);
    vec3 skinA = skinJoint(skinI - 1), skinB = skinJoint(skinI), skinC = skinJoint(skinI + 1), skinD = skinJoint(skinI + 2);
    skinMid = 0.5 * (2.0 * skinB + (skinC - skinA) * skinT + (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT * skinT
      + (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT * skinT);
    skinFore = -normalize((skinC - skinA) + 2.0 * (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT
      + 3.0 * (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT);
    skinSide = normalize(cross(vec3(0.0, 1.0, 0.0), skinFore));
    skinTop = cross(skinFore, skinSide);
    objectNormal = skinSide * objectNormal.x + skinTop * objectNormal.y + skinFore * objectNormal.z;
    skinDark = skinNight;
  `,
  position: /* glsl */ `
    float skinStroke = sin(skinBeat - limb.y);
    float skinSweep = cos(skinBeat - limb.y);
    transformed.y += limb.x * limb.x * 1.7 * skinStroke - limb.x * 0.5;
    transformed.z += limb.x * 0.9 * skinSweep;
    transformed.y += 0.55 * smoothstep(16.0, 36.0, -position.z) * sin(skinBeat * 0.5 + position.z * 0.12);
    // Nose to first joint: the head goes on straight ahead.
    transformed = skinMid + skinSide * transformed.x + skinTop * transformed.y
      + skinFore * max(0.0, transformed.z);
  `,
  shine: /* glsl */ `
    // Two rows of lights along each side. One slow wave of brightness runs back through them.
    float skinCell = fract(skinPoint.z * 0.62) - 0.5;
    float skinHigh = skinPoint.y - 0.15 - 0.32 * sin(skinPoint.z * 0.31);
    float skinDot = smoothstep(0.17, 0.05, length(vec2(skinCell / 0.62, skinHigh)));
    float skinDot2 = smoothstep(0.1, 0.03, length(vec2((fract(skinPoint.z * 1.24 + 0.3) - 0.5) / 1.24, skinHigh + 0.75)));
    float skinPass = exp(-pow((skinPoint.z + skinWave) / 3.2, 2.0));
    skinShine = max(skinDot, 0.6 * skinDot2) * step(0.9, abs(skinPoint.x))
      * skinDark * (0.1 + 1.5 * skinPass);
  `,
  shared: 'varying float skinDark; uniform float skinWave;',
});

export interface Frame {
  readonly head: string;
  readonly normal: string;
  readonly position: string;
  /** Fragment declarations, and code that sets \`skinShine\` itself. */
  readonly shared?: string;
  readonly shine?: string;
}

export interface Hide {
  readonly name: string;
  readonly frame: Frame;
  /** Size of the pattern in the skin: marks to the metre. */
  readonly marks: number;
  /** How strongly it shows. */
  readonly depth?: number;
  readonly glow: number;
  readonly uniforms?: Record<string, IUniform>;
}

export function hide(roughness = 0.62): MeshStandardMaterial {
  return new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 });
}

/**
 * Movement, markings and light for a skin. The renderer adds fog and sea light to a material
 * when its mesh is added, so call this straight after that.
 */
export function enliven(material: MeshStandardMaterial, coat: Hide, time: { value: number }): void {
  const { frame, marks, depth = 0.35, glow, name, uniforms = {} } = coat;
  const base = material.onBeforeCompile.bind(material);
  const tint = { value: new Color(glow) };
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, uniforms, { skinTime: time, skinGlow: tint });
    shader.vertexShader =
      `attribute float glow;
      attribute vec2 limb;
      uniform float skinTime;
      varying vec3 skinPoint;
      varying float skinGlowing;
      float skinLight = 1.0;
      ${frame.head}
      ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          ${frame.normal}
          skinPoint = position;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ${frame.position}
          skinGlowing = glow * skinLight;`,
        );
    shader.fragmentShader =
      `uniform vec3 skinGlow;
      varying vec3 skinPoint;
      varying float skinGlowing;
      ${frame.shared ?? ''}
      ${grain}
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float skinMark = skinNoise(skinPoint * ${marks.toFixed(3)});
          float skinFine = skinNoise(skinPoint * ${(marks * 4.3).toFixed(3)} + 7.0);
          diffuseColor.rgb *= 1.0 + ${depth.toFixed(3)} * (1.3 * smoothstep(0.35, 0.65, skinMark) + 0.7 * skinFine - 1.0);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          float skinShine = skinGlowing;
          ${frame.shine ?? ''}
          gl_FragColor.rgb += skinGlow * skinShine * (0.75 + 0.5 * skinFine);`,
        );
  };
  material.customProgramCacheKey = () => `hide-${name}`;
  material.needsUpdate = true;
}
