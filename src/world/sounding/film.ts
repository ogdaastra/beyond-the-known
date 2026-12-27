import {
  AdditiveBlending,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  RepeatWrapping,
  RGFormat,
  type IUniform,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/** Clouds in the first channel and finer ones in the second. It repeats without a seam. */
export function grain(): DataTexture {
  const size = 128;
  const roll = (x: number, y: number, seed: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  const layer = (cells: number, seed: number) => {
    const own = Float32Array.from({ length: cells * cells }, (_, n) =>
      roll(n % cells, Math.floor(n / cells), seed),
    );
    const at = (i: number, j: number) => own[(j % cells) * cells + (i % cells)] ?? 0;
    return (u: number, v: number) => {
      const [x, y] = [u * cells, v * cells];
      const i = Math.floor(x),
        j = Math.floor(y);
      const p = ease(x - i),
        q = ease(y - j);
      return (
        (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) +
        (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
      );
    };
  };
  const clouds = [layer(6, 1), layer(13, 2), layer(28, 3)] as const;
  const fine = [layer(17, 4), layer(35, 5), layer(64, 6)] as const;
  const data = new Uint8Array(size * size * 2);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const [u, v] = [i / size, j / size];
      const n = 2 * (j * size + i);
      data[n] = 255 * (0.55 * clouds[0](u, v) + 0.3 * clouds[1](u, v) + 0.15 * clouds[2](u, v));
      data[n + 1] = 255 * (0.5 * fine[0](u, v) + 0.3 * fine[1](u, v) + 0.2 * fine[2](u, v));
    }
  const map = new DataTexture(data, size, size, RGFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return map;
}

interface Film {
  readonly name: string;
  /** Declarations for both shaders. */
  readonly head: string;
  /** Attributes and functions, and then lines that may move `transformed`, which is in the world. */
  readonly points: string;
  readonly move: string;
  /** Body of `vec4 film(vec3 at)`: light that leaves it, not yet dimmed by the water, and how much it covers. */
  readonly shade: string;
  readonly uniforms: Readonly<Record<string, IUniform>>;
  /** Light only, laid over whatever is behind it. */
  readonly added?: boolean;
  /** It is so faint that no lamp may light it: that falls on only as much of it as there is. */
  readonly shines?: boolean;
  /** Metres within which it thins out in front of the eye. */
  readonly near?: number;
  readonly solid?: boolean;
}

/**
 * Something thin with a look of its own: falling sand, embers, the skin of the brine. The water
 * treats it as it does everything else, so it is lit by the same lamps and lost in the same haze.
 */
export function film({
  name,
  head,
  points,
  move,
  shade,
  uniforms,
  added = false,
  shines = false,
  near = 1.5,
  solid = false,
}: Film): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    transparent: !solid,
    depthWrite: solid,
    side: DoubleSide,
    forceSinglePass: true,
    ...(added && { blending: AdditiveBlending }),
  });
  material.name = name;
  // Its own program: the renderer tells two of these apart by what is defined in them.
  material.defines = {
    [`BTK_${name.toUpperCase().replaceAll('-', '_')}`]: '',
    ...(shines && { SEA_COVERS: '' }),
  };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${head}\n${points}\nvoid main() {`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${head}\nvec4 film(vec3 at) {\n${shade}\n}\nvoid main() {`)
      .replace(
        '#include <opaque_fragment>',
        `vec4 shown = film(seaPosition);
        ${solid ? '' : `shown.a *= smoothstep(0.15, ${near.toFixed(2)}, distance(seaPosition, cameraPosition));`}
        if (shown.a <= 0.002) discard;
        outgoingLight = shown.rgb;
        ${shines ? 'diffuseColor.rgb = vec3(0.0);' : ''}
        diffuseColor.a = shown.a;
        #include <opaque_fragment>`,
      );
  };
  return material;
}
