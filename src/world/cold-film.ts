import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { film, grain } from './sounding/film';
import type { Strata } from './strata';

const { abs, round } = Math;

/** Metres between two points of it, and so many of them on each side of whoever looks. */
const STEP = 8;
const HALF = 9;
const SIDE = 2 * HALF + 1;
/** Metres over it or under it from which it can be made out. */
const SEEN = 24;
/** Seconds after which its pattern is back where it was. */
const ROUND = 256;

/**
 * Where two waters lie on each other the light bends a little, as it does over a hot road. That is all
 * that anybody sees of a cold layer: threads that slide over each other, near by and at a low angle.
 */
export function buildColdFilm(
  render: Pick<GameServices['render'], 'add' | 'remove'>,
  strata: Pick<Strata, 'sheets'>,
) {
  const grainMap = grain();
  const clock = { value: 0 };
  const material = film({
    name: 'cold-film',
    head: 'varying float lies;\nuniform sampler2D grainMap;\nuniform float clock;',
    points: 'attribute float much;',
    move: 'lies = much;',
    uniforms: { grainMap: { value: grainMap }, clock },
    added: true,
    shines: true,
    near: 3,
    shade: `
      float depth = cameraPosition.y + seaEyeDepth - at.y;
      float away = distance(at, cameraPosition);
      vec3 sea = seaHue(depth) * seaHour(depth) + 0.4 * seaGlowOn(at, vec3(0.0), 1.0);
      float t = clock / ${ROUND.toFixed(1)};
      vec2 q = at.xz * 0.021;
      // Two waters that slide past each other, and each one bends what is seen of the other.
      float slow = texture2D(grainMap, q * 0.6 + vec2(3.0, -2.0) * t).r;
      float a = texture2D(grainMap, q + 0.16 * slow + vec2(-4.0, 3.0) * t).r;
      float b = texture2D(grainMap, q.yx * 1.7 - 0.13 * slow + vec2(5.0, 2.0) * t).g;
      float thread = pow(1.0 - min(1.0, abs(a - b) * 5.5), 3.0);
      // Along it there is far more of it to look through than straight up or down.
      float low = 1.0 - abs(at.y - cameraPosition.y) / max(0.1, away);
      float much = lies * (1.0 - smoothstep(26.0, 66.0, away)) * mix(0.1, 1.0, low * low);
      return vec4(sea * (0.7 + 2.3 * thread), much * (0.08 + 0.7 * thread));`,
  });
  const at = new Float32Array(SIDE * SIDE * 3);
  const much = new Float32Array(SIDE * SIDE);
  const index: number[] = [];
  for (let j = 0; j + 1 < SIDE; j++)
    for (let i = 0; i + 1 < SIDE; i++) {
      const n = j * SIDE + i;
      index.push(n, n + SIDE, n + 1, n + 1, n + SIDE, n + SIDE + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new BufferAttribute(at, 3).setUsage(DynamicDrawUsage));
  geometry.setAttribute('much', new BufferAttribute(much, 1).setUsage(DynamicDrawUsage));
  const mesh = new Mesh(geometry, material);
  mesh.name = 'cold-film';
  mesh.frustumCulled = mesh.visible = false;
  mesh.userData['unreflected'] = true;
  render.add(mesh, 'world');
  let laid = '';
  let age = 0;

  const lay = (which: number, ci: number, cj: number) => {
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        const [x, z] = [(ci + i - HALF) * STEP, (cj + j - HALF) * STEP];
        const cold = strata.sheets(x, z)[which];
        const n = j * SIDE + i;
        at.set([x, cold?.y ?? 0, z], 3 * n);
        much[n] = cold?.much ?? 0;
      }
    for (const name of ['position', 'much']) geometry.getAttribute(name).needsUpdate = true;
  };

  return {
    mesh,
    update(dt: number, still: boolean, [x, y, z]: Vec3) {
      if (!still) clock.value = (clock.value + dt) % ROUND;
      const which = strata.sheets(x, z).findIndex((cold) => abs(cold.y - y) < SEEN);
      mesh.visible = which >= 0 && y < 0;
      if (!mesh.visible) return;
      const [ci, cj] = [round(x / STEP), round(z / STEP)];
      const key = `${String(which)} ${String(ci)} ${String(cj)}`;
      // Land that has only now been loaded counts as well.
      age += dt;
      if (key === laid && age < 2) return;
      [laid, age] = [key, 0];
      lay(which, ci, cj);
    },
    dispose() {
      render.remove(mesh);
      geometry.dispose();
      material.dispose();
      grainMap.dispose();
    },
  };
}
