import { MeshBasicMaterial, PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createStandIns, handed, ROOMS, SETS, settled, turnOf } from './stand-ins';

afterEach(() => {
  vi.restoreAllMocks();
});

it('makes a constant of one uniform and leaves the others', () => {
  expect(settled('uniform float a;', 'a', '0.0')).toBe('const float a = 0.0;');
  expect(settled('  uniform highp vec4 a; // Rain.', 'a', 'vec4(0.0)')).toBe(
    '  const highp vec4 a = vec4(0.0); // Rain.',
  );
  expect(settled('uniform float a, b, c;', 'b', '0.0')).toBe(
    'uniform float a, c; const float b = 0.0;',
  );
  expect(settled('uniform float ab;\nfloat a = ab;', 'a', '0.0')).toBeNull();
  expect(settled('uniform vec4 a[3];', 'a', '0.0')).toBeNull();
});

it('keeps what the corners hand on, under the same conditions, and nothing else', () => {
  const text = handed(`precision highp float;
varying vec3 seaPosition;
#ifdef USE_FOG
  varying float vFogDepth, far, spare;
#endif
uniform float a;
void main() {
  #ifdef USE_FOG
    if (vFogDepth > far) discard;
  #endif
  gl_FragColor = vec4(seaPosition * a, 1.0);
}`);
  expect(text).toContain(`float all = 0.0;
all += dot(seaPosition, vec3(1.0));
#ifdef USE_FOG
all += vFogDepth;
all += far;
#endif
`);
  expect(text).not.toContain('seaPosition * a');
  expect(handed('const float a = 1.0;')).toBeNull();
});

it('finds everything that can rest in the shaders of the game', () => {
  const files = import.meta.glob<string>(
    './{sea-light,sea-optics,deep-rooms,sea-waves,water,coast-relief,open-sky,atmosphere,cloud-decks}.ts',
    { query: '?raw', import: 'default', eager: true },
  );
  const all = Object.values(files)
    .join('\n')
    // What is put into the text while the game runs, and lines that are written in one.
    .replaceAll(/\$\{[^{}]*\}/g, '1')
    .replaceAll('\\n', '\n');
  [...new Set(SETS.flatMap(({ rests }) => rests))].forEach((rest, i) => {
    expect(rest.without(all), `number ${String(i)}`).not.toBeNull();
  });
});

const [VERTEX, FRAGMENT, TYPE, LINKED, DONE] = [1, 2, 3, 4, 5];
const SOURCE = `uniform float seaRough, seaTime;
uniform vec2 seaShadeSize;
uniform float seaEyeDepth;
uniform int seaGlowCount;
${ROOMS}
void main() {}`;
/** The same for something that fills the view. */
const WIDE = `${SOURCE}\nuniform sampler2D seaMirror;`;

/** As much of three and of the graphics card as is needed to change programs. */
function stage(source = SOURCE) {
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
        { type: FRAGMENT, source },
      ],
    } as Raw | undefined,
    id: 7,
    getUniforms: () => new Uniforms(gl, null),
    getAttributes: () => ({ position: { location: 0 }, gl_VertexID: { location: -1 } }),
  };
  const uniforms = {
    seaRough: { value: 0 },
    wetness: { value: 0 },
    seaShadeSize: { value: { y: 0 } },
    seaEyeDepth: { value: 0 },
    seaGlowCount: { value: 0 },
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
    renderer,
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
  expect(short).toContain('uniform float seaTime; const float seaRough = 0.0;');
  expect(short).toContain('const vec2 seaShadeSize = vec2(1.0, 0.0);');
  expect(short).toContain('const bool seaRooms = false;');
  expect(kept.currentProgram).not.toBe(general);
  // Laid out alike, so what three has bound for its own fits this one.
  expect(kept.currentProgram.id).toBe(general.id);
  expect(gl.bindAttribLocation.mock.calls.map((all: unknown[]) => all.slice(1))).toEqual([
    [0, 'position'],
  ]);
  expect(await standIns.prepare()).toBe(false);
});

it('has one for what covers little of the view, over the water and in it', async () => {
  const { run, standIns, uniforms, raws } = stage();
  await standIns.prepare();
  expect(raws).toHaveLength(1);
  const few = 'const int seaGlowCount = 3;';
  expect(run()).toContain(few);
  uniforms.seaEyeDepth.value = 20;
  expect(run()).toContain(few);
  uniforms.seaRough.value = 0.1;
  expect(run()).toBe(SOURCE);
});

it('has one for an eye over the water, and one for an eye in it', async () => {
  const { run, standIns, uniforms } = stage(WIDE);
  await standIns.prepare();
  const [dry, few] = ['const float seaEyeDepth = 0.0;', 'const int seaGlowCount = 3;'];
  expect(run()).toContain(dry);
  expect(run()).toContain('const int seaGlowCount = 0;');
  // A fire next to the water.
  uniforms.seaGlowCount.value = 1;
  expect(run()).toContain(few);
  uniforms.seaEyeDepth.value = 20;
  expect(run()).toContain(few);
  expect(run()).toContain('uniform float seaEyeDepth;');
  uniforms.seaGlowCount.value = 4;
  expect(run()).toBe(WIDE);
  uniforms.seaGlowCount.value = 0;
  uniforms.seaEyeDepth.value = 0;
  expect(run()).toContain(dry);
});

it('has a third for what fills the view in daylight water, for as long as no lamp is lit', async () => {
  const { run, standIns, uniforms, kept } = stage(`uniform float wetness;
uniform int seaGlowCount;
uniform float seaEyeDepth;
uniform float seaShaftPower, seaGlarePower, seaLampNear;
void main() { if (seaEyeDepth > 0.0) discard; if (spotLight.color != vec3(0.0)) discard; }`);
  const lamp = { color: { r: 0, g: 0, b: 0 } };
  const glare = { value: 0 };
  Object.assign(kept.uniforms, {
    seaGlarePower: glare,
    seaLampNear: { value: 0 },
    spotLights: { value: [lamp] },
  });
  await standIns.prepare();
  const clear = 'if (true) discard; if (false) discard;';
  uniforms.seaEyeDepth.value = 9;
  expect(run()).toContain(clear);
  expect(run()).toContain('const int seaGlowCount = 0;');
  expect(run()).toContain('uniform float seaShaftPower; const float seaLampNear = 0.0;');
  lamp.color.g = 0.1;
  expect(run()).not.toContain(clear);
  expect(run()).toContain('const int seaGlowCount = 3;');
  lamp.color.g = 0;
  expect(run()).toContain(clear);
  glare.value = 0.1;
  expect(run()).not.toContain(clear);
  glare.value = 0;
  uniforms.seaGlowCount.value = 1;
  expect(run()).not.toContain(clear);
  uniforms.seaGlowCount.value = 0;
  uniforms.seaEyeDepth.value = 0;
  expect(run()).not.toContain(clear);
});

it('has more for land that is wet, in the air and in the water', async () => {
  const { run, standIns, uniforms } = stage(`${SOURCE}\nuniform float wetness;`);
  await standIns.prepare();
  const [calm, dry] = ['const float seaRough = 0.0;', 'const float wetness = 0.0;'];
  expect(run()).toContain(calm);
  expect(run()).toContain(dry);
  uniforms.wetness.value = 0.4;
  expect(run()).toContain('const float seaEyeDepth = 0.0;');
  expect(run()).toContain('const bool seaRooms = false;');
  expect(run()).not.toContain(dry);
  uniforms.seaRough.value = 0.4;
  expect(run()).toContain('const float seaEyeDepth = 0.0;');
  expect(run()).not.toContain(calm);
  uniforms.seaEyeDepth.value = 9;
  expect(run()).toContain('const int seaGlowCount = 0;');
  expect(run()).not.toContain('const float seaEyeDepth = 0.0;');
  expect(run()).not.toContain(calm);
});

it('builds nothing during play, whatever begins', async () => {
  const { run, uniforms, camera, raws, standIns } = stage();
  run(300);
  expect(raws).toHaveLength(0);
  await standIns.prepare();
  uniforms.seaRough.value = 0.01;
  expect(run(300)).toBe(SOURCE);
  uniforms.seaRough.value = 0;
  expect(run()).toContain('const float seaRough');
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
  expect(standIns.made).toMatchObject({ count: 0, of: 1 });
  vi.useRealTimers();
});

it('gives the driver no more at once than it can finish soon', async () => {
  vi.useFakeTimers();
  const { standIns, set, raws, renderer, general } = stage();
  renderer.info.programs = Array.from({ length: 40 }, () => ({ ...general })) as never;
  set({ done: false });
  const waiting = standIns.prepare();
  await vi.advanceTimersByTimeAsync(20_000);
  await waiting;
  expect(raws).toHaveLength(24);
  expect(standIns.made.of).toBe(40);
  vi.useRealTimers();
});

it('builds those of the land and of plants first, and those of animals last', async () => {
  const { standIns, raws, renderer, general } = stage();
  const like = (more: string) => ({
    ...general,
    program: {
      shaders: [
        { type: VERTEX, source: '' },
        { type: FRAGMENT, source: `${SOURCE}\n${more}` },
      ],
    },
  });
  const [animal, land, pilot] = [
    '#define STANDARD\nvarying vec3 skinPoint; // The longest one of them all.',
    '#define LAMBERT\nuniform float wetness;',
    '#define STANDARD',
  ];
  expect([animal, land, pilot].map(turnOf)).toEqual([2, 0, 1]);
  renderer.info.programs = [animal, land, pilot].map(like) as never;
  await standIns.prepare();
  const order = raws.map(({ shaders }) => turnOf(shaders[1]?.source ?? ''));
  // The land has more than one, and those for rain can wait a little.
  expect(order).toEqual([0, 0, 0, 1, 0, 0, 2]);
});

it('leaves out animals when it has taken long already', async () => {
  vi.useFakeTimers();
  const { standIns, set, raws, renderer, general } = stage();
  const skin = {
    ...general,
    program: {
      shaders: [
        { type: VERTEX, source: '' },
        { type: FRAGMENT, source: `${SOURCE}\nvarying vec3 skinPoint;` },
      ],
    },
  };
  renderer.info.programs = [
    ...Array.from({ length: 24 }, () => ({ ...general })),
    ...Array.from({ length: 24 }, () => ({ ...skin })),
  ] as never;
  set({ done: false });
  const waiting = standIns.prepare();
  await vi.advanceTimersByTimeAsync(6_000);
  set({ done: true });
  await vi.advanceTimersByTimeAsync(20_000);
  await waiting;
  expect(raws).toHaveLength(24);
  expect(standIns.made).toMatchObject({ count: 24, of: 48 });
  vi.useRealTimers();
});

it('gives the driver all of them at once if there is something else to do meanwhile', async () => {
  vi.useFakeTimers();
  const { standIns, set, raws, renderer, general } = stage();
  renderer.info.programs = Array.from({ length: 40 }, () => ({ ...general })) as never;
  set({ done: false });
  const waiting = standIns.prepare(Infinity);
  expect(raws).toHaveLength(40);
  // Nothing else gets a turn while the first picture is drawn. That is no reason to give up on them.
  vi.setSystemTime(Date.now() + 60_000);
  vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000);
  set({ done: true });
  await vi.advanceTimersByTimeAsync(10);
  expect(await waiting).toBe(true);
  expect(standIns.made).toMatchObject({ count: 40, of: 40 });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('uses every one of them once where nobody sees it', async () => {
  const { run, standIns, uniforms, raws } = stage(WIDE);
  await standIns.prepare();
  uniforms.seaRough.value = 1;
  const used = new Set<string>();
  run();
  standIns.rehearse(() => used.add(run()));
  used.delete(WIDE);
  expect(used.size).toBe(3);
  expect(raws).toHaveLength(3);
  expect(run()).toBe(WIDE);
});

it('builds them for what has been drawn already, and draws with each of them once', () => {
  const { standIns, run, kept, general, renderer, camera } = stage(WIDE);
  standIns.begin();
  expect(standIns.made.of).toBe(0);
  const thing = { uuid: 'thing' };
  const scene = { uuid: 'scene' };
  type Draw = Parameters<WebGLRenderer['renderBufferDirect']>;
  const material = new MeshBasicMaterial();
  const paint = () => {
    renderer.renderBufferDirect(
      ...([camera, scene, null, material, thing, null] as unknown as Draw),
    );
  };
  paint();
  standIns.begin();
  standIns.begin();
  expect(standIns.made.of).toBeGreaterThan(2);
  const used = new Set<unknown>();
  const show = vi.fn(() => {
    paint();
    used.add(kept.currentProgram);
  });
  expect(standIns.exercise(show)).toBe(standIns.made.of);
  expect(show.mock.calls[0]).toEqual([[thing], scene]);
  expect(used.size).toBe(standIns.made.of);
  expect(used.has(general)).toBe(false);
  expect(standIns.exercise(show)).toBe(0);
  // So there is nothing left to do for the whole world.
  const whole = vi.fn();
  standIns.rehearse(whole);
  expect(whole).not.toHaveBeenCalled();
  run();
});

it('gives up on those that nothing can be drawn with', () => {
  const { standIns, run } = stage();
  run();
  standIns.begin();
  const show = vi.fn();
  expect(standIns.exercise(show)).toBeGreaterThan(0);
  expect(show.mock.calls.length).toBeLessThan(20);
  expect(standIns.exercise(show)).toBe(0);
  const whole = vi.fn();
  standIns.rehearse(whole);
  expect(whole).toHaveBeenCalled();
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
