import {
  AdditiveBlending,
  MathUtils,
  ShaderChunk,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import type { Lack } from './audit';
import type { Vec3, WaterSurface } from '../contracts';
import { causticMap } from './caustics';
import { createDiveLight, lamp } from './dive-light';
import { createRooms, roomUniforms } from './deep-rooms';
import { FAINT, glowLeft, HUES, seaLoss, seaOptics, seaWater } from './sea-optics';
import type { Waves, Well } from '../core';
import { createWaveUniforms, seaWaves } from './sea-waves';
import { waterTable } from './water-table';

// Bound the cost of the optional floor treatment. All rectangles still get a
// surface, fog and immersion, even in a world with more than eight footprints.
const LIMIT = 8;

/**
 * The same water with fewer rectangles: one that carries on where the one before it ends, at the same
 * level, is the same piece. Every point in the sea is looked up among them.
 */
export function joined(surfaces: readonly WaterSurface[]): readonly WaterSurface[] {
  return surfaces.reduce<WaterSurface[]>((all, next) => {
    const last = all.at(-1);
    const goesOn =
      last?.surfaceY === next.surfaceY &&
      ([0, 1] as const).some((side) => {
        const other = side ? 0 : 1;
        return (
          last.min[side] === next.min[side] &&
          last.max[side] === next.max[side] &&
          (last.max[other] === next.min[other] || last.min[other] === next.max[other])
        );
      });
    if (!goesOn) return [...all, next];
    const [min, max] = [
      [Math.min(last.min[0], next.min[0]), Math.min(last.min[1], next.min[1])],
      [Math.max(last.max[0], next.max[0]), Math.max(last.max[1], next.max[1])],
    ] as const;
    return [...all.slice(0, -1), { ...last, min, max }];
  }, []);
}

const seaFind = `
  ${seaWaves}
  // The first rectangle is a high lake. Most dry land is lower than it, but higher than
  // every other surface. Keep that common case out of the loop, preserving overlap order.
  bool seaContains(vec4 rect, vec2 p) {
    return all(greaterThanEqual(p, rect.xy)) && all(lessThan(p, rect.zw));
  }
  // Where the sea stands open: the middle of it, how wide, and how far down. See \`Well\`.
  uniform vec4 seaWell;
  // Where the lowered surface is over a point, from the usual level.
  float seaSunkTo(vec2 p) {
    p -= seaWell.xy;
    return dot(p, p) / seaWell.z - seaWell.w;
  }
  // How far it is along a ray from within the well to the water round it.
  float seaWellEnd(vec3 from, vec3 ray) {
    vec2 q = from.xz - seaWell.xy;
    float a = max(1e-5, dot(ray.xz, ray.xz));
    float b = dot(q, ray.xz) - 0.5 * seaWell.z * ray.y;
    float c = min(0.0, dot(q, q) - seaWell.z * (from.y + seaWell.w));
    return (sqrt(max(0.0, b * b - a * c)) - b) / a;
  }
  float seaDepthAt(vec3 p) {
    if (seaWell.z > 0.0 && p.y < 0.0) {
      float sunk = seaSunkTo(p.xz);
      if (sunk < 0.0) return max(0.0, sunk - p.y);
    }
    // Only what is close to the level of the open sea can come out of it, or go under. Further down
    // it makes less and less of a difference.
    if (seaRough > 0.0 && p.y < 2.8 && p.y > -5.0) p.y -= seaRise(p.xz) * smoothstep(-5.0, -2.0, p.y);
    if (p.y >= seaTop || seaCount == 0) return 0.0;
    if (p.y < seaLevel[0] && seaContains(seaBounds[0], p.xz)) return seaLevel[0] - p.y;
    if (p.y >= seaRestTop) return 0.0;
    for (int i = 1; i < ${LIMIT}; i++) {
      if (i >= seaCount) break;
      if (p.y < seaLevel[i] && seaContains(seaBounds[i], p.xz)) return seaLevel[i] - p.y;
    }
    return 0.0;
  }
`;

const declarations = `
  varying vec3 seaPosition;
  #ifndef SEA_FOG_SCALE
    #define SEA_FOG_SCALE 1.0
  #endif
  uniform vec4 seaBounds[${LIMIT}];
  uniform float seaLevel[${LIMIT}];
  uniform int seaCount;
  uniform float seaTop, seaRestTop, seaTime, seaEyeDepth;
  uniform float seaWindow; // How steeply up an eye under water has to look to see out of it. 0 if unknown.
  uniform bool seaDetail;
  uniform vec3 seaShade[3];
  uniform vec4 seaBands; // Which way the ripples of light run, how strong, and seconds. Hardly ever on.
  uniform vec2 seaShadeSize; // Half the width, then how dark. 0 when nothing is passing.
  float seaBeside(vec2 p, vec2 a, vec2 b) {
    vec2 run = b - a;
    return distance(p, a + run * clamp(dot(p - a, run) / max(0.01, dot(run, run)), 0.0, 1.0));
  }
  ${seaFind}
  ${seaOptics}
`;

const light = `
  #if defined(LAMBERT) || defined(STANDARD)
    if (seaBands.z > 0.0) {
      // With only a splinter of the sun left the air itself throws a pattern, as water does on its bed.
      vec2 band = seaPosition.xz;
      float along = dot(band, seaBands.xy), across = dot(band, vec2(-seaBands.y, seaBands.x));
      float bent = along * 11.0 + 1.9 * sin(across * 0.83 + seaBands.w * 0.9) + 1.2 * sin(across * 2.1 - along * 0.7);
      float wave = sin(bent + seaBands.w * 8.0) * (0.6 + 0.4 * sin(along * 1.7 - across * 0.6 + seaBands.w * 1.3));
      outgoingLight *= 1.0 + seaBands.z * wave * (1.0 - smoothstep(0.5, 2.4, fwidth(bent)))
        * smoothstep(0.35, 0.9, dot(normal, viewMatrix[1].xyz));
    }
  #endif
  float seaOver = seaDepthAt(seaPosition);
  if (seaOver > 0.0) {
    float depth = seaOver;
    // Daylight has come down through all of the water above, and lost its red on the way. A
    // lamp has not, so whatever it falls on has its own colours back.
    vec3 carried = vec3(0.0);
    float facing = 1.0, upward = 1.0;
    #if defined(LAMBERT) || defined(STANDARD)
      vec3 seaUp = normal * mat3(viewMatrix);
      facing = smoothstep(-0.1, 0.75, dot(seaUp, -seaBeam));
      upward = 0.55 + 0.45 * seaUp.y;
      IncidentLight carriedLight;
      #ifdef SKY_KNOWN
        carried = skyLamp;
      #elif NUM_SPOT_LIGHTS > 0
        for (int k = 0; k < NUM_SPOT_LIGHTS; k++) {
          getSpotLightInfo(spotLights[k], -vViewPosition, carriedLight);
          carried += saturate(dot(normal, carriedLight.direction)) * carriedLight.color;
        }
      #endif
      #if NUM_POINT_LIGHTS > 0
        for (int k = 0; k < NUM_POINT_LIGHTS; k++) {
          getPointLightInfo(pointLights[k], -vViewPosition, carriedLight);
          carried += saturate(dot(normal, carriedLight.direction)) * carriedLight.color;
        }
      #endif
      carried = min(outgoingLight, carried * BRDF_Lambert(diffuseColor.rgb));
    #endif
    vec3 day = outgoingLight - carried;
    // What has lamps of its own on it keeps their light as well, however deep it goes.
    vec3 own = vec3(0.0);
    #ifdef SEA_OWN_LAMPS
      own = totalEmissiveRadiance;
      day -= own;
    #endif
    float column = seaColumn(depth);
    vec4 left = seaRow(column, SEA_ROW_LEFT), spread = seaRow(column, SEA_ROW_SPREAD);
    day *= left.rgb;
    // Under rock there is less of all of it.
    float roofed = 1.0, shaded = 1.0;
    #ifdef SKY_KNOWN
      roofed = (0.1 + 0.9 * skyOpen) * skyFound;
      shaded = skyKey;
    #endif
    day += diffuseColor.rgb * vec3(0.06, 0.28, 0.34) * seaTint * upward * seaSun * roofed * spread.x;
    #if defined(LAMBERT) || defined(STANDARD)
      // An eye that has come this far down makes out shapes. At the very bottom a little warm
      // light comes up out of the floor.
      float roomed = seaRoomed(depth);
      day += (0.12 + 0.88 * diffuseColor.rgb) * vec3(0.045, 0.13, 0.17) * (0.62 + 0.38 * seaUp.y) * spread.y * (1.0 - roomed);
      day += diffuseColor.rgb * vec3(1.25, 1.08, 0.58) * spread.z
        * (0.62 - 0.38 * seaUp.y) * (1.0 - roomed);
      #ifdef SKY_KNOWN
        // In a cave the eye opens wider still. It is enough for shapes and for the way out, but not
        // for colours, and each side of a rock is a little different. The land does not know its
        // sky below 70 m; there the light of the halls takes over.
        if (skyOpen < 0.3) day += (0.06 + 0.94 * diffuseColor.rgb) * vec3(0.064, 0.19, 0.215) * (1.0 - roomed)
          * (0.6 + 0.3 * seaUp.y + 0.35 * dot(seaUp, vec3(0.6, 0.0, 0.8))) * spread.w
          * (1.0 - smoothstep(0.02, 0.3, skyOpen)) * skyFound;
      #endif
      day *= 1.0 - seaNight;
      // What shines in a hall lights the rock round it.
      if (seaGlowCount > 0)
        day += (2.5 * (1.0 - roomed) * (0.05 + 0.95 * diffuseColor.rgb) + roomed * (0.03 + 0.97 * diffuseColor.rgb))
          * seaGlowOn(seaPosition, seaUp, 0.3);
      // Under that floor every depth has a light of its own.
      if (roomed > 0.0) {
        day += roomed * (0.03 + 0.97 * diffuseColor.rgb) * seaRoomBare(seaPosition, seaUp, depth);
        #ifdef BTK_LAND
          own += roomed * seaRockOwn(seaPosition, seaUp, depth);
        #endif
      }
    #endif
    if (deepZone > 0.0)
      day *= mix(vec3(1.0), vec3(0.62, 0.74, 0.96), deepZone * smoothstep(14.0, 30.0, depth));
    float direct = seaDirect * left.a * facing * shaded;
    if (seaDetail && direct > 0.01 && distance(seaPosition, cameraPosition) < 80.0)
      day *= mix(vec3(1.0), seaCaustic(seaPosition, depth, seaTime), min(0.85, 0.9 * direct));
    float under = seaShade[1].y - 2.6 - seaPosition.y;
    if (seaShadeSize.y > 0.0 && under > 0.0) {
      vec2 p = seaPosition.xz;
      float beside = min(seaBeside(p, seaShade[0].xz, seaShade[1].xz),
        seaBeside(p, seaShade[1].xz, seaShade[2].xz));
      // The further it falls, the softer it lands.
      day *= 1.0 - seaShadeSize.y * (1.0 - smoothstep(
        seaShadeSize.x * 0.5, seaShadeSize.x + 0.5 + 0.3 * under, beside));
    }
    // An eye that is used to the dark finds the same lamp far brighter.
    float used = smoothstep(3.0, 20.0, depth) * (1.0 - seaBright);
    carried *= 1.0 + 1.9 * used;
    // In bright water it is the other way round, or pale ground close to it would lose its grain.
    if (seaBright > 0.0) {
      vec3 off = seaPosition - cameraPosition;
      float far2 = dot(off, off);
      carried *= mix(1.0, 0.6 * far2 / (far2 + 36.0), seaBright);
    }
    outgoingLight = day + carried + own * (1.0 + 2.8 * used);
  } else if (seaWell.z > 0.0 && seaPosition.y < 0.0 && seaSunkTo(seaPosition.xz) < 0.0) {
    // On the floor of the well. What light does not come in at the top has been through its walls.
    vec3 toSun = -seaBeam;
    float up = seaPosition.y + toSun.y * seaWellEnd(seaPosition, toSun);
    float wall = max(0.0, -up / max(0.2, toSun.y));
    float inWater = 1.0 - exp(-0.6 * wall);
    vec3 through = exp(-min(wall, 26.0) * vec3(0.085, 0.022, 0.024));
    vec3 web = vec3(1.0);
    if (seaDetail && inWater > 0.01) web = 0.62 + 0.42 * seaCaustic(seaPosition, 2.0 + 0.15 * wall, seaTime * 1.4);
    #if defined(LAMBERT) || defined(STANDARD)
      float sees = 0.5 + 0.5 * (normal * mat3(viewMatrix)).y;
    #else
      float sees = 1.0;
    #endif
    outgoingLight *= mix(vec3(1.0), through * mix(vec3(1.0), web, seaDirect), inWater);
    // The water all round is a lamp of its own.
    outgoingLight += diffuseColor.rgb * seaOpenHue(1.0 - 0.45 * seaPosition.y) * 0.55 * seaSun * sees
      * smoothstep(0.0, 6.0, -seaPosition.y);
    #if defined(LAMBERT) || defined(STANDARD)
      // Everything on it is dripping wet, and mirrors the wall behind it.
      float slant = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      outgoingLight += seaOpenHue(1.0 - 0.3 * seaPosition.y) * seaSun * (0.02 + 0.34 * slant * slant * slant * slant) * smoothstep(0.0, 1.5, -seaPosition.y);
    #endif
  }
  #include <opaque_fragment>
`;

const seen = `
  {
  // The water on the way to the eye, and how deep the eye's end of it is. It is only looked through in
  // one place: this is a long sum, and drivers take their time to build it.
  vec3 waterOffset = seaPosition - cameraPosition;
  float path = length(waterOffset);
  vec3 seaRay = waterOffset / max(path, 0.001);
  float over = seaPosition.y - cameraPosition.y - seaEyeDepth;
  float wet = 0.0, from = seaEyeDepth;
  bool inWell = false;
  if (seaEyeDepth > 0.0) {
    // What stands above the surface is only behind the water below it.
    wet = path * (over > 0.0 ? seaEyeDepth / (seaEyeDepth + over) : 1.0);
    #ifdef SKY_KNOWN
      // The water takes its colour on the screen, where half of the light is far more than half as bright.
      seaFound = sqrt(skyFound);
    #endif
  } else if (seaWell.z > 0.0 && seaSunkTo(cameraPosition.xz) < cameraPosition.y && cameraPosition.y < 0.0) {
    // From inside the well, everything past its walls stands in the water.
    inWell = true;
    float dryTo = seaWellEnd(cameraPosition, seaRay);
    from = -cameraPosition.y - seaRay.y * dryTo;
    wet = from < 0.0 ? 0.0
      : max(0.0, min(path, seaRay.y > 0.001 ? -cameraPosition.y / seaRay.y : path) - dryTo);
  }
  if (wet > 0.0) {
    #ifdef SEA_ADDED
      gl_FragColor.rgb *= exp(-seaEyeLoss * wet * SEA_FOG_SCALE);
    #else
      gl_FragColor.rgb = seaSee(gl_FragColor.rgb, seaRay, wet * SEA_FOG_SCALE, from);
    #endif
  }
  if (seaEyeDepth > 0.0) {
    #ifdef SEA_COVERS
      vec3 unlit = gl_FragColor.rgb;
    #endif
    ${lamp}
    if(stageLight.x + stageLight.y > 0.0 && path < 28.0){
      float radius = distance(seaPosition, localLight.xyz);
      float crest = 1.0 - smoothstep(0.0, 2.8, abs(radius - stageLight.z));
      float reach = (1.0 - smoothstep(10.0,28.0,path))
        * (1.0 - smoothstep(12.0,28.0,radius));
      // The travelling wash settles into quiet reflected light.
      vec3 stone = sqrt(clamp(diffuseColor.rgb, 0.0, 1.0));
      vec3 headroom = max(vec3(0.0), 0.97 - gl_FragColor.rgb);
      gl_FragColor.rgb += headroom * reach * (0.10 + 0.8 * stone)
        * (vec3(0.18,0.46,0.39) * stageLight.x
        + vec3(0.93,0.62,0.19) * stageLight.y * (0.24 + crest));
    }
    #ifdef SEA_COVERS
      // A lamp only falls on as much of this as there is.
      gl_FragColor.rgb = mix(unlit, gl_FragColor.rgb, gl_FragColor.a);
    #endif
    #ifdef SEA_THROUGH
      // A stream may run from the land into the sea. The surface has been drawn before it, and is a
      // mirror in front of the part of it that is still up in the air.
      if (over > 0.3 && over + seaEyeDepth < seaWindow * length(waterOffset.xz)) gl_FragColor = vec4(0.0);
    #endif
  } else {
    if (!inWell && seaOver > 0.0) {
      // Looking down through the surface, only the part of the way that is under it.
      float over = max(0.05, cameraPosition.y - seaPosition.y - seaOver);
      float wet = distance(seaPosition, cameraPosition) * seaOver / (over + seaOver);
      vec3 left = exp(-seaClear * wet);
      gl_FragColor.rgb *= left;
      #ifndef SEA_ADDED
        gl_FragColor.rgb += seaOpenHue(0.7 * seaOver + 0.12 * wet) * 0.92 * seaSun * (1.0 - left);
      #endif
    }
    // Past that wall there is no air that could be hazy.
    if (wet <= 0.0) {
      #include <fog_fragment>
    }
  }
  }
`;

export function createSeaLight() {
  const dive = createDiveLight();
  let web: Texture | undefined;
  let table: Texture | undefined;
  const lamps = roomUniforms();
  const rooms = createRooms(lamps);
  const waves = createWaveUniforms();
  const uniforms = {
    ...dive.uniforms,
    ...lamps,
    ...waves.uniforms,
    seaWell: { value: new Vector4() },
    seaBounds: { value: Array.from({ length: LIMIT }, () => new Vector4()) },
    seaLevel: { value: new Float32Array(LIMIT) },
    seaTop: { value: -1e6 },
    seaRestTop: { value: -1e6 },
    seaCount: { value: 0 },
    seaTime: { value: 0 },
    seaEyeDepth: { value: 0 },
    seaWindow: { value: 0 },
    seaEyeLoss: { value: seaLoss(0, 0, new Vector3()) },
    seaShaftPower: { value: 0 },
    seaGlarePower: { value: 0 },
    /** How much of its light the lamp in use throws back from what is close by. 0 with none lit. */
    seaLampNear: { value: 0 },
    /** 0 with the eye beside the lamp, and 1 from where the whole beam can be seen. */
    seaGlareAside: { value: 0 },
    seaDetail: { value: true },
    seaShade: { value: [new Vector3(), new Vector3(), new Vector3()] },
    seaShadeSize: { value: new Vector2() },
    seaBands: { value: new Vector4(1, 0, 0, 0) },
    seaWeb: { value: null as Texture | null },
    /** What the water does to light at each depth. */
    seaTable: { value: null as Texture | null },
    seaBeam: { value: new Vector3(-0.3, -0.9, 0.3).normalize() },
    /** Sunlight that arrives as a beam, after cloud and the hour. The rest is a glow. */
    seaDirect: { value: 1 },
    /** Light on the way along every line of sight, and the size of one pixel of the picture. */
    seaCurtains: { value: null as Texture | null },
    seaCurtainPixels: { value: new Vector2() },
    seaLampPower: { value: 0 },
    seaLampAt: { value: new Vector4() },
    seaLampAlong: { value: new Vector4(0, 0, -1, 0.9) },
  };
  /** Drawn for the first shader that asks. */
  function weave() {
    web ??= causticMap();
    uniforms.seaWeb.value = web;
    table ??= waterTable(HUES);
    uniforms.seaTable.value = table;
  }
  let putBack: (() => void) | null = null;
  /** How many steps the graphics card takes to read the web, without sending it all over again. */
  function readWith(renderer: WebGLRenderer, steps: number) {
    const gl = renderer.getContext();
    const finer = gl.getExtension('EXT_texture_filter_anisotropic');
    const { __webglTexture: on } = renderer.properties.get(web) as {
      __webglTexture?: WebGLTexture;
    };
    if (!finer || !on) return;
    renderer.state.bindTexture(gl.TEXTURE_2D, on);
    gl.texParameterf(gl.TEXTURE_2D, finer.TEXTURE_MAX_ANISOTROPY_EXT, steps);
  }
  /** Light that the weather in the water takes from every metre, on top of the water itself. */
  const murk = new Vector3();
  return {
    uniforms,
    dive,
    rooms,
    /** Take over where the waves have got to. */
    follow: (next: Waves) => {
      waves.follow(next);
    },
    murk,
    weave,
    /** Where the sea stands open, or nowhere. */
    part(well: Well | null) {
      if (well?.open) uniforms.seaWell.value.set(well.x, well.z, well.wide, well.foot);
      else uniforms.seaWell.value.set(0, 0, 0, 0);
    },
    /** Turn the sun's rays as the surface does. A low sun still shines well down into the water. */
    aim(sun: Vector3, direct: number) {
      const across = Math.hypot(sun.x, sun.z);
      const slant = Math.min(0.72, across / 1.333);
      const turn = across > 1e-4 ? slant / across : 0;
      uniforms.seaBeam.value
        .set(-sun.x * turn, -Math.sqrt(1 - slant * slant), -sun.z * turn)
        .normalize();
      uniforms.seaDirect.value = direct;
    },
    /** Whether any of the light that stands in the water is bright enough here to be drawn. */
    shafts() {
      const stage = uniforms.stageLight.value;
      return uniforms.seaShaftPower.value > FAINT || stage.x + stage.y > 0;
    },
    /** Leaves something out for one frame, to see how long it takes. Null puts it back. */
    spare(renderer: WebGLRenderer, lack: Lack | null) {
      const { seaDetail, seaShaftPower } = uniforms;
      if (lack?.web === 'gone') {
        const before = seaDetail.value;
        seaDetail.value = false;
        putBack = () => (seaDetail.value = before);
      } else if (typeof lack?.web === 'number') {
        readWith(renderer, lack.web);
        putBack = () => {
          if (web) readWith(renderer, web.anisotropy);
        };
      } else if (lack?.shafts === false) {
        // It is worked out again before the next frame.
        seaShaftPower.value = 0;
      } else {
        putBack?.();
        putBack = null;
      }
    },
    /** Shuts the light out of all the water there is, from 0 to 1. */
    shroud(share: number) {
      rooms.shroud(share);
    },
    /** The shadow of one long body on the bed below it. */
    shade(spine: readonly [Vec3, Vec3, Vec3] | null, half: number, depth: number) {
      uniforms.seaShadeSize.value.set(half, spine ? depth : 0);
      spine?.forEach((point, i) => uniforms.seaShade.value[i]?.fromArray(point));
    },
    /**
     * How deep the eye is. Reports come in whole metres, so prefer the surface right above it, which
     * waves have lifted by so much. `sees` is for the lights in the water.
     */
    settle(
      { x, y, z }: Vector3,
      reported: number,
      lifted = 0,
      sees?: (at: Vec3, radius: number) => boolean,
    ) {
      let depth = reported;
      for (let i = 0; reported > 0 && i < uniforms.seaCount.value; i++) {
        const rect = uniforms.seaBounds.value[i];
        const over = (uniforms.seaLevel.value[i] ?? 0) + lifted - y;
        if (!rect || over <= 0 || x < rect.x || z < rect.y || x >= rect.z || z >= rect.w) continue;
        depth = Math.max(0.01, over);
        break;
      }
      uniforms.seaEyeDepth.value = depth;
      rooms.settle({ x, y, z }, depth, sees, ({ colour }, metres) =>
        glowLeft(colour, metres, depth, uniforms.seaSun.value, uniforms.seaEyeLoss.value),
      );
      // The sky, the sea surface and every object seen through water share this eye.
      // Only the direction and length of a ray need to be evaluated per fragment.
      const { deepZone, localLight, seaSun, seaLampPower, seaLampAt } = uniforms;
      const { lerp, smoothstep } = MathUtils;
      // From inside the well the water is looked at as well, and it is that of its own depth.
      const well = uniforms.seaWell.value;
      const dry = well.z > 0 && depth === 0 ? Math.max(0, -y) : 0;
      rooms
        .clear(seaLoss(depth + dry, deepZone.value, uniforms.seaEyeLoss.value, rooms.past()))
        .add(murk);
      let strength = smoothstep(depth, 0, 1.5) * Math.exp(-0.04 * depth);
      if (deepZone.value > 0 && strength > 0) {
        const light = localLight.value;
        const distance = Math.hypot(x - light.x, y - light.y, z - light.z);
        const response = light.w * (1 - smoothstep(distance, 3, 18));
        strength *= lerp(
          1,
          lerp(1.1, 0.6, smoothstep(depth, 14, 28)) + 0.66 * response,
          deepZone.value,
        );
      }
      uniforms.seaShaftPower.value = strength;
      const hour = seaSun.value + (1 - seaSun.value) * 0.6 * Math.min(1, depth / 40);
      uniforms.seaGlarePower.value =
        Math.min(1.6, seaLampPower.value) * (1 - 0.85 * hour * Math.exp(-0.07 * depth));
      // A lamp for one swimmer is enough for all of it.
      uniforms.seaLampNear.value = Math.min(1, 1.2 * seaLampPower.value);
      const lamp = seaLampAt.value;
      uniforms.seaGlareAside.value = smoothstep(
        Math.hypot(x - lamp.x, y - lamp.y, z - lamp.z),
        5,
        14,
      );
    },
    replace(surfaces: readonly WaterSurface[]) {
      const whole = joined(surfaces).slice(0, LIMIT);
      uniforms.seaCount.value = whole.length;
      uniforms.seaTop.value = uniforms.seaRestTop.value = -1e6;
      whole.forEach(({ min, max, surfaceY }, i) => {
        uniforms.seaBounds.value[i]?.set(min[0], min[1], max[0], max[1]);
        uniforms.seaLevel.value[i] = surfaceY;
        uniforms.seaTop.value = Math.max(uniforms.seaTop.value, surfaceY);
        if (i > 0) uniforms.seaRestTop.value = Math.max(uniforms.seaRestTop.value, surfaceY);
      });
    },
    install(shader: WebGLProgramParametersWithUniforms, material?: Material) {
      if (!shader.fragmentShader.includes('#include <opaque_fragment>')) return;
      weave();
      Object.assign(shader.uniforms, uniforms);
      // mvPosition already includes skinning, batching and instancing.
      shader.vertexShader =
        'varying vec3 seaPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          seaPosition = cameraPosition + mvPosition.xyz * mat3(viewMatrix);`,
        );
      shader.fragmentShader =
        declarations +
        // Light that is added to the picture is dimmed by the water, but brings no haze of its own.
        (material?.blending === AdditiveBlending ? '#define SEA_ADDED\n' : '') +
        (material?.transparent ? '#define SEA_THROUGH\n' : '') +
        shader.fragmentShader
          .replace('#include <opaque_fragment>', light)
          .replace('#include <fog_fragment>', seen);
    },
    dispose() {
      web?.dispose();
      table?.dispose();
      waves.dispose();
      dive.dispose();
    },
  };
}

/**
 * For what has a shader of its own and may lie under water, such as a cloud of silt. Seen from above
 * the surface it has the water over it, as the bed does. From under the water nothing changes.
 * Its material sets
 * `userData.inSea`, includes `<sea_from_above>` and calls `seaSunk` with a place in the world.
 */
(ShaderChunk as Record<string, string>)['sea_from_above'] = `
  uniform vec4 seaBounds[${LIMIT}];
  uniform float seaLevel[${LIMIT}];
  uniform int seaCount;
  uniform float seaTop, seaRestTop, seaEyeDepth;
  ${seaWater}
  ${seaFind}
  // The colour that is left, and how much of it still shows.
  vec4 seaSunk(vec3 colour, vec3 at) {
    if (seaEyeDepth > 0.0) return vec4(colour, 1.0);
    float deep = seaDepthAt(at);
    if (deep <= 0.0) return vec4(colour, 1.0);
    float path = distance(at, cameraPosition);
    float rise = max(0.05, cameraPosition.y - at.y - deep);
    float wet = path * deep / (rise + deep);
    vec3 left = exp(-seaClear * wet);
    colour = colour * left + seaOpenHue(0.7 * deep + 0.12 * wet) * 0.92 * seaSun * (1.0 - left);
    // The surface mirrors the sky at a low angle, and a long way down is lost in the water.
    float facing = max(0.03, (cameraPosition.y - at.y) / max(path, 0.001));
    float shows = (0.98 - 0.98 * pow(1.0 - facing, 5.0)) * (1.0 - smoothstep(14.0, 62.0, wet));
    return vec4(colour, shows);
  }
`;

/**
 * All of the water, for what has a shader of its own and stands in it with whoever looks at it. Its
 * material sets `userData.inSea` and includes `<sea_optics>`. `seaSee` puts the water in front of a
 * colour, and `seaVeil` is the water that way. Both speak in the colours of the screen.
 */
(ShaderChunk as Record<string, string>)['sea_optics'] = `
  uniform float seaEyeDepth, seaTime;
  uniform bool seaDetail;
  ${seaOptics}
`;
