import { InstancedMesh, Mesh, type BufferAttribute, type Material, type Object3D } from 'three';
import type { Mount, Vec3 } from '../../src/contracts';
import { creatures, stage } from '../integration/sea-stage';
import { Round } from '../../src/wildlife/round';
import { expect, test } from './play';

test.use({ picture: true, hurry: 1, realPointer: true });

/** What a vertex shader is given, and what it is told to do. */
interface Job {
  readonly code: string;
  readonly uniforms: Record<string, number[]>;
  readonly given: Record<string, { readonly size: number; readonly data: number[] }>;
  readonly count: number;
}

/** Let the graphics card move those points, and say where it has put them. */
function runShader({ code, uniforms, given, count }: Job): number[] {
  const gl = document.createElement('canvas').getContext('webgl2');
  const program = gl?.createProgram();
  if (!gl || !program) throw new Error('No WebGL here');
  const sources = [
    [gl.VERTEX_SHADER, code],
    [gl.FRAGMENT_SHADER, '#version 300 es\nvoid main() {}'],
  ] as const;
  for (const [kind, source] of sources) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error('No shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'It does not compile');
    gl.attachShader(program, shader);
  }
  gl.transformFeedbackVaryings(program, ['placed'], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);
  gl.useProgram(program);
  for (const [name, values] of Object.entries(uniforms)) {
    const at = gl.getUniformLocation(program, name);
    if (values.length === 16) gl.uniformMatrix4fv(at, false, values);
    else if (values.length === 1) gl.uniform1fv(at, values);
    else gl.uniform3fv(at, values);
  }
  for (const [name, { size, data }] of Object.entries(given)) {
    const at = gl.getAttribLocation(program, name);
    if (at < 0) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, gl.createBuffer());
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, count * 12, gl.STATIC_READ);
  gl.enable(gl.RASTERIZER_DISCARD);
  gl.beginTransformFeedback(gl.POINTS);
  gl.drawArrays(gl.POINTS, 0, count);
  gl.endTransformFeedback();
  const out = new Float32Array(count * 3);
  gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out);
  return [...out];
}

const numbers = (value: unknown): number[] => {
  if (typeof value === 'number') return [value];
  if (Array.isArray(value)) return value.flatMap(numbers);
  return (value as { toArray: () => number[] }).toArray();
};

/** The skin on its back, and how this mesh would have it drawn. */
function jobFor(mesh: Mesh, { back }: Mount, instance: number) {
  const { geometry, matrixWorld } = mesh;
  const [at, limb] = ['position', 'limb'].map((name) => geometry.getAttribute(name)) as [
    BufferAttribute,
    BufferAttribute,
  ];
  const picked: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    if (limb.getX(i) > 0 || limb.getY(i) > 0.4) continue;
    if (y > 0 && z < back.fore && z > back.aft && Math.abs(x) < back.wide + 1) picked.push(i);
  }
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    fragmentShader: '',
    vertexShader: `in vec3 position, normal; uniform mat4 whole; out vec3 placed;
      void main() {
        #include <beginnormal_vertex>
        #include <begin_vertex>
        placed = (whole * vec4(transformed, 1.0)).xyz;
      }`,
  };
  (mesh.material as Material).onBeforeCompile(shader as never, undefined as never);
  const whole = matrixWorld.clone();
  const given: Record<string, { size: number; data: number[] }> = {};
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const one = attribute as BufferAttribute & { isInstancedBufferAttribute?: boolean };
    const size = one.itemSize;
    const data = picked.flatMap((i) => {
      const n = (one.isInstancedBufferAttribute ? instance : i) * size;
      return [...one.array.slice(n, n + size)];
    });
    given[name] = { size, data };
  }
  if (mesh instanceof InstancedMesh) mesh.getMatrixAt(instance, whole);
  const uniforms = Object.fromEntries(
    Object.entries(shader.uniforms).map(([name, { value }]) => [name, numbers(value)]),
  );
  uniforms.whole = whole.toArray();
  const code =
    '#version 300 es\nprecision highp float;\n#define attribute in\n#define varying out\n' +
    shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;');
  const points = picked.map((i): Vec3 => [at.getX(i), at.getY(i), at.getZ(i)]);
  return { job: { code, uniforms, given, count: picked.length }, points };
}

test('a hand on a giant is put where the graphics card puts its skin', async ({ page }) => {
  await page.goto('about:blank');
  const gentle = [...['roams', 'soars_under', 'breathes_slowly', 'walks_shelf'], 'calls_round'];
  const rounds = creatures.filter(({ round, habit }) => round && gentle.includes(habit ?? ''));
  let seen = 0;
  for (const { id, round = [] } of rounds) {
    const way = new Round(round);
    // Somewhere on its way it comes past here.
    const here = await stage(way.sample(0, [0, 0, 0]), 40, 60);
    const mounts = [...here.living.mounts, ...here.giants.mounts, ...here.deep.mounts];
    const mount = mounts.find(({ kind }) => kind === id);
    if (!mount) continue;
    const skin = mount.skin();
    const at: [number, number, number] = [0, 0, 0];
    for (let s = 0; mount.far > 20 && s < way.length; s += 8) {
      here.camera.position.set(...way.sample(s, at));
      here.step(0.05);
    }
    const mesh = [...here.drawn]
      .flatMap((one: Object3D) => (one instanceof Mesh ? [one as Mesh] : []))
      .find(({ geometry }) => geometry === skin);
    if (!mesh) throw new Error(`${id} is not drawn`);
    let worst = 0;
    // At three moments of a stroke.
    for (let moment = 0; moment < 3; moment++) {
      for (let i = 0; i < 30; i++) here.step(0.05);
      mesh.updateMatrixWorld(true);
      const { job, points } = jobFor(mesh, mount, 0);
      expect(points.length, id).toBeGreaterThan(20);
      const placed = await page.evaluate(runShader, job);
      points.forEach(([x, y, z], n) => {
        mount.place(x, y, z, at);
        const [px = 0, py = 0, pz = 0] = placed.slice(n * 3, n * 3 + 3);
        worst = Math.max(worst, Math.hypot(at[0] - px, at[1] - py, at[2] - pz));
      });
    }
    expect(worst, `${id}: metres between a hand and the skin`).toBeLessThan(0.005);
    seen++;
  }
  expect(seen).toBe(5);
});
