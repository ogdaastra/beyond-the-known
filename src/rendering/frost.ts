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
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      // One sheet of needles. Each strip of the glass has its own, of its own length and place,
      // so no two lines ever meet and close into a loop.
      float needles(vec2 p, float along, float width) {
        float strip = floor(p.x);
        float own = hash(vec2(strip, 7.0 * width));
        float run = p.y * along + own * 13.0;
        float piece = floor(run);
        float tone = hash(vec2(strip, piece + 31.0));
        float inward = fract(run);
        float side = abs(fract(p.x) - 0.5) * 2.0;
        // Pointed at the inner end, blunt against the frame.
        float thick = width * (0.25 + 0.75 * inward) * (0.4 + 0.6 * tone);
        return smoothstep(thick, thick * 0.35, side) * (0.35 + 0.65 * tone) *
          smoothstep(1.0, 0.82, inward);
      }
      void main() {
        vec2 p = vec2(at.x * aspect, at.y);
        // How far out towards the frame, rounded at the corners.
        vec2 q = abs(at);
        float edge = pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25);
        float crust = 0.0, body = 0.0;
        if (ice > 0.0) {
          // Ice grows in from the frame, so everything is drawn out along the way to the middle.
          float round = atan(p.y, p.x);
          float far = length(p);
          // Bends the needles a little, all of them together, as frost follows the wiped glass.
          float sway = round + 0.06 * (noise(p * 2.6) - 0.5);
          float spines = noise(vec2(round * 21.0, far * 2.3));
          float fine = noise(vec2(round * 64.0, far * 5.0 + 7.0));
          float grain = 0.6 * noise(p * 58.0) + 0.4 * noise(p * 131.0);
          float reach = mix(1.2, 0.78, ice) - 0.2 * spines - 0.09 * fine - 0.05 * grain;
          float depth = edge - reach;
          crust = smoothstep(0.0, 0.1, depth);
          float feather = needles(vec2(sway * 27.0, far), 2.6, 0.9);
          feather = max(feather, 0.8 * needles(vec2(sway * 58.0 + 0.4, far), 4.4, 0.95));
          feather = max(feather, 0.55 * needles(vec2(sway * 113.0 + 0.7, far), 7.0, 1.0));
          // Thin and clear at the tips, thick and white against the frame.
          body = 0.08 + 0.42 * feather + 0.16 * grain + 0.36 * smoothstep(0.08, 0.6, depth);
        }
        float a = crust * min(0.82, body) * min(1.0, ice * 3.0);
        // Breath gathers low down, where the mask is, and clears again.
        float low = smoothstep(-0.38, -1.05, at.y) * smoothstep(1.15, 0.1, abs(at.x));
        a = 1.0 - (1.0 - a) * (1.0 - 0.4 * fog * low);
        vec3 pale = light * 0.78 + vec3(0.05, 0.06, 0.07);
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
