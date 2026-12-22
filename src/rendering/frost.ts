import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  BufferGeometry,
  Mesh,
  ShaderMaterial,
  type Object3D,
} from 'three';

/** Half the clear opening in the middle of the view, where nothing is ever drawn. */
const CLEAR = 0.42;

/** Ice, breath and strain around the edge of the glass. The middle always stays clear. */
export function createFrost(add: (object: Object3D) => void) {
  const c = CLEAR;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -c, -c, 0, c, -c, 0, c, c, 0, -c, c, 0],
      3,
    ),
  );
  geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const uniforms = {
    ice: { value: 0 },
    fog: { value: 0 },
    harm: { value: 0 },
    aspect: { value: 16 / 9 },
    light: { value: new Color() },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform float ice, fog, harm, aspect;
      uniform vec3 light;
      varying vec2 at;
      vec2 hash(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }
      // Distance to the nearest edge between cells: long straight needles, as frost grows.
      float needles(vec2 p) {
        vec2 cell = floor(p), f = fract(p);
        float a = 8.0, b = 8.0;
        for (int y = -1; y <= 1; y++)
          for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 r = g + hash(cell + g) - f;
            float d = dot(r, r);
            if (d < a) { b = a; a = d; } else if (d < b) b = d;
          }
        return sqrt(b) - sqrt(a);
      }
      void main() {
        vec2 p = vec2(at.x * aspect, at.y);
        // How far in from the nearest edge of the window, rounded at the corners.
        vec2 q = abs(at);
        float edge = pow(pow(q.x, 5.0) + pow(q.y, 5.0), 0.2);
        float ragged = 0.0, needle = 0.0;
        if (ice > 0.0) {
          vec2 along = p * mat2(0.8, -0.6, 0.6, 0.8);
          needle = 1.0 - smoothstep(0.0, 0.16, needles(along * vec2(5.0, 13.0)));
          float fine = 1.0 - smoothstep(0.0, 0.2, needles(along.yx * vec2(9.0, 23.0) + 7.0));
          needle = max(needle, 0.6 * fine);
          ragged = 0.10 * needle + 0.05 * hash(floor(p * 90.0)).x;
        }
        float reach = mix(1.16, 0.66, ice);
        float crust = ice > 0.0 ? smoothstep(reach, reach + 0.34, edge + ragged) : 0.0;
        float a = crust * (0.26 + 0.6 * needle) * min(1.0, ice * 2.0);
        // Breath gathers low down, where the mask is, and clears again.
        float low = smoothstep(-0.38, -1.05, at.y) * smoothstep(1.15, 0.1, abs(at.x));
        a = 1.0 - (1.0 - a) * (1.0 - 0.4 * fog * low);
        vec3 pale = light * 0.75 + 0.16;
        float dark = harm * smoothstep(0.5, 1.12, edge);
        float whole = 1.0 - (1.0 - a) * (1.0 - 0.86 * dark);
        if (whole < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.055, 0.008, 0.012), pale, a / whole), whole);
        #include <colorspace_fragment>
      }`,
  });
  const glass = new Mesh(geometry, material);
  glass.name = 'visor-frost';
  glass.frustumCulled = false;
  glass.renderOrder = 49;
  glass.visible = false;
  add(glass);
  let breath = 0;
  return {
    /** Levels from 0 to 1. `chill` is how cold the air is on the outside of the glass. */
    update(
      dt: number,
      ice: number,
      chill: number,
      harm: number,
      still: boolean,
      aspect: number,
      light: Color,
    ) {
      breath = (breath + dt / 3.7) % 1;
      const out = still ? 0.45 : Math.sin(Math.PI * Math.min(1, breath / 0.75)) ** 2;
      uniforms.ice.value = ice;
      uniforms.fog.value = chill * out;
      uniforms.harm.value = harm * (still ? 0.9 : 0.86 + 0.14 * Math.sin(breath * 4 * Math.PI));
      uniforms.aspect.value = aspect;
      uniforms.light.value.copy(light);
      glass.visible = ice > 0.01 || uniforms.fog.value > 0.02 || harm > 0.01;
    },
    dispose() {
      glass.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
