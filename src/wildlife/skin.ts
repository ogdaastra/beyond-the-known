import { Color, MeshStandardMaterial, type ColorRepresentation, type IUniform } from 'three';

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
  // The arms are thin enough for light from above to come through, so they are never lit as walls.
  normal: /* glsl */ `
    skinLight = live.y;
    objectNormal = normalize(objectNormal * 0.5 + vec3(position.x * 0.8, 1.0, position.z * 0.8));
  `,
  position: /* glsl */ `
    float skinOut = mix(1.0, live.z, limb.x);
    transformed.xz *= skinOut * skinOut;
    transformed.y *= 0.3 + 0.7 * live.z;
    float skinSway = 0.07 * transformed.y * live.z;
    transformed.x += skinSway * sin(live.x + limb.y + skinTime * 0.8);
    transformed.z += skinSway * cos(live.x + limb.y * 1.7 + skinTime * 0.63);
  `,
};

/**
 * A hollow body that swims by drawing in and letting water out behind. `live` is how far in it is,
 * its light, and where its skirt is in its own slow ripple. The band round it is the lamp. From
 * inside, that light comes out of both open ends.
 */
export const hollow = (band: boolean): Frame => ({
  // Emitted light is still visible through water that has swallowed the outline.
  fogScale: band ? 0.23 : 0.54,
  head: /* glsl */ `
    attribute vec3 live;
    varying float skinLit, skinInner;
  `,
  normal: /* glsl */ `
    float skinTail = 1.0 - smoothstep(-0.64, 0.05, position.z);
    float skinLip = smoothstep(0.34, 0.7, position.z);
    skinInner = 1.0 - smoothstep(-0.5, 0.1, dot(normalize(objectNormal.xy + 1e-4), normalize(position.xy + 1e-4)));
    skinLit = live.y / (1.0 + 0.32 * live.y);
  `,
  position: /* glsl */ `
    float skinRipple = sin(skinTime * 2.1 + position.z * 7.0 + live.z);
    float skinTurn = atan(position.y, position.x);
    float skinOpen = 1.0 - live.x;
    transformed.xy *= 1.0 - live.x * (0.1 + 0.46 * skinTail - 0.22 * skinLip)
      + skinOpen * skinRipple * (0.025 + 0.1 * skinTail);
    transformed.xy *= 1.0 + 0.06 * skinTail * sin(3.0 * skinTurn + skinTime * 1.3 + live.z);
    transformed.z += live.x * (0.08 * skinLip - 0.17 * skinTail);
  `,
  shared: /* glsl */ `
    varying float skinLit, skinInner;
    float skinVein = 0.0, skinSpot = 0.0;
  `,
  ...(band
    ? { shine: 'gl_FragColor.rgb = 0.15 * gl_FragColor.rgb + skinGlow * skinLit; skinShine = 0.0;' }
    : {
        tone: /* glsl */ `
          // Eighteen veins, wound round the body the way its ribs are, and pale freckles between.
          float skinRound = atan(skinPoint.y / 0.411, skinPoint.x / 0.306) - 0.56 * skinPoint.z;
          float skinRib = pow(max(0.0, cos(3.0 * skinRound)), 6.0);
          skinVein = smoothstep(0.3, 0.47, abs(fract(skinRound * 2.86479 + 0.09 * sin(skinPoint.z * 17.0)
            + 0.16 * skinMark) - 0.5));
          // One row of small lamps between each pair of veins, staggered from row to row.
          float skinLane = skinRound * 2.86479;
          vec2 skinDot = vec2((fract(skinLane) - 0.5) * 0.12, (fract(skinPoint.z * 9.0 + 0.5 * floor(skinLane)) - 0.5) / 9.0);
          skinSpot = (1.0 - smoothstep(0.007, 0.013, length(skinDot))) * (1.0 - skinInner);
          diffuseColor.rgb *= 1.0 - 0.55 * skinVein * (1.0 - skinRib);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.8, 0.5), 0.6 * skinSpot);
        `,
        shine: /* glsl */ `
          // The lamp fills the hollow, and comes through the flesh where that is thin.
          float skinNearLamp = exp(-3.2 * abs(skinPoint.z - 0.19));
          float skinEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
          // Retain the dark ribs even when the diver's lamp and a crest coincide.
          gl_FragColor.rgb = gl_FragColor.rgb / (1.0 + gl_FragColor.rgb);
          gl_FragColor.rgb += skinLit * (
            skinGlow * (skinInner * (0.03 + 0.2 * skinNearLamp) + 0.28 * skinSpot)
            + diffuseColor.rgb * (1.0 - skinInner) * (0.05 + 0.5 * skinNearLamp) * (0.35 + skinEdge) * (1.0 - 0.6 * skinVein));
          skinShine = 0.0;
        `,
      }),
});

/** Joints in a long body. They are laid along its path every frame. */
export const JOINTS = 14;

/**
 * Finds the place of a point on a body that lies along `skinSpine`: the two joints it is between, how
 * far it is from one to the next, where the path is there, and which way it goes.
 */
export const follow = (spacing: number, joints: number) => ({
  head: /* glsl */ `
    uniform vec3 skinSpine[${String(joints)}];
    vec3 skinMid, skinSide, skinTop, skinFore;
    vec3 skinJoint(int i) { return skinSpine[clamp(i, 0, ${String(joints - 1)})]; }
  `,
  place: /* glsl */ `
    float skinS = max(0.0, -position.z / ${spacing.toFixed(3)});
    int skinI = int(floor(skinS));
    float skinT = skinS - floor(skinS);
    vec3 skinA = skinJoint(skinI - 1), skinB = skinJoint(skinI), skinC = skinJoint(skinI + 1), skinD = skinJoint(skinI + 2);
    skinMid = 0.5 * (2.0 * skinB + (skinC - skinA) * skinT + (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT * skinT
      + (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT * skinT);
    skinFore = -normalize((skinC - skinA) + 2.0 * (2.0 * skinA - 5.0 * skinB + 4.0 * skinC - skinD) * skinT
      + 3.0 * (3.0 * skinB - skinA - 3.0 * skinC + skinD) * skinT * skinT);
  `,
});

/**
 * A body that follows its own path. Its nose is at z = 0, and each `spacing` metres back is one
 * joint further along `skinSpine`.
 */
export const trail = (spacing: number): Frame => ({
  head: /* glsl */ `
    ${follow(spacing, JOINTS).head}
    uniform float skinBeat, skinNight, skinWave;
    varying float skinDark;
  `,
  normal: /* glsl */ `
    ${follow(spacing, JOINTS).place}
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
    // Two rows of lights along each side, and a scatter of small ones low down. One slow wave of
    // brightness runs back through them.
    float skinHigh = skinPoint.y - 0.15 - 0.32 * sin(skinPoint.z * 0.31);
    float skinRow = length(vec2((fract(skinPoint.z * 0.62) - 0.5) / 0.62, skinHigh));
    float skinRow2 = length(vec2((fract(skinPoint.z * 1.24 + 0.3) - 0.5) / 1.24, skinHigh + 0.75));
    vec2 skinCell = vec2(skinPoint.z * 1.7, skinPoint.y * 1.7);
    float skinPick = skinHash(vec3(floor(skinCell), 3.0));
    float skinSpeck = length(fract(skinCell) - 0.25 - 0.5 * fract(skinPick * vec2(17.0, 43.0)));
    float skinPass = exp(-pow((skinPoint.z + skinWave) / 3.2, 2.0));
    float skinLamps = smoothstep(0.13, 0.03, skinRow) + 0.22 * exp(-14.0 * skinRow * skinRow)
      + 0.7 * smoothstep(0.08, 0.02, skinRow2) + 0.12 * exp(-40.0 * skinRow2 * skinRow2)
      + 0.5 * step(0.72, skinPick) * step(skinPoint.y, -0.3) * smoothstep(0.09, 0.03, skinSpeck);
    skinShine = skinLamps * smoothstep(0.7, 1.0, abs(skinPoint.x)) * skinDark * (0.16 + 1.9 * skinPass);
  `,
  tone: /* glsl */ `
    // Up close: folds round the body, old scratches, and pale growth in patches.
    float skinNear = smoothstep(26.0, 5.0, length(vViewPosition));
    float skinFold = skinNoise(vec3(skinPoint.x * 1.2, skinPoint.y * 1.2, skinPoint.z * 7.0));
    float skinPore = skinNoise(skinPoint * 19.0);
    float skinScratch = smoothstep(0.035, 0.0, abs(skinNoise(vec3(skinPoint.y * 2.4 + skinPoint.z, skinPoint.x, skinPoint.z * 0.45)) - 0.5))
      * smoothstep(0.5, 0.7, skinNoise(skinPoint * 0.6 + 4.0));
    float skinGrowth = smoothstep(0.58, 0.8, skinNoise(skinPoint * 0.8 + 11.0)) * smoothstep(0.38, 0.72, 0.6 * skinNoise(skinPoint * 9.0) + 0.4 * skinPore);
    diffuseColor.rgb *= 1.0 + skinNear * (0.55 * (skinFold - 0.5) + 0.7 * (skinPore - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.53, 0.46), 0.42 * skinScratch * skinNear + 0.45 * skinGrowth);
  `,
  shared: 'varying float skinDark; uniform float skinWave;',
});

export interface Frame {
  readonly fogScale?: number;
  readonly head: string;
  readonly normal: string;
  readonly position: string;
  /** Fragment declarations, and code that sets \`skinShine\` itself. */
  readonly shared?: string;
  readonly shine?: string;
  /** Fragment code for more colour in the skin. */
  readonly tone?: string;
}

export interface Hide {
  readonly name: string;
  readonly frame: Frame;
  /** Size of the pattern in the skin: marks to the metre. */
  readonly marks: number;
  /** How strongly it shows. */
  readonly depth?: number;
  readonly glow: ColorRepresentation;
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
    if (frame.fogScale !== undefined) {
      // The scale belongs to the whole skin. Water fog uses it directly in the fragment shader.
      shader.fragmentShader =
        `#define SEA_FOG_SCALE ${frame.fogScale.toFixed(3)}\n` + shader.fragmentShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth *= ${frame.fogScale.toFixed(3)};
        #endif`,
      );
    }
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
          diffuseColor.rgb *= 1.0 + ${depth.toFixed(3)} * (1.3 * smoothstep(0.35, 0.65, skinMark) + 0.7 * skinFine - 1.0);
          ${frame.tone ?? ''}`,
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
