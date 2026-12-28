import { MeshBasicMaterial, PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createStandIns, RESTS, ROOMS, settled } from './stand-ins';

afterEach(() => {
  vi.restoreAllMocks();
});

it('makes a constant of one uniform and leaves the others', () => {
  expect(settled('uniform float a;', 'a', '0.0')).toBe('const float a = 0.0;');
  expect(settled('  uniform highp vec4 a; // Rain.', 'a', 'vec4(0.0)')).toBe(
    '  const highp vec4 a = vec4(0.0); // Rain.',
  );
  expect(settled('uniform float a, b, c;', 'b', '0.0')).toBe(
    'const float b = 0.0; uniform float a, c;',
  );
  expect(settled('uniform float ab;\nfloat a = ab;', 'a', '0.0')).toBeNull();
  expect(settled('uniform vec4 a[3];', 'a', '0.0')).toBeNull();
});

it('finds everything that can rest in the shaders of the game', () => {
  const files = import.meta.glob<string>(
    './{sea-light,sea-optics,deep-rooms,sea-waves,coast-relief,open-sky}.ts',
    { query: '?raw', import: 'default', eager: true },
  );
  const all = Object.values(files)
    .join('\n')
    // What is put into the text while the game runs, and lines that are written in one.
    .replaceAll(/\$\{[^{}]*\}/g, '1')
    .replaceAll('\\n', '\n');
  RESTS.forEach((rest, i) => {
    expect(rest.without(all), `number ${String(i)}`).not.toBeNull();
  });
});

const [VERTEX, FRAGMENT, TYPE, LINKED, DONE] = [1, 2, 3, 4, 5];
const SOURCE = `uniform float seaRough, seaTime;
uniform float wetness;
uniform float seaEyeDepth;
${ROOMS}
void main() {}`;

/** As much of three and of the graphics card as is needed to change programs. */
function stage() {
  interface Shader {
    type: number;
    source: string;
  }
  interface Raw {
    shaders: Shader[];
    deleted?: boolean;
  }
  const raws: Raw[] = [];
  let [done, compiled] = [true, true];
  const gl = {
    VERTEX_SHADER: VERTEX,
    FRAGMENT_SHADER: FRAGMENT,
    SHADER_TYPE: TYPE,
    LINK_STATUS: LINKED,
    getExtension: () => ({ COMPLETION_STATUS_KHR: DONE }),
    isContextLost: () => false,
    getAttachedShaders: (raw: Raw) => raw.shaders,
    getShaderParameter: (shader: Shader) => shader.type,
    getShaderSource: (shader: Shader) => shader.source,
    createShader: (type: number) => ({ type, source: '' }),
    shaderSource: (shader: Shader, source: string) => (shader.source = source),
    compileShader: vi.fn(),
    deleteShader: vi.fn(),
    createProgram: () => {
      const raw: Raw = { shaders: [] };
      raws.push(raw);
      return raw;
    },
    attachShader: (raw: Raw, shader: Shader) => raw.shaders.push(shader),
    bindAttribLocation: vi.fn(),
    linkProgram: vi.fn(),
    deleteProgram: (raw: Raw) => (raw.deleted = true),
    getProgramParameter: (_: Raw, name: number) => name !== DONE || done,
  };
  class Uniforms {
    constructor(
      readonly gl: unknown,
      readonly raw: unknown,
    ) {}
  }
  const general = {
    isReady: () => compiled,
    program: {
      shaders: [
        { type: VERTEX, source: 'void main() {}' },
        { type: FRAGMENT, source: SOURCE },
      ],
    } as Raw | undefined,
    id: 7,
    getUniforms: () => new Uniforms(gl, null),
    getAttributes: () => ({ position: { location: 0 }, gl_VertexID: { location: -1 } }),
  };
  const uniforms = {
    seaRough: { value: 0 },
    wetness: { value: 0 },
    seaEyeDepth: { value: 0 },
    seaEyeLoss: { value: new Vector3(0.112, 0.033, 0.036) },
    seaTop: { value: 0 },
    seaStain: { value: new Vector4() },
  };
  const kept = { currentProgram: general, uniformsList: null as unknown, uniforms };
  /** The shader that each draw was made with. */
  const drawn: string[] = [];
  const renderer = {
    getContext: () => gl,
    properties: { get: () => kept },
    info: { programs: [general] },
    renderBufferDirect: () => {
      kept.uniformsList ??= [];
      drawn.push(kept.currentProgram.program?.shaders[1]?.source ?? 'gone');
    },
  } as unknown as WebGLRenderer;
  const standIns = createStandIns(renderer);
  const camera = new PerspectiveCamera();
  const material = new MeshBasicMaterial();
  return {
    gl,
    general,
    kept,
    uniforms,
    raws,
    standIns,
    camera,
    /** Draw so many frames, and return what the last was drawn with. */
    run: (frames = 1): string => {
      for (let i = 0; i < frames; i++) {
        standIns.advance();
        renderer.renderBufferDirect(
          camera,
          null as never,
          null as never,
          material,
          null as never,
          null as never,
        );
      }
      return drawn.at(-1) ?? '';
    },
    set: (next: { done?: boolean; compiled?: boolean }) => {
      done = next.done ?? done;
      compiled = next.compiled ?? compiled;
    },
  };
}

it('leaves out what is at rest, once somebody has waited for that', async () => {
  const { run, standIns, general, kept, gl } = stage();
  expect(run()).toBe(SOURCE);
  expect(await standIns.prepare()).toBe(true);
  const short = run();
  expect(short).toContain('const float seaRough = 0.0; uniform float seaTime;');
  expect(short).toContain('const float wetness = 0.0;');
  expect(short).toContain('const bool seaRooms = false;');
  expect(short).toContain('uniform float seaEyeDepth;');
  expect(kept.currentProgram).not.toBe(general);
  // Laid out alike, so what three has bound for its own fits this one.
  expect(kept.currentProgram.id).toBe(general.id);
  expect(gl.bindAttribLocation.mock.calls.map((all: unknown[]) => all.slice(1))).toEqual([
    [0, 'position'],
  ]);
  expect(await standIns.prepare()).toBe(false);
});

it('builds nothing during play, whatever begins', async () => {
  const { run, uniforms, camera, raws, standIns } = stage();
  run(300);
  expect(raws).toHaveLength(0);
  await standIns.prepare();
  uniforms.wetness.value = 0.01;
  expect(run(300)).toBe(SOURCE);
  uniforms.wetness.value = 0;
  expect(run()).toContain('const float wetness');
  uniforms.seaEyeDepth.value = 20;
  expect(run()).toContain('const float wetness');
  uniforms.seaEyeDepth.value = 0;
  // Dry, and far below the sea, where the rooms are.
  camera.position.y = -400;
  camera.updateMatrixWorld();
  expect(run()).toBe(SOURCE);
  expect(raws).toHaveLength(1);
});

it('does not wait for ever, and leaves alone what three has not got yet', async () => {
  vi.useFakeTimers();
  const { run, standIns, set, raws } = stage();
  set({ compiled: false });
  expect(await standIns.prepare()).toBe(false);
  expect(raws).toHaveLength(0);
  set({ compiled: true, done: false });
  const waiting = standIns.prepare();
  await vi.advanceTimersByTimeAsync(20_000);
  await waiting;
  expect(run()).toBe(SOURCE);
  vi.useRealTimers();
});

it('uses every one of them once where nobody sees it', async () => {
  const { run, standIns, uniforms } = stage();
  await standIns.prepare();
  uniforms.wetness.value = 1;
  standIns.rehearse(() => {
    expect(run()).toContain('const float wetness');
  });
  expect(run()).toBe(SOURCE);
});

it('lets three have its own program back, and cleans up after it', async () => {
  const { run, kept, general, standIns, raws } = stage();
  await standIns.prepare();
  expect(run()).not.toBe(SOURCE);
  standIns.use(false);
  expect(run()).toBe(SOURCE);
  expect(kept.currentProgram).toBe(general);
  standIns.use(true);
  expect(run()).not.toBe(SOURCE);
  general.program = undefined;
  run(130);
  expect(raws.every(({ deleted }) => deleted)).toBe(true);
});
