import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { hitshape } from '../../core/hitbox';
import { SWELL } from '../hollow/realm';
import { sheets } from './plan';

const { cos, PI, sin } = Math;
const SIDES = 40,
  RINGS = 7;

/**
 * Water that ran off the cliffs and stopped halfway down. It lies in the air in thin uneven panes,
 * with a thread of it still hanging above here and there, and only moves for somebody who comes near.
 */
export function buildSheets({ render, physics }: Pick<CityServices, 'render' | 'physics'>) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      seconds: { value: 0 },
      calm: { value: 0 },
      day: { value: 1 },
      eye: { value: new Vector3() },
      above: { value: new Color(0xd8e6ee) },
      rust: { value: new Color(0xffbc82) },
    },
    vertexShader: `
      uniform float seconds, calm;
      uniform vec3 eye;
      attribute float edge;
      varying vec3 place;
      varying float rim;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float away = distance(world.xz, eye.xz);
        float near = exp(-pow(distance(world.xyz, eye) / 4.5, 2.0));
        world.y += near * 0.09 * sin(away * 5.0 - seconds * 6.0) * (1.0 - calm);
        rim = edge;
        place = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float seconds, calm, day;
      uniform vec3 above, rust;
      varying vec3 place;
      varying float rim;
      void main() {
        vec3 n = normalize(cross(dFdx(place), dFdy(place)));
        vec3 look = normalize(cameraPosition - place);
        if (dot(n, look) < 0.0) n = -n;
        // Rings that stand still in it, and are gone for a moment in every beat.
        float t = mod(seconds, ${SWELL.toFixed(1)}) / ${SWELL.toFixed(1)};
        float hush = mix(smoothstep(0.0, 0.16, abs(t - 0.5)), 1.0, calm);
        float still = sin(place.x * 3.1) * sin(place.z * 2.7) + 0.5 * sin(place.x * 7.3 + place.z * 5.1);
        n = normalize(n + vec3(0.06 * still * hush, 0.0, 0.05 * cos(place.z * 4.0) * hush));
        float graze = pow(1.0 - max(dot(look, n), 0.0), 2.6);
        vec3 back = reflect(-look, n);
        vec3 light = mix(rust, above, smoothstep(-0.1, 0.55, back.y)) * (0.12 + 0.88 * day);
        float bright = pow(max(dot(back, normalize(vec3(0.42, 0.5, -0.6))), 0.0), 60.0) * day;
        float skin = smoothstep(0.72, 1.0, rim);
        vec3 colour = light * (0.42 + 0.7 * graze + 0.55 * skin) + bright;
        gl_FragColor = vec4(colour, clamp(0.15 + 0.62 * graze + 0.4 * skin + bright, 0.0, 0.9));
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'still-water';
  const at: number[] = [],
    edge: number[] = [],
    faces: number[] = [];
  const lens = ([x, y, z]: Vec3, r: number, seed: number) => {
    const start = at.length / 3;
    const out = (a: number) =>
      r *
      (0.78 + 0.16 * sin(2 * a + seed) + 0.1 * sin(3 * a + seed * 2.3) + 0.06 * sin(7 * a + seed));
    for (let j = 0; j <= RINGS; j++)
      for (let i = 0; i < SIDES; i++) {
        const a = (i * 2 * PI) / SIDES,
          t = j / RINGS;
        // Drawn together at the rim, as a drop is.
        at.push(x + out(a) * t * cos(a), y - 0.1 * t ** 6, z + out(a) * t * sin(a));
        edge.push(t);
        if (!j) continue;
        const k = (i + 1) % SIDES;
        const [p, q] = [start + (j - 1) * SIDES, start + j * SIDES];
        faces.push(p + i, q + i, q + k, p + i, q + k, p + k);
      }
  };
  const thread = ([x, y, z]: Vec3, high: number, r: number, seed: number) => {
    const start = at.length / 3;
    const [sides, parts] = [7, 14];
    for (let j = 0; j <= parts; j++) {
      const t = j / parts;
      const w = r * (0.35 + 0.65 * Math.abs(sin(t * 7 + seed))) * (t > 0.96 ? 0.2 : 1);
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * PI) / sides;
        at.push(
          x + 0.14 * sin(t * 5 + seed) + w * cos(a),
          y + high * t,
          z + 0.14 * cos(t * 4 + seed) + w * sin(a),
        );
        edge.push(0.8);
        if (!j) continue;
        const k = (i + 1) % sides;
        const [p, q] = [start + (j - 1) * sides, start + j * sides];
        faces.push(p + i, q + k, q + i, p + i, p + k, q + k);
      }
    }
  };
  sheets.forEach(([x, y, z, r, high], n) => {
    lens([x, y, z], r, n * 1.7);
    for (let i = 0; i < 3 && high > 0; i++) {
      const a = n * 2.1 + i * 2.2;
      thread(
        [x + r * 0.45 * cos(a), y, z + r * 0.45 * sin(a)],
        high * (0.5 + 0.25 * i),
        0.07 + 0.03 * i,
        n + i,
      );
    }
    // A few drops under it that never fell off.
    for (let i = 0; i < 4; i++) {
      const a = n + i * 1.9;
      const drop: Vec3 = [x + r * 0.6 * cos(a), y - 0.35 - 0.3 * i, z + r * 0.6 * sin(a)];
      thread(drop, 0.16 + 0.05 * i, 0.06, i);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(new BufferAttribute(new Uint32Array(faces), 1));
  const mesh = new Mesh(geometry, material);
  mesh.name = 'still-water';
  render.add(mesh, 'world');
  const forget = hitshape(physics, 'fracture_suspended_water_sheets', mesh);
  return {
    update(seconds: number, still: boolean, eye: Vec3, daylight: number) {
      const { uniforms } = material;
      if (uniforms['seconds'] && !still) uniforms['seconds'].value = seconds % 3600;
      if (uniforms['calm']) uniforms['calm'].value = Number(still);
      if (uniforms['day']) uniforms['day'].value = daylight;
      (uniforms['eye']?.value as Vector3 | undefined)?.fromArray(eye);
    },
    dispose() {
      forget();
      render.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
