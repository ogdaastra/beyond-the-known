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
  let done = true;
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
    info: { render: { triangles: 0 } },
    renderBufferDirect: () => {
      kept.uniformsList ??= [];
      drawn.push(kept.currentProgram.program?.shaders[1]?.source ?? 'gone');
    },
  } as unknown as WebGLRenderer;
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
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
    /** Draw for so many frames of 100 ms, and return what the last was drawn with. */
    run: (frames = 1): string => {
      for (let i = 0; i < frames; i++) {
        now += 100;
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
    finish: (next: boolean) => {
      done = next;
    },
  };
}

it('leaves out what has been at rest for a while, once the driver has built that', () => {
  const { run, finish, standIns, general, kept, gl } = stage();
  finish(false);
  expect(run()).toBe(SOURCE);
  expect(standIns.pending).toBe(0);
  expect(run(20)).toBe(SOURCE);
  expect(standIns.pending).toBe(1);
  finish(true);
  const short = run(2);
  expect(standIns.pending).toBe(0);
  expect(short).toContain('const float seaRough = 0.0; uniform float seaTime;');
  expect(short).toContain('const float wetness = 0.0;');
  expect(short).toContain('const bool seaRooms = false;');
  expect(kept.currentProgram).not.toBe(general);
  // Laid out alike, so what three has bound for its own fits this one.
  expect(kept.currentProgram.id).toBe(general.id);
  expect(gl.bindAttribLocation.mock.calls.map((all: unknown[]) => all.slice(1))).toEqual([
    [0, 'position'],
  ]);
});

it('has everything back in the very draw in which something begins', () => {
  const { run, uniforms, camera } = stage();
  run(20);
  uniforms.wetness.value = 0.01;
  expect(run()).toBe(SOURCE);
  // Later there is one for these circumstances too, and for the old ones it is still there.
  const wet = run(30);
  expect(wet).toContain('uniform float wetness;');
  expect(wet).toContain('const float seaRough');
  uniforms.wetness.value = 0;
  expect(run()).toContain('const float seaRough');
  expect(run(30)).toContain('const float wetness');
  uniforms.seaEyeDepth.value = 300;
  expect(run()).toBe(SOURCE);
  uniforms.seaEyeDepth.value = 0;
  expect(run()).toContain(' seaRooms = false');
  // Dry, and still far below the sea.
  camera.position.y = -400;
  camera.updateMatrixWorld();
  expect(run()).toContain(ROOMS);
});

it('builds nothing for what comes and goes', () => {
  const { run, uniforms, raws } = stage();
  for (let i = 0; i < 60; i++) {
    uniforms.wetness.value = i % 5 ? 0.2 : 0;
    run();
  }
  expect(raws).toHaveLength(1);
  expect(raws[0]?.shaders[1]?.source).toContain('uniform float wetness;');
});

it('lets three have its own program back, and cleans up after it', () => {
  const { run, kept, general, standIns, raws } = stage();
  run(20);
  standIns.use(false);
  expect(run()).toBe(SOURCE);
  expect(kept.currentProgram).toBe(general);
  standIns.use(true);
  expect(run(3)).not.toBe(SOURCE);
  // Three goes back to it in every frame.
  let short = 0;
  for (let i = 0; i < 100; i++) {
    kept.currentProgram = general;
    if (run() !== SOURCE) short++;
  }
  expect(short).toBeLessThan(10);
  general.program = undefined;
  run(130);
  expect(raws.every(({ deleted }) => deleted)).toBe(true);
});
