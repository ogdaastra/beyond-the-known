import {
  Data3DTexture,
  LinearFilter,
  RedFormat,
  ShaderChunk,
  UnsignedByteType,
  Vector3,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Vec3 } from '../contracts';

/** A chart of how much of the sky can be seen from every few metres of the air. */
export interface AirChart {
  readonly url: string;
  readonly min: Vec3;
  readonly size: Vec3;
  readonly pitch: number;
}

/** Daylight that still finds its way into the deepest cave, so that it is never quite black. */
const LEAST = 0.09;

// The survey lamp stays in the scene when switched off. Skip the entire spot calculation
// then, and keep the unshadowed irradiance for the sea instead of tracing the lamp twice.
// Keep the guard inside Three's unrolled loop, one uniform branch per light.
const lights = ShaderChunk.lights_fragment_begin
  .replace(
    /(spotLight = spotLights\[ i \];)([\s\S]*?)(\s*}\s*#pragma unroll_loop_end)/,
    '$1\nif (spotLight.color != vec3(0.0)) {$2\n}$3',
  )
  .replace(
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    `getSpotLightInfo( spotLight, geometryPosition, directLight );
    skyLamp += saturate(dot(normal, directLight.direction)) * directLight.color;`,
  )
  .replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
		if ( keyFrom.w > 0.0 ) {
			vec3 keyWay = ( viewMatrix * vec4( keyFrom.xyz, 1.0 ) ).xyz - geometryPosition;
			float keyFar = length( keyWay );
			directLight.direction = keyWay / keyFar;
			directLight.color *= 1.0 / ( 0.3 + keyFar * keyFar / ( keyFrom.w * keyFrom.w ) );
		}
		directLight.color *= skyKey;`,
  )
  .replace(
    'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );',
    // Light that has bounced about among the rocks comes from every side, not only from above.
    `irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ],
			normalize( geometryNormal + viewMatrix[1].xyz * 1.5 * ( 1.0 - skyOpen ) ) ) * skyFill;`,
  );

/**
 * Keeps the daylight out of caves. The land knows how open each part of it is, and everything else
 * looks itself up in the chart.
 */
export function createOpenSky() {
  const blank = new Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  blank.format = RedFormat;
  blank.unpackAlignment = 1;
  blank.needsUpdate = true;
  const uniforms = {
    airChart: { value: blank },
    airFrom: { value: new Vector3() },
    airSpan: { value: new Vector3(1, 1, 1) },
    /** Where the strongest light hangs, if that is a place and no sun, and how far it reaches. */
    keyFrom: { value: new Vector4(0, 0, 0, 0) },
    /** The part of the light in a cave that the eye makes out, until it is used to the dark. */
    skySeen: { value: 1 },
  };
  interface Loaded {
    readonly values: Uint8Array<ArrayBuffer>;
    readonly chart: AirChart;
    readonly texture: Data3DTexture;
  }
  /** One for the open land, and one for what lies under it. */
  const loaded: { over?: Loaded; under?: Loaded } = {};
  let level: 'over' | 'under' = 'over';
  function show() {
    const { chart, texture } = loaded[level] ?? {};
    if (!chart || !texture) return;
    const [w, h, d] = chart.size;
    uniforms.airChart.value = texture;
    uniforms.airFrom.value.set(...chart.min);
    uniforms.airSpan.value.set(w * chart.pitch, h * chart.pitch, d * chart.pitch);
  }
  return {
    uniforms,
    /** Go by the chart of this level from now on. */
    choose(next: 'over' | 'under') {
      level = next;
      show();
    },
    async load(next: AirChart, into: 'over' | 'under' = 'over') {
      const response = await fetch(next.url);
      if (!response.ok || !response.body) throw new Error('No chart of the open air');
      const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
      const bytes = new Uint8Array(await new Response(plain).arrayBuffer());
      const [w, h, d] = next.size;
      if (bytes.length !== w * h * d) throw new Error('Unexpected chart of the open air');
      const texture = new Data3DTexture(bytes, w, d, h);
      texture.format = RedFormat;
      texture.type = UnsignedByteType;
      texture.minFilter = texture.magFilter = LinearFilter;
      texture.unpackAlignment = 1;
      texture.needsUpdate = true;
      loaded[into] = { values: bytes, chart: next, texture };
      show();
    },
    /** How much of the sky can be seen from here, from 0 to 1. */
    at(x: number, y: number, z: number): number {
      const { values, chart } = loaded[level] ?? {};
      if (!values || !chart) return 1;
      const { min, size, pitch } = chart;
      const cell = (v: number, axis: 0 | 1 | 2) =>
        Math.min(size[axis] - 1, Math.max(0, Math.floor((v - min[axis]) / pitch)));
      return (values[(cell(y, 1) * size[2] + cell(z, 2)) * size[0] + cell(x, 0)] ?? 255) / 255;
    },
    install(material: Material, shader: WebGLProgramParametersWithUniforms) {
      if (!shader.fragmentShader.includes('#include <lights_fragment_begin>')) return;
      const land = !!material.defines && 'BTK_LAND' in material.defines;
      shader.uniforms['keyFrom'] = uniforms.keyFrom;
      shader.uniforms['skySeen'] = uniforms.skySeen;
      if (!land) {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader =
          `precision highp sampler3D;
          uniform sampler3D airChart;
          uniform vec3 airFrom, airSpan;
          varying float skyOpen;
          ` +
          shader.vertexShader.replace(
            '#include <fog_vertex>',
            `#include <fog_vertex>
            vec3 airAt = (seaPosition - airFrom) / airSpan;
            skyOpen = textureLod(airChart, airAt.xzy, 0.0).r;`,
          );
      }
      shader.fragmentShader =
        `uniform vec4 keyFrom;\nuniform float skySeen;\n${land ? '' : 'varying float skyOpen;\n'}` +
        shader.fragmentShader.replace(
          '#include <lights_fragment_begin>',
          `#define SKY_KNOWN
          ${land ? 'float skyOpen = vColor.a;' : ''}
          vec3 skyLamp = vec3(0.0);
          float skyFound = mix(skySeen, 1.0, smoothstep(0.02, 0.4, skyOpen));
          float skyFill = mix(${LEAST}, 1.0, pow(skyOpen, 0.62)) * skyFound;
          float skyKey = smoothstep(0.16, 0.62, skyOpen);
          ${lights}`,
        );
    },
    dispose() {
      loaded.over?.texture.dispose();
      loaded.under?.texture.dispose();
      blank.dispose();
    },
  };
}
export type OpenSky = ReturnType<typeof createOpenSky>;
