import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { CityServices } from './mason';
import { poolCourt, pools } from './plan';

/** Seconds between one ring of the ground and the next. */
export const BEAT = 12;

/**
 * Water a hand deep. It lies like glass, and once in every beat a net of standing waves crosses it
 * and is gone again.
 */
export function buildPools({ render }: CityServices) {
  const material = new ShaderMaterial({
    transparent: true,
    uniforms: {
      seconds: { value: 0 },
      calm: { value: 0 },
      above: { value: new Vector3(0.62, 0.6, 0.86) },
      level: { value: new Vector3(0.86, 0.78, 0.9) },
      sun: { value: new Vector3(0.4, 0.5, 0.3) },
    },
    vertexShader: `
      varying vec3 place;
      varying vec2 across;
      varying vec2 size;
      attribute vec2 half2;
      void main() {
        across = uv;
        size = half2;
        vec4 world = modelMatrix * vec4(position, 1.0);
        place = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float seconds, calm;
      uniform vec3 above, level, sun;
      varying vec3 place;
      varying vec2 across, size;
      void main() {
        float t = mod(seconds, ${BEAT.toFixed(1)});
        float strength = smoothstep(0.0, 0.25, t) * exp(-t * 0.62) * (1.0 - calm);
        vec2 m = across * size * 2.0;
        // Whole numbers of waves between the walls: that is what makes them stand.
        vec2 k = 3.14159 * floor(size * 2.0 / 0.31) / (size * 2.0);
        float beat = cos(seconds * 21.0);
        vec2 slope = -k * vec2(sin(k.x * m.x) * cos(k.y * m.y), cos(k.x * m.x) * sin(k.y * m.y)) * beat * strength * 0.03;
        vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 eye = normalize(cameraPosition - place);
        float graze = pow(1.0 - max(dot(eye, n), 0.0), 3.0);
        vec3 back = reflect(-eye, n);
        vec3 sky = mix(level, above, smoothstep(0.0, 0.7, back.y));
        float node = abs(cos(k.x * m.x) * cos(k.y * m.y)) * strength;
        vec3 colour = mix(vec3(0.05, 0.045, 0.085), sky, 0.24 + 0.72 * graze);
        colour += vec3(0.95, 0.78, 0.58) * smoothstep(0.45, 1.0, node) * 0.4;
        colour += sun * pow(max(dot(back, normalize(vec3(0.35, 0.6, -0.4))), 0.0), 90.0);
        gl_FragColor = vec4(colour, 0.93);
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'city-pools';
  const meshes = pools.map(({ at: [x, z], half: [a, b] }) => {
    const geometry = new PlaneGeometry(2 * a - 0.5, 2 * b - 0.5).rotateX(-Math.PI / 2);
    geometry.setAttribute('half2', geometry.getAttribute('position').clone());
    const size = geometry.getAttribute('half2');
    for (let i = 0; i < size.count; i++) size.setXY(i, a, b);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, poolCourt.floor + 0.3, z);
    mesh.name = 'city-pool';
    render.add(mesh, 'world');
    return mesh;
  });
  return {
    material,
    dispose() {
      for (const mesh of meshes) {
        render.remove(mesh);
        mesh.geometry.dispose();
      }
      material.dispose();
    },
  };
}
export type Pools = ReturnType<typeof buildPools>;
